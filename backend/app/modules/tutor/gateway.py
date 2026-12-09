"""AI Gateway: два OpenAI-совместимых провайдера — основной (llm_*) и быстрый DeepSeek (deepseek_*).

tier="fast" — простые задачи идут в DeepSeek; tier="main" — в основную модель, а если её нет или она не ответила —
в DeepSeek (запасной). Картинки (vision) — только основной. Без ключей работает заглушка (enabled() == False).
"""
import logging
import threading

import openai

from app.core.config import settings

log = logging.getLogger(__name__)

_clients: dict[str, openai.OpenAI] = {}
_last = threading.local()  # какая модель ответила последней в этом потоке — для учёта расхода


def _main_ok() -> bool:
    return bool(settings.llm_api_key)


def _fast_ok() -> bool:
    return bool(settings.deepseek_api_key)


def enabled() -> bool:
    return _main_ok() or _fast_ok()


def _client(kind: str) -> openai.OpenAI:
    if kind not in _clients:
        if kind == "fast":
            _clients[kind] = openai.OpenAI(api_key=settings.deepseek_api_key, base_url=settings.deepseek_base_url,
                                           timeout=90.0, max_retries=2)
        else:
            _clients[kind] = openai.OpenAI(api_key=settings.llm_api_key, base_url=settings.llm_base_url or None,
                                           timeout=60.0, max_retries=2)
    return _clients[kind]


def _get_client() -> openai.OpenAI:  # совместимость: основной клиент
    return _client("main")


def last_model() -> str:
    return getattr(_last, "model", None) or settings.llm_model or settings.deepseek_model


class TutorUnavailable(Exception):
    pass


def _call(kind: str, system: str, messages: list[dict]) -> tuple[str, int, int]:
    model = settings.deepseek_model if kind == "fast" else settings.llm_model
    limit = {"max_tokens": 8000} if kind == "fast" else {"max_completion_tokens": 8000}  # ҚМЖ на казахском длинный
    try:
        resp = _client(kind).chat.completions.create(
            model=model, messages=[{"role": "system", "content": system}, *messages], **limit)
    except openai.RateLimitError as e:
        log.warning("LLM %s rate limit: %s", kind, e)
        raise TutorUnavailable from e
    except openai.APIStatusError as e:
        log.error("LLM %s API error %s: %s", kind, e.status_code, e)
        raise TutorUnavailable from e
    except openai.APIConnectionError as e:
        log.error("LLM %s connection error: %s", kind, e)
        raise TutorUnavailable from e

    usage = resp.usage
    choice = resp.choices[0]
    _last.model = resp.model or model
    log.info("LLM %s %s finish=%s in=%s out=%s", kind, resp.model, choice.finish_reason, usage.prompt_tokens, usage.completion_tokens)
    if choice.finish_reason == "content_filter":
        return "", usage.prompt_tokens, usage.completion_tokens
    return (choice.message.content or "").strip(), usage.prompt_tokens, usage.completion_tokens


def complete(system: str, messages: list[dict], tier: str = "main") -> tuple[str, int, int]:
    """Возвращает (текст, input_tokens, output_tokens). tier: "fast" (DeepSeek) или "main" (с запасным DeepSeek)."""
    order = ["fast", "main"] if tier == "fast" else ["main", "fast"]
    order = [k for k in order if (_fast_ok() if k == "fast" else _main_ok())]
    if not order:
        raise TutorUnavailable("no LLM configured")
    for i, kind in enumerate(order):
        try:
            return _call(kind, system, messages)
        except TutorUnavailable:
            if i == len(order) - 1:
                raise
            log.warning("LLM %s не ответил — пробую %s", kind, order[i + 1])
    raise TutorUnavailable


def complete_grounded(system: str, messages: list[dict], images: list[dict]) -> tuple[str, int, int]:
    """Send images only to the existing vision provider; text fallback keeps reviewed captions."""
    if not images:
        return complete(system, messages)
    if images and _main_ok():
        enriched = [dict(m) for m in messages]
        enriched[-1] = {"role": "user", "content": [
            {"type": "text", "text": str(enriched[-1]["content"])}, *images]}
        try:
            return _call("main", system, enriched)
        except TutorUnavailable:
            log.warning("Tutor images unavailable; using reviewed textual descriptions")
            if _fast_ok():
                return _call("fast", system + "\nИзображения недоступны. Используй только проверенные текстовые описания; "
                    "если их недостаточно, сообщи о недостатке данных, не додумывай рисунок.", messages)
    return complete(system + "\nИспользуй проверенные текстовые описания изображений; "
                    "если их недостаточно, сообщи о недостатке данных, не додумывай рисунок.", messages)


def complete_vision(system: str, prompt: str, image_b64: str, mime: str = "image/jpeg") -> tuple[str, int, int]:
    """Как complete(), но с одной картинкой (vision): фото страницы тетради и т.п."""
    try:
        if not _main_ok():
            raise TutorUnavailable("vision needs the main model")
        resp = _client("main").chat.completions.create(
            model=settings.vision_model or settings.llm_model,
            max_completion_tokens=1000,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{image_b64}"}},
                ]},
            ],
        )
    except openai.RateLimitError as e:
        log.warning("LLM vision rate limit: %s", e)
        raise TutorUnavailable from e
    except openai.APIStatusError as e:
        log.error("LLM vision API error %s: %s", e.status_code, e)
        raise TutorUnavailable from e
    except openai.APIConnectionError as e:
        log.error("LLM vision connection error: %s", e)
        raise TutorUnavailable from e

    usage = resp.usage
    choice = resp.choices[0]
    log.info("LLM vision %s finish=%s in=%s out=%s", resp.model, choice.finish_reason, usage.prompt_tokens, usage.completion_tokens)
    if choice.finish_reason == "content_filter":
        return "", usage.prompt_tokens, usage.completion_tokens
    text = (choice.message.content or "").strip()
    return text, usage.prompt_tokens, usage.completion_tokens
