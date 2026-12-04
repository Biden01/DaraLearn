"""Пән коды мен ҚМЖ кодының арасындағы сәйкестік.

Проблема: `qmj.code` бағанында 32 түрлі код жүр, ал `subjects.code` бағанында
20. Солардың 17-і ешбір пәнмен сәйкеспейді, яғни **3 666 ҚМЖ** (бар болғанның
49%-ы) интерфейсте ешқашан көрінбейді - сүзгі `QMJ.code == subject.code` деп
дәл теңдікпен жазылған.

Себебі деректердің екі буыннан келуі: ескі жүйеде пәндер ұсақ әрі бағытқа
бөлінген болатын (`algebra`, `algebra_gmb`, `kaz_just`, `bio_zmb`), ал жаңа
каталогта олар біріктірілген пәндерге айналған (`algebra,geometry`,
`kaz,lit`). Карточкалар жаңа пәндерге байланған, ал ҚМЖ ескі кодтарымен
қалып қойған.

Кодтардың мағынасы:
    _gmb / _zmb / _kgb  - бағыт (жаратылыстану-математика / қоғамдық-гуманитар)
    _just / _gum        - қазақ тілінің бағыт бойынша нұсқалары
    alpha               - Әліппе,  worldview - Дүниетану
    nat                 - Жаратылыстану,  imagery - Бейнелеу өнері

Деректі көшірмей, оқу кезінде кеңейтеміз: бұл қайтымды, ал кодтар кейін
ретке келтірілсе, картаны алып тастау жеткілікті.
"""

# Пән коды -> сол пәнде көрсетілуі керек ҚМЖ кодтары.
# Пән осы тізімде жоқ болса, өз коды ғана қолданылады.
SUBJECT_QMJ_CODES: dict[str, tuple[str, ...]] = {
    # Қазақ тілі | әдебиеті - біріктірілген пән, екеуін де көрсетеді
    "kaz,lit": ("kaz,lit", "kaz", "lit", "kaz_just", "kaz_gum", "lit_gum"),
    "ҚАЗ": ("ҚАЗ", "kaz", "kaz_just", "kaz_gum"),
    "ҚАЗ_17": ("ҚАЗ_17", "lit", "lit_gum"),

    # Математика мен Геометрия
    "algebra,geometry": ("algebra,geometry", "algebra", "algebra_gmb", "algebra,algebra_gmb"),
    "GEOM": ("GEOM", "geometry", "geometry_gmb", "geometry,geometry_gmb"),

    # Биология - бағыт нұсқалары
    "bio": ("bio", "bio_zmb", "bio_kgb"),

    # Бастауыш сынып пәндері жеке кодпен жазылған
    "bastau": ("bastau", "alpha", "worldview", "nat", "imagery"),
}


def resolve_qmj_codes(subject_code: str) -> tuple[str, ...]:
    """Пән коды бойынша ҚМЖ-дан іздеу керек кодтар жиынын қайтарады."""
    return SUBJECT_QMJ_CODES.get(subject_code, (subject_code,))


# Пән коды -> `tests.subject` өрісінде кездесетін мәндер.
#
# Тесттер де ҚМЖ сияқты өз кодтарымен сақталған, бірақ олар каталогтағы
# пән кодтарымен сәйкеспейді: тестте `math`, ал пәнде `algebra,geometry`.
# Үстіне бір бөлігі код емес, пән АТАУЫМЕН жазылған («Математика»,
# «Биология»). Сол себепті пән бетіндегі «Тест» бөлімі ешқашан дұрыс
# сүзілмей, бөтен пәндердің тестін көрсететін.
SUBJECT_TEST_CODES: dict[str, tuple[str, ...]] = {
    "algebra,geometry": ("math", "algebra", "Математика"),
    "GEOM": ("geometry", "GEOM"),
    "kaz,lit": ("kaz", "lit", "қазақ тілі | әдебиеті"),
    "ҚАЗ": ("kaz", "ҚАЗ"),
    "ҚАЗ_17": ("lit", "ҚАЗ_17"),
    "history_kaz,history_d": ("history", "history_kaz", "history_d"),
    "history_kaz": ("history_kaz", "history"),
    "history_d": ("history_d", "history"),
    "bio": ("bio", "Биология"),
}


def resolve_test_codes(subject_code: str) -> tuple[str, ...]:
    """Пән коды бойынша тесттерден іздеу керек мәндер жиыны."""
    return SUBJECT_TEST_CODES.get(subject_code, (subject_code,))


def library_codes(db, platform_slug: str) -> list[str]:
    """Предмет платформы (slug) → коды предметов библиотеки (у одного slug их может быть несколько)."""
    from sqlalchemy import select
    from app.modules.library.models import LibSubject
    return list(db.scalars(select(LibSubject.code).where(LibSubject.platform_slug == platform_slug,
                                                          LibSubject.is_level.is_(False))))


def qmj_codes_for(db, platform_slug: str) -> set[str]:
    return {c for code in library_codes(db, platform_slug) for c in resolve_qmj_codes(code)} | {platform_slug}


def test_codes_for(db, platform_slug: str) -> set[str]:
    return {c for code in library_codes(db, platform_slug) for c in resolve_test_codes(code)} | {platform_slug}
