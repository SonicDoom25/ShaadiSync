"""FastAPI application entrypoint and AWS Lambda Mangum handler for ShaadiSync."""

from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routes import auth, constraints, dashboard, guest_portal, guests, optimization, venue, weddings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

settings = get_settings()

app = FastAPI(
    title="ShaadiSync — Smart Wedding Seating Solver API",
    version="1.0.0",
    description=(
        "Constraint-optimization REST API powered by Google OR-Tools CP-SAT "
        "for Indian wedding seating planning and last-minute RSVP reallocation."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(weddings.router)
app.include_router(guests.router)
app.include_router(venue.router)
app.include_router(constraints.router)
app.include_router(optimization.router)
app.include_router(dashboard.router)
app.include_router(guest_portal.router)


@app.get("/health", tags=["Health"])
def health_check() -> dict:
    return {
        "status": "healthy",
        "service": "shaadisync-api",
        "database_backend": settings.database_backend,
        "auth_mode": settings.auth_mode,
        "bedrock_enabled": settings.bedrock_enabled,
    }


_mangum_adapter = None


def handler(event: dict, context: object) -> dict:
    """AWS Lambda entrypoint for API Gateway HTTP/REST events."""
    global _mangum_adapter
    if _mangum_adapter is None:
        from mangum import Mangum

        _mangum_adapter = Mangum(
            app,
            lifespan="off",
            api_gateway_base_path=settings.api_gateway_base_path or "/",
        )
    return _mangum_adapter(event, context)
