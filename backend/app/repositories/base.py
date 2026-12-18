"""Abstract repository interface and domain exceptions for ShaadiSync."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class RepositoryError(Exception):
    """Base repository error."""


class NotFoundError(RepositoryError):
    """Requested entity does not exist."""


class ConflictError(RepositoryError):
    """Entity conflict or duplicate identifier."""


class StalePlanError(ConflictError):
    """Raised when attempting to publish a plan whose input_data_version is stale."""


class BaseRepository(ABC):
    # ---- Users (local demo mode) ----
    @abstractmethod
    def create_user(self, user: Dict[str, Any]) -> Dict[str, Any]: ...

    @abstractmethod
    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]: ...

    @abstractmethod
    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]: ...

    # ---- Weddings ----
    @abstractmethod
    def create_wedding(self, wedding: Dict[str, Any]) -> Dict[str, Any]: ...

    @abstractmethod
    def list_weddings_by_owner(self, owner_id: str) -> List[Dict[str, Any]]: ...

    @abstractmethod
    def get_wedding(self, wedding_id: str) -> Optional[Dict[str, Any]]: ...

    @abstractmethod
    def update_wedding(
        self, wedding_id: str, updates: Dict[str, Any], bump_version: bool = False
    ) -> Dict[str, Any]: ...

    # ---- Guests ----
    @abstractmethod
    def list_guests(self, wedding_id: str) -> List[Dict[str, Any]]: ...

    @abstractmethod
    def get_guest(self, wedding_id: str, guest_id: str) -> Optional[Dict[str, Any]]: ...

    @abstractmethod
    def create_guest(self, wedding_id: str, guest: Dict[str, Any]) -> Dict[str, Any]: ...

    @abstractmethod
    def bulk_upsert_guests(
        self, wedding_id: str, guests: List[Dict[str, Any]], replace_existing: bool = False
    ) -> List[Dict[str, Any]]: ...

    @abstractmethod
    def update_guest(
        self, wedding_id: str, guest_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]: ...

    @abstractmethod
    def bulk_update_guests(
        self, wedding_id: str, guest_ids: List[str], updates: Dict[str, Any]
    ) -> int: ...

    @abstractmethod
    def delete_guest(self, wedding_id: str, guest_id: str) -> None: ...

    # ---- Venue Tables ----
    @abstractmethod
    def list_tables(self, wedding_id: str) -> List[Dict[str, Any]]: ...

    @abstractmethod
    def get_table(self, wedding_id: str, table_id: str) -> Optional[Dict[str, Any]]: ...

    @abstractmethod
    def create_table(self, wedding_id: str, table: Dict[str, Any]) -> Dict[str, Any]: ...

    @abstractmethod
    def update_table(
        self, wedding_id: str, table_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]: ...

    @abstractmethod
    def delete_table(self, wedding_id: str, table_id: str) -> None: ...

    @abstractmethod
    def replace_venue_tables(
        self, wedding_id: str, tables: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]: ...

    # ---- Constraints ----
    @abstractmethod
    def list_constraints(self, wedding_id: str) -> List[Dict[str, Any]]: ...

    @abstractmethod
    def get_constraint(
        self, wedding_id: str, rule_id: str
    ) -> Optional[Dict[str, Any]]: ...

    @abstractmethod
    def create_constraint(
        self, wedding_id: str, constraint: Dict[str, Any]
    ) -> Dict[str, Any]: ...

    @abstractmethod
    def update_constraint(
        self, wedding_id: str, rule_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]: ...

    @abstractmethod
    def delete_constraint(self, wedding_id: str, rule_id: str) -> None: ...

    # ---- Seating Plans & Assignments ----
    @abstractmethod
    def create_seating_plan(
        self,
        wedding_id: str,
        plan: Dict[str, Any],
        assignments: List[Dict[str, Any]],
    ) -> Dict[str, Any]: ...

    @abstractmethod
    def list_seating_plans(self, wedding_id: str) -> List[Dict[str, Any]]: ...

    @abstractmethod
    def get_seating_plan(
        self, wedding_id: str, plan_id: str
    ) -> Optional[Dict[str, Any]]: ...

    @abstractmethod
    def publish_seating_plan(
        self, wedding_id: str, plan_id: str, require_matching_version: bool = True
    ) -> Dict[str, Any]: ...

    @abstractmethod
    def update_plan_assignments(
        self, wedding_id: str, plan_id: str, updates: List[Dict[str, Any]]
    ) -> Dict[str, Any]: ...

    # ---- Optimization Jobs ----
    @abstractmethod
    def create_job(self, wedding_id: str, job: Dict[str, Any]) -> Dict[str, Any]: ...

    @abstractmethod
    def get_job(self, wedding_id: str, job_id: str) -> Optional[Dict[str, Any]]: ...

    @abstractmethod
    def update_job(
        self, wedding_id: str, job_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]: ...

    # ---- Activity Logs ----
    @abstractmethod
    def add_activity(
        self, wedding_id: str, activity: Dict[str, Any]
    ) -> Dict[str, Any]: ...

    @abstractmethod
    def list_activities(
        self, wedding_id: str, limit: int = 50
    ) -> List[Dict[str, Any]]: ...
