"""Проверка галочки «сделано» на Scrum-доске.

Исполнитель ставит галочку и пишет, что сделал (ссылка, коммит, скриншот). Сервер не верит на слово:
1. Ищет в main коммиты с тегом задачи — «dev-<id>» в сообщении (так коммит привязывается к карточке).
2. Проверяет, что CI этих коммитов зелёный: в main попадает только то, что прошло тесты.
3. Даёт ИИ описание задачи, коммиты (сообщения и кусок диффа) и отчёт исполнителя: сделано ли то, что просили.
Дизайн и контент без коммитов ИИ на слово не принимает — их подтверждает другой участник команды (manual).
Итог: done ✓, failed ✗ с причиной, manual — ждёт подтверждения человеком.
"""
import json
import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

import httpx

from app.core.config import settings
from app.core.db import SessionLocal
from app.modules.dev.models import DevTask
from app.modules.tutor import gateway

log = logging.getLogger(__name__)

API = "https://api.github.com"
PATCH_LIMIT = 6000  # символов диффа на задачу — ИИ хватает, токенов мало
MANUAL_LABELS = {"design", "content"}  # результат не в коде: Figma, тексты, опросы


@dataclass
class Commit:
    sha: str
    message: str
    ci: str  # success | failure | pending | none
    patch: str = ""


@dataclass
class Evidence:
    commits: list[Commit] = field(default_factory=list)
    error: str = ""  # GitHub недоступен


def tag_re(task_id: int) -> re.Pattern:
    return re.compile(rf"(?<![\w-])dev-{task_id}(?!\d)", re.IGNORECASE)


def _gh(client: httpx.Client, path: str, **params) -> dict | list:
    headers = {"Accept": "application/vnd.github+json"}
    if settings.dev_github_token:
        headers["Authorization"] = f"Bearer {settings.dev_github_token}"
    r = client.get(f"{API}{path}", params=params, headers=headers)
    r.raise_for_status()
    return r.json()


def _ci(runs: list[dict]) -> str:
    if not runs:
        return "none"
    if any(r.get("status") != "completed" for r in runs):
        return "pending"
    ok = {"success", "skipped", "neutral"}
    return "success" if all(r.get("conclusion") in ok for r in runs) else "failure"


def find_commits(task_id: int, since: datetime) -> Evidence:
    """Коммиты main с тегом dev-<id>, сделанные после создания карточки, с итогом CI и куском диффа."""
    repo, rx = settings.dev_github_repo, tag_re(task_id)
    ev = Evidence()
    try:
        with httpx.Client(timeout=15) as c:
            found = []
            for page in (1, 2, 3):
                batch = _gh(c, f"/repos/{repo}/commits", sha="main", per_page=100, page=page,
                            since=(since - timedelta(days=1)).isoformat())
                found += [x for x in batch if rx.search(x["commit"]["message"])]
                if len(batch) < 100:
                    break
            budget = PATCH_LIMIT
            for x in found[:5]:
                sha = x["sha"]
                ci = _ci(_gh(c, f"/repos/{repo}/commits/{sha}/check-runs").get("check_runs", []))
                files = _gh(c, f"/repos/{repo}/commits/{sha}").get("files", [])
                patch = "\n".join(f"--- {f['filename']} (+{f.get('additions', 0)} -{f.get('deletions', 0)})\n"
                                  f"{(f.get('patch') or '')[:1500]}" for f in files)[:max(budget, 0)]
                budget -= len(patch)
                ev.commits.append(Commit(sha=sha[:7], message=x["commit"]["message"][:500], ci=ci, patch=patch))
    except httpx.HTTPError as e:
        log.warning("dev verify: GitHub недоступен: %s", e)
        ev.error = "GitHub недоступен"
    return ev


SYSTEM = (
    "Ты строгий тимлид. Проверь, выполнена ли задача Scrum-доски. Тебе дают задачу (что сделать и критерий ГОТОВО), "
    "отчёт исполнителя и коммиты из main с их диффом. Засчитывай только то, что видно в коммитах или в проверяемой "
    "ссылке из отчёта. Слова «сделал» без доказательств — не засчитывай. Частично сделанное — не засчитывай, "
    "но назови, чего не хватает. Ответь только JSON: {\"done\": true|false, \"reason\": \"1–2 предложения по-русски\"}."
)


def ask_ai(task: DevTask, evidence: str, commits: list[Commit]) -> tuple[bool, str]:
    parts = [f"Задача #{task.id}: {task.title}\n{task.description}", f"Отчёт исполнителя:\n{evidence or '—'}"]
    for cm in commits:
        parts.append(f"Коммит {cm.sha} (CI: {cm.ci}):\n{cm.message}\n{cm.patch}")
    text, _, _ = gateway.complete(SYSTEM, [{"role": "user", "content": "\n\n".join(parts)}], tier="fast")
    m = re.search(r"\{.*\}", text, re.S)
    data = json.loads(m.group(0)) if m else {}
    return bool(data.get("done")), str(data.get("reason") or "ИИ не дал ответа").strip()[:500]


def judge(task: DevTask) -> tuple[str, str]:
    """(состояние, причина) для поставленной галочки."""
    manual = task.label in MANUAL_LABELS
    ev = find_commits(task.id, task.created_at or datetime.now(timezone.utc))
    if ev.error and not manual:
        return "manual", f"{ev.error} — не удалось проверить коммиты, нужно подтверждение команды"
    if not ev.commits:
        if manual:
            if not re.search(r"https?://", task.check_evidence):
                return "failed", "Нужна ссылка на результат (Figma, документ, скриншот)"
            return "manual", "Коммитов нет — результат проверит другой участник команды по ссылке"
        return "failed", f"В main нет коммита с тегом dev-{task.id}. Добавьте «[dev-{task.id}]» в сообщение коммита"
    if any(c.ci == "failure" for c in ev.commits):
        bad = ", ".join(c.sha for c in ev.commits if c.ci == "failure")
        return "failed", f"CI не прошёл у коммита {bad}"
    if any(c.ci == "pending" for c in ev.commits):
        return "checking", "CI ещё идёт — проверю ещё раз"
    try:
        ok, reason = ask_ai(task, task.check_evidence, ev.commits)
    except (gateway.TutorUnavailable, ValueError) as e:
        log.warning("dev verify: ИИ недоступен: %s", e)
        return "manual", "Коммиты есть и CI зелёный, но ИИ недоступен — нужно подтверждение команды"
    return ("done" if ok else "failed"), reason


def apply(task: DevTask, state: str, note: str) -> None:
    task.check_state, task.check_note = state, note
    task.checked_at = datetime.now(timezone.utc) if state in ("done", "failed") else None
    if state == "done" and task.column != "done":
        task.column, task.done_at = "done", datetime.now(timezone.utc)


def run(task_id: int, attempt: int = 0) -> None:
    """Фоновая проверка: своя сессия БД, ошибки не роняют запрос."""
    import time
    with SessionLocal() as db:
        task = db.get(DevTask, task_id)
        if not task or task.check_state != "checking":
            return
        try:
            state, note = judge(task)
        except Exception:  # noqa: BLE001 — фон не должен падать молча с галочкой «проверяется» навсегда
            log.exception("dev verify %s", task_id)
            state, note = "manual", "Ошибка проверки — нужно подтверждение команды"
        if state == "checking" and attempt >= 6:
            state, note = "manual", "CI так и не закончился — нужно подтверждение команды"
        apply(task, state, note)
        db.commit()
    if state == "checking":  # ждём CI: до 6 попыток раз в минуту
        time.sleep(60)
        run(task_id, attempt + 1)
