"""
Atomic inventory reservation Lambda using DynamoDB TransactWriteItems.
Enforces:
  - available_quantity >= requested_quantity (no negative stock)
  - version == expected_version (optimistic locking)
  - idempotency_key deduplication (safe retries)
  - consistent delivery record + shelter request reservation count
"""
from __future__ import annotations

import json
import os
import time
import uuid
from datetime import datetime, timezone
from typing import Any

import boto3
from botocore.exceptions import ClientError

DONATIONS_TABLE = os.environ.get("DONATIONS_TABLE", "BlanketRunDonations")
REQUESTS_TABLE = os.environ.get("REQUESTS_TABLE", "BlanketRunRequests")
DELIVERIES_TABLE = os.environ.get("DELIVERIES_TABLE", "BlanketRunDeliveries")
IDEMPOTENCY_TABLE = os.environ.get("IDEMPOTENCY_TABLE", "BlanketRunIdempotency")


def _json_response(status_code: int, body: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body),
    }


def reserve_inventory_atomic(
    dynamodb_client: Any,
    *,
    donation_id: str,
    quantity: int,
    shelter_name: str,
    district: str,
    actor_id: str,
    actor_name: str,
    actor_role: str,
    centre_id: str,
    item_type: str,
    request_id: str | None = None,
    expected_version: int | None = None,
    idempotency_key: str | None = None,
    assign_volunteer: bool = False,
) -> tuple[int, dict[str, Any]]:
    if not isinstance(quantity, int) or quantity <= 0:
        return 400, {"error": "Quantity must be a positive integer."}

    now_iso = datetime.now(timezone.utc).isoformat()
    delivery_id = f"DEL-{uuid.uuid4().hex[:8].upper()}"
    initial_status = "Reserved" if assign_volunteer else "Available"

    condition_parts = ["available_quantity >= :qty"]
    expr_values: dict[str, Any] = {
        ":qty": {"N": str(quantity)},
        ":inc": {"N": "1"},
        ":now": {"S": now_iso},
    }
    if expected_version is not None:
        condition_parts.append("#ver = :expected_ver")
        expr_values[":expected_ver"] = {"N": str(expected_version)}

    transact_items: list[dict[str, Any]] = [
        {
            "Update": {
                "TableName": DONATIONS_TABLE,
                "Key": {"donation_id": {"S": donation_id}},
                "UpdateExpression": (
                    "SET available_quantity = available_quantity - :qty, "
                    "reserved_quantity = reserved_quantity + :qty, "
                    "#ver = #ver + :inc, "
                    "updated_at = :now"
                ),
                "ConditionExpression": " AND ".join(condition_parts),
                "ExpressionAttributeNames": {"#ver": "version"},
                "ExpressionAttributeValues": expr_values,
            }
        },
        {
            "Put": {
                "TableName": DELIVERIES_TABLE,
                "Item": {
                    "delivery_id": {"S": delivery_id},
                    "donation_id": {"S": donation_id},
                    "centre_id": {"S": centre_id},
                    "shelter_name": {"S": shelter_name},
                    "district": {"S": district},
                    "item_type": {"S": item_type},
                    "quantity": {"N": str(quantity)},
                    "status": {"S": initial_status},
                    "version": {"N": "1"},
                    "created_at": {"S": now_iso},
                    "updated_at": {"S": now_iso},
                    **(
                        {"volunteer_id": {"S": actor_id}, "volunteer_name": {"S": actor_name}}
                        if assign_volunteer
                        else {}
                    ),
                    **({"request_id": {"S": request_id}} if request_id else {}),
                },
                "ConditionExpression": "attribute_not_exists(delivery_id)",
            }
        },
    ]

    if request_id:
        transact_items.append(
            {
                "Update": {
                    "TableName": REQUESTS_TABLE,
                    "Key": {"request_id": {"S": request_id}},
                    "UpdateExpression": (
                        "SET reserved_quantity = reserved_quantity + :qty, "
                        "#ver = #ver + :inc"
                    ),
                    "ConditionExpression": (
                        "attribute_exists(request_id) AND "
                        "#st <> :cancelled AND "
                        "(required_quantity - fulfilled_quantity - reserved_quantity) >= :qty"
                    ),
                    "ExpressionAttributeNames": {"#ver": "version", "#st": "status"},
                    "ExpressionAttributeValues": {
                        ":qty": {"N": str(quantity)},
                        ":inc": {"N": "1"},
                        ":cancelled": {"S": "Cancelled"},
                    },
                }
            }
        )

    if idempotency_key:
        transact_items.append(
            {
                "Put": {
                    "TableName": IDEMPOTENCY_TABLE,
                    "Item": {
                        "idempotency_key": {"S": idempotency_key},
                        "delivery_id": {"S": delivery_id},
                        "ttl_epoch": {"N": str(int(time.time()) + 86400)},
                    },
                    "ConditionExpression": "attribute_not_exists(idempotency_key)",
                }
            }
        )

    try:
        dynamodb_client.transact_write_items(TransactItems=transact_items)
        return 201, {
            "deliveryId": delivery_id,
            "donationId": donation_id,
            "quantity": quantity,
            "status": initial_status,
            "actor": actor_name,
            "role": actor_role,
            "createdAt": now_iso,
        }
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code == "TransactionCanceledException":
            return 409, {
                "code": "ConditionalCheckFailedException",
                "error": (
                    "Reservation rejected safely: insufficient available stock, "
                    "concurrent version conflict, or duplicate idempotency key."
                ),
            }
        raise


def lambda_handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    try:
        claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
        role = claims.get("custom:role", "")
        if role not in {"admin", "centre", "volunteer"}:
            return _json_response(403, {"error": "Insufficient role permissions."})

        body = json.loads(event.get("body") or "{}")
        client = boto3.client("dynamodb")
        status, payload = reserve_inventory_atomic(
            client,
            donation_id=body["donationId"],
            quantity=int(body["quantity"]),
            shelter_name=body["shelterName"],
            district=body["district"],
            actor_id=claims.get("sub", "unknown"),
            actor_name=claims.get("name", "Volunteer"),
            actor_role=role,
            centre_id=body["centreId"],
            item_type=body["itemType"],
            request_id=body.get("requestId"),
            expected_version=body.get("expectedVersion"),
            idempotency_key=event.get("headers", {}).get("idempotency-key") or body.get("idempotencyKey"),
            assign_volunteer=bool(body.get("assignVolunteer", False)),
        )
        return _json_response(status, payload)
    except (KeyError, ValueError, json.JSONDecodeError) as exc:
        return _json_response(400, {"error": f"Invalid reservation request: {exc}"})
