"""Repository factory for ShaadiSync."""

from __future__ import annotations

from functools import lru_cache

from ..config import get_settings
from .base import BaseRepository, ConflictError, NotFoundError, RepositoryError, StalePlanError
from .dynamodb_repo import DynamoDBRepository
from .sqlite_repo import SQLiteRepository


@lru_cache
def get_repository() -> BaseRepository:
    settings = get_settings()
    if settings.database_backend.lower() == "dynamodb":
        return DynamoDBRepository(
            table_name=settings.dynamodb_table_name,
            region_name=settings.aws_region,
        )
    return SQLiteRepository(db_path=settings.sqlite_db_path)


__all__ = [
    "BaseRepository",
    "ConflictError",
    "DynamoDBRepository",
    "NotFoundError",
    "RepositoryError",
    "SQLiteRepository",
    "StalePlanError",
    "get_repository",
]
