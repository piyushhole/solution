"""FastAPI application factory and error/logging configuration."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import Settings, get_settings
from app.routers import health_router, match_router
from app.services.taxonomy import get_default_taxonomy

logger = logging.getLogger("hiretrack.app")


def _configure_logging(level_name: str) -> None:
    """Configure concise structured application logging."""
    level = getattr(logging, level_name.upper(), logging.INFO)
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    """Construct and configure the HireTrack AI FastAPI application."""
    active_settings = settings or get_settings()
    _configure_logging(active_settings.log_level)

    # Validate taxonomy eagerly on startup so configuration errors fail fast.
    get_default_taxonomy()

    app = FastAPI(
        title=active_settings.app_name,
        version=active_settings.app_version,
        description=(
            "Deterministic early-career skill matching and gap analysis API. "
            "Skill coverage reflects recognized requirement overlap and is not a hiring probability."
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        """Return field-level validation errors without logging or echoing raw input payloads."""
        sanitized_errors = [
            {
                "loc": list(err.get("loc", ())),
                "msg": err.get("msg", "Invalid input"),
                "type": err.get("type", "validation_error"),
            }
            for err in exc.errors()
        ]
        logger.warning(
            "validation_error path=%s error_count=%d",
            request.url.path,
            len(sanitized_errors),
        )
        return JSONResponse(status_code=422, content={"detail": sanitized_errors})

    app.include_router(health_router, prefix=active_settings.api_v1_prefix)
    app.include_router(match_router, prefix=active_settings.api_v1_prefix)

    return app


app = create_app()
