"""
Automated concurrency verification suite for Blanket Run's DynamoDB reservation logic.
Uses ThreadPoolExecutor to fire simultaneous reservations against a thread-safe
DynamoDB conditional-write simulator matching boto3 TransactWriteItems semantics.
"""
from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

from botocore.exceptions import ClientError

from src.handlers.deliveries import claim_delivery_atomic
from src.handlers.reserve import reserve_inventory_atomic


@dataclass
class MockDynamoDBClient:
    """Thread-safe conditional-write stand-in matching DynamoDB TransactWriteItems."""

    donations: dict[str, dict]
    deliveries: dict[str, dict]
    idempotency: dict[str, dict]
    _lock: threading.Lock

    def transact_write_items(self, TransactItems: list[dict]) -> dict:
        with self._lock:
            # Phase 1: Validate all conditions atomically before applying mutations
            for op in TransactItems:
                if "Update" in op:
                    upd = op["Update"]
                    if upd["TableName"].endswith("Donations"):
                        did = upd["Key"]["donation_id"]["S"]
                        qty = int(upd["ExpressionAttributeValues"][":qty"]["N"])
                        lot = self.donations.get(did)
                        if not lot or lot["available_quantity"] < qty:
                            raise ClientError(
                                {"Error": {"Code": "TransactionCanceledException", "Message": "ConditionalCheckFailed"}},
                                "TransactWriteItems",
                            )
                        if ":expected_ver" in upd["ExpressionAttributeValues"]:
                            expected = int(upd["ExpressionAttributeValues"][":expected_ver"]["N"])
                            if lot["version"] != expected:
                                raise ClientError(
                                    {"Error": {"Code": "TransactionCanceledException", "Message": "VersionConflict"}},
                                    "TransactWriteItems",
                                )
                elif "Put" in op:
                    put = op["Put"]
                    if put["TableName"].endswith("Idempotency"):
                        key = put["Item"]["idempotency_key"]["S"]
                        if key in self.idempotency:
                            raise ClientError(
                                {"Error": {"Code": "TransactionCanceledException", "Message": "DuplicateKey"}},
                                "TransactWriteItems",
                            )

            # Phase 2: Commit all updates atomically
            for op in TransactItems:
                if "Update" in op:
                    upd = op["Update"]
                    if upd["TableName"].endswith("Donations"):
                        did = upd["Key"]["donation_id"]["S"]
                        qty = int(upd["ExpressionAttributeValues"][":qty"]["N"])
                        self.donations[did]["available_quantity"] -= qty
                        self.donations[did]["reserved_quantity"] += qty
                        self.donations[did]["version"] += 1
                elif "Put" in op:
                    put = op["Put"]
                    if put["TableName"].endswith("Deliveries"):
                        item = put["Item"]
                        self.deliveries[item["delivery_id"]["S"]] = {
                            "delivery_id": item["delivery_id"]["S"],
                            "status": item["status"]["S"],
                            "quantity": int(item["quantity"]["N"]),
                        }
                    elif put["TableName"].endswith("Idempotency"):
                        item = put["Item"]
                        self.idempotency[item["idempotency_key"]["S"]] = item
        return {}

    def update_item(self, **kwargs) -> dict:
        with self._lock:
            did = kwargs["Key"]["delivery_id"]["S"]
            delivery = self.deliveries.get(did)
            if not delivery or delivery["status"] != "Available" or delivery.get("volunteer_id"):
                raise ClientError(
                    {"Error": {"Code": "ConditionalCheckFailedException", "Message": "Already claimed"}},
                    "UpdateItem",
                )
            delivery["status"] = "Reserved"
            delivery["volunteer_id"] = kwargs["ExpressionAttributeValues"][":vid"]["S"]
        return {}


def test_concurrent_6_vs_5_from_10_blankets() -> None:
    client = MockDynamoDBClient(
        donations={"DON-1": {"available_quantity": 10, "reserved_quantity": 0, "version": 1}},
        deliveries={},
        idempotency={},
        _lock=threading.Lock(),
    )

    def attempt(actor: str, qty: int) -> int:
        status, _ = reserve_inventory_atomic(
            client,
            donation_id="DON-1",
            quantity=qty,
            shelter_name="Rohini Sector 3 Rain Basera",
            district="Rohini",
            actor_id=actor,
            actor_name=actor,
            actor_role="volunteer",
            centre_id="CTR-ROH",
            item_type="Blankets",
            assign_volunteer=True,
        )
        return status

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(attempt, "Volunteer A", 6)
        f2 = pool.submit(attempt, "Volunteer B", 5)
        statuses = sorted([f1.result(), f2.result()])

    assert statuses == [201, 409]
    assert client.donations["DON-1"]["available_quantity"] in (4, 5)
    assert client.donations["DON-1"]["available_quantity"] >= 0
    assert client.donations["DON-1"]["available_quantity"] + client.donations["DON-1"]["reserved_quantity"] == 10


def test_duplicate_volunteer_claim_blocked() -> None:
    client = MockDynamoDBClient(
        donations={},
        deliveries={"DEL-1": {"delivery_id": "DEL-1", "status": "Available", "quantity": 4}},
        idempotency={},
        _lock=threading.Lock(),
    )

    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = [
            pool.submit(claim_delivery_atomic, client, delivery_id="DEL-1", volunteer_id=f"V{i}", volunteer_name=f"Vol {i}")
            for i in range(3)
        ]
        statuses = sorted(f.result()[0] for f in futures)

    assert statuses == [200, 409, 409]
