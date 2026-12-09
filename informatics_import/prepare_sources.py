"""Preserve every source page/media item in a private, content-addressed review package.

No OCR guesses, answer inference or database writes. PDF page renders retain vector diagrams;
DOCX keeps ordered XML (including OMML, indentation, tables and relationships) alongside media.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parent
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
M = "{http://schemas.openxmlformats.org/officeDocument/2006/math}"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def put(root: Path, data: bytes, suffix: str) -> dict:
    digest = sha(data)
    key = f"objects/{digest[:2]}/{digest}{suffix.lower()}"
    target = root / key
    if target.exists():
        if sha(target.read_bytes()) != digest:
            raise ValueError(f"Stored object was modified: {key}")
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    return {"id": digest, "storage_key": key, "bytes": len(data)}


def save_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    staged = path.with_suffix(path.suffix + ".tmp")
    staged.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    staged.replace(path)


def prepare(storage: Path, output: Path):
    manifest = json.loads((ROOT / "source_manifest.json").read_text())
    audit = json.loads((ROOT / "reports/source_audit.json").read_text())
    audits = {s["sha256"]: s for s in audit["sources"]}
    records = []
    renderer = subprocess.run(["pdftoppm", "-v"], capture_output=True, check=True).stderr.decode().splitlines()[0]
    for entry in manifest["files"]:
        path = ROOT / entry["path"]
        raw = path.read_bytes()
        if sha(raw) != entry["sha256"]:
            raise ValueError(f"Original changed: {path.name}")
        kind = path.suffix.lower()
        original = put(storage, raw, kind)
        record = {"source_id": entry["sha256"], "name": path.name, "kind": kind[1:],
                  "original": original, "status": "awaiting_content_review", "pages": [], "media": []}
        cached_path = output / "sources" / f"{entry['sha256']}.json"
        if kind == ".pdf":
            cached = json.loads(cached_path.read_text()) if cached_path.exists() else None
            if cached and cached.get("renderer") == renderer and cached.get("dpi") == 120:
                # Verify all cached objects before reusing them.
                for p in cached["pages"]:
                    if sha((storage / p["storage_key"]).read_bytes()) != p["id"]:
                        raise ValueError("Cached PDF render changed")
                record = cached
            else:
                record.update(renderer=renderer, dpi=120)
                with tempfile.TemporaryDirectory(prefix="it-pages-") as folder:
                    prefix = Path(folder) / "page"
                    run = subprocess.run(["pdftoppm", "-r", "120", "-png", str(path), str(prefix)],
                                         capture_output=True, timeout=180)
                    if run.returncode:
                        raise RuntimeError(run.stderr.decode(errors="replace"))
                    record["render_diagnostics"] = run.stderr.decode(errors="replace")
                    for page in sorted(Path(folder).glob("page-*.png")):
                        number = int(page.stem.split("-")[-1])
                        record["pages"].append({**put(storage, page.read_bytes(), ".png"), "page": number,
                                                "disposition": "awaiting_review"})
                expected = audits[entry["sha256"]]["pages"]
                if isinstance(expected, list):
                    expected = len(expected)
                if len(record["pages"]) != expected:
                    raise ValueError(f"Page count mismatch: {path.name}")
        elif kind == ".docx":
            with zipfile.ZipFile(path) as z:
                if z.testzip():
                    raise ValueError(f"Bad DOCX: {path.name}")
                for name in z.namelist():
                    if name.startswith("word/media/") and not name.endswith("/"):
                        record["media"].append({**put(storage, z.read(name), Path(name).suffix),
                                                "part": name, "disposition": "awaiting_review"})
                document = ET.fromstring(z.read("word/document.xml"))
                body = document.find(f"{W}body")
                record["ordered_blocks"] = []
                for index, node in enumerate(body):
                    # Never feed this draft extraction straight to students. XML retains formatting.
                    record["ordered_blocks"].append({"position": index + 1,
                        "kind": node.tag.rsplit("}", 1)[-1],
                        "text_for_search": "".join(n.text or "" for n in node.iter(f"{W}t")),
                        "has_math": any(n.tag.startswith(M) for n in node.iter()),
                        "xml": ET.tostring(node, encoding="unicode")})
                relpath = "word/_rels/document.xml.rels"
                record["relationships_xml"] = z.read(relpath).decode() if relpath in z.namelist() else ""
                if len(record["media"]) != audits[entry["sha256"]]["embedded_media_count"]:
                    raise ValueError(f"Embedded media count mismatch: {path.name}")
        elif kind == ".png":
            record["media"] = [{**original, "disposition": "awaiting_review", "part": path.name}]
        elif kind == ".txt":
            record["text"] = raw.decode("utf-8-sig")
        else:
            raise ValueError(f"Unsupported original: {path.name}")
        save_json(cached_path, record)
        records.append(record)
        print(f"{len(records):02d}/66 {path.name}", flush=True)
    summary = {"source_files": len(records), "pdf_pages": sum(len(r["pages"]) for r in records),
               "docx_media": sum(len(r["media"]) for r in records if r["kind"] == "docx"),
               "standalone_images": sum(len(r["media"]) for r in records if r["kind"] == "png"),
               "published": 0, "content_review": "pending", "source_archive_sha256": manifest["archive"]["sha256"]}
    if (summary["source_files"], summary["pdf_pages"], summary["docx_media"]) != (66, 283, 167):
        raise ValueError(f"Incomplete inventory: {summary}")
    save_json(output / "inventory.json", {"schema_version": 1, "summary": summary, "sources": records})
    print(json.dumps(summary, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--storage", type=Path, default=ROOT / "prepared/storage")
    parser.add_argument("--output", type=Path, default=ROOT / "prepared")
    args = parser.parse_args()
    prepare(args.storage, args.output)
