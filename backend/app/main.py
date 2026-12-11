from contextlib import asynccontextmanager
import logging
import os
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.db.supabase_client import get_supabase_admin
from app.ml.train import MODEL_PATH, train_and_record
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

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("freshplate")
request_logger = logging.getLogger("freshplate.requests")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure demand model artifact exists at startup; retrain safely or fall back to moving average
    if not MODEL_PATH.exists():
        try:
            supabase = get_supabase_admin()
            app_cfg = get_app_settings(supabase)
            metrics = train_and_record(supabase, kg_per_meal=app_cfg["kg_per_meal"])
            logger.info(
                "Trained missing demand model on startup: %s (rows=%s)",
                metrics.get("model_name"),
                metrics.get("rows_used"),
            )
        except Exception as exc:
            logger.warning(
                "Startup model training skipped (%s). Predictions will use moving-average fallback.",
                exc,
            )
    yield


def create_app() -> FastAPI:
    app_settings = get_settings()

    app = FastAPI(
        title="FreshPlate API",
        description="Smart Food Waste Prediction and Surplus Management System",
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    @app.middleware("http")
    async def log_requests(request: Request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000
        request_logger.info(
            "%s %s %s (%.1fms)",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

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

    @app.get("/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", str(get_settings().port)))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port)
