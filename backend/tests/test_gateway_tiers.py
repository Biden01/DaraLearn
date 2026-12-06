"""Шлюз ИИ: простые задачи — в DeepSeek, сложные — в основную модель, DeepSeek — запасной."""
import pytest

from app.core.config import settings
from app.modules.tutor import gateway


@pytest.fixture
def both(monkeypatch):
    monkeypatch.setattr(settings, "llm_api_key", "sk-main")
    monkeypatch.setattr(settings, "llm_model", "main-model")
    monkeypatch.setattr(settings, "deepseek_api_key", "sk-ds")
    calls = []

    def call(kind, system, messages):
        calls.append(kind)
        if kind in getattr(call, "down", ()):
            raise gateway.TutorUnavailable
        return f"ответ {kind}", 1, 1
    monkeypatch.setattr(gateway, "_call", call)
    return call, calls


def test_tiers_and_fallback(both, monkeypatch):
    call, calls = both
    assert gateway.complete("s", [], tier="fast")[0] == "ответ fast"
    assert gateway.complete("s", [])[0] == "ответ main"
    call.down = ("main",)  # у основной кончились деньги — отвечает DeepSeek
    assert gateway.complete("s", [])[0] == "ответ fast" and calls[-2:] == ["main", "fast"]
    call.down = ("main", "fast")
    with pytest.raises(gateway.TutorUnavailable):
        gateway.complete("s", [])


def test_only_deepseek(both, monkeypatch):
    call, calls = both
    monkeypatch.setattr(settings, "llm_api_key", "")
    assert gateway.enabled()
    assert gateway.complete("s", [])[0] == "ответ fast" and calls == ["fast"]
    monkeypatch.setattr(settings, "deepseek_api_key", "")
    assert not gateway.enabled()
