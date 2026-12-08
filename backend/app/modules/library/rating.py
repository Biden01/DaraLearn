"""«Қалай шықты?» — оценка учителя под каждой ИИ-генерацией: 1–5 звёзд и, если не идеально, что не понравилось
(готовые причины + свой текст). Хранится в самом материале (для разбора качества по типам в админке «ИИ · расход»)
и одной записью в «Пікірлер» (повторная оценка того же материала обновляет её, а не плодит новые).
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.library.deps import teacher
from app.modules.library.models import Feedback, TeachingMaterial
from app.modules.school.models import User

router = APIRouter(prefix="/library/ai", tags=["library"])

# причины «что не понравилось» (код → как видит админ в «Пікірлер»)
ISSUES = {"errors": "ошибки в содержании", "off_topic": "не по теме", "form": "не по форме / структуре",
          "language": "язык, перевод", "level": "не та сложность", "shallow": "мало, поверхностно",
          "too_long": "слишком длинно", "other": "другое"}
KIND_NAMES = {"lesson_plan": "ҚМЖ", "test": "Тест", "homework": "ДЗ", "rubric": "Рубрика", "sor": "БЖБ", "soch": "ТЖБ",
              "worksheet": "Рабочий лист", "class_hour": "Классный час", "open_lesson": "Открытый урок", "ktp": "КТП",
              "adapt": "Адаптация текста"}


class RateIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    issues: list[str] = Field(default_factory=list, max_length=len(ISSUES))
    text: str | None = Field(None, max_length=2000)


def rating_out(m: TeachingMaterial) -> dict | None:
    if not m.rating:
        return None
    return {"rating": m.rating, "issues": m.rating_issues or [], "text": m.rating_text,
            "at": m.rated_at.isoformat() if m.rated_at else None}


@router.post("/materials/{mid}/rate")
def rate(mid: int, body: RateIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    from app.modules.library.ai_tools import KINDS
    m = db.get(TeachingMaterial, mid)
    if not m or m.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    issues = [i for i in dict.fromkeys(body.issues) if i in ISSUES] if body.rating < 5 else []
    text = (body.text or "").strip() or None
    m.rating, m.rating_issues, m.rating_text = body.rating, issues, text
    m.rated_at = datetime.now(timezone.utc)

    kind = next((k for k, v in KINDS.items() if v == m.material_type), m.material_type.lower())
    lines = [f"[{KIND_NAMES.get(kind, kind)} · {m.title}]"]
    if issues:
        lines.append("Не понравилось: " + ", ".join(ISSUES[i] for i in issues))
    if text:
        lines.append(text)
    fb = db.get(Feedback, m.feedback_id) if m.feedback_id else None
    if not fb:
        fb = Feedback(user_id=user.id, source="popup")
        db.add(fb)
    fb.rating, fb.text, fb.page, fb.feature, fb.status = body.rating, "\n".join(lines), f"#/aimat/{m.id}", f"ai:{kind}", "new"
    db.flush()
    m.feedback_id = fb.id
    db.commit()
    return rating_out(m)
