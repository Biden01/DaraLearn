"""Validate offline, then import atomically into an explicitly selected database.

Default is read-only validation. --apply stores drafts; --publish additionally requires
version-bound language, visual and answer reviews. Existing identities/history are retained.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import tempfile

from sqlalchemy import select

from app.modules.content.models import ContentAsset, ContentSource, Course, Lesson, LessonResource, Subject, Task, TaskVersion
from app.modules.content.schema import LocalizedBlocks, QuestionContent, asset_ids, blocks_text, content_hash, publication_errors


def resource_payload(resource: dict) -> dict:
    return {k: resource[k] for k in ("title", "blocks", "provenance", "source_id")}


def validate(bundle: dict, storage: Path, *, publish=False) -> dict:
    errors = []
    if bundle.get("schema_version") != 1 or bundle.get("subject", {}).get("slug") != "it":
        raise ValueError("Only the informatics-v1 bundle is supported")
    sources = {s["id"]: s for s in bundle["sources"]}
    assets = {a["id"]: a for a in bundle["assets"]}
    courses = {c["slug"]: c for c in bundle["courses"]}
    lessons = {l["slug"]: l for l in bundle["lessons"]}
    for name, values in (("sources", sources), ("assets", assets), ("courses", courses), ("lessons", lessons)):
        if len(bundle[name]) != len(values):
            errors.append(f"duplicate_{name}")
    if publish and bundle.get("review_scope") == "complete-original-archive":
        if len(sources) != 66:
            errors.append("incomplete_source_archive")
        for source in sources.values():
            units = source.get("inventory", {}).get("units", {})
            if not units or any(u["status"] not in ("question", "resource", "quarantine", "metadata") for u in units.values()):
                errors.append(f"unreviewed_source:{source['id']}")
        purposes = {}
        exposed = {f for r in bundle['resources'] for f in r['provenance'].get('exposes_families', [])}
        for task in bundle['tasks']:
            family = task['content']['family']
            if purposes.setdefault(family, task['purpose']) != task['purpose']:
                errors.append(f"family_split_between_purposes:{family}")
            if family in exposed and task['purpose'] != 'practice':
                errors.append(f"worked_answer_in_independent_bank:{family}")
    root = storage.resolve()
    for obj in [*sources.values(), *assets.values()]:
        path = (root / obj["storage_key"]).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            errors.append(f"missing_object:{obj['id']}")
        elif hashlib.sha256(path.read_bytes()).hexdigest() != obj["id"]:
            errors.append(f"object_changed:{obj['id']}")
    for a in assets.values():
        if a["source_id"] not in sources or a["visibility"] not in ("private", "lesson", "question"):
            errors.append(f"bad_asset:{a['id']}")
    for c in courses.values():
        if not c["slug"].startswith("it-"):
            errors.append("course_prefix")
    for l in lessons.values():
        if not l["slug"].startswith("it-") or l["course"] not in courses or not set(l["prereqs"]) <= set(lessons):
            errors.append(f"invalid_lesson:{l['slug']}")
    slugs = set()
    for task in bundle["tasks"]:
        payload = QuestionContent.model_validate(task["content"]).model_dump(exclude_none=True)
        if payload != task["content"]:
            errors.append(f"noncanonical_question:{task['slug']}")
        if task["slug"] in slugs or not task["slug"].startswith("it-") or task["lesson"] not in lessons:
            errors.append(f"invalid_task_identity:{task['slug']}")
        slugs.add(task["slug"])
        if task["purpose"] not in ("practice", "diagnostic", "verification"):
            errors.append(f"invalid_purpose:{task['slug']}")
        if not asset_ids(payload) <= assets.keys() or any(p["source_id"] not in sources for p in payload["provenance"]):
            errors.append(f"unresolved_provenance:{task['slug']}")
        if any(assets[i]["visibility"] != "question" for i in asset_ids({"q": payload["question"], "o": payload["options"]}) if i in assets):
            errors.append(f"unsafe_question_asset:{task['slug']}")
        if publish:
            errors.extend(f"{task['slug']}:{e}" for e in publication_errors(payload, task.get("review", {})))
    slugs = set()
    for r in bundle["resources"]:
        LocalizedBlocks.model_validate(r["blocks"])
        if r["slug"] in slugs or r["lesson"] not in lessons or r["source_id"] not in sources:
            errors.append(f"invalid_resource:{r['slug']}")
        slugs.add(r["slug"])
        if not asset_ids(r["blocks"]) <= assets.keys():
            errors.append(f"missing_resource_visual:{r['slug']}")
        if any(assets[i]["visibility"] not in ("lesson", "question") for i in asset_ids(r["blocks"]) if i in assets):
            errors.append(f"unsafe_lesson_asset:{r['slug']}")
        if publish:
            errors.extend(f"{r['slug']}:{e}" for e in publication_errors(resource_payload(r), r.get("review", {}), question=False))
    if errors:
        raise ValueError("\n".join(errors))
    return {"bundle_hash": content_hash(bundle), "sources": len(sources), "assets": len(assets),
            "lessons": len(lessons), "questions": len(bundle["tasks"]), "publish": publish}


def copy_objects(bundle: dict, source: Path, target: Path) -> None:
    """Stage immutable objects before the DB transaction. Failed imports cannot break existing files."""
    root = target.resolve()
    for obj in [*bundle["sources"], *bundle["assets"]]:
        dest = (root / obj["storage_key"]).resolve()
        if not dest.is_relative_to(root):
            raise ValueError("Invalid storage path")
        if dest.exists():
            if hashlib.sha256(dest.read_bytes()).hexdigest() != obj["id"]:
                raise ValueError("An existing immutable object was changed")
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        # A full file becomes visible atomically; interruption cannot leave a partial object.
        staged = None
        try:
            with tempfile.NamedTemporaryFile(dir=dest.parent, prefix=".content-", delete=False) as out, (source / obj["storage_key"]).open("rb") as inp:
                staged = Path(out.name)
                shutil.copyfileobj(inp, out)
                out.flush()
                os.fsync(out.fileno())
            if hashlib.sha256(staged.read_bytes()).hexdigest() != obj["id"]:
                raise ValueError("Source object changed while copying")
            os.chmod(staged, 0o644)
            os.link(staged, dest)  # exclusive, does not replace an existing object
        except FileExistsError:
            if hashlib.sha256(dest.read_bytes()).hexdigest() != obj["id"]:
                raise ValueError("Conflicting object")
        finally:
            if staged:
                staged.unlink(missing_ok=True)


def apply_bundle(db, bundle: dict, storage: Path, *, publish=False) -> dict:
    report = validate(bundle, storage, publish=publish)
    # Caller owns the transaction. Do not commit individual tasks or resources.
    subj = db.scalar(select(Subject).where(Subject.slug == "it").with_for_update())
    if not subj:
        subj = Subject(**bundle["subject"], active=False, source="admin")
        db.add(subj)
        db.flush()
    subj.source = "admin"  # restart must not reset published activity
    for item in bundle["sources"]:
        existing = db.get(ContentSource, item["id"])
        if not existing:
            db.add(ContentSource(**item))
        elif existing.storage_key != item["storage_key"]:
            raise ValueError("Source storage conflict")
    db.flush()
    for item in bundle["assets"]:
        obj = db.get(ContentAsset, item["id"])
        if not obj:
            db.add(ContentAsset(**item, published=publish))
        elif obj.visibility != item["visibility"] or obj.storage_key != item["storage_key"]:
            raise ValueError("Asset visibility/storage conflict")
        elif publish:
            obj.published = True
    courses, lessons = {}, {}
    for item in bundle["courses"]:
        obj = db.scalar(select(Course).where(Course.slug == item["slug"]))
        if not obj:
            obj = Course(**item, subject_id=subj.id, source="admin")
            db.add(obj)
        elif obj.subject_id != subj.id or any(getattr(obj, k) != v for k, v in item.items()):
            raise ValueError(f"Course conflict: {item['slug']}")
        db.flush()
        courses[item["slug"]] = obj
    for item in bundle["lessons"]:
        fields = {k: v for k, v in item.items() if k != "course"}
        obj = db.scalar(select(Lesson).where(Lesson.slug == item["slug"]))
        if not obj:
            obj = Lesson(**fields, course_id=courses[item["course"]].id, source="admin", theory_ok=False)
            db.add(obj)
        elif obj.course_id != courses[item["course"]].id or any(getattr(obj, k) != v for k, v in fields.items()):
            raise ValueError(f"Lesson conflict: {item['slug']}")
        db.flush()
        lessons[item["slug"]] = obj
    for item in bundle["resources"]:
        fields = {k: v for k, v in item.items() if k != "lesson"}
        digest = content_hash(resource_payload(item))
        obj = db.scalar(select(LessonResource).where(LessonResource.slug == item["slug"]))
        if not obj:
            db.add(LessonResource(**fields, lesson_id=lessons[item["lesson"]].id, content_hash=digest, published=publish))
        elif obj.content_hash != digest:
            raise ValueError(f"Resource is immutable; use a new version slug: {item['slug']}")
        elif publish:
            obj.published, obj.review = True, item["review"]
    versions_created = 0
    for item in bundle["tasks"]:
        payload = item["content"]
        task = db.scalar(select(Task).where(Task.slug == item["slug"]).with_for_update())
        def text_pair(value):
            return {lang: blocks_text(blocks) for lang, blocks in value.items()}
        legacy = {"question": text_pair(payload["question"]), "options": [text_pair(o["blocks"]) for o in payload["options"]],
                  "explanation": text_pair(payload["explanation"]), "answer": -1}
        if payload["kind"] == "single_choice":
            legacy["answer"] = [o["id"] for o in payload["options"]].index(payload["answer_spec"]["option_ids"][0])
        if not task:
            task = Task(slug=item["slug"], lesson_id=lessons[item["lesson"]].id, source="admin", purpose="archived", **legacy)
            db.add(task)
            db.flush()
        elif task.source != "admin" or task.lesson_id != lessons[item["lesson"]].id or not task.content_version_id:
            raise ValueError(f"Task identity conflict: {item['slug']}")
        digest = content_hash(payload)
        version = db.scalar(select(TaskVersion).where(TaskVersion.task_id == task.id, TaskVersion.content_hash == digest))
        if not version:
            version = TaskVersion(task_id=task.id, content_hash=digest, family=payload["family"], payload=payload,
                                  review=item["review"], published=publish)
            db.add(version)
            db.flush()
            versions_created += 1
        elif publish:
            version.published, version.review = True, item["review"]
        if publish or not task.content_version_id:
            task.content_version_id = version.id
            task.purpose = item["purpose"] if publish else "archived"
            for k, v in legacy.items():
                setattr(task, k, v)
    if publish:
        subj.active = True
    db.flush()
    return {**report, "versions_created": versions_created, "active": subj.active}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", type=Path, default=Path("informatics_import/pilot/bundle.json"))
    parser.add_argument("--source-storage", type=Path, default=Path("informatics_import/prepared/storage"))
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    bundle = json.loads(args.bundle.read_text(encoding="utf-8"))
    report = validate(bundle, args.source_storage, publish=args.publish)
    if args.apply:
        import os
        if not os.environ.get("DATABASE_URL"):
            raise SystemExit("Set DATABASE_URL explicitly; there is no implicit target database")
        from app import models  # noqa: F401
        from app.core.config import settings
        from app.core.db import SessionLocal
        copy_objects(bundle, args.source_storage, Path(settings.content_storage_dir))
        with SessionLocal.begin() as db:
            report = apply_bundle(db, bundle, args.source_storage, publish=args.publish)
    print(json.dumps({**report, "applied": args.apply}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
