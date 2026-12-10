"""Презентация по ссылке: сервер сам скачивает PDF/PPTX и дальше всё как при загрузке файла (slides.process).

Понимает:
  • Google Slides (docs.google.com/presentation/d/<id>/…) — выгружаем как PPTX через /export/pptx;
  • Google Drive (drive.google.com/file/d/<id>/…, open?id=…, uc?id=…) — скачиваем сам файл;
  • прямые ссылки на PDF/PPTX.
Доступ должен быть «всем, у кого есть ссылка»: иначе Google отдаёт страницу входа (HTML) → ошибка link_access.

Защита (сервер ходит по адресу, который дал пользователь): только http/https, каждый адрес и каждый редирект
проверяем — хост должен разрешаться только в публичные IP (не 127.*, 10.*, 192.168.*, 169.254.*, ::1 …);
не больше MAX_BYTES, таймауты, не больше MAX_REDIRECTS переходов; тип файла — по сигнатуре (%PDF / PK).
Ошибки пишутся в error_message кодами link_* — фронтенд показывает понятный текст на нужном языке.
"""
import ipaddress
import logging
import re
import socket
import uuid
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

import httpx

from app.core.db import SessionLocal
from app.modules.library import slides
from app.modules.library.deps import data_dir
from app.modules.library.models import Presentation

log = logging.getLogger(__name__)

MAX_BYTES = 50 * 1024 * 1024
MAX_REDIRECTS = 6
TIMEOUT = httpx.Timeout(30.0, connect=10.0)
UA = "Mozilla/5.0 (compatible; DaraUstaz presentation import)"


class LinkError(Exception):
    """code: link_bad | link_fetch | link_access | link_type | link_big"""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def normalize(url: str) -> str:
    """Ссылку «посмотреть» Google превращаем в ссылку на скачивание файла."""
    u = url.strip()
    m = re.search(r"docs\.google\.com/presentation/(?:u/\d+/)?d/([\w-]{20,})", u)
    if m:
        return f"https://docs.google.com/presentation/d/{m[1]}/export/pptx"
    m = re.search(r"drive\.google\.com/(?:file/(?:u/\d+/)?d/|open\?(?:.*&)?id=|uc\?(?:.*&)?id=)([\w-]{20,})", u)
    if m:
        return f"https://drive.usercontent.google.com/download?id={m[1]}&export=download&confirm=t"
    return u


def check_host(url: str) -> None:
    """Только http/https и только публичные адреса — сервер не должен ходить во внутреннюю сеть."""
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise LinkError("link_bad")
    try:
        infos = socket.getaddrinfo(p.hostname, p.port or (443 if p.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except (socket.gaierror, UnicodeError):
        raise LinkError("link_fetch") from None
    if not infos:
        raise LinkError("link_fetch")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global:
            raise LinkError("link_bad")


def _filename(headers: httpx.Headers) -> str | None:
    cd = headers.get("content-disposition") or ""
    m = re.search(r"filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)", cd)
    if m:
        return unquote(m[1].strip().strip('"'))
    m = re.search(r'filename\s*=\s*"?([^";]+)"?', cd)
    return m[1].strip() if m else None


def download(url: str) -> tuple[bytes, str, str | None]:
    """→ (содержимое, расширение .pdf/.pptx, имя файла из Content-Disposition или None)."""
    url = normalize(url)
    try:
        with httpx.Client(timeout=TIMEOUT, follow_redirects=False, headers={"User-Agent": UA}) as c:
            for _ in range(MAX_REDIRECTS + 1):
                check_host(url)
                with c.stream("GET", url) as r:
                    if r.is_redirect and r.headers.get("location"):
                        url = urljoin(url, r.headers["location"])
                        continue
                    if r.status_code in (401, 403):
                        raise LinkError("link_access")
                    if r.status_code >= 400:
                        raise LinkError("link_fetch")
                    if int(r.headers.get("content-length") or 0) > MAX_BYTES:
                        raise LinkError("link_big")
                    buf = bytearray()
                    for chunk in r.iter_bytes():
                        buf += chunk
                        if len(buf) > MAX_BYTES:
                            raise LinkError("link_big")
                    name = _filename(r.headers)
                    break
            else:
                raise LinkError("link_fetch")
    except httpx.HTTPError:
        raise LinkError("link_fetch") from None
    data = bytes(buf)
    if data.startswith(b"%PDF"):
        return data, ".pdf", name
    if data.startswith(b"PK"):
        return data, ".pptx", name
    head = data[:4000].lower()
    if b"<html" in head or b"<!doctype" in head:
        raise LinkError("link_access")  # Google/облако отдали страницу входа или просмотра вместо файла
    raise LinkError("link_type")


def fetch_and_process(presentation_id: int, url: str, auto_title: bool) -> None:
    """Фоновая задача: скачать → сохранить как загрузку → слайды (slides.process)."""
    try:
        data, ext, name = download(url)
    except LinkError as e:
        _fail(presentation_id, e.code)
        return
    except Exception:
        log.exception("presentation link download failed for %s", presentation_id)
        _fail(presentation_id, "link_fetch")
        return
    rel = f"uploads/presentation_sources/{uuid.uuid4()}{ext}"
    dest = data_dir() / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    if auto_title and name:
        with SessionLocal() as db:
            p = db.get(Presentation, presentation_id)
            if p is not None:
                p.title = Path(name).stem[:300] or p.title
                db.commit()
    slides.process(presentation_id, rel)


def _fail(presentation_id: int, code: str) -> None:
    with SessionLocal() as db:
        p = db.get(Presentation, presentation_id)
        if p is not None:
            p.status, p.error_message = slides.FAILED, code
            db.commit()
