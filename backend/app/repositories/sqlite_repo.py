"""SQLite repository implementation for local development and automated testing."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from .base import BaseRepository, ConflictError, NotFoundError, StalePlanError


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class SQLiteRepository(BaseRepository):
    """Thread-safe SQLite repository supporting full ShaadiSync entities."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            cur.executescript(
                """
                PRAGMA journal_mode=WAL;
                PRAGMA foreign_keys=ON;

                CREATE TABLE IF NOT EXISTS users (
                    user_id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    full_name TEXT NOT NULL,
                    organization TEXT NOT NULL DEFAULT '',
                    password_hash TEXT NOT NULL,
                    is_demo INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS weddings (
                    wedding_id TEXT PRIMARY KEY,
                    owner_id TEXT NOT NULL,
                    wedding_name TEXT NOT NULL,
                    bride_name TEXT NOT NULL,
                    groom_name TEXT NOT NULL,
                    event_date TEXT NOT NULL,
                    venue_name TEXT NOT NULL,
                    expected_guests INTEGER NOT NULL DEFAULT 400,
                    notes TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    data_version INTEGER NOT NULL DEFAULT 1,
                    current_plan_id TEXT,
                    is_demo INTEGER NOT NULL DEFAULT 0,
                    preferences_json TEXT NOT NULL DEFAULT '{}',
                    venue_decor_json TEXT NOT NULL DEFAULT '{}',
                    guest_portal_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS guests (
                    wedding_id TEXT NOT NULL,
                    guest_id TEXT NOT NULL,
                    full_name TEXT NOT NULL,
                    family_id TEXT NOT NULL,
                    family_name TEXT NOT NULL,
                    wedding_side TEXT NOT NULL DEFAULT 'bride',
                    age_category TEXT NOT NULL DEFAULT 'adult',
                    rsvp_status TEXT NOT NULL DEFAULT 'confirmed',
                    wheelchair_required INTEGER NOT NULL DEFAULT 0,
                    warm_seating_required INTEGER NOT NULL DEFAULT 0,
                    warm_seating_preferred INTEGER NOT NULL DEFAULT 0,
                    preferred_zone TEXT,
                    notes TEXT NOT NULL DEFAULT '',
                    phone_number TEXT,
                    invitation_code TEXT,
                    party_limit INTEGER NOT NULL DEFAULT 1,
                    companion_of_guest_id TEXT,
                    PRIMARY KEY (wedding_id, guest_id),
                    FOREIGN KEY (wedding_id) REFERENCES weddings(wedding_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS venue_tables (
                    wedding_id TEXT NOT NULL,
                    table_id TEXT NOT NULL,
                    table_name TEXT NOT NULL,
                    capacity INTEGER NOT NULL,
                    wheelchair_capacity INTEGER NOT NULL DEFAULT 0,
                    companion_capacity INTEGER NOT NULL DEFAULT 0,
                    zone TEXT NOT NULL DEFAULT 'regular',
                    is_accessible INTEGER NOT NULL DEFAULT 0,
                    position_x REAL NOT NULL DEFAULT 200,
                    position_y REAL NOT NULL DEFAULT 200,
                    shape TEXT NOT NULL DEFAULT 'round',
                    rotation REAL NOT NULL DEFAULT 0,
                    width REAL NOT NULL DEFAULT 88,
                    height REAL NOT NULL DEFAULT 48,
                    is_vip INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (wedding_id, table_id),
                    FOREIGN KEY (wedding_id) REFERENCES weddings(wedding_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS constraints (
                    wedding_id TEXT NOT NULL,
                    rule_id TEXT NOT NULL,
                    rule_type TEXT NOT NULL,
                    guest_ids_json TEXT NOT NULL DEFAULT '[]',
                    family_id TEXT,
                    target_zone TEXT,
                    priority INTEGER NOT NULL DEFAULT 80,
                    is_mandatory INTEGER NOT NULL DEFAULT 1,
                    description TEXT NOT NULL DEFAULT '',
                    PRIMARY KEY (wedding_id, rule_id),
                    FOREIGN KEY (wedding_id) REFERENCES weddings(wedding_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS seating_plans (
                    wedding_id TEXT NOT NULL,
                    plan_id TEXT NOT NULL,
                    plan_version INTEGER NOT NULL,
                    input_data_version INTEGER NOT NULL,
                    solver_status TEXT NOT NULL,
                    optimization_score REAL,
                    created_at TEXT NOT NULL,
                    computation_time REAL NOT NULL DEFAULT 0,
                    statistics_json TEXT NOT NULL DEFAULT '{}',
                    diagnostics_json TEXT NOT NULL DEFAULT '[]',
                    publication_status TEXT NOT NULL DEFAULT 'proposed',
                    PRIMARY KEY (wedding_id, plan_id),
                    FOREIGN KEY (wedding_id) REFERENCES weddings(wedding_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS seating_assignments (
                    wedding_id TEXT NOT NULL,
                    plan_id TEXT NOT NULL,
                    guest_id TEXT NOT NULL,
                    table_id TEXT NOT NULL,
                    is_locked INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (wedding_id, plan_id, guest_id),
                    FOREIGN KEY (wedding_id, plan_id) REFERENCES seating_plans(wedding_id, plan_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS optimization_jobs (
                    wedding_id TEXT NOT NULL,
                    job_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    solver_status TEXT,
                    plan_id TEXT,
                    execution_arn TEXT,
                    error_message TEXT,
                    diagnostics_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL,
                    completed_at TEXT,
                    PRIMARY KEY (wedding_id, job_id),
                    FOREIGN KEY (wedding_id) REFERENCES weddings(wedding_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS activity_logs (
                    wedding_id TEXT NOT NULL,
                    activity_id TEXT NOT NULL,
                    activity_type TEXT NOT NULL,
                    description TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    PRIMARY KEY (wedding_id, activity_id),
                    FOREIGN KEY (wedding_id) REFERENCES weddings(wedding_id) ON DELETE CASCADE
                );
                """
            )
            self._ensure_columns(
                "weddings",
                {
                    "venue_decor_json": "TEXT NOT NULL DEFAULT '{}'",
                    "guest_portal_json": "TEXT NOT NULL DEFAULT '{}'",
                },
            )
            self._ensure_columns(
                "guests",
                {
                    "phone_number": "TEXT",
                    "invitation_code": "TEXT",
                    "party_limit": "INTEGER NOT NULL DEFAULT 1",
                    "companion_of_guest_id": "TEXT",
                },
            )
            self._ensure_columns(
                "venue_tables",
                {
                    "companion_capacity": "INTEGER NOT NULL DEFAULT 0",
                    "shape": "TEXT NOT NULL DEFAULT 'round'",
                    "rotation": "REAL NOT NULL DEFAULT 0",
                    "width": "REAL NOT NULL DEFAULT 88",
                    "height": "REAL NOT NULL DEFAULT 48",
                },
            )
            self._conn.commit()

    def _ensure_columns(self, table: str, cols: Dict[str, str]) -> None:
        existing = {
            r["name"]
            for r in self._conn.execute(f"PRAGMA table_info({table})").fetchall()
        }
        for name, ddl in cols.items():
            if name not in existing:
                self._conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}")

    def _bump_version(self, wedding_id: str) -> None:
        self._conn.execute(
            "UPDATE weddings SET data_version = data_version + 1, updated_at = ? WHERE wedding_id = ?",
            (_now_iso(), wedding_id),
        )

    @staticmethod
    def _row_to_wedding(row: sqlite3.Row) -> Dict[str, Any]:
        d = dict(row)
        d["is_demo"] = bool(d["is_demo"])
        d["preferences"] = json.loads(d.pop("preferences_json") or "{}")
        d["venue_decor"] = json.loads(d.pop("venue_decor_json", "{}") or "{}")
        d["guest_portal_settings"] = json.loads(d.pop("guest_portal_json", "{}") or "{}")
        return d

    @staticmethod
    def _row_to_guest(row: sqlite3.Row) -> Dict[str, Any]:
        d = dict(row)
        d["wheelchair_required"] = bool(d["wheelchair_required"])
        d["warm_seating_required"] = bool(d["warm_seating_required"])
        d["warm_seating_preferred"] = bool(d["warm_seating_preferred"])
        if not d.get("invitation_code"):
            d["invitation_code"] = f"SH-{d['guest_id']}"
        d["party_limit"] = int(d.get("party_limit") or 1)
        return d

    @staticmethod
    def _row_to_table(row: sqlite3.Row) -> Dict[str, Any]:
        d = dict(row)
        d["is_accessible"] = bool(d["is_accessible"])
        d["is_vip"] = bool(d["is_vip"])
        d["shape"] = d.get("shape") or "round"
        d["rotation"] = float(d.get("rotation") or 0.0)
        d["width"] = float(d.get("width") or 88.0)
        d["height"] = float(d.get("height") or 48.0)
        d["companion_capacity"] = int(d.get("companion_capacity") or 0)
        return d

    @staticmethod
    def _row_to_constraint(row: sqlite3.Row) -> Dict[str, Any]:
        d = dict(row)
        d["guest_ids"] = json.loads(d.pop("guest_ids_json") or "[]")
        d["is_mandatory"] = bool(d["is_mandatory"])
        return d

    @staticmethod
    def _row_to_plan(row: sqlite3.Row) -> Dict[str, Any]:
        d = dict(row)
        d["statistics"] = json.loads(d.pop("statistics_json") or "{}")
        d["diagnostics"] = json.loads(d.pop("diagnostics_json") or "[]")
        return d

    @staticmethod
    def _row_to_job(row: sqlite3.Row) -> Dict[str, Any]:
        d = dict(row)
        d["diagnostics"] = json.loads(d.pop("diagnostics_json") or "[]")
        return d

    # ---- Users ----
    def create_user(self, user: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            try:
                self._conn.execute(
                    """
                    INSERT INTO users (user_id, email, full_name, organization, password_hash, is_demo, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        user["user_id"],
                        user["email"].lower(),
                        user["full_name"],
                        user.get("organization", ""),
                        user["password_hash"],
                        int(bool(user.get("is_demo", False))),
                        user.get("created_at", _now_iso()),
                    ),
                )
                self._conn.commit()
            except sqlite3.IntegrityError as exc:
                raise ConflictError("An account with this email already exists.") from exc
            return self.get_user_by_id(user["user_id"])  # type: ignore[return-value]

    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM users WHERE email = ?", (email.lower(),)
            ).fetchone()
            if not row:
                return None
            d = dict(row)
            d["is_demo"] = bool(d["is_demo"])
            return d

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM users WHERE user_id = ?", (user_id,)
            ).fetchone()
            if not row:
                return None
            d = dict(row)
            d["is_demo"] = bool(d["is_demo"])
            return d

    # ---- Weddings ----
    def create_wedding(self, wedding: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            now = _now_iso()
            self._conn.execute(
                """
                INSERT INTO weddings (
                    wedding_id, owner_id, wedding_name, bride_name, groom_name,
                    event_date, venue_name, expected_guests, notes,
                    created_at, updated_at, data_version, current_plan_id,
                    is_demo, preferences_json, venue_decor_json, guest_portal_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    wedding["wedding_id"],
                    wedding["owner_id"],
                    wedding["wedding_name"],
                    wedding["bride_name"],
                    wedding["groom_name"],
                    wedding["event_date"],
                    wedding["venue_name"],
                    int(wedding.get("expected_guests", 400)),
                    wedding.get("notes", ""),
                    wedding.get("created_at", now),
                    wedding.get("updated_at", now),
                    int(wedding.get("data_version", 1)),
                    wedding.get("current_plan_id"),
                    int(bool(wedding.get("is_demo", False))),
                    json.dumps(wedding.get("preferences", {})),
                    json.dumps(wedding.get("venue_decor", {})),
                    json.dumps(wedding.get("guest_portal_settings", {})),
                ),
            )
            self._conn.commit()
            return self.get_wedding(wedding["wedding_id"])  # type: ignore[return-value]

    def list_weddings_by_owner(self, owner_id: str) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM weddings WHERE owner_id = ? ORDER BY updated_at DESC",
                (owner_id,),
            ).fetchall()
            return [self._row_to_wedding(r) for r in rows]

    def get_wedding(self, wedding_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM weddings WHERE wedding_id = ?", (wedding_id,)
            ).fetchone()
            return self._row_to_wedding(row) if row else None

    def update_wedding(
        self, wedding_id: str, updates: Dict[str, Any], bump_version: bool = False
    ) -> Dict[str, Any]:
        with self._lock:
            existing = self.get_wedding(wedding_id)
            if not existing:
                raise NotFoundError(f"Wedding '{wedding_id}' not found.")

            fields = []
            values: List[Any] = []
            allowed = {
                "wedding_name", "bride_name", "groom_name",
                "event_date", "venue_name", "expected_guests", "notes", "current_plan_id",
            }
            for k, v in updates.items():
                if k in allowed and v is not None:
                    fields.append(f"{k} = ?")
                    values.append(v)
                elif k == "preferences" and v is not None:
                    fields.append("preferences_json = ?")
                    values.append(json.dumps(v))
                elif k == "venue_decor" and v is not None:
                    fields.append("venue_decor_json = ?")
                    values.append(json.dumps(v))
                elif k == "guest_portal_settings" and v is not None:
                    fields.append("guest_portal_json = ?")
                    values.append(json.dumps(v))

            fields.append("updated_at = ?")
            values.append(_now_iso())
            if bump_version:
                fields.append("data_version = data_version + 1")

            values.append(wedding_id)
            self._conn.execute(
                f"UPDATE weddings SET {', '.join(fields)} WHERE wedding_id = ?",
                tuple(values),
            )
            self._conn.commit()
            return self.get_wedding(wedding_id)  # type: ignore[return-value]

    # ---- Guests ----
    def list_guests(self, wedding_id: str) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM guests WHERE wedding_id = ? ORDER BY guest_id ASC",
                (wedding_id,),
            ).fetchall()
            return [self._row_to_guest(r) for r in rows]

    def get_guest(self, wedding_id: str, guest_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM guests WHERE wedding_id = ? AND guest_id = ?",
                (wedding_id, guest_id),
            ).fetchone()
            return self._row_to_guest(row) if row else None

    def create_guest(self, wedding_id: str, guest: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            try:
                self._conn.execute(
                    """
                    INSERT INTO guests (
                        wedding_id, guest_id, full_name, family_id, family_name,
                        wedding_side, age_category, rsvp_status,
                        wheelchair_required, warm_seating_required, warm_seating_preferred,
                        preferred_zone, notes, phone_number, invitation_code, party_limit, companion_of_guest_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        wedding_id,
                        guest["guest_id"],
                        guest["full_name"],
                        guest["family_id"],
                        guest["family_name"],
                        guest.get("wedding_side", "bride"),
                        guest.get("age_category", "adult"),
                        guest.get("rsvp_status", "confirmed"),
                        int(bool(guest.get("wheelchair_required", False))),
                        int(bool(guest.get("warm_seating_required", False))),
                        int(bool(guest.get("warm_seating_preferred", False))),
                        guest.get("preferred_zone"),
                        guest.get("notes", ""),
                        guest.get("phone_number"),
                        guest.get("invitation_code") or f"SH-{guest['guest_id']}",
                        int(guest.get("party_limit", 1)),
                        guest.get("companion_of_guest_id"),
                    ),
                )
                self._bump_version(wedding_id)
                self._conn.commit()
            except sqlite3.IntegrityError as exc:
                raise ConflictError(f"Guest ID '{guest['guest_id']}' already exists.") from exc
            return self.get_guest(wedding_id, guest["guest_id"])  # type: ignore[return-value]

    def bulk_upsert_guests(
        self, wedding_id: str, guests: List[Dict[str, Any]], replace_existing: bool = False
    ) -> List[Dict[str, Any]]:
        with self._lock:
            if replace_existing:
                self._conn.execute("DELETE FROM guests WHERE wedding_id = ?", (wedding_id,))
            for g in guests:
                self._conn.execute(
                    """
                    INSERT INTO guests (
                        wedding_id, guest_id, full_name, family_id, family_name,
                        wedding_side, age_category, rsvp_status,
                        wheelchair_required, warm_seating_required, warm_seating_preferred,
                        preferred_zone, notes, phone_number, invitation_code, party_limit, companion_of_guest_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(wedding_id, guest_id) DO UPDATE SET
                        full_name=excluded.full_name,
                        family_id=excluded.family_id,
                        family_name=excluded.family_name,
                        wedding_side=excluded.wedding_side,
                        age_category=excluded.age_category,
                        rsvp_status=excluded.rsvp_status,
                        wheelchair_required=excluded.wheelchair_required,
                        warm_seating_required=excluded.warm_seating_required,
                        warm_seating_preferred=excluded.warm_seating_preferred,
                        preferred_zone=excluded.preferred_zone,
                        notes=excluded.notes,
                        phone_number=excluded.phone_number,
                        invitation_code=excluded.invitation_code,
                        party_limit=excluded.party_limit,
                        companion_of_guest_id=excluded.companion_of_guest_id
                    """,
                    (
                        wedding_id,
                        g["guest_id"],
                        g["full_name"],
                        g["family_id"],
                        g["family_name"],
                        g.get("wedding_side", "bride"),
                        g.get("age_category", "adult"),
                        g.get("rsvp_status", "confirmed"),
                        int(bool(g.get("wheelchair_required", False))),
                        int(bool(g.get("warm_seating_required", False))),
                        int(bool(g.get("warm_seating_preferred", False))),
                        g.get("preferred_zone"),
                        g.get("notes", ""),
                        g.get("phone_number"),
                        g.get("invitation_code") or f"SH-{g['guest_id']}",
                        int(g.get("party_limit", 1)),
                        g.get("companion_of_guest_id"),
                    ),
                )
            self._bump_version(wedding_id)
            self._conn.commit()
            return self.list_guests(wedding_id)

    def update_guest(
        self, wedding_id: str, guest_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        with self._lock:
            existing = self.get_guest(wedding_id, guest_id)
            if not existing:
                raise NotFoundError(f"Guest '{guest_id}' not found.")

            bool_fields = {"wheelchair_required", "warm_seating_required", "warm_seating_preferred"}
            allowed = {
                "full_name", "family_id", "family_name", "wedding_side",
                "age_category", "rsvp_status", "preferred_zone", "notes",
                "phone_number", "invitation_code", "party_limit", "companion_of_guest_id",
            } | bool_fields
            fields = []
            values: List[Any] = []
            for k, v in updates.items():
                if k in allowed and v is not None:
                    fields.append(f"{k} = ?")
                    values.append(int(bool(v)) if k in bool_fields else v)
                elif k == "preferred_zone" and k in updates and v is None:
                    fields.append("preferred_zone = NULL")

            if fields:
                values.extend([wedding_id, guest_id])
                self._conn.execute(
                    f"UPDATE guests SET {', '.join(fields)} WHERE wedding_id = ? AND guest_id = ?",
                    tuple(values),
                )
                self._bump_version(wedding_id)
                self._conn.commit()
            return self.get_guest(wedding_id, guest_id)  # type: ignore[return-value]

    def bulk_update_guests(
        self, wedding_id: str, guest_ids: List[str], updates: Dict[str, Any]
    ) -> int:
        with self._lock:
            if not guest_ids:
                return 0
            fields = []
            values: List[Any] = []
            for k in ("rsvp_status", "family_id", "family_name"):
                if updates.get(k) is not None:
                    fields.append(f"{k} = ?")
                    values.append(updates[k])
            if not fields:
                return 0
            placeholders = ",".join("?" for _ in guest_ids)
            values.append(wedding_id)
            values.extend(guest_ids)
            cur = self._conn.execute(
                f"UPDATE guests SET {', '.join(fields)} WHERE wedding_id = ? AND guest_id IN ({placeholders})",
                tuple(values),
            )
            if cur.rowcount > 0:
                self._bump_version(wedding_id)
            self._conn.commit()
            return cur.rowcount

    def delete_guest(self, wedding_id: str, guest_id: str) -> None:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM guests WHERE wedding_id = ? AND guest_id = ?",
                (wedding_id, guest_id),
            )
            if cur.rowcount == 0:
                raise NotFoundError(f"Guest '{guest_id}' not found.")
            self._bump_version(wedding_id)
            self._conn.commit()

    # ---- Venue Tables ----
    def list_tables(self, wedding_id: str) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM venue_tables WHERE wedding_id = ? ORDER BY table_id ASC",
                (wedding_id,),
            ).fetchall()
            return [self._row_to_table(r) for r in rows]

    def get_table(self, wedding_id: str, table_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM venue_tables WHERE wedding_id = ? AND table_id = ?",
                (wedding_id, table_id),
            ).fetchone()
            return self._row_to_table(row) if row else None

    def create_table(self, wedding_id: str, table: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            try:
                self._conn.execute(
                    """
                    INSERT INTO venue_tables (
                        wedding_id, table_id, table_name, capacity, wheelchair_capacity,
                        companion_capacity, zone, is_accessible, position_x, position_y,
                        shape, rotation, width, height, is_vip
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        wedding_id,
                        table["table_id"],
                        table["table_name"],
                        int(table["capacity"]),
                        int(table.get("wheelchair_capacity", 0)),
                        int(table.get("companion_capacity", 0)),
                        table.get("zone", "regular"),
                        int(bool(table.get("is_accessible", False))),
                        float(table.get("position_x", 200)),
                        float(table.get("position_y", 200)),
                        table.get("shape", "round"),
                        float(table.get("rotation", 0.0)),
                        float(table.get("width", 88.0)),
                        float(table.get("height", 48.0)),
                        int(bool(table.get("is_vip", False))),
                    ),
                )
                self._bump_version(wedding_id)
                self._conn.commit()
            except sqlite3.IntegrityError as exc:
                raise ConflictError(f"Table ID '{table['table_id']}' already exists.") from exc
            return self.get_table(wedding_id, table["table_id"])  # type: ignore[return-value]

    def update_table(
        self, wedding_id: str, table_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        with self._lock:
            existing = self.get_table(wedding_id, table_id)
            if not existing:
                raise NotFoundError(f"Table '{table_id}' not found.")

            bool_fields = {"is_accessible", "is_vip"}
            allowed = {
                "table_name", "capacity", "wheelchair_capacity", "companion_capacity",
                "zone", "position_x", "position_y", "shape", "rotation", "width", "height",
            } | bool_fields
            fields = []
            values: List[Any] = []
            for k, v in updates.items():
                if k in allowed and v is not None:
                    fields.append(f"{k} = ?")
                    values.append(int(bool(v)) if k in bool_fields else v)
            if fields:
                values.extend([wedding_id, table_id])
                self._conn.execute(
                    f"UPDATE venue_tables SET {', '.join(fields)} WHERE wedding_id = ? AND table_id = ?",
                    tuple(values),
                )
                self._bump_version(wedding_id)
                self._conn.commit()
            return self.get_table(wedding_id, table_id)  # type: ignore[return-value]

    def delete_table(self, wedding_id: str, table_id: str) -> None:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM venue_tables WHERE wedding_id = ? AND table_id = ?",
                (wedding_id, table_id),
            )
            if cur.rowcount == 0:
                raise NotFoundError(f"Table '{table_id}' not found.")
            self._bump_version(wedding_id)
            self._conn.commit()

    def replace_venue_tables(
        self, wedding_id: str, tables: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        with self._lock:
            self._conn.execute(
                "DELETE FROM venue_tables WHERE wedding_id = ?", (wedding_id,)
            )
            for t in tables:
                self._conn.execute(
                    """
                    INSERT INTO venue_tables (
                        wedding_id, table_id, table_name, capacity, wheelchair_capacity,
                        companion_capacity, zone, is_accessible, position_x, position_y,
                        shape, rotation, width, height, is_vip
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        wedding_id,
                        t["table_id"],
                        t["table_name"],
                        int(t["capacity"]),
                        int(t.get("wheelchair_capacity", 0)),
                        int(t.get("companion_capacity", 0)),
                        t.get("zone", "regular"),
                        int(bool(t.get("is_accessible", False))),
                        float(t.get("position_x", 200)),
                        float(t.get("position_y", 200)),
                        t.get("shape", "round"),
                        float(t.get("rotation", 0.0)),
                        float(t.get("width", 88.0)),
                        float(t.get("height", 48.0)),
                        int(bool(t.get("is_vip", False))),
                    ),
                )
            self._bump_version(wedding_id)
            self._conn.commit()
            return self.list_tables(wedding_id)

    # ---- Constraints ----
    def list_constraints(self, wedding_id: str) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM constraints WHERE wedding_id = ? ORDER BY rule_id ASC",
                (wedding_id,),
            ).fetchall()
            return [self._row_to_constraint(r) for r in rows]

    def get_constraint(
        self, wedding_id: str, rule_id: str
    ) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM constraints WHERE wedding_id = ? AND rule_id = ?",
                (wedding_id, rule_id),
            ).fetchone()
            return self._row_to_constraint(row) if row else None

    def create_constraint(
        self, wedding_id: str, constraint: Dict[str, Any]
    ) -> Dict[str, Any]:
        with self._lock:
            try:
                self._conn.execute(
                    """
                    INSERT INTO constraints (
                        wedding_id, rule_id, rule_type, guest_ids_json,
                        family_id, target_zone, priority, is_mandatory, description
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        wedding_id,
                        constraint["rule_id"],
                        constraint["rule_type"],
                        json.dumps(constraint.get("guest_ids", [])),
                        constraint.get("family_id"),
                        constraint.get("target_zone"),
                        int(constraint.get("priority", 80)),
                        int(bool(constraint.get("is_mandatory", True))),
                        constraint.get("description", ""),
                    ),
                )
                self._bump_version(wedding_id)
                self._conn.commit()
            except sqlite3.IntegrityError as exc:
                raise ConflictError(f"Rule ID '{constraint['rule_id']}' already exists.") from exc
            return self.get_constraint(wedding_id, constraint["rule_id"])  # type: ignore[return-value]

    def update_constraint(
        self, wedding_id: str, rule_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        with self._lock:
            existing = self.get_constraint(wedding_id, rule_id)
            if not existing:
                raise NotFoundError(f"Constraint '{rule_id}' not found.")

            fields = []
            values: List[Any] = []
            for k in ("rule_type", "family_id", "target_zone", "priority", "description"):
                if k in updates and updates[k] is not None:
                    fields.append(f"{k} = ?")
                    values.append(updates[k])
            if "guest_ids" in updates and updates["guest_ids"] is not None:
                fields.append("guest_ids_json = ?")
                values.append(json.dumps(updates["guest_ids"]))
            if "is_mandatory" in updates and updates["is_mandatory"] is not None:
                fields.append("is_mandatory = ?")
                values.append(int(bool(updates["is_mandatory"])))

            if fields:
                values.extend([wedding_id, rule_id])
                self._conn.execute(
                    f"UPDATE constraints SET {', '.join(fields)} WHERE wedding_id = ? AND rule_id = ?",
                    tuple(values),
                )
                self._bump_version(wedding_id)
                self._conn.commit()
            return self.get_constraint(wedding_id, rule_id)  # type: ignore[return-value]

    def delete_constraint(self, wedding_id: str, rule_id: str) -> None:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM constraints WHERE wedding_id = ? AND rule_id = ?",
                (wedding_id, rule_id),
            )
            if cur.rowcount == 0:
                raise NotFoundError(f"Constraint '{rule_id}' not found.")
            self._bump_version(wedding_id)
            self._conn.commit()

    # ---- Seating Plans & Assignments ----
    def create_seating_plan(
        self,
        wedding_id: str,
        plan: Dict[str, Any],
        assignments: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO seating_plans (
                    wedding_id, plan_id, plan_version, input_data_version,
                    solver_status, optimization_score, created_at, computation_time,
                    statistics_json, diagnostics_json, publication_status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    wedding_id,
                    plan["plan_id"],
                    int(plan["plan_version"]),
                    int(plan["input_data_version"]),
                    plan["solver_status"],
                    plan.get("optimization_score"),
                    plan.get("created_at", _now_iso()),
                    float(plan.get("computation_time", 0.0)),
                    json.dumps(plan.get("statistics", {})),
                    json.dumps(plan.get("diagnostics", [])),
                    plan.get("publication_status", "proposed"),
                ),
            )
            for a in assignments:
                self._conn.execute(
                    """
                    INSERT INTO seating_assignments (wedding_id, plan_id, guest_id, table_id, is_locked)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        wedding_id,
                        plan["plan_id"],
                        a["guest_id"],
                        a["table_id"],
                        int(bool(a.get("is_locked", False))),
                    ),
                )
            self._conn.commit()
            return self.get_seating_plan(wedding_id, plan["plan_id"])  # type: ignore[return-value]

    def list_seating_plans(self, wedding_id: str) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM seating_plans WHERE wedding_id = ? ORDER BY plan_version DESC",
                (wedding_id,),
            ).fetchall()
            return [self._row_to_plan(r) for r in rows]

    def get_seating_plan(
        self, wedding_id: str, plan_id: str
    ) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM seating_plans WHERE wedding_id = ? AND plan_id = ?",
                (wedding_id, plan_id),
            ).fetchone()
            if not row:
                return None
            plan = self._row_to_plan(row)
            a_rows = self._conn.execute(
                "SELECT guest_id, table_id, is_locked FROM seating_assignments WHERE wedding_id = ? AND plan_id = ?",
                (wedding_id, plan_id),
            ).fetchall()
            plan["assignments"] = [
                {
                    "guest_id": r["guest_id"],
                    "table_id": r["table_id"],
                    "is_locked": bool(r["is_locked"]),
                }
                for r in a_rows
            ]
            return plan

    def publish_seating_plan(
        self, wedding_id: str, plan_id: str, require_matching_version: bool = True
    ) -> Dict[str, Any]:
        with self._lock:
            wedding = self.get_wedding(wedding_id)
            if not wedding:
                raise NotFoundError(f"Wedding '{wedding_id}' not found.")
            plan = self.get_seating_plan(wedding_id, plan_id)
            if not plan:
                raise NotFoundError(f"Seating plan '{plan_id}' not found.")

            if require_matching_version and plan["input_data_version"] != wedding["data_version"]:
                raise StalePlanError(
                    f"Cannot publish stale plan (built on data version {plan['input_data_version']}, "
                    f"current wedding data version is {wedding['data_version']}). Please re-run optimization."
                )

            if plan["solver_status"] not in ("OPTIMAL", "FEASIBLE", "MANUAL"):
                raise ConflictError(
                    f"Cannot publish seating plan with solver status '{plan['solver_status']}'."
                )

            self._conn.execute(
                "UPDATE seating_plans SET publication_status = 'archived' WHERE wedding_id = ? AND publication_status = 'published'",
                (wedding_id,),
            )
            self._conn.execute(
                "UPDATE seating_plans SET publication_status = 'published' WHERE wedding_id = ? AND plan_id = ?",
                (wedding_id, plan_id),
            )
            self._conn.execute(
                "UPDATE weddings SET current_plan_id = ?, updated_at = ? WHERE wedding_id = ?",
                (plan_id, _now_iso(), wedding_id),
            )
            self._conn.commit()
            return self.get_seating_plan(wedding_id, plan_id)  # type: ignore[return-value]

    def update_plan_assignments(
        self, wedding_id: str, plan_id: str, updates: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        with self._lock:
            plan = self.get_seating_plan(wedding_id, plan_id)
            if not plan:
                raise NotFoundError(f"Seating plan '{plan_id}' not found.")
            for u in updates:
                self._conn.execute(
                    """
                    INSERT INTO seating_assignments (wedding_id, plan_id, guest_id, table_id, is_locked)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(wedding_id, plan_id, guest_id) DO UPDATE SET
                        table_id=excluded.table_id,
                        is_locked=excluded.is_locked
                    """,
                    (
                        wedding_id,
                        plan_id,
                        u["guest_id"],
                        u["table_id"],
                        int(bool(u.get("is_locked", True))),
                    ),
                )
            self._conn.commit()
            return self.get_seating_plan(wedding_id, plan_id)  # type: ignore[return-value]

    # ---- Optimization Jobs ----
    def create_job(self, wedding_id: str, job: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO optimization_jobs (
                    wedding_id, job_id, status, solver_status, plan_id,
                    execution_arn, error_message, diagnostics_json, created_at, completed_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    wedding_id,
                    job["job_id"],
                    job["status"],
                    job.get("solver_status"),
                    job.get("plan_id"),
                    job.get("execution_arn"),
                    job.get("error_message"),
                    json.dumps(job.get("diagnostics", [])),
                    job.get("created_at", _now_iso()),
                    job.get("completed_at"),
                ),
            )
            self._conn.commit()
            return self.get_job(wedding_id, job["job_id"])  # type: ignore[return-value]

    def get_job(self, wedding_id: str, job_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM optimization_jobs WHERE wedding_id = ? AND job_id = ?",
                (wedding_id, job_id),
            ).fetchone()
            return self._row_to_job(row) if row else None

    def update_job(
        self, wedding_id: str, job_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        with self._lock:
            fields = []
            values: List[Any] = []
            for k in ("status", "solver_status", "plan_id", "execution_arn", "error_message", "completed_at"):
                if k in updates:
                    fields.append(f"{k} = ?")
                    values.append(updates[k])
            if "diagnostics" in updates:
                fields.append("diagnostics_json = ?")
                values.append(json.dumps(updates["diagnostics"]))
            if fields:
                values.extend([wedding_id, job_id])
                self._conn.execute(
                    f"UPDATE optimization_jobs SET {', '.join(fields)} WHERE wedding_id = ? AND job_id = ?",
                    tuple(values),
                )
                self._conn.commit()
            res = self.get_job(wedding_id, job_id)
            if not res:
                raise NotFoundError(f"Optimization job '{job_id}' not found.")
            return res

    # ---- Activity Logs ----
    def add_activity(
        self, wedding_id: str, activity: Dict[str, Any]
    ) -> Dict[str, Any]:
        with self._lock:
            ts = activity.get("timestamp", _now_iso())
            self._conn.execute(
                """
                INSERT INTO activity_logs (wedding_id, activity_id, activity_type, description, timestamp)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    wedding_id,
                    activity["activity_id"],
                    activity["activity_type"],
                    activity["description"],
                    ts,
                ),
            )
            self._conn.commit()
            return {
                "wedding_id": wedding_id,
                "activity_id": activity["activity_id"],
                "activity_type": activity["activity_type"],
                "description": activity["description"],
                "timestamp": ts,
            }

    def list_activities(
        self, wedding_id: str, limit: int = 50
    ) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM activity_logs WHERE wedding_id = ? ORDER BY timestamp DESC LIMIT ?",
                (wedding_id, limit),
            ).fetchall()
            return [dict(r) for r in rows]
