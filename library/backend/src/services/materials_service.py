"""Материалдардың қолжетімділігін тексеру (CRM үшін).

Каталогтың бір бөлігінің файлдары жаңа серверге көшірілмеген: карточка
базада бар, бірақ file_path сілтеген файл дискіде жоқ. Осында сол
карточкаларды тауып, card_issues кестесіне жазамыз - каталог оларды
көрсетпейді, ал әкімші тізімді көріп, файлдарды қайта жүктей алады.
"""

from datetime import datetime
from pathlib import Path

from sqlalchemy import Select, delete, func, insert, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.card import Card, CardIssue, card_subject
from src.models.subject import Subject, Window

MEDIA_DIR = Path("media")
UPLOADS_DIR = Path("uploads")

# Көшу кезінде Python-ның None мәні мәтін болып жазылған жағдайлар
JUNK_VALUES = {"", "none", "null", "-"}


def _is_blank(value: str | None) -> bool:
    return value is None or str(value).strip().lower() in JUNK_VALUES


def _file_exists(relative_path: str) -> bool:
    rel = str(relative_path).lstrip("/")
    return (MEDIA_DIR / rel).is_file() or (UPLOADS_DIR / rel).is_file()


def _is_live_link(value: str | None) -> bool:
    """Мәнінде сыртқы сілтеме бар ма.

    Карточкалардың басым бөлігінде `url` өрісі таза сілтеме емес, бүтін
    iframe коды болып келеді (`<iframe ... src="https://...">`), сондықтан
    тек басынан тексеру жарамайды - ішінен іздейміз.
    """
    if _is_blank(value):
        return False
    v = str(value).lower()
    return "http://" in v or "https://" in v


def _has_playable_video(video_url: str | None, video_file: str | None) -> bool:
    """Карточканы ашуға жарайтын видеосы бар ма.

    `video1_url` әрқашан сілтеме деп есептелетін, ал көшу кезінде оған
    жергілікті жол жазылып кеткен жағдайлар бар: мысалы
    `files/prezatemp/IMG_0628.MP4`. Сол себепті файлы да, видеосы да
    дискіде жоқ 59 карточка «жарамды» болып саналып, каталогта тұрған -
    мұғалім ашқанда бос бет көретін.

    Сондықтан сілтеме түрінде болса - сілтеме деп, жол түрінде болса -
    файл деп қараймыз да, дискіден тексереміз.
    """
    if _is_live_link(video_url):
        return True
    for candidate in (video_url, video_file):
        if not _is_blank(candidate) and _file_exists(candidate):
            return True
    return False


async def rescan(db: AsyncSession) -> dict[str, int]:
    """Барлық карточканы тексеріп, card_issues кестесін қайта құрады."""
    rows = (
        await db.execute(
            select(
                Card.id,
                Card.file_path,
                Card.url,
                Card.video1_url,
                Card.video1_file_path,
            )
        )
    ).all()

    issues: list[dict] = []
    for card_id, file_path, url, video_url, video_file in rows:
        has_link = _is_live_link(url)
        has_video = _has_playable_video(video_url, video_file)
        has_file_ref = not _is_blank(file_path)

        if has_file_ref and _file_exists(file_path):
            continue
        if has_link or has_video:
            # Файл жоқ болса да сыртқы сілтемесі бар - материал ашылады
            continue

        if has_file_ref:
            issues.append(
                {
                    "card_id": card_id,
                    "issue": CardIssue.FILE_MISSING,
                    "detail": str(file_path)[:500],
                }
            )
        else:
            issues.append(
                {"card_id": card_id, "issue": CardIssue.NO_CONTENT, "detail": None}
            )

    # Тек өзіміз қайта есептейтін белгілерді өшіреміз: link_dead сыртқы
    # сілтемені тексеру арқылы жиналған, оны мұнда қайта құра алмаймыз.
    await db.execute(
        delete(CardIssue).where(CardIssue.issue.in_(CardIssue.RESCANNABLE))
    )

    # Өшірілмей қалған белгілер (link_dead) карточканы бұрыннан ұстап тұр.
    # card_id - алғашқы кілт, сондықтан сондай карточкаға тағы жазба
    # қоссақ, бүкіл сканерлеу кілт қақтығысымен құлайды.
    kept = (await db.execute(select(CardIssue.card_id))).scalars().all()
    if kept:
        kept_ids = set(kept)
        issues = [i for i in issues if i["card_id"] not in kept_ids]

    # Жаппай INSERT (executemany): 10 мың жазбаны ORM нысандарымен қосу
    # баяу әрі жадқа ауыр. created_at-ты бермейміз - бағанның өз әдепкі
    # мәні қолданылады (ол белдеусіз datetime, ал tz-aware мәнді asyncpg
    # қабылдамайды).
    now = datetime.utcnow()
    for start in range(0, len(issues), 2000):
        chunk = issues[start : start + 2000]
        if chunk:
            await db.execute(
                insert(CardIssue),
                [{**item, "created_at": now} for item in chunk],
            )
    await db.commit()

    counts: dict[str, int] = {"checked": len(rows), "total_issues": len(issues)}
    for item in issues:
        counts[item["issue"]] = counts.get(item["issue"], 0) + 1
    counts.setdefault(CardIssue.FILE_MISSING, 0)
    counts.setdefault(CardIssue.NO_CONTENT, 0)
    counts["healthy"] = len(rows) - len(issues)
    return counts


async def stats(db: AsyncSession) -> dict:
    total = int(
        (await db.execute(select(func.count()).select_from(Card))).scalar() or 0
    )
    by_issue = {
        issue: int(count)
        for issue, count in (
            await db.execute(
                select(CardIssue.issue, func.count()).group_by(CardIssue.issue)
            )
        ).all()
    }
    broken = sum(by_issue.values())

    by_window_rows = (
        await db.execute(
            select(Window.id, Window.name, func.count(CardIssue.card_id))
            .select_from(CardIssue)
            .join(Card, Card.id == CardIssue.card_id)
            .join(Window, Window.id == Card.window_id, isouter=True)
            .group_by(Window.id, Window.name)
            .order_by(func.count(CardIssue.card_id).desc())
            .limit(20)
        )
    ).all()

    return {
        "total_cards": total,
        "healthy": total - broken,
        "broken": broken,
        "file_missing": by_issue.get(CardIssue.FILE_MISSING, 0),
        "no_content": by_issue.get(CardIssue.NO_CONTENT, 0),
        "by_window": [
            {"window_id": wid, "window_name": name, "count": int(count)}
            for wid, name, count in by_window_rows
        ],
    }


def _apply_filters(
    stmt: Select,
    issue: str | None,
    window_id: int | None,
    subject_id: int | None,
    search: str | None,
) -> Select:
    if issue:
        stmt = stmt.where(CardIssue.issue == issue)
    if window_id:
        stmt = stmt.where(Card.window_id == window_id)
    if subject_id:
        stmt = stmt.where(
            Card.id.in_(
                select(card_subject.c.card_id).where(
                    card_subject.c.subject_id == subject_id
                )
            )
        )
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(or_(Card.name.ilike(pattern), CardIssue.detail.ilike(pattern)))
    return stmt


async def list_issues(
    db: AsyncSession,
    issue: str | None = None,
    window_id: int | None = None,
    subject_id: int | None = None,
    search: str | None = None,
    skip: int = 0,
    limit: int = 25,
) -> tuple[list[dict], int]:
    base = (
        select(CardIssue.card_id)
        .select_from(CardIssue)
        .join(Card, Card.id == CardIssue.card_id)
    )
    total = int(
        (
            await db.execute(
                select(func.count()).select_from(
                    _apply_filters(base, issue, window_id, subject_id, search).subquery()
                )
            )
        ).scalar()
        or 0
    )

    data_stmt = (
        select(
            CardIssue.card_id,
            CardIssue.issue,
            CardIssue.detail,
            Card.name,
            Card.window_id,
            Window.name,
            Card.grade,
            Card.created_at,
        )
        .select_from(CardIssue)
        .join(Card, Card.id == CardIssue.card_id)
        .join(Window, Window.id == Card.window_id, isouter=True)
    )
    data_stmt = (
        _apply_filters(data_stmt, issue, window_id, subject_id, search)
        .order_by(Card.window_id, CardIssue.card_id)
        .offset(skip)
        .limit(limit)
    )
    rows = (await db.execute(data_stmt)).all()

    card_ids = [r[0] for r in rows]
    subjects_by_card: dict[int, list[str]] = {}
    if card_ids:
        subj_rows = (
            await db.execute(
                select(card_subject.c.card_id, Subject.name)
                .join(Subject, Subject.id == card_subject.c.subject_id)
                .where(card_subject.c.card_id.in_(card_ids))
            )
        ).all()
        for cid, sname in subj_rows:
            subjects_by_card.setdefault(cid, []).append(sname)

    items = [
        {
            "card_id": cid,
            "issue": issue_value,
            "detail": detail,
            "name": name,
            "window_id": wid,
            "window_name": wname,
            "grade": grade,
            "created_at": created_at,
            "subjects": subjects_by_card.get(cid, []),
        }
        for cid, issue_value, detail, name, wid, wname, grade, created_at in rows
    ]
    return items, total


async def recheck_card(db: AsyncSession, card_id: int) -> bool:
    """Бір карточканы қайта тексереді. Жарамды болса, белгіні алады."""
    row = (
        await db.execute(
            select(Card.file_path, Card.url, Card.video1_url, Card.video1_file_path)
            .where(Card.id == card_id)
        )
    ).first()
    if row is None:
        return False

    file_path, url, video_url, video_file = row
    healthy = (
        (not _is_blank(file_path) and _file_exists(file_path))
        or not _is_blank(url)
        or not _is_blank(video_url)
        or not _is_blank(video_file)
    )
    if healthy:
        await db.execute(delete(CardIssue).where(CardIssue.card_id == card_id))
        await db.commit()
    return healthy
