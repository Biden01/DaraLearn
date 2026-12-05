"""API библиотеки DaraUstaz внутри платформы: /api/library/*."""
from fastapi import APIRouter

from app.modules.library import ai_tools, billing, catalog, kmzh, password_reset, present, tests_api

router = APIRouter()
for r in (catalog.router, kmzh.router, tests_api.router, billing.router,
          password_reset.router, present.router, ai_tools.router):
    router.include_router(r)
