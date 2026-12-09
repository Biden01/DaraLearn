"""Read-only source inventory for planning; never imports educational content."""

from __future__ import annotations

from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
import xml.etree.ElementTree as ET
import zipfile


ROOT = Path(__file__).resolve().parent
REPORTS = ROOT / "reports"
TEXT = REPORTS / "text"
NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "m": "http://schemas.openxmlformats.org/officeDocument/2006/math",
    "r": "http://schemas.openxmlformats.org/package/2006/relationships",
}


def command(*args: str) -> tuple[str, str, int]:
    result = subprocess.run(args, capture_output=True, timeout=90)
    return (result.stdout.decode("utf-8", errors="replace"),
            result.stderr.decode("utf-8", errors="replace"), result.returncode)


def digest_file(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def docx(path: Path) -> tuple[dict, str]:
    with zipfile.ZipFile(path) as archive:
        bad = archive.testzip()
        if bad:
            raise ValueError(f"DOCX CRC failed: {bad}")
        document = ET.fromstring(archive.read("word/document.xml"))
        paragraphs = document.findall(".//w:p", NS)
        lines = []
        for paragraph in paragraphs:
            parts = []
            for element in paragraph.iter():
                kind = element.tag.rsplit("}", 1)[-1]
                if kind in ("t", "instrText"):
                    parts.append(element.text or "")
                elif kind == "tab":
                    parts.append("\t")
                elif kind in ("br", "cr"):
                    parts.append("\n")
            if any(parts):
                lines.append("".join(parts))
        media = []
        for name in archive.namelist():
            if name.startswith("word/media/") and not name.endswith("/"):
                data = archive.read(name)
                media.append({"part": name, "bytes": len(data),
                              "sha256": hashlib.sha256(data).hexdigest()})
        rels = []
        rel_path = "word/_rels/document.xml.rels"
        if rel_path in archive.namelist():
            rels = [{"id": node.attrib.get("Id"), "target": node.attrib.get("Target"),
                     "type": node.attrib.get("Type", "").rsplit("/", 1)[-1],
                     "external": node.attrib.get("TargetMode") == "External"}
                    for node in ET.fromstring(archive.read(rel_path))]
        color_counts = Counter(e.attrib.get("{" + NS["w"] + "}val", "")
                               for e in document.findall(".//w:color", NS))
        highlight_counts = Counter(e.attrib.get("{" + NS["w"] + "}val", "")
                                   for e in document.findall(".//w:highlight", NS))
        return {
            "paragraphs": len(paragraphs),
            "tables": len(document.findall(".//w:tbl", NS)),
            "drawing_elements": len(document.findall(".//w:drawing", NS)),
            "legacy_picture_elements": len(document.findall(".//w:pict", NS)),
            "equations": len(document.findall(".//m:oMath", NS)),
            "numbered_paragraphs": len(document.findall(".//w:numPr", NS)),
            "bold_runs": len(document.findall(".//w:rPr/w:b", NS)),
            "font_colors": dict(color_counts),
            "highlight_colors": dict(highlight_counts),
            "embedded_media": media,
            "embedded_media_count": len(media),
            "media_extensions": dict(Counter(Path(x["part"]).suffix.lower() for x in media)),
            "relationships": rels,
            "text_extraction_note": "Audit text flattens tables and omits drawings; use original layout for ingestion.",
        }, "\n".join(lines)


def pdf(path: Path) -> tuple[dict, str]:
    info, info_error, info_code = command("pdfinfo", str(path))
    plain, text_error, text_code = command("pdftotext", "-layout", "-enc", "UTF-8", str(path), "-")
    image_listing, image_error, image_code = command("pdfimages", "-list", str(path))
    pages = plain.split("\f")
    if pages and not pages[-1].strip():
        pages.pop()
    text_sizes = [len(re.sub(r"\s", "", page)) for page in pages]
    metadata = {}
    for line in info.splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            if key in ("Pages", "Page size", "Page rot", "Encrypted", "Form", "JavaScript", "Producer"):
                metadata[key] = value.strip()
    images = []
    for line in image_listing.splitlines():
        fields = line.split()
        if len(fields) >= 14 and fields[0].isdigit() and fields[1].isdigit():
            images.append({"page": int(fields[0]), "index": int(fields[1]),
                           "kind": fields[2], "width": int(fields[3]), "height": int(fields[4]),
                           "object": fields[10] + ":" + fields[11]})
    return {
        "metadata": metadata,
        "pages": int(metadata.get("Pages", 0)),
        "page_text_chars": text_sizes,
        "low_text_pages": [i + 1 for i, size in enumerate(text_sizes) if size < 40],
        "raster_occurrences": images,
        "raster_occurrences_count": len(images),
        "raster_image_count": sum(x["kind"] == "image" for x in images),
        "extraction_errors": {key: {"exit_code": code, "message": message[:1600]}
                              for key, message, code in (("pdfinfo", info_error, info_code),
                                                         ("pdftotext", text_error, text_code),
                                                         ("pdfimages", image_error, image_code))
                              if code or message.strip()},
        "text_extraction_note": "Text and raster lists cannot prove visual completeness; inspect rendered pages, including vector diagrams.",
    }, plain


def audit(row: dict) -> dict:
    path = ROOT / row["path"]
    actual = digest_file(path)
    if actual != row["sha256"]:
        raise ValueError(f"Source hash changed: {path.name}")
    source_id = "src-" + actual[:16]
    result = {"source_id": source_id, "path": row["path"], "name": path.name,
              "sha256": actual, "bytes": path.stat().st_size, "extension": path.suffix.lower()}
    plain = ""
    if path.suffix.lower() == ".pdf":
        details, plain = pdf(path)
    elif path.suffix.lower() == ".docx":
        details, plain = docx(path)
    elif path.suffix.lower() == ".txt":
        data = path.read_bytes()
        for encoding in ("utf-8-sig", "utf-16", "cp1251"):
            try:
                plain = data.decode(encoding)
                break
            except UnicodeError:
                continue
        else:
            raise ValueError(f"Unrecognized text encoding: {path.name}")
        details = {"encoding": encoding}
    elif path.suffix.lower() == ".png":
        with path.open("rb") as stream:
            header = stream.read(24)
        if header[:8] != b"\x89PNG\r\n\x1a\n":
            raise ValueError(f"Invalid PNG: {path.name}")
        width, height = struct.unpack(">II", header[16:24])
        details = {"width": width, "height": height, "requires_visual_review": True}
    else:
        details = {"unsupported": True}
    result.update(details)
    result["text_chars"] = len(plain)
    result["meaningful_text_chars"] = len(re.sub(r"\s", "", plain))
    result["text_preview"] = plain[:1000]
    result["answer_word_occurrences"] = len(re.findall(r"жауап|ответ|correct|answer", plain, re.I))
    result["numbered_line_candidates"] = len(re.findall(r"(?m)^\s*\d{1,4}\s*[.)]\s*\S", plain))
    if plain:
        text_path = TEXT / f"{source_id}.txt"
        text_path.write_text(plain, encoding="utf-8")
        result["audit_text_path"] = str(text_path.relative_to(ROOT))
        normalized = re.sub(r"\s+", " ", plain).strip()
        result["normalized_text_sha256"] = hashlib.sha256(normalized.encode()).hexdigest()
    return result


def main() -> None:
    manifest = json.loads((ROOT / "source_manifest.json").read_text())
    TEXT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as workers:
        sources = list(workers.map(audit, manifest["files"]))
    by_hash, by_text = defaultdict(list), defaultdict(list)
    for row in sources:
        by_hash[row["sha256"]].append(row["name"])
        if row.get("normalized_text_sha256"):
            by_text[row["normalized_text_sha256"]].append(row["name"])
    summary = {
        "source_files": len(sources),
        "extensions": dict(Counter(row["extension"] for row in sources)),
        "pdf_pages": sum(row.get("pages", 0) for row in sources),
        "pdf_low_text_pages": sum(len(row.get("low_text_pages", [])) for row in sources),
        "pdf_raster_images": sum(row.get("raster_image_count", 0) for row in sources),
        "docx_embedded_media": sum(row.get("embedded_media_count", 0) for row in sources),
        "docx_tables": sum(row.get("tables", 0) for row in sources),
        "docx_equations": sum(row.get("equations", 0) for row in sources),
        "sources_with_meaningful_text": sum(bool(row["meaningful_text_chars"]) for row in sources),
        "sources_without_meaningful_text": [row["name"] for row in sources if not row["meaningful_text_chars"]],
        "byte_identical_files": [names for names in by_hash.values() if len(names) > 1],
        "text_identical_candidates": [names for names in by_text.values() if len(names) > 1],
        "pdfs_with_extraction_diagnostics": [row["name"] for row in sources if row.get("extraction_errors")],
    }
    report = {"schema_version": 1, "scope": "source structure audit, not a validated question bank",
              "summary": summary, "sources": sources}
    (REPORTS / "source_audit.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
