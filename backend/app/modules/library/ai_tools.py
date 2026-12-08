"""ИИ-инструменты учителя DaraUstaz: ҚМЖ по форме приказа №130, БЖБ/ТЖБ, тест, ДЗ, рабочий лист, рубрика,
тәрбие сағаты, сценарий открытого урока, КТП, адаптация/перевод текста и чат с историей.

Все вызовы — через общий шлюз платформы (tutor/gateway, OpenAI, LLM_API_KEY / LLM_MODEL). Порядок:
списать кредиты → вызвать ИИ → при ошибке вернуть кредиты; каждый вызов пишется в library.ai_usage.
Сгенерированное хранится в library.teaching_materials (JSON) — его можно скачать в Word или превратить
сгенерированный тест в настоящий тест со ссылкой ученикам.
"""
import json
import re
import uuid
from datetime import datetime, timezone
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.modules.library import access
from app.modules.library.deps import teacher
from app.modules.library.models import (AiUsage, ChatConversation, ChatMessage, LibAnswer, LibQuestion, LibTest,
                                        TeachingMaterial)
from app.modules.school.models import User
from app.modules.tutor import gateway

router = APIRouter(prefix="/library/ai", tags=["library"])

# Прежний сервис хранил тип материала по имени enum'а
KINDS = {"lesson_plan": "LESSON_PLAN", "test": "TEST", "homework": "HOMEWORK", "rubric": "RUBRIC",
         "sor": "SOR", "soch": "SOCH", "worksheet": "WORKSHEET", "class_hour": "CLASS_HOUR",
         "open_lesson": "OPEN_LESSON", "ktp": "KTP", "adapt": "ADAPT"}
LANG = {"kk": "на казахском языке", "ru": "на русском языке"}

SYSTEM = ("Ты — методист для учителей школ Казахстана (обновлённое содержание, ГОСО, критериальное оценивание). "
          "Пишешь точно, по делу, без воды: каждое текстовое поле — 1–3 предложения, весь ответ укладывается в 2500 слов. "
          "Каждое задание самодостаточно и полностью в тексте: все числа, выражения, данные и условия выписаны прямо в задании. "
          "НИКОГДА не ссылайся на рисунок, картинку, фото, схему, график, чертёж или таблицу, которых нет в тексте "
          "(нельзя «по рисунку», «суреттегі», «на схеме», «кестеде көрсетілген»); если нужна таблица — запиши её данные словами. "
          "Отвечаешь ТОЛЬКО валидным JSON без markdown и текста вокруг.")

CHAT_SYSTEM = ("Ты — ИИ-помощник учителя DaraUstaz. Помогаешь готовить уроки, задания, объяснения, письма "
               "родителям, разбираешь методику. Учитываешь школьную программу Казахстана. Отвечай на языке "
               "учителя (казахский или русский), кратко и практично; используй markdown для списков и таблиц.")


class AiUnavailable(Exception):
    pass


def ask(db: Session, user: User, feature: str, system: str, messages: list[dict], _ref: list | None = None) -> str:
    """Один вызов ИИ с кредитами и учётом расхода."""
    if not gateway.enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "ai_disabled")
    ref = f"{feature}:{uuid.uuid4().hex}"
    if _ref is not None:
        _ref.append(ref)
    access.spend(db, user, feature, ref)
    try:
        text, tin, tout = gateway.complete(system, messages, tier="fast" if feature in settings.llm_fast_features else "main")
    except gateway.TutorUnavailable:
        db.add(AiUsage(user_id=user.id, feature=feature, model=settings.llm_model or "?", ok=False))
        db.commit()
        access.refund(db, user, ref)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "ai_unavailable")
    db.add(AiUsage(user_id=user.id, feature=feature, model=gateway.last_model()[:60], input_tokens=tin,
                   output_tokens=tout, ok=bool(text)))
    db.commit()
    if not text:
        access.refund(db, user, ref)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "ai_empty")
    return text


def ask_json(db: Session, user: User, feature: str, system: str, messages: list[dict]) -> dict:
    """ask() + разбор JSON; если ответ не читается — кредиты возвращаются."""
    ref: list = []
    text = ask(db, user, feature, system, messages, ref)
    try:
        return parse_json(text)
    except HTTPException:
        access.refund(db, user, ref[0])
        raise


def parse_json(text: str) -> dict:
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    start, end = t.find("{"), t.rfind("}")
    try:
        data = json.loads(t[start:end + 1] if start >= 0 else t)
    except ValueError:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "ai_bad_json")
    if not isinstance(data, dict):
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "ai_bad_json")
    return data


# ---------- генерация

class GenIn(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    grade: str = Field(min_length=1, max_length=50)
    topic: str = Field(min_length=2, max_length=300)
    lang: str = Field("kk", pattern="^(kk|ru)$")
    duration: int = Field(45, ge=10, le=180)          # урок / время на ДЗ, минуты
    count: int = Field(10, ge=3, le=30)               # вопросов в тесте / заданий в ДЗ
    difficulty: str = Field("medium", pattern="^(easy|medium|hard|mixed)$")
    goals: str | None = Field(None, max_length=1000)  # цели обучения из программы, если учитель знает
    work_type: str | None = Field(None, max_length=200)  # для рубрики: что оцениваем
    section: str | None = Field(None, max_length=300)    # раздел (бөлім) — для ҚМЖ, БЖБ
    quarter: int = Field(1, ge=1, le=4)                  # четверть — ТЖБ, КТП
    hours: int = Field(2, ge=1, le=10)                   # часов в неделю — КТП
    text: str | None = Field(None, max_length=8000)      # исходный текст — адаптация
    mode: str = Field("simplify", pattern="^(simplify|sen|translate|harder)$")


def prompt(kind: str, b: GenIn) -> str:
    head = (f"Предмет: {b.subject}\nКласс: {b.grade}\nТема: {b.topic}\n"
            + (f"Раздел (бөлім): {b.section}\n" if b.section else "")
            + (f"Цели обучения по программе: {b.goals}\n" if b.goals else "")
            + f"Пиши {LANG[b.lang]}.\n\n")
    stages = ("«Сабақтың басы», «Сабақтың ортасы», «Сабақтың соңы»" if b.lang == "kk"
              else "«Начало урока», «Середина урока», «Конец урока»")
    if kind == "lesson_plan":
        return head + f"""Составь краткосрочный (поурочный) план — ҚМЖ строго по форме приложения к приказу МОН РК №130
на {b.duration} минут. В форме только: раздел, тема, цели обучения по учебной программе (с кодами вида 5.1.2.1, если знаешь),
цели урока и таблица «Ход урока» из 5 колонок: этап/время, действия педагога, действия ученика, оценивание, ресурсы.
Дескрипторы и критерии оценивания — в колонке «оценивание», дифференциация — в действиях педагога.
Этапы (stage) — только {stages}; середина может состоять из 2–4 строк (каждая — отдельное задание с тем же stage).
Сумма минут = {b.duration}. JSON:
{{"title": str, "section": str, "learning_objectives": [str], "lesson_objectives": [str],
  "flow": [{{"stage": str, "minutes": int, "teacher": str, "students": str, "assessment": str, "resources": str}}],
  "homework": str, "special_needs": str}}
special_needs — кратко, как поддержать учеников с особыми образовательными потребностями."""
    if kind == "test":
        return head + f"""Составь тест из {b.count} вопросов с одним верным ответом из 4 вариантов, сложность {b.difficulty}.
Варианты правдоподобные: неверные — типичные ошибки учеников. JSON:
{{"title": str, "questions": [{{"question": str, "options": [str, str, str, str], "correct": int, "explanation": str}}]}}
correct — индекс верного варианта (0–3); верный вариант стоит на разных позициях."""
    if kind == "homework":
        return head + f"""Составь домашнее задание на {b.duration} минут: {b.count} заданий от простого к сложному, сложность {b.difficulty}. JSON:
{{"title": str, "instructions": str, "tasks": [{{"task": str, "level": "A"|"B"|"C", "points": int, "answer": str}}], "tips": [str]}}"""
    if kind == "rubric":
        return head + f"""Составь рубрику (критериальное оценивание) для работы: {b.work_type or 'работа по теме'}. JSON:
{{"title": str, "total_points": int, "criteria": [{{"name": str, "descriptors": [{{"level": str, "points": int, "description": str}}]}}]}}
3–5 критериев, у каждого 3–4 уровня (от высокого к низкому)."""
    if kind in ("sor", "soch"):
        what = ("суммативное оценивание за раздел (БЖБ / СОР) по теме и разделу"
                if kind == "sor" else f"суммативное оценивание за {b.quarter} четверть (ТЖБ / СОЧ) по разделам четверти")
        return head + f"""Составь {what} по методике НАО им. Алтынсарина: {b.count} заданий, время {b.duration} минут.
Для каждого задания — цель обучения (с кодом, если знаешь), критерий оценивания, уровень мыслительных навыков
(«Знание и понимание» / «Применение» / «Навыки высокого порядка»), дескрипторы с баллами (1 дескриптор = 1–2 балла) и ответ.
JSON:
{{"title": str, "section": str, "time": int, "total_points": int,
  "tasks": [{{"n": int, "objective": str, "criterion": str, "thinking": str, "task": str,
             "descriptors": [{{"text": str, "points": int}}], "answer": str}}]}}
total_points = сумма баллов всех дескрипторов."""
    if kind == "worksheet":
        return head + f"""Составь рабочий лист (жұмыс парағы) для ученика на {b.duration} минут, сложность {b.difficulty}:
{b.count} заданий разных видов (заполни пропуски, соотнеси, верно/неверно, короткий ответ, задача, рисунок/схема словами).
Задания печатаются, поэтому без ссылок и цветных картинок. JSON:
{{"title": str, "instructions": str, "tasks": [{{"n": int, "type": str, "task": str, "lines": int, "answer": str}}],
  "self_check": [str]}}
lines — сколько строк оставить для ответа (0–6); self_check — 2–3 вопроса для самооценки."""
    if kind == "class_hour":
        return head + f"""Составь сценарий классного часа (тәрбие сағаты) на {b.duration} минут на тему «{b.topic}»
(предмет можно не учитывать). Ценности программы «Адал азамат»/«Біртұтас тәрбие», активные формы, обсуждение. JSON:
{{"title": str, "goal": str, "values": [str], "materials": [str],
  "flow": [{{"stage": str, "minutes": int, "content": str}}], "conclusion": str}}"""
    if kind == "open_lesson":
        return head + f"""Составь подробный сценарий открытого урока (ашық сабақ) на {b.duration} минут:
эффектное начало, деление на группы, 3–5 активных заданий с приёмами формативного оценивания, работа с ООП,
рефлексия. Пиши реплики учителя и ожидаемые ответы учеников. JSON:
{{"title": str, "goal": str, "methods": [str], "equipment": [str],
  "flow": [{{"stage": str, "minutes": int, "teacher": str, "students": str, "assessment": str}}],
  "reflection": str, "homework": str}}"""
    if kind == "ktp":
        return head + f"""Составь календарно-тематический план (КТП / КТЖ) на {b.quarter} четверть, {b.hours} ч. в неделю
(≈{b.hours * 9} уроков). Опирайся на типовую учебную программу обновлённого содержания для этого предмета и класса;
тема в запросе — подсказка по разделам. Включи уроки БЖБ и ТЖБ. JSON:
{{"title": str, "rows": [{{"n": int, "section": str, "topic": str, "objectives": str, "hours": int, "note": str}}]}}"""
    if kind == "adapt":
        goal = {"simplify": "упрости текст для ученика этого класса: короткие предложения, простые слова, сохрани смысл",
                "sen": "адаптируй текст для ученика с особыми образовательными потребностями (ООП): очень просто, по шагам, с опорными словами",
                "harder": "усложни текст для сильных учеников: больше деталей, термины, вопрос на рассуждение",
                "translate": "переведи текст на " + ("казахский" if b.lang == "kk" else "русский") + " язык точно, школьной терминологией"}[b.mode]
        return head + f"""Задача: {goal}. Добавь словарик трудных слов и 3–5 вопросов на понимание. Исходный текст:
<<<
{(b.text or "").strip()}
>>>
JSON: {{"title": str, "text": str, "glossary": [{{"word": str, "meaning": str}}], "questions": [str]}}"""
    raise HTTPException(status.HTTP_404_NOT_FOUND)


def _material_out(m: TeachingMaterial, full: bool = True) -> dict:
    kind = next((k for k, v in KINDS.items() if v == m.material_type), m.material_type.lower())
    out = {"id": m.id, "kind": kind, "title": m.title, "subject": m.subject, "grade": m.grade, "topic": m.topic,
           "created_at": m.created_at.isoformat() if m.created_at else None}
    if full:
        from app.modules.library.publish import info
        from sqlalchemy.orm import object_session
        out["content"] = m.content
        db = object_session(m)
        out["publication"] = info(db, m.id) if db is not None and m.id else None
    from app.modules.library.rating import rating_out
    out["rating"] = rating_out(m)
    return out


@router.post("/generate/{kind}", status_code=status.HTTP_201_CREATED)
def generate(kind: str, body: GenIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    if kind not in KINDS:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if kind == "adapt" and not (body.text or "").strip():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "text")
    data = ask_json(db, user, kind, SYSTEM, [{"role": "user", "content": prompt(kind, body)}])
    data["_lang"], data["_teacher"] = body.lang, user.name
    if body.section and not data.get("section"):
        data["section"] = body.section
    if kind == "test":
        data["questions"] = [q for q in data.get("questions", []) if _valid_q(q)]
        if not data["questions"]:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "ai_bad_json")
    m = TeachingMaterial(user_id=user.id, material_type=KINDS[kind], title=str(data.get("title") or body.topic)[:300],
                         subject=body.subject, grade=body.grade, topic=body.topic, content=data,
                         ai_model=gateway.last_model()[:50],
                         difficulty_level=body.difficulty.upper() if kind in ("test", "homework") else None,
                         estimated_time=body.duration, question_count=len(data.get("questions", [])) or None)
    db.add(m)
    db.commit()
    return _material_out(m)


def _valid_q(q) -> bool:
    return (isinstance(q, dict) and isinstance(q.get("question"), str) and isinstance(q.get("options"), list)
            and 2 <= len(q["options"]) <= 8 and isinstance(q.get("correct"), int)
            and 0 <= q["correct"] < len(q["options"]))


@router.get("/materials")
def materials(kind: str | None = None, skip: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=100),
              user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    cond = [TeachingMaterial.user_id == user.id]
    if kind:
        cond.append(TeachingMaterial.material_type == KINDS.get(kind, kind))
    total = db.scalar(select(func.count()).select_from(TeachingMaterial).where(*cond))
    rows = db.scalars(select(TeachingMaterial).where(*cond).order_by(TeachingMaterial.id.desc()).offset(skip).limit(limit))
    return {"total": total, "items": [_material_out(m, full=False) for m in rows]}


def _mine(db: Session, user: User, mid: int) -> TeachingMaterial:
    m = db.get(TeachingMaterial, mid)
    if not m or m.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return m


@router.get("/materials/{mid}")
def material(mid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    return _material_out(_mine(db, user, mid))


@router.put("/materials/{mid}")
def edit_material(mid: int, body: dict, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Учитель правит сгенерированное (тот же JSON)."""
    m = _mine(db, user, mid)
    content = body.get("content")
    if not isinstance(content, dict) or len(json.dumps(content, ensure_ascii=False)) > 200_000:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "content")
    m.content = content
    m.title = str(content.get("title") or m.title)[:300]
    db.commit()
    return _material_out(m)


@router.delete("/materials/{mid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_material(mid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    db.delete(_mine(db, user, mid))
    db.commit()


@router.post("/materials/{mid}/to-test", status_code=status.HTTP_201_CREATED)
def to_test(mid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Сгенерированный тест → настоящий тест библиотеки (ссылка ученикам, результаты)."""
    m = _mine(db, user, mid)
    qs = [q for q in (m.content or {}).get("questions", []) if _valid_q(q)]
    if m.material_type != "TEST" or not qs:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "not_a_test")
    t = LibTest(user_id=user.id, title=m.title[:200], subject=m.subject[:200], duration=m.estimated_time or 30,
                difficulty=(m.difficulty_level or "medium").lower() if (m.difficulty_level or "").lower() in
                ("easy", "medium", "hard") else "medium",
                questions=[LibQuestion(text=q["question"], order=i, answers=[
                    LibAnswer(text=str(o)[:500], is_correct=j == q["correct"], order=j) for j, o in enumerate(q["options"])])
                    for i, q in enumerate(qs)])
    db.add(t)
    db.commit()
    return {"test_id": t.id}


# ---------- Word

L = {  # подписи документов: форма ҚМЖ — по приложению к приказу №130
    "kk": {"plan": "Қысқа мерзімді (сабақ) жоспары", "school": "Білім беру ұйымының атауы", "section": "Бөлім:",
           "teacher": "Педагогтің аты-жөні:", "date": "Күні:", "grade": "Сынып:", "present": "Қатысушылар саны:",
           "absent": "Қатыспағандар саны:", "topic": "Сабақтың тақырыбы:",
           "lo": "Оқу бағдарламасына сәйкес оқыту мақсаттары", "goal": "Сабақтың мақсаты", "flow": "Сабақтың барысы",
           "cols": ("Сабақтың кезеңі / уақыт", "Педагогтің әрекеті", "Оқушының әрекеті", "Бағалау", "Ресурстар"),
           "min": "мин", "hw": "Үй тапсырмасы", "sen": "Ерекше білім беру қажеттіліктері бар білім алушыларға арналған іс-әрекет жоспары",
           "answers": "Жауаптар", "tips": "Кеңестер", "sor": "Бөлім бойынша жиынтық бағалау", "soch": "Тоқсандық жиынтық бағалау",
           "time": "Орындау уақыты", "total": "Барлық балл", "obj": "Оқу мақсаты", "crit": "Бағалау критерийі",
           "think": "Ойлау дағдыларының деңгейі", "task": "Тапсырма", "desc": "Дескриптор", "pts": "Балл",
           "name": "Аты-жөні: ____________________   Сынып: ______   Күні: ________", "self": "Өзіңді тексер",
           "goalw": "Мақсаты", "values": "Құндылықтар", "mats": "Көрнекіліктер / құрал-жабдықтар", "stage": "Кезең",
           "content": "Мазмұны", "concl": "Қорытынды", "methods": "Әдіс-тәсілдер", "refl": "Рефлексия",
           "ktpcols": ("№", "Бөлім", "Сабақтың тақырыбы", "Оқу мақсаттары", "Сағат", "Ескерту"),
           "gloss": "Сөздік", "qs": "Сұрақтар", "teacherA": "Педагог", "studentsA": "Оқушылар"},
    "ru": {"plan": "Краткосрочный (поурочный) план", "school": "Наименование организации образования", "section": "Раздел:",
           "teacher": "ФИО педагога:", "date": "Дата:", "grade": "Класс:", "present": "Количество присутствующих:",
           "absent": "Количество отсутствующих:", "topic": "Тема урока:",
           "lo": "Цели обучения в соответствии с учебной программой", "goal": "Цели урока", "flow": "Ход урока",
           "cols": ("Этап урока / время", "Действия педагога", "Действия ученика", "Оценивание", "Ресурсы"),
           "min": "мин", "hw": "Домашнее задание", "sen": "План действий для обучающихся с особыми образовательными потребностями",
           "answers": "Ответы", "tips": "Советы", "sor": "Суммативное оценивание за раздел", "soch": "Суммативное оценивание за четверть",
           "time": "Время выполнения", "total": "Всего баллов", "obj": "Цель обучения", "crit": "Критерий оценивания",
           "think": "Уровень мыслительных навыков", "task": "Задание", "desc": "Дескриптор", "pts": "Балл",
           "name": "ФИО: ____________________   Класс: ______   Дата: ________", "self": "Проверь себя",
           "goalw": "Цель", "values": "Ценности", "mats": "Оборудование", "stage": "Этап",
           "content": "Содержание", "concl": "Итог", "methods": "Методы и приёмы", "refl": "Рефлексия",
           "ktpcols": ("№", "Раздел", "Тема урока", "Цели обучения", "Часы", "Примечание"),
           "gloss": "Словарь", "qs": "Вопросы", "teacherA": "Педагог", "studentsA": "Ученики"},
}


def _lang(m: TeachingMaterial) -> str:
    c = m.content or {}
    if c.get("_lang") in L:
        return c["_lang"]
    return "ru" if re.search(r"[а-яё]", (m.topic or "") + (m.title or ""), re.I) and not re.search(r"[әғқңөұүһі]", (m.title or "") + (m.topic or ""), re.I) else "kk"


def docx(m: TeachingMaterial) -> BytesIO:
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Cm, Pt

    c = m.content or {}
    t = L[_lang(m)]
    doc = Document()
    for sec in doc.sections:
        sec.left_margin = sec.right_margin = Cm(1.5)
        sec.top_margin = sec.bottom_margin = Cm(1.5)
    doc.styles["Normal"].font.name = "Times New Roman"
    doc.styles["Normal"].font.size = Pt(11)

    def para(text: str, bold: bool = False, center: bool = False, size: int | None = None):
        p = doc.add_paragraph()
        r = p.add_run(str(text))
        r.bold = bold
        if size:
            r.font.size = Pt(size)
        if center:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        return p

    def cell(c_, text, bold=False):
        c_.text = ""
        r = c_.paragraphs[0].add_run(str(text if text is not None else ""))
        r.bold = bold

    def table(header, rows, widths=None):
        tb = doc.add_table(rows=1, cols=len(header))
        tb.style = "Table Grid"
        for c_, h in zip(tb.rows[0].cells, header):
            cell(c_, h, True)
        for row in rows:
            cells = tb.add_row().cells
            for c_, v in zip(cells, row):
                cell(c_, v)
        if widths:
            for row in tb.rows:
                for c_, w in zip(row.cells, widths):
                    c_.width = Cm(w)
        return tb

    def lines(items):
        return "\n".join(f"• {x}" if len(items) > 1 else str(x) for x in items)

    def as_list(x):
        return x if isinstance(x, list) else [x] if x else []

    def bullets(title, items):
        items = as_list(items)
        if items:
            para(title, bold=True)
            for x in items:
                doc.add_paragraph(str(x), style="List Bullet")

    title = c.get("title") or m.title
    kind = m.material_type
    if kind == "LESSON_PLAN" and "flow" in c:  # форма приказа №130
        para(t["school"] + ": ______________________________", size=10)
        para(t["plan"], bold=True, center=True, size=13)
        para(f'{t["topic"]} {m.topic}', bold=True, center=True)
        head = doc.add_table(rows=0, cols=4)
        head.style = "Table Grid"

        def hrow(label, value, merge=True):
            r = head.add_row().cells
            cell(r[0], label, True)
            if merge:
                r[1].merge(r[3])
            cell(r[1], value)

        hrow(t["section"], c.get("section") or "")
        hrow(t["teacher"], c.get("_teacher") or "")
        hrow(t["date"], "")
        r = head.add_row().cells
        cell(r[0], f'{t["grade"]} {m.grade}', True)
        cell(r[1], f'{t["present"]} ____', True)
        r[2].merge(r[3])
        cell(r[2], f'{t["absent"]} ____', True)
        hrow(t["topic"], m.topic)
        hrow(t["lo"], lines(as_list(c.get("learning_objectives"))))
        hrow(t["goal"], lines(as_list(c.get("lesson_objectives"))))
        for row in head.rows:
            row.cells[0].width = Cm(5)
        para("")
        para(t["flow"], bold=True, center=True)
        rows = [(f'{s.get("stage", "")}\n{s.get("minutes", "")} {t["min"]}', s.get("teacher", ""), s.get("students", ""),
                 s.get("assessment", ""), s.get("resources", "")) for s in as_list(c.get("flow")) if isinstance(s, dict)]
        tb = table(t["cols"], rows, widths=(2.8, 5.6, 4.2, 3.4, 2.8))
        if c.get("homework"):
            r = tb.add_row().cells
            r[0].merge(r[4])
            cell(r[0], f'{t["hw"]}: {c["homework"]}')
        if c.get("special_needs"):
            para("")
            para(t["sen"] + ":", bold=True)
            para(c["special_needs"])
    elif kind in ("SOR", "SOCH"):
        para(t["sor"] if kind == "SOR" else t["soch"], bold=True, center=True, size=13)
        para(title, bold=True, center=True)
        para(f'{m.subject} · {m.grade}' + (f' · {t["section"]} {c["section"]}' if c.get("section") else ""), center=True)
        para(f'{t["time"]}: {c.get("time") or m.estimated_time or ""} {t["min"]}   ·   {t["total"]}: {c.get("total_points", "")}')
        para(t["name"])
        for x in as_list(c.get("tasks")):
            para(f'{x.get("n", "")}. {x.get("task", "")}', bold=True)
            doc.add_paragraph("_" * 90)
        doc.add_page_break()
        para(f'{t["desc"]} · {t["pts"]}', bold=True, center=True)
        rows = []
        for x in as_list(c.get("tasks")):
            descs = as_list(x.get("descriptors"))
            rows.append((x.get("objective", ""), x.get("criterion", ""), x.get("thinking", ""), str(x.get("n", "")),
                         "\n".join(f'{d.get("text", "")}' for d in descs if isinstance(d, dict)),
                         "\n".join(str(d.get("points", "")) for d in descs if isinstance(d, dict))))
        table((t["obj"], t["crit"], t["think"], "№", t["desc"], t["pts"]), rows, widths=(3.2, 3.6, 2.6, 0.9, 6, 1.2))
        para(f'{t["total"]}: {c.get("total_points", "")}', bold=True)
        para(t["answers"], bold=True)
        for x in as_list(c.get("tasks")):
            doc.add_paragraph(f'{x.get("n", "")}. {x.get("answer", "")}')
    elif kind == "WORKSHEET":
        para(title, bold=True, center=True, size=14)
        para(t["name"])
        if c.get("instructions"):
            para(c["instructions"])
        for x in as_list(c.get("tasks")):
            para(f'{x.get("n", "")}. {x.get("task", "")}', bold=True)
            for _ in range(int(x.get("lines") or 0) if str(x.get("lines") or "0").isdigit() else 0):
                doc.add_paragraph("_" * 90)
        bullets(t["self"], c.get("self_check"))
        doc.add_page_break()
        para(t["answers"], bold=True)
        for x in as_list(c.get("tasks")):
            doc.add_paragraph(f'{x.get("n", "")}. {x.get("answer", "")}')
    elif kind in ("CLASS_HOUR", "OPEN_LESSON"):
        para(title, bold=True, center=True, size=14)
        para(f'{m.subject} · {m.grade}', center=True)
        if c.get("goal"):
            para(f'{t["goalw"]}: {c["goal"]}')
        bullets(t["values"], c.get("values"))
        bullets(t["methods"], c.get("methods"))
        bullets(t["mats"], c.get("materials") or c.get("equipment"))
        flow = [s for s in as_list(c.get("flow")) if isinstance(s, dict)]
        if kind == "CLASS_HOUR":
            table((t["stage"], t["min"], t["content"]), [(s.get("stage"), s.get("minutes"), s.get("content")) for s in flow],
                  widths=(3.5, 1.3, 13))
        else:
            table((t["stage"], t["min"], t["teacherA"], t["studentsA"], t["cols"][3]),
                  [(s.get("stage"), s.get("minutes"), s.get("teacher"), s.get("students"), s.get("assessment")) for s in flow],
                  widths=(2.6, 1.1, 6.2, 4.6, 3.3))
        for key, label in (("conclusion", t["concl"]), ("reflection", t["refl"]), ("homework", t["hw"])):
            if c.get(key):
                para(f'{label}: {c[key]}')
    elif kind == "KTP":
        para(title, bold=True, center=True, size=14)
        para(f'{m.subject} · {m.grade}', center=True)
        table(t["ktpcols"], [(r.get("n"), r.get("section"), r.get("topic"), r.get("objectives"), r.get("hours"), r.get("note"))
                             for r in as_list(c.get("rows")) if isinstance(r, dict)], widths=(0.9, 3, 4.5, 6.5, 1.2, 2))
    elif kind == "ADAPT":
        para(title, bold=True, center=True, size=14)
        for chunk in str(c.get("text", "")).split("\n"):
            doc.add_paragraph(chunk)
        gl = [g for g in as_list(c.get("glossary")) if isinstance(g, dict)]
        if gl:
            para(t["gloss"], bold=True)
            table(("", ""), [(g.get("word"), g.get("meaning")) for g in gl], widths=(4, 13))
        bullets(t["qs"], c.get("questions"))
    else:
        doc.add_heading(title, level=1)
        doc.add_paragraph(f"{m.subject} · {m.grade} · {m.topic}")
        if kind == "LESSON_PLAN":  # старый формат (до формы №130)
            bullets("Мақсаттар / Цели", c.get("objectives"))
            flow = c.get("lesson_flow") or []
            if flow:
                table(("Кезең / Этап", "Мин", "Мұғалім / Учитель", "Оқушы / Ученики", "Бағалау / Оценивание"),
                      [(s.get("stage"), s.get("duration"), s.get("teacher"), s.get("students"), s.get("assessment")) for s in flow])
            if c.get("homework"):
                para(f'{t["hw"]}: {c["homework"]}')
        elif kind == "TEST":
            for i, q in enumerate(c.get("questions", []), 1):
                doc.add_paragraph(f"{i}. {q.get('question', '')}")
                for j, o in enumerate(q.get("options", [])):
                    doc.add_paragraph(f"{'ABCDEFGH'[j]}) {o}")
            doc.add_page_break()
            para(t["answers"], bold=True)
            for i, q in enumerate(c.get("questions", []), 1):
                k = q.get("correct")
                doc.add_paragraph(f"{i}. {'ABCDEFGH'[k] if isinstance(k, int) and 0 <= k < 8 else '?'} — {q.get('explanation', '')}")
        elif kind == "HOMEWORK":
            if c.get("instructions"):
                doc.add_paragraph(str(c["instructions"]))
            for i, x in enumerate(c.get("tasks", []), 1):
                doc.add_paragraph(f"{i}. [{x.get('level', '')}] {x.get('task', '')} ({x.get('points', '')})")
            bullets(t["tips"], c.get("tips"))
        elif kind == "RUBRIC":
            for cr in c.get("criteria", []):
                para(str(cr.get("name", "")), bold=True)
                table((t["stage"], t["pts"], t["desc"]),
                      [(d.get("level"), d.get("points"), d.get("description")) for d in cr.get("descriptors", [])],
                      widths=(4, 1.5, 12))
    out = BytesIO()
    doc.save(out)
    out.seek(0)
    return out


@router.get("/materials/{mid}/docx")
def material_docx(mid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> StreamingResponse:
    from urllib.parse import quote
    m = _mine(db, user, mid)
    name = re.sub(r"[^\w\- ]+", "", m.title)[:80].strip() or "material"
    return StreamingResponse(docx(m), media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                             headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}.docx"})


# ---------- чат

def _conv_out(c: ChatConversation, messages: bool = False) -> dict:
    out = {"id": c.id, "title": c.title, "messages_count": c.message_count or 0,
           "updated_at": c.updated_at.isoformat() if c.updated_at else None}
    if messages:
        out["messages"] = [{"id": x.id, "role": "assistant" if x.role in ("model", "assistant") else "user",
                            "content": x.content, "at": x.created_at.isoformat() if x.created_at else None}
                           for x in c.messages]
    return out


@router.get("/conversations")
def conversations(user: User = Depends(teacher), db: Session = Depends(get_db)) -> list[dict]:
    return [_conv_out(c) for c in db.scalars(select(ChatConversation).where(ChatConversation.user_id == user.id)
                                             .order_by(ChatConversation.updated_at.desc().nulls_last()).limit(100))]


def _conv(db: Session, user: User, cid: int) -> ChatConversation:
    c = db.get(ChatConversation, cid)
    if not c or c.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return c


@router.get("/conversations/{cid}")
def conversation(cid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    return _conv_out(_conv(db, user, cid), messages=True)


@router.delete("/conversations/{cid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(cid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    db.delete(_conv(db, user, cid))
    db.commit()


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=8000)
    conversation_id: int | None = None


HISTORY = 20  # последних сообщений в контексте


@router.post("/chat")
def chat(body: ChatIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    c = _conv(db, user, body.conversation_id) if body.conversation_id else None
    history = [{"role": "assistant" if m.role in ("model", "assistant") else "user", "content": m.content}
               for m in (c.messages[-HISTORY:] if c else [])]
    reply = ask(db, user, "chat", CHAT_SYSTEM, [*history, {"role": "user", "content": body.message}])
    if c is None:
        c = ChatConversation(user_id=user.id, title=body.message.strip().splitlines()[0][:80], message_count=0)
        db.add(c)
        db.flush()
    db.add_all([ChatMessage(conversation_id=c.id, role="user", content=body.message),
                ChatMessage(conversation_id=c.id, role="model", content=reply)])
    c.message_count = (c.message_count or 0) + 2
    c.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(c)
    return {"conversation": _conv_out(c), "reply": reply}
