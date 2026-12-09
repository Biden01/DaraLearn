"""Small, review-gated lesson context. Original files and verification answer keys stay private."""
import base64
import re

from sqlalchemy import select

from app.modules.content.assets import asset_path
from app.modules.content.models import ContentAsset, LessonResource
from app.modules.content.schema import asset_ids, blocks_text


def select_resources(db, lesson_id: int | list[int], query: str, lang: str) -> list[LessonResource]:
    lesson_ids = lesson_id if isinstance(lesson_id, list) else [lesson_id]
    resources = list(db.scalars(select(LessonResource).where(LessonResource.lesson_id.in_(lesson_ids),
        LessonResource.published).order_by(LessonResource.order, LessonResource.id)))
    words = set(re.findall(r"\w{3,}", query.casefold()))
    def relevance(r):
        blocks = r.blocks.get(lang) or r.blocks.get("kk") or []
        text = blocks_text(blocks).casefold()
        return sum(word in text for word in words)
    resources.sort(key=relevance, reverse=True)
    selected, remaining = [], 14000
    for resource in resources:
        size = len(blocks_text(resource.blocks.get(lang) or resource.blocks.get("kk") or []))
        if size > remaining:
            continue
        selected.append(resource)
        remaining -= size
        if len(selected) == 4:
            break
    return selected


def context(resources, lang: str) -> str:
    parts, remaining = [], 14000
    for number, r in enumerate(resources, 1):
        text = blocks_text(r.blocks.get(lang) or r.blocks.get("kk") or [])
        # Do not cut a code block halfway: skip a resource too large for this bounded context.
        if len(text) > remaining:
            continue
        remaining -= len(text)
        parts.append(f"[{number}] {r.title.get(lang) or r.title.get('kk')}; {r.provenance.get('locator', '')}\n{text}")
    return "\n\n".join(parts)


def references(resources) -> list[dict]:
    return [{"id": r.id, "citation": number, "hash": r.content_hash, "title": r.title, "lesson_id": r.lesson_id,
             "locator": r.provenance.get("locator", ""), "blocks": r.blocks} for number, r in enumerate(resources, 1)]


def images(db, resources, question: dict | None = None) -> list[dict]:
    result = []
    needed = sorted(asset_ids({"question": question["question"], "options": question["options"]})) if question else []
    needed += [a for r in resources for a in sorted(asset_ids(r.blocks))]
    for aid in dict.fromkeys(needed):
        asset = db.get(ContentAsset, aid)
        if not asset or not asset.published or asset.visibility not in ("lesson", "question"):
            continue
        raw = asset_path(asset).read_bytes()
        if asset.mime not in ("image/png", "image/jpeg", "image/webp") or len(raw) > 3_000_000:
            continue
        result.append({"type": "image_url", "image_url": {
            "url": f"data:{asset.mime};base64,{base64.b64encode(raw).decode()}"}})
        if len(result) == 2:
            break
    return result
