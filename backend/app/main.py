
import asyncio
import logging
import os
import time

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.errors import AppError, build_error_payload, register_exception_handlers
from app.db.supabase_client import get_supabase_admin, is_multi_kitchen_ready
from app.ml.train import MODEL_PATH, get_model_path, train_and_record

from app.routers import (
    alerts,
    analytics,
    auth,
    dashboard,
    dishes,
    entries,
    insights,
    inventory,
    predict,
    reports,
    settings,
)

from app.services.cost_service import get_app_settings


# --------------------------------------------------
# LOGGING CONFIGURATION
# --------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

logger = logging.getLogger("freshplate")
request_logger = logging.getLogger("freshplate.requests")


# --------------------------------------------------
# BACKGROUND ML MODEL TRAINING
# --------------------------------------------------

def ensure_model_exists():
    """
    Check database migration state and train missing demand prediction models
    non-fatally from historical entries.
    """
    try:
        supabase = get_supabase_admin()
        if not is_multi_kitchen_ready(supabase):
            logger.warning(
                "Supabase table 'public.kitchens' is missing. Run backend/sql/migration_latest.sql "
                "in the Supabase SQL Editor to enable multi-kitchen features; running in "
                "single-kitchen compatibility mode."
            )
            if MODEL_PATH.exists():
                logger.info("Existing demand model found.")
                return
            app_cfg = get_app_settings(supabase, "")
            metrics = train_and_record(
                supabase,
                kitchen_id="",
                kg_per_meal=app_cfg["kg_per_meal"],
            )
            logger.info(
                "Legacy demand model trained: %s (rows=%s)",
                metrics.get("model_name"),
                metrics.get("rows_used"),
            )
            return

        kitchens = (
            supabase.table("kitchens")
            .select("id, kg_per_meal")
            .execute()
            .data
            or []
        )
        for kitchen in kitchens:
            k_id = str(kitchen["id"])
            if get_model_path(k_id).exists():
                continue
            kg_per_meal = float(kitchen.get("kg_per_meal") or 0.45)
            try:
                metrics = train_and_record(
                    supabase,
                    kitchen_id=k_id,
                    kg_per_meal=kg_per_meal,
                )
                logger.info(
                    "Trained demand model for kitchen %s: %s (rows=%s)",
                    k_id,
                    metrics.get("model_name"),
                    metrics.get("rows_used"),
                )
            except AppError as exc:
                if exc.code == "insufficient_data":
                    logger.info(
                        "Kitchen %s in cold-start (<14 days); using moving average fallback.",
                        k_id,
                    )
                else:
                    raise
    except Exception:
        logger.exception(
            "Background model training check failed. "
            "Predictions will use the moving-average fallback."
        )


# --------------------------------------------------
# APPLICATION LIFESPAN
# --------------------------------------------------

@asynccontextmanager
async def lifespan(_app: FastAPI):

    logger.info("FreshPlate API starting...")

    _app.state.model_training_task = asyncio.create_task(
        asyncio.to_thread(ensure_model_exists)
    )

    yield

    logger.info("FreshPlate API shutting down.")


# --------------------------------------------------
# CREATE FASTAPI APPLICATION
# --------------------------------------------------

def create_app() -> FastAPI:

    app_settings = get_settings()

    app = FastAPI(
        title="FreshPlate API",
        description=(
            "Smart Food Waste Prediction and "
            "Surplus Management System"
        ),
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # --------------------------------------------------
    # EXCEPTION HANDLERS
    # --------------------------------------------------

    register_exception_handlers(app)

    # --------------------------------------------------
    # REQUEST LOGGING & SAFE ERROR ENVELOPE (INSIDE CORS)
    # --------------------------------------------------

    @app.middleware("http")
    async def log_requests(request: Request, call_next):
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception as exc:
            logger.exception("Unhandled backend exception: %s", exc)
            response = JSONResponse(
                status_code=500,
                content=build_error_payload(
                    detail="An unexpected server error occurred.",
                    code="internal_error",
                ),
            )

        elapsed_ms = (time.perf_counter() - start) * 1000
        request_logger.info(
            "%s %s %s (%.1fms)",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
        return response

    # --------------------------------------------------
    # CORS CONFIGURATION (OUTERMOST MIDDLEWARE SO ALL RESPONSES KEEP CORS)
    # --------------------------------------------------

    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.cors_origin_list,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1):(5173|5174|4173)$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # --------------------------------------------------
    # API ROUTERS
    # --------------------------------------------------

    api_prefix = "/api/v1"

    app.include_router(auth.router, prefix=api_prefix)
    app.include_router(dishes.router, prefix=api_prefix)
    app.include_router(entries.router, prefix=api_prefix)
    app.include_router(dashboard.router, prefix=api_prefix)
    app.include_router(alerts.router, prefix=api_prefix)
    app.include_router(predict.router, prefix=api_prefix)
    app.include_router(insights.router, prefix=api_prefix)
    app.include_router(inventory.router, prefix=api_prefix)
    app.include_router(analytics.router, prefix=api_prefix)
    app.include_router(reports.router, prefix=api_prefix)
    app.include_router(settings.router, prefix=api_prefix)

    # --------------------------------------------------
    # HEALTH CHECK
    # --------------------------------------------------

    @app.get("/health", tags=["Health"])
    def health_check() -> dict[str, str]:

        return {
            "status": "ok"
        }

    return app


# --------------------------------------------------
# APPLICATION INSTANCE
# --------------------------------------------------

app = create_app()


# --------------------------------------------------
# RUN APPLICATION
# --------------------------------------------------

if __name__ == "__main__":

    import uvicorn

    port = int(
        os.getenv(
            "PORT",
            str(get_settings().port),
        )
    )

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
    )
