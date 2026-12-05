"""API библиотеки DaraUstaz внутри платформы: /api/library/*."""
from fastapi import APIRouter

from app.modules.library import billing, catalog, kmzh, password_reset, tests_api

router = APIRouter()
for r in (catalog.router, kmzh.router, tests_api.router, billing.router,
          password_reset.router):
    router.include_router(r)
