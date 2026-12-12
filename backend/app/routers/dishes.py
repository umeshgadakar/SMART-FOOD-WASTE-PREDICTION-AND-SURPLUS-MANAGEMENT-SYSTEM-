from typing import Any

from fastapi import APIRouter, Depends

from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import get_supabase
from app.schemas.dishes import DishCreate, DishResponse
from app.services.entries_service import create_or_get_dish, list_dishes

router = APIRouter(prefix="/dishes", tags=["Dishes"])


@router.get("", response_model=list[DishResponse])
def get_dishes(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return list_dishes(supabase, current_user.kitchen_id)


@router.post("", response_model=DishResponse, status_code=201)
def add_dish(
    payload: DishCreate,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return create_or_get_dish(
        supabase,
        name=payload.name,
        kitchen_id=current_user.kitchen_id,
        created_by=current_user.id,
        is_custom=True,
    )
