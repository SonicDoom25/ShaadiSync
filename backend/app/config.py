"""Application configuration loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "local"
    database_backend: str = "sqlite"  # "sqlite" or "dynamodb"
    sqlite_db_path: str = "./shaadisync.db"
    dynamodb_table_name: str = "ShaadiSyncTable"
    aws_region: str = "ap-south-1"

    auth_mode: str = "demo"  # "demo" or "cognito"
    cognito_user_pool_id: str = ""
    cognito_app_client_id: str = ""
    demo_jwt_secret: str = "dev-local-only-secret-change-in-prod"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    solver_time_limit_seconds: float = 30.0
    solver_num_workers: int = 4

    bedrock_enabled: bool = False
    bedrock_model_id: str = "anthropic.claude-3-5-haiku-20241022-v1:0"

    step_function_arn: str = ""
    api_gateway_base_path: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
