"""Dashboard, reports, CSV export, and activity log routes."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, Response

from ..repositories import BaseRepository, get_repository
from ..schemas.auth import UserProfile
from ..schemas.seating import ActivityLogItem, DashboardResponse
from ..services.auth_service import get_current_user, verify_wedding_ownership
from ..services.dashboard_service import (
    build_seating_reports,
    compute_dashboard,
    export_reports_csv,
)

router = APIRouter(prefix="/api/v1/weddings/{wedding_id}", tags=["Dashboard & Reports"])


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> DashboardResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    return compute_dashboard(repo, wedding_id)


@router.get("/reports")
def get_reports(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> dict:
    verify_wedding_ownership(wedding_id, user, repo)
    return build_seating_reports(repo, wedding_id)


@router.get("/reports/csv")
def download_reports_csv(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> Response:
    verify_wedding_ownership(wedding_id, user, repo)
    csv_text = export_reports_csv(repo, wedding_id)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="shaadisync-{wedding_id}-seating.csv"'
        },
    )


@router.get("/activity", response_model=List[ActivityLogItem])
def list_activity(
    wedding_id: str,
    limit: int = 30,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[ActivityLogItem]:
    verify_wedding_ownership(wedding_id, user, repo)
    return [ActivityLogItem(**a) for a in repo.list_activities(wedding_id, limit=limit)]
