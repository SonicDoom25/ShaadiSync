"""Amazon DynamoDB repository implementation for production AWS deployment."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from .base import BaseRepository, ConflictError, NotFoundError, StalePlanError


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_dynamo(value: Any) -> Any:
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_dynamo(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [_to_dynamo(v) for v in value]
    return value


def _from_dynamo(value: Any) -> Any:
    if isinstance(value, Decimal):
        if value % 1 == 0:
            return int(value)
        return float(value)
    if isinstance(value, dict):
        return {k: _from_dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_dynamo(v) for v in value]
    return value


class DynamoDBRepository(BaseRepository):
    """Wedding-scoped single-table DynamoDB repository with conditional version checks."""

    def __init__(self, table_name: str, region_name: str = "ap-south-1") -> None:
        self.table_name = table_name
        self._dynamodb = boto3.resource("dynamodb", region_name=region_name)
        self._table = self._dynamodb.Table(table_name)

    @staticmethod
    def _w_pk(wedding_id: str) -> str:
        return f"WEDDING#{wedding_id}"

    def _query_prefix(self, pk: str, sk_prefix: str) -> List[Dict[str, Any]]:
        items: List[Dict[str, Any]] = []
        kwargs: Dict[str, Any] = {
            "KeyConditionExpression": Key("PK").eq(pk) & Key("SK").begins_with(sk_prefix)
        }
        while True:
            resp = self._table.query(**kwargs)
            items.extend(_from_dynamo(i) for i in resp.get("Items", []))
            last_key = resp.get("LastEvaluatedKey")
            if not last_key:
                break
            kwargs["ExclusiveStartKey"] = last_key
        return items

    def _bump_version(self, wedding_id: str) -> None:
        self._table.update_item(
            Key={"PK": self._w_pk(wedding_id), "SK": "METADATA"},
            UpdateExpression="SET data_version = data_version + :inc, updated_at = :now",
            ExpressionAttributeValues={":inc": 1, ":now": _now_iso()},
        )

    # ---- Users ----
    def create_user(self, user: Dict[str, Any]) -> Dict[str, Any]:
        email = user["email"].lower()
        item = _to_dynamo({
            "PK": f"USER#{email}",
            "SK": "PROFILE",
            "GSI1PK": f"USERID#{user['user_id']}",
            "GSI1SK": "PROFILE",
            "user_id": user["user_id"],
            "email": email,
            "full_name": user["full_name"],
            "organization": user.get("organization", ""),
            "password_hash": user["password_hash"],
            "is_demo": bool(user.get("is_demo", False)),
            "created_at": user.get("created_at", _now_iso()),
        })
        try:
            self._table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(PK)",
            )
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                raise ConflictError("An account with this email already exists.") from exc
            raise
        return _from_dynamo(item)

    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        resp = self._table.get_item(Key={"PK": f"USER#{email.lower()}", "SK": "PROFILE"})
        item = resp.get("Item")
        return _from_dynamo(item) if item else None

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        resp = self._table.query(
            IndexName="GSI1",
            KeyConditionExpression=Key("GSI1PK").eq(f"USERID#{user_id}") & Key("GSI1SK").eq("PROFILE"),
        )
        items = resp.get("Items", [])
        return _from_dynamo(items[0]) if items else None

    # ---- Weddings ----
    def create_wedding(self, wedding: Dict[str, Any]) -> Dict[str, Any]:
        now = _now_iso()
        item = _to_dynamo({
            "PK": self._w_pk(wedding["wedding_id"]),
            "SK": "METADATA",
            "GSI1PK": f"OWNER#{wedding['owner_id']}",
            "GSI1SK": f"WEDDING#{wedding['wedding_id']}",
            "wedding_id": wedding["wedding_id"],
            "owner_id": wedding["owner_id"],
            "wedding_name": wedding["wedding_name"],
            "bride_name": wedding["bride_name"],
            "groom_name": wedding["groom_name"],
            "event_date": wedding["event_date"],
            "venue_name": wedding["venue_name"],
            "expected_guests": int(wedding.get("expected_guests", 400)),
            "notes": wedding.get("notes", ""),
            "created_at": wedding.get("created_at", now),
            "updated_at": wedding.get("updated_at", now),
            "data_version": int(wedding.get("data_version", 1)),
            "current_plan_id": wedding.get("current_plan_id"),
            "is_demo": bool(wedding.get("is_demo", False)),
            "preferences": wedding.get("preferences", {}),
            "venue_decor": wedding.get("venue_decor", {}),
            "guest_portal_settings": wedding.get("guest_portal_settings", {}),
        })
        self._table.put_item(Item=item)
        return self.get_wedding(wedding["wedding_id"])  # type: ignore[return-value]

    def list_weddings_by_owner(self, owner_id: str) -> List[Dict[str, Any]]:
        resp = self._table.query(
            IndexName="GSI1",
            KeyConditionExpression=Key("GSI1PK").eq(f"OWNER#{owner_id}") & Key("GSI1SK").begins_with("WEDDING#"),
        )
        items = [_from_dynamo(i) for i in resp.get("Items", [])]
        items.sort(key=lambda w: w.get("updated_at", ""), reverse=True)
        return items

    def get_wedding(self, wedding_id: str) -> Optional[Dict[str, Any]]:
        resp = self._table.get_item(Key={"PK": self._w_pk(wedding_id), "SK": "METADATA"})
        item = resp.get("Item")
        return _from_dynamo(item) if item else None

    def update_wedding(
        self, wedding_id: str, updates: Dict[str, Any], bump_version: bool = False
    ) -> Dict[str, Any]:
        existing = self.get_wedding(wedding_id)
        if not existing:
            raise NotFoundError(f"Wedding '{wedding_id}' not found.")

        expr_parts = ["updated_at = :now"]
        values: Dict[str, Any] = {":now": _now_iso()}
        allowed = {
            "wedding_name", "bride_name", "groom_name",
            "event_date", "venue_name", "expected_guests",
            "notes", "current_plan_id", "preferences",
            "venue_decor", "guest_portal_settings",
        }
        for k, v in updates.items():
            if k in allowed and v is not None:
                expr_parts.append(f"{k} = :{k}")
                values[f":{k}"] = _to_dynamo(v)
        if bump_version:
            expr_parts.append("data_version = data_version + :inc")
            values[":inc"] = 1

        self._table.update_item(
            Key={"PK": self._w_pk(wedding_id), "SK": "METADATA"},
            UpdateExpression="SET " + ", ".join(expr_parts),
            ExpressionAttributeValues=values,
        )
        return self.get_wedding(wedding_id)  # type: ignore[return-value]

    # ---- Guests ----
    def list_guests(self, wedding_id: str) -> List[Dict[str, Any]]:
        items = self._query_prefix(self._w_pk(wedding_id), "GUEST#")
        items.sort(key=lambda g: g.get("guest_id", ""))
        return items

    def get_guest(self, wedding_id: str, guest_id: str) -> Optional[Dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": self._w_pk(wedding_id), "SK": f"GUEST#{guest_id}"}
        )
        item = resp.get("Item")
        return _from_dynamo(item) if item else None

    def create_guest(self, wedding_id: str, guest: Dict[str, Any]) -> Dict[str, Any]:
        item = _to_dynamo({
            "PK": self._w_pk(wedding_id),
            "SK": f"GUEST#{guest['guest_id']}",
            "wedding_id": wedding_id,
            **guest,
        })
        try:
            self._table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(SK)",
            )
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                raise ConflictError(f"Guest ID '{guest['guest_id']}' already exists.") from exc
            raise
        self._bump_version(wedding_id)
        return _from_dynamo(item)

    def bulk_upsert_guests(
        self, wedding_id: str, guests: List[Dict[str, Any]], replace_existing: bool = False
    ) -> List[Dict[str, Any]]:
        if replace_existing:
            existing = self.list_guests(wedding_id)
            with self._table.batch_writer() as batch:
                for g in existing:
                    batch.delete_item(
                        Key={"PK": self._w_pk(wedding_id), "SK": f"GUEST#{g['guest_id']}"}
                    )
        with self._table.batch_writer() as batch:
            for g in guests:
                batch.put_item(
                    Item=_to_dynamo({
                        "PK": self._w_pk(wedding_id),
                        "SK": f"GUEST#{g['guest_id']}",
                        "wedding_id": wedding_id,
                        **g,
                    })
                )
        self._bump_version(wedding_id)
        return self.list_guests(wedding_id)

    def update_guest(
        self, wedding_id: str, guest_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        existing = self.get_guest(wedding_id, guest_id)
        if not existing:
            raise NotFoundError(f"Guest '{guest_id}' not found.")
        merged = {**existing, **{k: v for k, v in updates.items() if k in existing or v is not None}}
        self._table.put_item(Item=_to_dynamo(merged))
        self._bump_version(wedding_id)
        return self.get_guest(wedding_id, guest_id)  # type: ignore[return-value]

    def bulk_update_guests(
        self, wedding_id: str, guest_ids: List[str], updates: Dict[str, Any]
    ) -> int:
        updated = 0
        clean = {k: v for k, v in updates.items() if v is not None}
        if not clean:
            return 0
        for gid in guest_ids:
            existing = self.get_guest(wedding_id, gid)
            if existing:
                merged = {**existing, **clean}
                self._table.put_item(Item=_to_dynamo(merged))
                updated += 1
        if updated:
            self._bump_version(wedding_id)
        return updated

    def delete_guest(self, wedding_id: str, guest_id: str) -> None:
        existing = self.get_guest(wedding_id, guest_id)
        if not existing:
            raise NotFoundError(f"Guest '{guest_id}' not found.")
        self._table.delete_item(Key={"PK": self._w_pk(wedding_id), "SK": f"GUEST#{guest_id}"})
        self._bump_version(wedding_id)

    # ---- Venue Tables ----
    def list_tables(self, wedding_id: str) -> List[Dict[str, Any]]:
        items = self._query_prefix(self._w_pk(wedding_id), "TABLE#")
        items.sort(key=lambda t: t.get("table_id", ""))
        return items

    def get_table(self, wedding_id: str, table_id: str) -> Optional[Dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": self._w_pk(wedding_id), "SK": f"TABLE#{table_id}"}
        )
        item = resp.get("Item")
        return _from_dynamo(item) if item else None

    def create_table(self, wedding_id: str, table: Dict[str, Any]) -> Dict[str, Any]:
        item = _to_dynamo({
            "PK": self._w_pk(wedding_id),
            "SK": f"TABLE#{table['table_id']}",
            "wedding_id": wedding_id,
            **table,
        })
        try:
            self._table.put_item(Item=item, ConditionExpression="attribute_not_exists(SK)")
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                raise ConflictError(f"Table ID '{table['table_id']}' already exists.") from exc
            raise
        self._bump_version(wedding_id)
        return _from_dynamo(item)

    def update_table(
        self, wedding_id: str, table_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        existing = self.get_table(wedding_id, table_id)
        if not existing:
            raise NotFoundError(f"Table '{table_id}' not found.")
        merged = {**existing, **{k: v for k, v in updates.items() if v is not None}}
        self._table.put_item(Item=_to_dynamo(merged))
        self._bump_version(wedding_id)
        return self.get_table(wedding_id, table_id)  # type: ignore[return-value]

    def delete_table(self, wedding_id: str, table_id: str) -> None:
        existing = self.get_table(wedding_id, table_id)
        if not existing:
            raise NotFoundError(f"Table '{table_id}' not found.")
        self._table.delete_item(Key={"PK": self._w_pk(wedding_id), "SK": f"TABLE#{table_id}"})
        self._bump_version(wedding_id)

    def replace_venue_tables(
        self, wedding_id: str, tables: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        existing = self.list_tables(wedding_id)
        with self._table.batch_writer() as batch:
            for t in existing:
                batch.delete_item(
                    Key={"PK": self._w_pk(wedding_id), "SK": f"TABLE#{t['table_id']}"}
                )
        with self._table.batch_writer() as batch:
            for t in tables:
                batch.put_item(
                    Item=_to_dynamo({
                        "PK": self._w_pk(wedding_id),
                        "SK": f"TABLE#{t['table_id']}",
                        "wedding_id": wedding_id,
                        **t,
                    })
                )
        self._bump_version(wedding_id)
        return self.list_tables(wedding_id)

    # ---- Constraints ----
    def list_constraints(self, wedding_id: str) -> List[Dict[str, Any]]:
        items = self._query_prefix(self._w_pk(wedding_id), "RULE#")
        items.sort(key=lambda r: r.get("rule_id", ""))
        return items

    def get_constraint(
        self, wedding_id: str, rule_id: str
    ) -> Optional[Dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": self._w_pk(wedding_id), "SK": f"RULE#{rule_id}"}
        )
        item = resp.get("Item")
        return _from_dynamo(item) if item else None

    def create_constraint(
        self, wedding_id: str, constraint: Dict[str, Any]
    ) -> Dict[str, Any]:
        item = _to_dynamo({
            "PK": self._w_pk(wedding_id),
            "SK": f"RULE#{constraint['rule_id']}",
            "wedding_id": wedding_id,
            **constraint,
        })
        try:
            self._table.put_item(Item=item, ConditionExpression="attribute_not_exists(SK)")
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                raise ConflictError(f"Rule ID '{constraint['rule_id']}' already exists.") from exc
            raise
        self._bump_version(wedding_id)
        return _from_dynamo(item)

    def update_constraint(
        self, wedding_id: str, rule_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        existing = self.get_constraint(wedding_id, rule_id)
        if not existing:
            raise NotFoundError(f"Constraint '{rule_id}' not found.")
        merged = {**existing, **{k: v for k, v in updates.items() if v is not None}}
        self._table.put_item(Item=_to_dynamo(merged))
        self._bump_version(wedding_id)
        return self.get_constraint(wedding_id, rule_id)  # type: ignore[return-value]

    def delete_constraint(self, wedding_id: str, rule_id: str) -> None:
        existing = self.get_constraint(wedding_id, rule_id)
        if not existing:
            raise NotFoundError(f"Constraint '{rule_id}' not found.")
        self._table.delete_item(Key={"PK": self._w_pk(wedding_id), "SK": f"RULE#{rule_id}"})
        self._bump_version(wedding_id)

    # ---- Seating Plans & Assignments ----
    def create_seating_plan(
        self,
        wedding_id: str,
        plan: Dict[str, Any],
        assignments: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        plan_item = _to_dynamo({
            "PK": self._w_pk(wedding_id),
            "SK": f"PLAN#{plan['plan_id']}",
            "wedding_id": wedding_id,
            **plan,
        })
        self._table.put_item(Item=plan_item)

        with self._table.batch_writer() as batch:
            for a in assignments:
                batch.put_item(
                    Item=_to_dynamo({
                        "PK": self._w_pk(wedding_id),
                        "SK": f"ASSIGN#{plan['plan_id']}#{a['guest_id']}",
                        "wedding_id": wedding_id,
                        "plan_id": plan["plan_id"],
                        "guest_id": a["guest_id"],
                        "table_id": a["table_id"],
                        "is_locked": bool(a.get("is_locked", False)),
                    })
                )
        return self.get_seating_plan(wedding_id, plan["plan_id"])  # type: ignore[return-value]

    def list_seating_plans(self, wedding_id: str) -> List[Dict[str, Any]]:
        items = self._query_prefix(self._w_pk(wedding_id), "PLAN#")
        items.sort(key=lambda p: p.get("plan_version", 0), reverse=True)
        return items

    def get_seating_plan(
        self, wedding_id: str, plan_id: str
    ) -> Optional[Dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": self._w_pk(wedding_id), "SK": f"PLAN#{plan_id}"}
        )
        item = resp.get("Item")
        if not item:
            return None
        plan = _from_dynamo(item)
        assigns = self._query_prefix(self._w_pk(wedding_id), f"ASSIGN#{plan_id}#")
        plan["assignments"] = [
            {
                "guest_id": a["guest_id"],
                "table_id": a["table_id"],
                "is_locked": bool(a.get("is_locked", False)),
            }
            for a in assigns
        ]
        return plan

    def publish_seating_plan(
        self, wedding_id: str, plan_id: str, require_matching_version: bool = True
    ) -> Dict[str, Any]:
        wedding = self.get_wedding(wedding_id)
        if not wedding:
            raise NotFoundError(f"Wedding '{wedding_id}' not found.")
        plan = self.get_seating_plan(wedding_id, plan_id)
        if not plan:
            raise NotFoundError(f"Seating plan '{plan_id}' not found.")

        if require_matching_version and plan["input_data_version"] != wedding["data_version"]:
            raise StalePlanError(
                f"Cannot publish stale plan (data version {plan['input_data_version']} vs current {wedding['data_version']})."
            )
        if plan["solver_status"] not in ("OPTIMAL", "FEASIBLE", "MANUAL"):
            raise ConflictError(f"Cannot publish plan with solver status '{plan['solver_status']}'.")

        # Conditional update on wedding metadata ensuring data_version has not moved concurrently
        try:
            update_kwargs: Dict[str, Any] = {
                "Key": {"PK": self._w_pk(wedding_id), "SK": "METADATA"},
                "UpdateExpression": "SET current_plan_id = :pid, updated_at = :now",
                "ExpressionAttributeValues": {":pid": plan_id, ":now": _now_iso()},
            }
            if require_matching_version:
                update_kwargs["ConditionExpression"] = "data_version = :dv"
                update_kwargs["ExpressionAttributeValues"][":dv"] = wedding["data_version"]
            self._table.update_item(**update_kwargs)
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                raise StalePlanError("Wedding data changed concurrently before publish completed.") from exc
            raise

        for p in self.list_seating_plans(wedding_id):
            if p["plan_id"] != plan_id and p.get("publication_status") == "published":
                self._table.update_item(
                    Key={"PK": self._w_pk(wedding_id), "SK": f"PLAN#{p['plan_id']}"},
                    UpdateExpression="SET publication_status = :s",
                    ExpressionAttributeValues={":s": "archived"},
                )

        self._table.update_item(
            Key={"PK": self._w_pk(wedding_id), "SK": f"PLAN#{plan_id}"},
            UpdateExpression="SET publication_status = :s",
            ExpressionAttributeValues={":s": "published"},
        )
        return self.get_seating_plan(wedding_id, plan_id)  # type: ignore[return-value]

    def update_plan_assignments(
        self, wedding_id: str, plan_id: str, updates: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        plan = self.get_seating_plan(wedding_id, plan_id)
        if not plan:
            raise NotFoundError(f"Seating plan '{plan_id}' not found.")
        with self._table.batch_writer() as batch:
            for u in updates:
                batch.put_item(
                    Item=_to_dynamo({
                        "PK": self._w_pk(wedding_id),
                        "SK": f"ASSIGN#{plan_id}#{u['guest_id']}",
                        "wedding_id": wedding_id,
                        "plan_id": plan_id,
                        "guest_id": u["guest_id"],
                        "table_id": u["table_id"],
                        "is_locked": bool(u.get("is_locked", True)),
                    })
                )
        return self.get_seating_plan(wedding_id, plan_id)  # type: ignore[return-value]

    # ---- Optimization Jobs ----
    def create_job(self, wedding_id: str, job: Dict[str, Any]) -> Dict[str, Any]:
        item = _to_dynamo({
            "PK": self._w_pk(wedding_id),
            "SK": f"JOB#{job['job_id']}",
            "wedding_id": wedding_id,
            **job,
        })
        self._table.put_item(Item=item)
        return _from_dynamo(item)

    def get_job(self, wedding_id: str, job_id: str) -> Optional[Dict[str, Any]]:
        resp = self._table.get_item(
            Key={"PK": self._w_pk(wedding_id), "SK": f"JOB#{job_id}"}
        )
        item = resp.get("Item")
        return _from_dynamo(item) if item else None

    def update_job(
        self, wedding_id: str, job_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        existing = self.get_job(wedding_id, job_id)
        if not existing:
            raise NotFoundError(f"Job '{job_id}' not found.")
        merged = {**existing, **updates}
        self._table.put_item(Item=_to_dynamo(merged))
        return self.get_job(wedding_id, job_id)  # type: ignore[return-value]

    # ---- Activity Logs ----
    def add_activity(
        self, wedding_id: str, activity: Dict[str, Any]
    ) -> Dict[str, Any]:
        ts = activity.get("timestamp", _now_iso())
        item = _to_dynamo({
            "PK": self._w_pk(wedding_id),
            "SK": f"ACTIVITY#{ts}#{activity['activity_id']}",
            "wedding_id": wedding_id,
            "activity_id": activity["activity_id"],
            "activity_type": activity["activity_type"],
            "description": activity["description"],
            "timestamp": ts,
        })
        self._table.put_item(Item=item)
        return _from_dynamo(item)

    def list_activities(
        self, wedding_id: str, limit: int = 50
    ) -> List[Dict[str, Any]]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(self._w_pk(wedding_id))
            & Key("SK").begins_with("ACTIVITY#"),
            ScanIndexForward=False,
            Limit=limit,
        )
        return [_from_dynamo(i) for i in resp.get("Items", [])]
