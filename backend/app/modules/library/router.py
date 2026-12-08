"""API библиотеки DaraUstaz внутри платформы: /api/library/*."""
from fastapi import APIRouter

from app.modules.library import (admin, ai_tools, billing, catalog, game, kmzh, password_reset, present, present_editor, feedback, publish, rating,
                                 sor_online, tests_api, crm, seo)

router = APIRouter()
for r in (catalog.router, kmzh.router, tests_api.router, billing.router,
          password_reset.router, present.router, present_editor.router, ai_tools.router, admin.router, game.router, sor_online.router, crm.router, seo.router, feedback.router, publish.router, rating.router):
    router.include_router(r)
