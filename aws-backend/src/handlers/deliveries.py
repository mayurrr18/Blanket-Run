"""
Delivery claim and status progression Lambda handlers with DynamoDB conditional locking.
Prevents duplicate volunteer claims and safely restores stock on pre-pickup cancellation.
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Any

import boto3
from botocore.exceptions import ClientError

DELIVERIES_TABLE = os.environ.get("DELIVERIES_TABLE", "BlanketRunDeliveries")
DONATIONS_TABLE = os.environ.get("DONATIONS_TABLE", "BlanketRunDonations")
REQUESTS_TABLE = os.environ.get("REQUESTS_TABLE", "BlanketRunRequests")

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "Available": {"Reserved", "Cancelled"},
    "Reserved": {"Picked Up", "Cancelled"},
    "Picked Up": {"In Transit"},
    "In Transit": {"Delivered"},
    "Delivered": set(),
    "Cancelled": set(),
}


def _response(status: int, body: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body),
    }


def claim_delivery_atomic(
    dynamodb_client: Any,
    *,
    delivery_id: str,
    volunteer_id: str,
    volunteer_name: str,
) -> tuple[int, dict[str, Any]]:
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        dynamodb_client.update_item(
            TableName=DELIVERIES_TABLE,
            Key={"delivery_id": {"S": delivery_id}},
            UpdateExpression=(
                "SET #st = :reserved, volunteer_id = :vid, volunteer_name = :vname, "
                "#ver = #ver + :inc, updated_at = :now"
            ),
            ConditionExpression="#st = :available AND attribute_not_exists(volunteer_id)",
            ExpressionAttributeNames={"#st": "status", "#ver": "version"},
            ExpressionAttributeValues={
                ":reserved": {"S": "Reserved"},
                ":available": {"S": "Available"},
                ":vid": {"S": volunteer_id},
                ":vname": {"S": volunteer_name},
                ":inc": {"N": "1"},
                ":now": {"S": now_iso},
            },
        )
        return 200, {
            "deliveryId": delivery_id,
            "status": "Reserved",
            "volunteerId": volunteer_id,
            "volunteerName": volunteer_name,
            "updatedAt": now_iso,
        }
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
            return 409, {
                "code": "ConditionalCheckFailedException",
                "error": f"Delivery {delivery_id} is already claimed by another volunteer.",
            }
        raise


def claim_handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    role = claims.get("custom:role", "")
    if role not in {"volunteer", "admin"}:
        return _response(403, {"error": "Only volunteers or admins can claim deliveries."})

    delivery_id = event.get("pathParameters", {}).get("id", "")
    if not delivery_id:
        return _response(400, {"error": "Missing delivery id."})

    status, payload = claim_delivery_atomic(
        boto3.client("dynamodb"),
        delivery_id=delivery_id,
        volunteer_id=claims.get("sub", "unknown"),
        volunteer_name=claims.get("name", "Volunteer"),
    )
    return _response(status, payload)


def advance_handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    role = claims.get("custom:role", "")
    if role not in {"volunteer", "centre", "admin"}:
        return _response(403, {"error": "Insufficient role permissions."})

    delivery_id = event.get("pathParameters", {}).get("id", "")
    body = json.loads(event.get("body") or "{}")
    next_status = body.get("status", "")
    client = boto3.client("dynamodb")

    existing = client.get_item(
        TableName=DELIVERIES_TABLE,
        Key={"delivery_id": {"S": delivery_id}},
    ).get("Item")
    if not existing:
        return _response(404, {"error": "Delivery not found."})

    current_status = existing["status"]["S"]
    if next_status not in ALLOWED_TRANSITIONS.get(current_status, set()):
        return _response(
            409,
            {"error": f"Invalid transition from {current_status} to {next_status}."},
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    tx_items: list[dict[str, Any]] = [
        {
            "Update": {
                "TableName": DELIVERIES_TABLE,
                "Key": {"delivery_id": {"S": delivery_id}},
                "UpdateExpression": "SET #st = :next, #ver = #ver + :inc, updated_at = :now",
                "ConditionExpression": "#st = :curr",
                "ExpressionAttributeNames": {"#st": "status", "#ver": "version"},
                "ExpressionAttributeValues": {
                    ":next": {"S": next_status},
                    ":curr": {"S": current_status},
                    ":inc": {"N": "1"},
                    ":now": {"S": now_iso},
                },
            }
        }
    ]

    qty = existing["quantity"]["N"]
    donation_id = existing["donation_id"]["S"]
    if next_status == "Cancelled":
        tx_items.append(
            {
                "Update": {
                    "TableName": DONATIONS_TABLE,
                    "Key": {"donation_id": {"S": donation_id}},
                    "UpdateExpression": (
                        "SET available_quantity = available_quantity + :qty, "
                        "reserved_quantity = reserved_quantity - :qty, #ver = #ver + :inc"
                    ),
                    "ConditionExpression": "reserved_quantity >= :qty",
                    "ExpressionAttributeNames": {"#ver": "version"},
                    "ExpressionAttributeValues": {":qty": {"N": qty}, ":inc": {"N": "1"}},
                }
            }
        )
    elif next_status == "Delivered":
        tx_items.append(
            {
                "Update": {
                    "TableName": DONATIONS_TABLE,
                    "Key": {"donation_id": {"S": donation_id}},
                    "UpdateExpression": (
                        "SET reserved_quantity = reserved_quantity - :qty, "
                        "delivered_quantity = delivered_quantity + :qty, #ver = #ver + :inc"
                    ),
                    "ConditionExpression": "reserved_quantity >= :qty",
                    "ExpressionAttributeNames": {"#ver": "version"},
                    "ExpressionAttributeValues": {":qty": {"N": qty}, ":inc": {"N": "1"}},
                }
            }
        )

    try:
        client.transact_write_items(TransactItems=tx_items)
        return _response(200, {"deliveryId": delivery_id, "status": next_status, "updatedAt": now_iso})
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") == "TransactionCanceledException":
            return _response(409, {"error": "Concurrent status update conflict."})
        raise
