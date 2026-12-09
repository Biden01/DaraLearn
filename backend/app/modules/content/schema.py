"""Lossless learning blocks and server-side question contracts. No HTML or OCR cleanup here."""
import hashlib
import json
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TextBlock(StrictModel):
    type: Literal["paragraph", "heading", "formula"]
    text: str = Field(min_length=1, max_length=20000)


class CodeBlock(StrictModel):
    type: Literal["code"]
    text: str = Field(min_length=1, max_length=20000)
    language: Literal["python", "sql", "html", "css", "php", "javascript", "text"] = "text"


class ImageBlock(StrictModel):
    type: Literal["image", "slide"]
    asset_id: str = Field(pattern=r"^[a-f0-9]{64}$")
    alt: str = Field(min_length=1, max_length=2000)
    caption: str = Field(default="", max_length=2000)


class TableBlock(StrictModel):
    type: Literal["table"]
    headers: list[str] = Field(min_length=1, max_length=30)
    rows: list[list[str]] = Field(min_length=1, max_length=200)

    @model_validator(mode="after")
    def rectangular(self):
        if any(len(r) != len(self.headers) for r in self.rows):
            raise ValueError("table rows must match headers")
        return self


class ListBlock(StrictModel):
    type: Literal["list"]
    items: list[str] = Field(min_length=1, max_length=100)


Block = Annotated[TextBlock | CodeBlock | ImageBlock | TableBlock | ListBlock, Field(discriminator="type")]


class LocalizedBlocks(StrictModel):
    kk: list[Block] = Field(min_length=1, max_length=100)
    ru: list[Block] | None = Field(default=None, min_length=1, max_length=100)


class Option(StrictModel):
    id: str = Field(pattern=r"^[a-z0-9_-]{1,40}$")
    blocks: LocalizedBlocks


class AnswerSpec(StrictModel):
    option_ids: list[str] = Field(default_factory=list, max_length=20)
    accepted: list[str] = Field(default_factory=list, max_length=20)
    normalization: Literal["exact", "trim"] = "exact"


class Provenance(StrictModel):
    source_id: str = Field(pattern=r"^[a-f0-9]{64}$")
    locator: str = Field(min_length=1, max_length=500)
    derivation: Literal["transcribed", "adapted", "authored_example"]


class QuestionContent(StrictModel):
    schema_version: Literal[1] = 1
    kind: Literal["single_choice", "multiple_choice", "short_answer"]
    family: str = Field(min_length=1, max_length=150)
    question: LocalizedBlocks
    options: list[Option] = Field(default_factory=list, max_length=20)
    answer_spec: AnswerSpec
    explanation: LocalizedBlocks
    provenance: list[Provenance] = Field(min_length=1, max_length=10)
    required_assets: list[str] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def coherent_answer(self):
        ids = [o.id for o in self.options]
        answers = self.answer_spec.option_ids
        if len(ids) != len(set(ids)) or len(answers) != len(set(answers)):
            raise ValueError("option IDs and answer IDs must be unique")
        if self.kind == "short_answer":
            if self.options or answers or not self.answer_spec.accepted:
                raise ValueError("short answer needs accepted values and no options")
        elif (len(ids) < 2 or not answers or not set(answers) <= set(ids)
              or self.answer_spec.accepted or (self.kind == "single_choice" and len(answers) != 1)):
            raise ValueError("answer must refer to existing options")
        used = asset_ids(self.model_dump(exclude_none=True))
        if not set(self.required_assets) <= used:
            raise ValueError("a required source visual is missing from content")
        return self


def asset_ids(value) -> set[str]:
    if isinstance(value, dict):
        found = {value["asset_id"]} if value.get("type") in ("image", "slide") else set()
        return found | set().union(*(asset_ids(v) for v in value.values()))
    if isinstance(value, list):
        return set().union(*(asset_ids(v) for v in value))
    return set()


def content_hash(payload: dict) -> str:
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False, sort_keys=True,
                                     separators=(",", ":")).encode()).hexdigest()


def publication_errors(payload: dict, review: dict, *, question: bool = True) -> list[str]:
    """Reviews are tied to exact bytes; record agent review honestly, never as teacher approval."""
    errors = []
    if review.get("content_hash") != content_hash(payload):
        errors.append("review_content_changed")
    for check in ("language", "visual", "answer") if question else ("language", "visual"):
        entry = review.get(check, {})
        if (entry.get("status") != "passed" or entry.get("kind") not in ("human", "agent")
                or not entry.get("reviewer") or not entry.get("evidence")):
            errors.append(f"{check}_review_required")
    if review.get("issues"):
        errors.append("unresolved_review_issues")
    return errors


def grade(payload: dict, answer: dict | None) -> bool:
    if not isinstance(answer, dict):
        return False
    spec = payload["answer_spec"]
    if payload["kind"] == "short_answer":
        text = answer.get("text")
        if not isinstance(text, str) or len(text) > 20000:
            return False
        normalize = lambda s: s.replace("\r\n", "\n")
        if spec.get("normalization") == "trim":
            normalize = lambda s: s.replace("\r\n", "\n").strip()
        return normalize(text) in [normalize(s) for s in spec["accepted"]]
    ids = answer.get("option_ids")
    if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids) or len(ids) != len(set(ids)):
        return False
    return set(ids) == set(spec["option_ids"])


def blocks_text(blocks: list[dict]) -> str:
    """Plain fallback for retrieval/accessibility; never use MathText to render code."""
    out = []
    for b in blocks:
        if b["type"] in ("image", "slide"):
            out.append(b["alt"] + (" — " + b["caption"] if b.get("caption") else ""))
        elif b["type"] == "table":
            out.append("\n".join(" | ".join(r) for r in [b["headers"], *b["rows"]]))
        elif b["type"] == "list":
            out.append("\n".join(b["items"]))
        else:
            out.append(b["text"])
    return "\n\n".join(out)
