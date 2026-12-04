from fastapi import APIRouter

from src.api.v1.auth import router as auth_router
from src.api.v1.users import router as users_router
from src.api.v1.subjects import router as subjects_router
from src.api.v1.cards import router as cards_router
from src.api.v1.uploads import router as uploads_router
from src.api.v1.tests import router as tests_router
from src.api.v1.qmj import router as qmj_router
from src.api.v1.ai import router as ai_router
from src.api.v1.admin import router as admin_router
from src.api.v1.billing import router as billing_router
from src.api.v1.present import router as present_router
from src.api.v1.present_sessions import router as present_sessions_router
from src.api.v1.presentation_templates import admin_router as presentation_templates_admin_router
from src.api.v1.presentation_templates import router as presentation_templates_router
from src.api.v1.presentation_editor import router as presentation_editor_router
from src.api.v1.library import router as library_router

# Каталог ЕКІ деңгейге бөлінген:
#
#   1) Тізім эндпоинттері (пәндер, бөлімдер, карточка тізімі, сүзгілер, ҚМЖ
#      тізімі, тесттер тізімі) - ашық. Олар тек атау/сипаттама/алдын ала
#      суретті қайтарады, мазмұнға сілтеме жоқ (CardListItem мен QMJListItem
#      схемаларында file_path те, url де жоқ). Бұл жарнама мен іздеу
#      жүйелері үшін қажет: келуші тіркелместен бұрын не бар екенін көреді.
#
#   2) Мазмұн эндпоинттері (GET /cards/{id}, GET /qmj/{id}) - тек
#      тіркелгендерге. Дәл солар file_path пен url береді, яғни материалды
#      ашу мен жүктеу логинді талап етеді. Қорғаныс эндпоинт деңгейінде
#      қойылған, сондықтан осы файлда роутерге ілінетін тәуелділік жоқ.
#
# Жазылым тексерісі ӘЗІРГЕ ЖОҚ: subscriptions кестесі бос, оны қосу
# бүгін тіркелген 10 927 адамның бәрін материалдан айырар еді.

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(subjects_router)
api_router.include_router(cards_router, prefix="/cards", tags=["cards"])
api_router.include_router(uploads_router, prefix="/uploads", tags=["uploads"])
api_router.include_router(tests_router, prefix="/tests", tags=["tests"])
api_router.include_router(qmj_router, prefix="/qmj", tags=["qmj"])
api_router.include_router(ai_router, prefix="/ai", tags=["ai"])
api_router.include_router(admin_router, prefix="/admin", tags=["admin"])
api_router.include_router(billing_router)
api_router.include_router(present_router, prefix="/present", tags=["present"])
api_router.include_router(present_sessions_router, prefix="/present", tags=["present-sessions"])
api_router.include_router(presentation_templates_admin_router, prefix="/admin/presentation-templates", tags=["admin"])
api_router.include_router(presentation_templates_router, prefix="/present/templates", tags=["present-templates"])
api_router.include_router(presentation_editor_router, prefix="/present", tags=["present-editor"])
api_router.include_router(library_router)
