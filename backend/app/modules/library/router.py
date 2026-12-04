"""API библиотеки DaraUstaz внутри платформы: /api/library/*."""
from fastapi import APIRouter

from app.modules.library import catalog, kmzh, tests_api

router = APIRouter()
for r in (catalog.router, kmzh.router, tests_api.router):
    router.include_router(r)
