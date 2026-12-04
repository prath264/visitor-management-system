import logging
from typing import Annotated

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import errors
from app.core.config import get_settings
from app.core.db import get_db
from app.modules.auth.router import router as auth_router
from app.modules.directory.router import admin_router as directory_admin_router
from app.modules.directory.router import router as directory_router
from app.modules.host.router import router as host_router
from app.modules.locations.router import router as locations_router
from app.modules.reception.router import router as reception_router
from app.modules.visitor.router import router as visitor_router
from app.modules.visits.host_actions_router import router as host_actions_router


def create_app() -> FastAPI:
    settings = get_settings()
    settings.validate_for_environment()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

    app = FastAPI(
        title="Acme VAMS API",
        version="0.1.0",
        docs_url="/api/docs" if settings.app_env in ("dev", "test") else None,
        openapi_url="/api/openapi.json" if settings.app_env in ("dev", "test") else None,
    )
    errors.install(app)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                       allow_methods=["GET", "POST"], allow_headers=["*"])

    @app.get("/api/health", tags=["health"])
    def health():
        return {"status": "ok"}

    @app.get("/api/health/ready", tags=["health"])
    def ready(db: Annotated[Session, Depends(get_db)]):
        db.execute(text("SELECT 1"))
        return {"status": "ready"}

    app.include_router(auth_router)
    app.include_router(reception_router)
    app.include_router(host_actions_router)
    app.include_router(visitor_router)
    app.include_router(host_router)
    app.include_router(locations_router)
    app.include_router(directory_router)
    app.include_router(directory_admin_router)
    return app


app = create_app()
