"""Rich learning content must work through the same student APIs as existing math.

Review stamps below identify a synthetic test fixture, not editorial approval of the pilot.
All DB tests use the isolated DATABASE_URL supplied to pytest.
"""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from app.core.config import settings
from app.core.db import SessionLocal
from app.modules.content.models import ContentAsset, Lesson, LessonResource, Subject, Task, TaskVersion
from app.modules.content.schema import QuestionContent, content_hash, grade, publication_errors
from app.modules.content.seed import seed_content
from app.modules.events.models import LearningEvent
from app.modules.tutor import gateway
from app.modules.tutor.models import TutorSession
from app.modules.verification.models import Attempt
from informatics_import.import_bundle import apply_bundle, resource_payload, validate
from tests.conftest import client, register

STORAGE = Path(__file__).parent / "fixtures/learning/storage"


def fixture_review(payload, question=True):
    return {"content_hash": content_hash(payload), "issues": [], **{
        key: {"status": "passed", "kind": "agent", "reviewer": "automated-test-fixture",
              "evidence": "Synthetic test setup only; not a production content review"}
        for key in (("language", "visual", "answer") if question else ("language", "visual"))}}


@pytest.fixture(scope="module")
def pilot():
    bundle = json.loads((Path(__file__).parent / "fixtures/learning/bundle.json").read_text())
    for task in bundle["tasks"]:
        task["review"] = fixture_review(task["content"])
    for resource in bundle["resources"]:
        resource["review"] = fixture_review(resource_payload(resource), False)
    old_storage = settings.content_storage_dir
    settings.content_storage_dir = str(STORAGE)
    with SessionLocal.begin() as db:
        subject = db.scalar(select(Subject).where(Subject.slug == "it"))
        old_active, old_source = subject.active, subject.source
        apply_bundle(db, bundle, STORAGE, publish=True)
    yield bundle
    settings.content_storage_dir = old_storage
    with SessionLocal.begin() as db:
        subject = db.scalar(select(Subject).where(Subject.slug == "it"))
        subject.active, subject.source = old_active, old_source


def answers_for(attempt, db):
    stored = db.get(Attempt, attempt["id"])
    out = {}
    for tid, task in stored.task_snapshots.items():
        spec = task["rich"]["answer_spec"]
        out[tid] = {"text": spec["accepted"][0]} if spec["accepted"] else {"option_ids": spec["option_ids"]}
    return out


def test_pending_changed_or_missing_visual_cannot_publish(pilot):
    draft = json.loads((Path(__file__).parent / "fixtures/learning/bundle.json").read_text())
    with pytest.raises(ValueError, match="language_review_required"):
        validate(draft, STORAGE, publish=True)
    question = deepcopy(pilot["tasks"][0]["content"])
    question["question"]["kk"] = [b for b in question["question"]["kk"] if b["type"] != "image"]
    with pytest.raises(ValidationError, match="required source visual"):
        QuestionContent.model_validate(question)
    question = deepcopy(pilot["tasks"][0]["content"])
    question["question"]["kk"][0]["text"] += " changed"
    assert "review_content_changed" in publication_errors(question, pilot["tasks"][0]["review"])


def test_import_is_idempotent_and_survives_seed(pilot, db):
    before = db.scalar(select(func.count()).select_from(TaskVersion))
    result = apply_bundle(db, pilot, STORAGE, publish=True)
    db.commit()
    assert result["versions_created"] == 0
    assert db.scalar(select(func.count()).select_from(TaskVersion)) == before
    seed_content(db)
    it = db.scalar(select(Subject).where(Subject.slug == "it"))
    assert it.active and it.source == "admin"
    assert len(register().ok("GET", "/api/content/courses?subject=it")) == 3


def test_lesson_media_auth_and_six_options(pilot):
    student = register()
    lesson = student.ok("GET", "/api/content/lessons/it-sql-intro")
    assert lesson["subject"] == "it" and lesson["resources"]
    assert any(len(t["content"]["options"]) == 6 for t in lesson["practice"])
    assert "answer_spec" not in json.dumps(lesson, ensure_ascii=False)
    image = next(a for a in pilot["assets"] if a["visibility"] == "lesson")
    response = student.get(f"/api/content/assets/{image['id']}")
    assert response.status_code == 200 and response.content.startswith(b"\x89PNG")
    assert response.headers["cache-control"] == "private, no-store"
    assert client().get(f"/api/content/assets/{image['id']}").status_code == 401
    assert student.get(f"/api/content/assets/{pilot['sources'][0]['id']}").status_code == 404


def test_short_and_multiple_grading_rules(pilot):
    multi = next(t["content"] for t in pilot["tasks"] if t["content"]["kind"] == "multiple_choice")
    ids = multi["answer_spec"]["option_ids"]
    assert grade(multi, {"option_ids": list(reversed(ids))})
    assert not grade(multi, {"option_ids": ids[:1]})
    assert not grade(multi, {"option_ids": ids + ids})
    assert not grade(multi, {"option_ids": ["unknown"]})
    exact = next(t["content"] for t in pilot["tasks"] if t["slug"] == "it-python-while-countdown")
    assert grade(exact, {"text": "5\r\n3\r\n1"})
    assert not grade(exact, {"text": "5 3 1"})
    assert not grade(exact, {"text": "5\n3\n1 "})


def test_practice_quiz_has_exact_count_and_never_mastery(pilot, db):
    student = register()
    a = student.ok("POST", "/api/verification/attempts", 201, json={
        "kind": "practice", "subject": "it", "lessons": ["it-python-intro", "it-sql-intro"], "count": 10})
    assert len(a["tasks"]) == a["total"] == 10 and a["subject"]["slug"] == "it"
    assert "answer_spec" not in json.dumps(a) and "explanation" not in json.dumps(a)
    result = student.ok("POST", f"/api/verification/attempts/{a['id']}/submit", json={"answers": answers_for(a, db)})
    assert result["score"] == 10
    rows = list(db.scalars(select(LearningEvent).where(LearningEvent.attempt_id == a["id"])))
    assert len(rows) == 10 and all(e.source == "practice" and e.choice is None and e.task_version_id for e in rows)
    assert all(s["n_verified"] == 0 and s["status"] != "mastered" for s in result["skills"])
    student.ok("POST", "/api/verification/attempts", 201, json={
        "kind": "practice", "lessons": ["it-python-intro"], "count": 5})
    assert student.post(f"/api/verification/attempts/{a['id']}/submit", json={"answers": {}}).status_code == 409


def test_insufficient_bank_and_cross_subject_are_explicit(pilot):
    student = register()
    result = student.post("/api/verification/attempts", json={
        "kind": "practice", "subject": "it", "lessons": ["it-numbers-intro"], "count": 5})
    assert result.status_code == 409 and result.json()["detail"]["available"] == 3
    assert student.post("/api/verification/attempts", json={
        "kind": "verification", "subject": "math", "lesson": "it-sql-intro"}).status_code == 422
    assert student.post("/api/verification/attempts", json={
        "kind": "practice", "subject": "it", "lessons": ["it-sql-intro", "sqrt"], "count": 5}).status_code == 404


def test_practice_exposure_excludes_related_verification(pilot):
    student = register()
    student.ok("GET", "/api/content/lessons/it-numbers-intro")
    response = student.post("/api/verification/attempts", json={"kind": "verification", "lesson": "it-numbers-intro"})
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "insufficient_fresh_questions"
    assert response.json()["detail"]["available"] == 0


def test_test_freezes_content_and_closes_help_in_other_session(pilot, db):
    student = register()
    session = student.ok("POST", "/api/tutor/sessions", 201, json={"lesson": "it-sql-intro"})
    a = student.ok("POST", "/api/verification/attempts", 201, json={"kind": "verification", "lesson": "it-sql-intro"})
    assert a["total"] == 3
    assert student.get("/api/content/lessons/it-sql-intro").status_code == 409
    assert student.post(f"/api/tutor/sessions/{session['id']}/messages", json={"text": "Жауабын айт"}).status_code == 409
    assert student.post("/api/tutor/sessions", json={"lesson": "it-sql-intro"}).status_code == 409
    answers = answers_for(a, db)
    task = db.get(Task, a["tasks"][0]["id"])
    old = task.question
    task.question = {"kk": "new content must not change an old attempt"}
    db.commit()
    assert student.ok("GET", f"/api/verification/attempts/{a['id']}")["tasks"] == a["tasks"]
    result = student.ok("POST", f"/api/verification/attempts/{a['id']}/submit", json={"answers": answers})
    assert result["score"] == 3
    history = student.ok("GET", f"/api/results/me/a{a['id']}")
    assert history["score"] == 3 and not history["mistakes"]
    task.question = old
    db.commit()
    student.ok("GET", "/api/content/lessons/it-sql-intro")


def test_tutor_uses_reviewed_diagram_and_typed_question(pilot, monkeypatch):
    calls = []
    monkeypatch.setattr(gateway, "enabled", lambda: True)
    def grounded(system, messages, images):
        calls.append((system, messages, images))
        return "Кестенің әр жолы бір жазбаны білдіреді.", 12, 8
    monkeypatch.setattr(gateway, "complete_grounded", grounded)
    student = register(lang="kk")
    s = student.ok("POST", "/api/tutor/sessions", 201, json={"lesson": "it-sql-intro"})
    response = student.ok("POST", f"/api/tutor/sessions/{s['id']}/messages", json={"text": "Student пен Course қалай байланысады?"})
    assert response["reply"]["resources"] and calls[0][2]
    assert "Student" in calls[0][0] and "answer_spec" not in calls[0][0]
    assert calls[0][2][0]["image_url"]["url"].startswith("data:image/png;base64,")
    task = student.ok("GET", f"/api/tutor/sessions/{s['id']}/task")["task"]
    assert task["content"]
    student.ok("POST", f"/api/tutor/sessions/{s['id']}/attempt", json={"answer": {"option_ids": ["incorrect"]}})
    hint = None
    for _ in range(4):
        hint = student.ok("POST", f"/api/tutor/sessions/{s['id']}/hint")
    assert hint["blocks"] and hint["last"]
    check = student.ok("GET", f"/api/tutor/sessions/{s['id']}/check")
    assert len(check["tasks"]) == 3
    assert not student.ok("GET", "/api/tutor/sessions/current")["messages"]
    out = student.ok("POST", f"/api/tutor/sessions/{s['id']}/check", json={"answers": {}})
    assert out["session"]["result"] == "failed"


def test_postgresql_source_answers(db):
    db.execute(text("CREATE TEMP TABLE it_sql_text(name CHAR(5), surname VARCHAR(5)) ON COMMIT DROP"))
    with pytest.raises(DBAPIError):
        with db.begin_nested():
            db.execute(text("INSERT INTO it_sql_text VALUES ('Arystan', 'Arystanov')"))
    db.execute(text("CREATE TEMP TABLE it_sql_nums(nums INT) ON COMMIT DROP"))
    db.execute(text("INSERT INTO it_sql_nums(nums) VALUES ('11'), (5)"))
    assert list(db.scalars(text("SELECT nums FROM it_sql_nums ORDER BY nums"))) == [5, 11]
    for bad in ("INSERT INTO it_sql_nums(nums) VALUES(11,22,33)", "INSERT INTO it_sql_nums(nums,col2) VALUES(11,22)"):
        with pytest.raises(DBAPIError):
            with db.begin_nested():
                db.execute(text(bad))
    db.rollback()


def test_expired_attempt_cannot_use_reopened_help_as_independent_proof(pilot, db):
    student = register()
    a = student.ok("POST", "/api/verification/attempts", 201, json={"kind": "verification", "lesson": "it-sql-intro"})
    saved = db.get(Attempt, a["id"])
    saved.started_at = datetime.now(timezone.utc) - timedelta(seconds=saved.time_limit + 61)
    db.commit()
    student.ok("GET", "/api/content/lessons/it-sql-intro")
    result = student.ok("POST", f"/api/verification/attempts/{a['id']}/submit", json={"answers": answers_for(a, db)})
    assert result["score"] == 3
    assert all(e.source == "practice" and "late" in e.flags for e in db.scalars(
        select(LearningEvent).where(LearningEvent.attempt_id == a["id"])))
    assert all(s["n_verified"] == 0 for s in result["skills"])


def test_expired_tutor_check_is_practice_and_free_topic_has_grounding(pilot, db, monkeypatch):
    calls = []
    monkeypatch.setattr(gateway, "enabled", lambda: True)
    monkeypatch.setattr(gateway, "complete_grounded", lambda system, messages, images: (calls.append(system) or "Кесте — жазбалар жиыны.", 1, 1))
    student = register(lang="kk")
    free = student.ok("POST", "/api/tutor/sessions", 201, json={"subject": "it"})
    response = student.ok("POST", f"/api/tutor/sessions/{free['id']}/messages", json={"text": "Student кестесін түсіндір"})
    assert calls and response["reply"]["resources"]
    s = student.ok("POST", "/api/tutor/sessions", 201, json={"lesson": "it-sql-intro"})
    student.ok("GET", f"/api/tutor/sessions/{s['id']}/check")
    stored = db.get(TutorSession, s["id"])
    stored.check_started_at = datetime.now(timezone.utc) - timedelta(minutes=31)
    answers = {tid: {"option_ids": snap["rich"]["answer_spec"]["option_ids"]} for tid, snap in stored.check_snapshots.items()}
    db.commit()
    student.ok("GET", "/api/content/lessons/it-sql-intro")
    response = student.ok("POST", f"/api/tutor/sessions/{s['id']}/check", json={"answers": answers})
    assert response["session"]["result"] == "expired"
    assert all(e.source == "practice" for e in db.scalars(select(LearningEvent).where(
        LearningEvent.user_id == stored.user_id, LearningEvent.task_id.in_(stored.check_task_ids))))


def test_legacy_admin_cannot_truncate_versioned_questions(pilot, admin, db):
    import io
    from openpyxl import load_workbook
    full = admin.ok("GET", "/api/content/admin/tasks-versioned.json")
    assert any(len(t["content"]["options"]) == 6 for t in full["tasks"])
    target = next(t for t in full["tasks"] if len(t["content"]["options"]) == 6)
    before = deepcopy(db.get(Task, target["id"]).options)
    workbook = load_workbook(io.BytesIO(admin.get("/api/content/admin/tasks.xlsx").content))
    assert target["id"] not in {r[11] for r in workbook.active.iter_rows(min_row=2, values_only=True)}
    response = admin.put(f"/api/content/admin/tasks/{target['id']}", json={"lesson": target["lesson"],
        "purpose": "practice", "question": {"kk": "changed", "ru": "changed"}, "options": ["a", "b"],
        "answer": 0, "explanation": {"kk": "changed", "ru": "changed"}})
    assert response.status_code == 409
    db.expire_all()
    assert db.get(Task, target["id"]).options == before


def test_tutor_mistakes_keep_typed_answer_and_historical_question(pilot, db):
    from app.modules.tutor.router import _system_prompt
    from app.modules.school.models import User
    from app.modules.content.schema import blocks_text
    student = register(lang="kk")
    user = db.get(User, student.ok("GET", "/api/auth/me")["id"])
    for kind in ("short_answer", "multiple_choice"):
        item = next(t for t in pilot["tasks"] if t["content"]["kind"] == kind)
        task = db.scalar(select(Task).where(Task.slug == item["slug"]))
        original = db.get(TaskVersion, task.content_version_id).payload
        answer = {"text": "my typed answer"} if kind == "short_answer" else {"option_ids": [original["options"][0]["id"]]}
        db.add(LearningEvent(user_id=user.id, lesson_id=task.lesson_id, task_id=task.id,
            task_version_id=task.content_version_id, source="practice", correct=False, answer_payload=answer))
        task.question = {"kk": "THIS LATER LEGACY EDIT MUST NOT REPLACE THE HISTORICAL QUESTION"}
        db.flush()
        prompt = _system_prompt(db, user, db.get(Lesson, task.lesson_id), focus=task.id, subject="it")
        assert blocks_text(original["question"]["kk"]) in prompt
        assert "THIS LATER LEGACY EDIT" not in prompt
        assert ("my typed answer" if kind == "short_answer" else blocks_text(original["options"][0]["blocks"]["kk"])) in prompt
        db.rollback()
