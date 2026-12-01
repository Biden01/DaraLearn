"""Казахстанские идентификаторы учителей DaraUstaz: ИИН и мобильный номер."""
import re

_IIN_W1 = (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11)
_IIN_W2 = (3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2)


def normalize_phone(raw: str | None) -> str | None:
    """+7XXXXXXXXXX из любой записи («+7(701)123-4567», «87011234567»…); None, если номер неполный."""
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 11 and digits[0] in "78":
        return "+7" + digits[1:]
    if len(digits) == 10 and digits[0] == "7":
        return "+7" + digits
    return None


def iin_checksum_ok(iin: str) -> bool:
    """Контрольный разряд ИИН (12-я цифра) по алгоритму МЮ РК."""
    if not re.fullmatch(r"\d{12}", iin):
        return False
    d = [int(c) for c in iin]
    check = sum(a * b for a, b in zip(d[:11], _IIN_W1)) % 11
    if check == 10:
        check = sum(a * b for a, b in zip(d[:11], _IIN_W2)) % 11
        if check == 10:
            return False
    return check == d[11]
