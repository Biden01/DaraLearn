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
PLAN_JSON = {"title": "Сложение дробей", "objectives": ["складывать дроби"], "success_criteria": ["верно складывает"],
             "materials": ["доска"], "lesson_flow": [{"stage": "Начало", "duration": 5, "teacher": "приветствие",
                                                    "students": "отвечают", "assessment": "устно"}],
             "differentiation": {"support": "карточки"}, "homework": "№12", "reflection": ["что было трудно?"]}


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
