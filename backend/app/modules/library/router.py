"""API библиотеки DaraUstaz внутри платформы: /api/library/*."""
from fastapi import APIRouter

from app.modules.library import billing, catalog, kmzh, tests_api

router = APIRouter()
for r in (catalog.router, kmzh.router, tests_api.router, billing.router):
    router.include_router(r)
