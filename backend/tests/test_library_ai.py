"""ИИ-инструменты учителя: генерация, кредиты, возврат при сбое, Word, тест из генерации, чат, расход в админке."""
import json

import pytest

from app.core.config import settings
from app.modules.tutor import gateway

TEST_JSON = {"title": "Дроби", "questions": [
    {"question": "1/2+1/2?", "options": ["1", "2", "1/4", "0"], "correct": 0, "explanation": "сумма половин"},
    {"question": "плохой", "options": ["a"], "correct": 3},
    {"question": "2/3 от 9?", "options": ["3", "6", "9", "2"], "correct": 1, "explanation": "9:3·2"},
]}
PLAN_JSON = {"title": "Сложение дробей", "section": "Дроби", "learning_objectives": ["5.1.2.1 складывать дроби"],
             "lesson_objectives": ["все: складывают дроби с одинаковыми знаменателями"],
             "flow": [{"stage": "Начало урока", "minutes": 5, "teacher": "приветствие", "students": "отвечают",
                       "assessment": "устно", "resources": "доска"},
                      {"stage": "Середина урока", "minutes": 35, "teacher": "объяснение", "students": "решают",
                       "assessment": "дескрипторы", "resources": "учебник"},
                      {"stage": "Конец урока", "minutes": 5, "teacher": "рефлексия", "students": "оценивают",
                       "assessment": "светофор", "resources": "стикеры"}],
             "homework": "№12", "special_needs": "карточки с образцом"}
OTHER = {
    "sor": {"title": "БЖБ 1", "time": 20, "total_points": 3, "tasks": [
        {"n": 1, "objective": "5.1.2.1", "criterion": "складывает", "thinking": "Применение", "task": "1/3+1/3",
         "descriptors": [{"text": "находит сумму", "points": 1}, {"text": "сокращает", "points": 2}], "answer": "2/3"}]},
    "worksheet": {"title": "Лист", "instructions": "реши", "tasks": [{"n": 1, "type": "пропуск", "task": "1/2+1/2=__",
                                                                     "lines": 2, "answer": "1"}], "self_check": ["понял?"]},
    "class_hour": {"title": "Адалдық", "goal": "честность", "values": ["адалдық"], "materials": ["видео"],
                   "flow": [{"stage": "Начало", "minutes": 5, "content": "беседа"}], "conclusion": "итог"},
    "open_lesson": {"title": "Открытый урок", "goal": "цель", "methods": ["кластер"], "equipment": ["проектор"],
                    "flow": [{"stage": "Начало", "minutes": 5, "teacher": "привет", "students": "ответ", "assessment": "устно"}],
                    "reflection": "лестница", "homework": "№1"},
    "ktp": {"title": "КТП", "rows": [{"n": 1, "section": "Дроби", "topic": "Понятие дроби", "objectives": "5.1.2.1",
                                      "hours": 1, "note": ""}]},
    "adapt": {"title": "Проще", "text": "Дробь — часть целого.", "glossary": [{"word": "дробь", "meaning": "часть"}],
              "questions": ["Что такое дробь?"]},
}


@pytest.fixture
def ai(monkeypatch):
    calls = []

    def fake(system, messages, **_):
        calls.append(messages)
        last = messages[-1]["content"]
        if "тест из" in last:
            return "```json\n" + json.dumps(TEST_JSON, ensure_ascii=False) + "\n```", 100, 200
        if "ҚМЖ" in last:
            return json.dumps(PLAN_JSON, ensure_ascii=False), 120, 300
        for k, key in (("sor", "СОР"), ("sor", "СОЧ"), ("worksheet", "рабочий лист"), ("class_hour", "классного часа"),
                       ("open_lesson", "открытого урока"), ("ktp", "календарно-тематический"), ("adapt", "Исходный текст")):
            if key in last:
                return json.dumps(OTHER[k], ensure_ascii=False), 50, 100
        return "Ответ помощника", 10, 20
    monkeypatch.setattr(settings, "llm_api_key", "sk-test")
    monkeypatch.setattr(settings, "llm_model", "gpt-test")
    monkeypatch.setattr(gateway, "complete", fake)
    return calls


BODY = {"subject": "Математика", "grade": "5 класс", "topic": "Дроби", "lang": "ru", "count": 3}


def test_generate_test_word_and_real_test(school, ai, admin):
    t = school["teacher"]
    m = t.ok("POST", "/api/library/ai/generate/test", 201, json=BODY)
    assert m["kind"] == "test" and len(m["content"]["questions"]) == 2  # битый вопрос отброшен
    assert "Дроби" in ai[0][-1]["content"] and "на русском" in ai[0][-1]["content"]
    doc = t.get(f"/api/library/ai/materials/{m['id']}/docx")
    assert doc.status_code == 200 and doc.content[:2] == b"PK"
    made = t.ok("POST", f"/api/library/ai/materials/{m['id']}/to-test", 201)
    real = t.ok("GET", f"/api/library/tests/{made['test_id']}")
    assert real["questions"][1]["answers"][1]["correct"] is True and len(real["questions"]) == 2
    assert school["curator"].get(f"/api/library/ai/materials/{m['id']}").status_code == 404

    plan = t.ok("POST", "/api/library/ai/generate/lesson_plan", 201, json={**BODY, "lang": "kk"})
    assert plan["title"] == "Сложение дробей"
    assert t.get(f"/api/library/ai/materials/{plan['id']}/docx").status_code == 200
    assert t.post(f"/api/library/ai/materials/{plan['id']}/to-test").status_code == 400
    assert t.ok("GET", "/api/library/ai/materials", params={"kind": "lesson_plan"})["total"] == 1

    usage = admin.ok("GET", "/api/admin/ai")["library"]
    assert any(u["feature"] == "test" and u["model"] == "gpt-test" and u["input_tokens"] >= 100 for u in usage)



def test_admin_sees_usage_and_generations(school, ai, admin):
    t = school["teacher"]
    tid = t.ok("GET", "/api/auth/me")["id"]
    m = t.ok("POST", "/api/library/ai/generate/test", 201, json=BODY)
    t.ok("POST", "/api/library/ai/generate/lesson_plan", 201, json=BODY)
    assert t.get("/api/library/admin/ai/usage").status_code == 403
    assert t.get(f"/api/library/admin/ai/materials/{m['id']}").status_code == 403

    def row():  # в общей тестовой базе учителей много — ищем своего по всем страницам
        skip = 0
        while True:
            page = admin.ok("GET", "/api/library/admin/ai/usage", params={"days": 0, "limit": 200, "skip": skip})
            hit = [x for x in page["items"] if x["user"]["id"] == tid]
            if hit or skip + 200 >= page["total"]:
                return page, hit[0]
            skip += 200
    page, me = row()
    assert me["calls"] == 2 and me["input_tokens"] == 220 and me["output_tokens"] == 500 and me["materials"] == 2
    assert page["summary"]["calls"] >= 2
    one = admin.ok("GET", f"/api/library/admin/ai/usage/{tid}")
    assert {f["feature"] for f in one["by_feature"]} == {"test", "lesson_plan"}
    mats = admin.ok("GET", "/api/library/admin/ai/materials", params={"user_id": tid})
    assert mats["total"] == 2 and mats["items"][0]["author"]["id"] == tid
    assert admin.ok("GET", "/api/library/admin/ai/materials", params={"user_id": tid, "kind": "test"})["total"] == 1
    full = admin.ok("GET", f"/api/library/admin/ai/materials/{m['id']}")
    assert len(full["content"]["questions"]) == 2 and full["author"]["id"] == tid

def test_credits_charged_and_refunded(school, ai, monkeypatch):
    monkeypatch.setattr(settings, "library_paywall", True)
    t = school["teacher"]
    t.ok("POST", "/api/library/ai/generate/test", 201, json=BODY)
    assert t.ok("GET", "/api/library/billing/me")["credits"]["total"] == 25

    def down(system, messages, **_):
        raise gateway.TutorUnavailable
    monkeypatch.setattr(gateway, "complete", down)
    assert t.post("/api/library/ai/generate/test", json=BODY).status_code == 503
    assert t.ok("GET", "/api/library/billing/me")["credits"]["total"] == 25  # вернули

    monkeypatch.setattr(gateway, "complete", lambda s, m, **_: ("не json", 1, 1))
    assert t.post("/api/library/ai/generate/lesson_plan", json=BODY).status_code == 502
    assert t.ok("GET", "/api/library/billing/me")["credits"]["total"] == 25  # нечитаемый ответ — кредиты вернули
    for _ in range(5):
        monkeypatch.setattr(gateway, "complete", lambda s, m, **_: (json.dumps(TEST_JSON), 1, 1))
        t.post("/api/library/ai/generate/test", json=BODY)
    r = t.post("/api/library/ai/generate/test", json=BODY)
    assert r.status_code == 402 and r.json()["detail"]["code"] == "no_credits"


def test_chat_keeps_history(school, ai):
    t = school["teacher"]
    first = t.ok("POST", "/api/library/ai/chat", json={"message": "Как объяснить дроби?\nподробно"})
    cid = first["conversation"]["id"]
    assert first["reply"] == "Ответ помощника" and first["conversation"]["title"] == "Как объяснить дроби?"
    t.ok("POST", "/api/library/ai/chat", json={"message": "А для 5 класса?", "conversation_id": cid})
    assert [m["role"] for m in ai[-1]] == ["user", "assistant", "user"]
    conv = t.ok("GET", f"/api/library/ai/conversations/{cid}")
    assert len(conv["messages"]) == 4 and conv["messages"][1]["role"] == "assistant"
    assert school["curator"].post("/api/library/ai/chat", json={"message": "x", "conversation_id": cid}).status_code == 404
    t.ok("DELETE", f"/api/library/ai/conversations/{cid}", 204)
    assert t.ok("GET", "/api/library/ai/conversations") == []


def test_ai_disabled_without_key(school, monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "")
    assert school["teacher"].post("/api/library/ai/chat", json={"message": "привет"}).status_code == 503


def test_form_130_and_new_tools_word(school, ai):
    from io import BytesIO

    from docx import Document
    t = school["teacher"]
    plan = t.ok("POST", "/api/library/ai/generate/lesson_plan", 201, json={**BODY, "section": "Дроби"})
    assert plan["content"]["_lang"] == "ru" and "приказ" in ai[-1][-1]["content"]
    doc = Document(BytesIO(t.get(f"/api/library/ai/materials/{plan['id']}/docx").content))
    text = "\n".join(c.text for tb in doc.tables for r in tb.rows for c in r.cells) + "\n".join(p.text for p in doc.paragraphs)
    for label in ("Краткосрочный (поурочный) план", "Раздел:", "ФИО педагога:", "Количество присутствующих:",
                  "Цели обучения в соответствии с учебной программой", "Цели урока", "Этап урока / время",
                  "Действия педагога", "Действия ученика", "Оценивание", "Ресурсы", "5.1.2.1 складывать дроби"):
        assert label in text, label

    for kind, extra in (("sor", {}), ("soch", {"quarter": 2}), ("worksheet", {}), ("class_hour", {}),
                        ("open_lesson", {}), ("ktp", {"hours": 5}), ("adapt", {"text": "Дробь есть часть целого", "mode": "sen"})):
        m = t.ok("POST", f"/api/library/ai/generate/{kind}", 201, json={**BODY, **extra})
        assert m["kind"] == kind, kind
        r = t.get(f"/api/library/ai/materials/{m['id']}/docx")
        assert r.status_code == 200 and r.content[:2] == b"PK", kind
    assert t.post("/api/library/ai/generate/adapt", json=BODY).status_code == 400  # без текста
