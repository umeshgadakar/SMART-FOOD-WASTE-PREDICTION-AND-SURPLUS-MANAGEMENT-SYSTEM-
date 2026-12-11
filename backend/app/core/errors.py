import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("freshplate")


class AppError(Exception):
    def __init__(
        self,
        status_code: int,
        detail: str,
        code: str = "app_error",
        field: str | None = None,
        index: int | None = None,
    ) -> None:
        self.status_code = status_code
        self.detail = detail
        self.code = code
        self.field = field
        self.index = index
        super().__init__(detail)


def build_error_payload(
    detail: str,
    code: str,
    field: str | None = None,
    index: int | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {"detail": detail, "code": code}
    if field is not None:
        payload["field"] = field
    if index is not None:
        payload["index"] = index
    return payload


def _to_camel_field(name: str) -> str:
    parts = name.split("_")
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=build_error_payload(
                detail=exc.detail,
                code=exc.code,
                field=exc.field,
                index=exc.index,
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        errors = exc.errors()
        first = errors[0] if errors else {}
        loc = list(first.get("loc", []))
        msg = first.get("msg", "Invalid request data")
        if msg.startswith("Value error, "):
            msg = msg[len("Value error, "):]

        field: str | None = None
        index: int | None = None

        for part in loc:
            if isinstance(part, int):
                index = part
            elif isinstance(part, str) and part not in {"body", "query", "path", "entries"}:
                field = _to_camel_field(part)

        return JSONResponse(
            status_code=422,
            content=build_error_payload(
                detail=msg,
                code="validation_error",
                field=field,
                index=index,
            ),
        )

    @app.exception_handler(HTTPException)
    async def http_exception_handler(
        _request: Request, exc: HTTPException
    ) -> JSONResponse:
        code_map = {
            400: "bad_request",
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            409: "conflict",
            422: "validation_error",
        }
        detail = exc.detail if isinstance(exc.detail, str) else "Request failed"
        return JSONResponse(
            status_code=exc.status_code,
            content=build_error_payload(
                detail=detail,
                code=code_map.get(exc.status_code, "http_error"),
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        _request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception("Unhandled backend exception: %s", exc)
        return JSONResponse(
            status_code=500,
            content=build_error_payload(
                detail="An unexpected server error occurred.",
                code="internal_error",
            ),
        )
