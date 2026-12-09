"""Все модели — чтобы Alembic и create_all видели полную схему."""
from app.modules.analytics import models as analytics  # noqa: F401
from app.modules.content import models as content  # noqa: F401
from app.modules.decisions import models as decisions  # noqa: F401
from app.modules.dev import models as dev  # noqa: F401
from app.modules.events import models as events  # noqa: F401
from app.modules.leads import models as leads  # noqa: F401
from app.modules.news import models as news  # noqa: F401
from app.modules.plan import models as plan  # noqa: F401
from app.modules.school import models as school  # noqa: F401
from app.modules.tutor import models as tutor  # noqa: F401
from app.modules.verification import models as verification  # noqa: F401
from app.modules.xp import models as xp  # noqa: F401
from app.modules.library import models as library  # noqa: F401


def alembic_include_object(obj, name, type_, reflected, compare_to) -> bool:
    """Автогенерация миграций не трогает схему library (библиотека DaraUstaz): её миграции пишем руками —
    там есть таблицы прежнего сервиса без моделей, автогенерация предложила бы их удалить."""
    table = obj if type_ == "table" else getattr(obj, "table", None)
    return getattr(table, "schema", None) != "library"
