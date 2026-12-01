"""
Short, memorable show codes for classroom presentations: "aq-borik-27".

A teacher reads the code off their phone and types it on the classroom
computer, so it has to survive being said out loud: Kazakh words in plain
Latin letters (no diacritics, nothing a school keyboard can't type), an
adjective, a noun and a two-digit number.

38 adjectives x 52 nouns x 90 numbers = ~178 000 codes. That is not a
secret - it only has to be unique among live sessions and annoying to guess.
Controlling a show needs the one-time QR pairing token, never just the code.
"""
import re
import secrets

ADJECTIVES = [
    "aq", "kok", "qyzyl", "sary", "jasyl", "altyn", "kumis", "jaryq", "jyly",
    "salqyn", "tatti", "ulken", "kishi", "jana", "biik", "keng", "taza", "jumsaq",
    "batyl", "dana", "shapshan", "kuldy", "tynysh", "ashyq", "jarqyn", "nurly",
    "sulu", "erke", "aqyldy", "baqytty", "qudiretti", "mol", "tunyq", "zhuirik",
    "sergek", "ziirek", "adal", "qaisar",
]

NOUNS = [
    "borik", "tulpar", "burkit", "kitap", "alma", "juldyz", "kun", "ai", "bulaq",
    "terek", "qalam", "dombyra", "shanyraq", "tau", "ozen", "kol", "arystan",
    "bota", "qozy", "sandyq", "kese", "baursaq", "jeleq", "etik", "tulki", "aqqu",
    "torgai", "gul", "bulut", "jangbyr", "qar", "jel", "tas", "orman", "dala",
    "kemer", "qobyz", "saz", "ertegi", "sozdik", "dapter", "parta", "mektep",
    "arai", "samal", "nur", "inzhu", "marjan", "qyran", "sunqar", "jolbarys",
    "kiik",
]

# Defensive: keep the lists strictly ASCII lowercase even if someone edits them
# with a Kazakh keyboard layout on (an "і" or "á" sneaking in would make the
# code untypeable on the classroom computer).
ADJECTIVES = [w for w in ADJECTIVES if re.fullmatch(r"[a-z]+", w)]
NOUNS = [w for w in NOUNS if re.fullmatch(r"[a-z]+", w)]

SHOW_CODE_RE = re.compile(r"^[a-z]+-[a-z]+-[1-9][0-9]$")


def generate_show_code() -> str:
    adjective = secrets.choice(ADJECTIVES)
    noun = secrets.choice(NOUNS)
    number = secrets.randbelow(90) + 10
    return f"{adjective}-{noun}-{number}"


def normalize_show_code(raw: str) -> str | None:
    """Accept what a person actually types: "Aq Borik 27", "aq_borik_27",
    " aq-borik-27 ". Returns the canonical form, or None if it can't be one."""
    parts = re.split(r"[\s_\-.]+", raw.strip().lower())
    code = "-".join(p for p in parts if p)
    return code if SHOW_CODE_RE.match(code) else None
