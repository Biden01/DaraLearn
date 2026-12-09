import logging

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app import models  # noqa: F401  регистрирует таблицы
from app.core.config import settings
from app.core.db import engine
from app.modules.admin.router import router as admin_router
from app.modules.analytics.router import router as analytics_router
from app.modules.content.admin import router as content_admin_router
from app.modules.content.router import router as content_router
from app.modules.decisions.router import router as decisions_router
from app.modules.dev.router import router as dev_router
from app.modules.events.router import router as events_router
from app.modules.leads.router import router as leads_router
from app.modules.library.router import router as library_router
from app.modules.news.router import router as news_router
from app.modules.news.tutorials import router as tutorials_router
from app.modules.plan.router import router as plan_router
from app.modules.school.auth import router as auth_router
from app.modules.school.account_link import router as account_link_router
from app.modules.school.router import router as school_router
from app.modules.state.router import router as state_router
from app.modules.tutor.router import router as tutor_router
from app.modules.verification.results import router as results_router
from app.modules.verification.router import router as verification_router
from app.modules.xp.router import router as xp_router

logging.basicConfig(level=logging.INFO, format="%(levelname)s: [%(name)s] %(message)s")


# В проде Swagger и схему не публикуем.
app = FastAPI(
    title=settings.app_name,
    docs_url=None if settings.is_production else "/api/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")


@api.get("/health", tags=["system"])
def health():
    # Проверяем и базу: без неё API бесполезен, мониторинг должен это видеть.
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        logging.getLogger("health").exception("health: база недоступна")
        return JSONResponse({"status": "error", "db": "down"}, status_code=503)
    return {"status": "ok", "db": "ok"}


for r in (results_router, analytics_router, auth_router, account_link_router, school_router, admin_router, content_admin_router, content_router, events_router, state_router,
          decisions_router, plan_router, tutor_router, verification_router, leads_router, dev_router, xp_router, news_router, tutorials_router,
          library_router):
    api.include_router(r)

app.include_router(api)
