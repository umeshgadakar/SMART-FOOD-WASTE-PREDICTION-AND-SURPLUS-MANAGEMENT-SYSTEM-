from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Depends

from app.core.cache import cached_call, clear_data_cache, run_concurrently
from app.core.errors import AppError
from app.core.security import CurrentUser, get_current_user, require_manager
from app.db.supabase_client import (
    apply_kitchen_scope,
    fetch_all_rows,
    get_supabase,
    with_kitchen_payload,
)
from app.ml.predict import predict_demand
from app.ml.train import train_and_record
from app.schemas.predict import ModelMetricsResponse, PredictRequest, PredictResponse
from app.services.cost_service import get_app_settings

router = APIRouter(tags=["Prediction & ML"])


@router.post("/predict", response_model=PredictResponse)
def run_prediction(
    payload: PredictRequest,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    kitchen_id = current_user.kitchen_id
    history_start = payload.date - timedelta(days=45)
    history_end = payload.date - timedelta(days=1)

    def _load_predict_context() -> dict[str, Any]:
        ctx = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase, kitchen_id),
                "dishes": lambda: (
                    apply_kitchen_scope(
                        supabase.table("dishes").select("id, name"),
                        kitchen_id,
                    )
                    .execute()
                    .data
                    or []
                ),
                "entries": lambda: fetch_all_rows(
                    supabase,
                    "food_entries",
                    select="entry_date, meal_type, dish_id, quantity_prepared, quantity_consumed, leftover, special_event",
                    order_col="entry_date",
                    desc=False,
                    gte_col="entry_date",
                    gte_val=history_start.isoformat(),
                    lte_col="entry_date",
                    lte_val=history_end.isoformat(),
                    eq_filters={"kitchen_id": kitchen_id},
                ),
            }
        )
        dishes_by_id = {str(r["id"]): r["name"] for r in ctx["dishes"]}
        entries = ctx["entries"]
        for e in entries:
            e["dish"] = dishes_by_id.get(str(e["dish_id"]), "Unknown")
        return {
            "settings": ctx["settings"],
            "dishes_by_id": dishes_by_id,
            "entries": entries,
        }

    data = cached_call(
        supabase,
        f"k:{kitchen_id or 'legacy'}:predict_ctx:{history_start.isoformat()}:{history_end.isoformat()}",
        _load_predict_context,
    )
    settings = data["settings"]
    dishes_by_id = data["dishes_by_id"]
    entries = data["entries"]

    result = predict_demand(
        entries=entries,
        dishes_by_id=dishes_by_id,
        target_date=payload.date,
        meal_type=payload.meal_type,
        special_event=payload.special_event,
        kg_per_meal=settings["kg_per_meal"],
        kitchen_id=kitchen_id or None,
    )

    supabase.table("prediction_logs").insert(
        with_kitchen_payload(
            {
                "target_date": payload.date.isoformat(),
                "meal_type": payload.meal_type,
                "predicted_meals": result["predicted_meals"],
                "recommended_kg": result["recommended_quantity_kg"],
                "model_version": result["model_version"],
                "created_by": current_user.id,
            },
            kitchen_id,
        )
    ).execute()

    return result


@router.get("/model/metrics", response_model=ModelMetricsResponse)
def get_model_metrics(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    res = (
        apply_kitchen_scope(
            supabase.table("model_runs").select(
                "id, trained_at, model_name, mae, rmse, baseline_mae, baseline_rmse, rows_used, is_active"
            ),
            current_user.kitchen_id,
        )
        .order("trained_at", desc=True)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    if not rows:
        raise AppError(
            status_code=404,
            detail="No trained model metrics found yet. Run seed or POST /model/retrain.",
            code="not_found",
        )
    r = rows[0]
    return {
        "id": str(r["id"]),
        "trained_at": r["trained_at"],
        "model_name": r["model_name"],
        "mae": float(r["mae"]),
        "rmse": float(r["rmse"]),
        "baseline_mae": float(r["baseline_mae"]),
        "baseline_rmse": float(r["baseline_rmse"]),
        "rows_used": int(r["rows_used"]),
        "is_active": bool(r["is_active"]),
    }


@router.post("/model/retrain", response_model=ModelMetricsResponse)
def retrain_model(
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    settings = get_app_settings(supabase, manager.kitchen_id)
    row = train_and_record(
        supabase,
        kitchen_id=manager.kitchen_id,
        kg_per_meal=settings["kg_per_meal"],
    )
    clear_data_cache(supabase, manager.kitchen_id or None)
    return {
        "id": str(row.get("id")) if row.get("id") else None,
        "trained_at": row["trained_at"],
        "model_name": row["model_name"],
        "mae": float(row["mae"]),
        "rmse": float(row["rmse"]),
        "baseline_mae": float(row["baseline_mae"]),
        "baseline_rmse": float(row["baseline_rmse"]),
        "rows_used": int(row["rows_used"]),
        "is_active": bool(row["is_active"]),
    }
