"""
Deterministic Smart Donation Matching Lambda.
Scores candidate donation lots by district proximity, remaining coverage ratio,
intake readiness, and shelter request urgency.
"""
from __future__ import annotations

import json
import os
from typing import Any

import boto3

DONATIONS_TABLE = os.environ.get("DONATIONS_TABLE", "BlanketRunDonations")
REQUESTS_TABLE = os.environ.get("REQUESTS_TABLE", "BlanketRunRequests")

DISTRICT_KM: dict[str, dict[str, int]] = {
    "Rohini": {"Rohini": 0, "Connaught Place": 16, "Yamuna Bazaar": 14, "Dwarka": 20, "Noida Sec 18": 28},
    "Yamuna Bazaar": {"Yamuna Bazaar": 0, "Connaught Place": 6, "Rohini": 14, "Noida Sec 18": 15, "Dwarka": 22},
    "Dwarka": {"Dwarka": 0, "Connaught Place": 18, "Yamuna Bazaar": 22, "Rohini": 20, "Noida Sec 18": 32},
    "Noida Sec 18": {"Noida Sec 18": 0, "Yamuna Bazaar": 15, "Connaught Place": 14, "Rohini": 28, "Dwarka": 32},
    "Connaught Place": {"Connaught Place": 0, "Yamuna Bazaar": 6, "Noida Sec 18": 14, "Rohini": 16, "Dwarka": 18},
}


def lambda_handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    request_id = event.get("pathParameters", {}).get("id", "")
    dynamodb = boto3.resource("dynamodb")
    req_item = dynamodb.Table(REQUESTS_TABLE).get_item(Key={"request_id": request_id}).get("Item")
    if not req_item:
        return {"statusCode": 404, "body": json.dumps({"error": "Request not found."})}

    remaining = max(
        0,
        int(req_item["required_quantity"])
        - int(req_item.get("fulfilled_quantity", 0))
        - int(req_item.get("reserved_quantity", 0)),
    )
    if remaining == 0:
        return {"statusCode": 200, "body": json.dumps({"matches": []})}

    lots = dynamodb.Table(DONATIONS_TABLE).query(
        IndexName="ByItemType",
        KeyConditionExpression="item_type = :item",
        ExpressionAttributeValues={":item": req_item["item_type"]},
    ).get("Items", [])

    ranked: list[dict[str, Any]] = []
    urgency_bonus = {"Critical": 15, "High": 10, "Standard": 5}.get(req_item["priority"], 5)

    for lot in lots:
        available = int(lot.get("available_quantity", 0))
        if available <= 0:
            continue
        km = DISTRICT_KM.get(lot.get("district", "Connaught Place"), {}).get(req_item["district"], 10)
        suggested = min(available, remaining)
        proximity = max(5, 35 - km)
        coverage = round((suggested / remaining) * 35)
        readiness = 15 if lot.get("status") in {"Prepared", "Partially Allocated"} else 6
        ranked.append(
            {
                "donationId": lot["donation_id"],
                "centreId": lot["centre_id"],
                "availableQuantity": available,
                "suggestedQuantity": suggested,
                "score": min(100, proximity + coverage + readiness + urgency_bonus),
            }
        )

    ranked.sort(key=lambda item: item["score"], reverse=True)
    return {"statusCode": 200, "body": json.dumps({"matches": ranked})}
