#!/usr/bin/env python3
"""Нобайларды дерекқорға қоймас бұрын тексеру.

Неге керек: сыртқы қызметтен нобай жинағанда сілтеме дұрыс көрінгенмен,
алынған сурет материалдікі болмай шығуы мүмкін. Нақты болған жағдай -
umapalata карточкаларында `url` өрісінде <a href='...game'><img src='
...templates/AER/avatar/av01.jpg'></a> тегі тұрған: нақты материал
href-те, ал src-те шаблонның 50×50 белгішесі. Жинақ src-ті алды да,
865 карточкаға небәрі 10 түрлі сурет қойылды - әрқайсысы ~86 рет
қайталанды, оның үстіне карточка өлшеміне созылғанда танылмайтын еді.

Сол қатені қайталамау үшін үш тексеру:

  1. ОРТАҚТЫҚ  бір сурет тым көп карточкаға тиесілі болса, ол нақты
               материалдың көрінісі емес - шаблон белгішесі не логотип.
               Дубликат карточкалар бір суретті бөлісуі қалыпты,
               сондықтан шек үлкен алынған.
  2. ӨЛШЕМ     ұзын қабырғасы 200 пикселден кіші сурет карточкада
               бұлыңғыр болады.
  3. ЖАРНАМА   1200×630 - әлеуметтік желі карточкасының стандарт өлшемі.
               Сайттар сол өлшемде өз логотипін береді, материалдың
               көрінісін емес: тексеруде Lumio мен Google Workspace-тің
               жарнамалық суреттері дәл осылай табылды.
  4. БОСТЫҚ    3 КБ-тан кіші файл бос бет болып шықты.

Бұрын бостық пиксельге шаққан байт санымен өлшенген еді, бірақ ол
жарамсыз: Desmos-тың Пифагор сызбасы мен YouTube кадры да «бос» деп
танылды. Жазық векторлық графика өте жақсы қысылады екен.

Желі сұранымын үнемдеу үшін 2 мен 3 тек күдіктілерге қолданылады:
әр хосттан бір өкіл және шектен жиі қайталанатындардың бәрі.

Қолданылуы:
    python3 validate_thumbnails.py жиналған.csv            # card_id,url
    python3 validate_thumbnails.py жиналған.csv --max-share 5
Нәтижесі: <файл>.clean.csv (өткендер) және <файл>.rejected.csv (себебімен)
"""
import argparse, collections, csv, os, struct, sys, urllib.error, urllib.request

UA = "Mozilla/5.0 (compatible; UstazOnBot/1.0; +https://ustazon.com)"
MIN_SIDE = 200
MIN_BYTES = 3072
#: Әлеуметтік желі карточкасының әдеттегі өлшемдері
SOCIAL_CARD_SIZES = {(1200, 630), (1200, 628), (1200, 627), (1200, 675)}


def _jpeg_size(d: bytes) -> tuple[int, int]:
    i = 2
    while i < len(d) - 9:
        if d[i] != 0xFF:
            i += 1
            continue
        if d[i + 1] in (0xC0, 0xC1, 0xC2, 0xC3):
            return (int.from_bytes(d[i + 7:i + 9], "big"),
                    int.from_bytes(d[i + 5:i + 7], "big"))
        i += 2 + int.from_bytes(d[i + 2:i + 4], "big")
    return 0, 0


def image_size(data: bytes) -> tuple[int, int]:
    """PNG/JPEG/GIF/WEBP өлшемін сыртқы кітапханасыз анықтайды."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:3] == b"\xff\xd8\xff":
        return _jpeg_size(data)
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return struct.unpack("<HH", data[6:10])
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP" and data[12:16] == b"VP8X":
        w = int.from_bytes(data[24:27], "little") + 1
        h = int.from_bytes(data[27:30], "little") + 1
        return w, h
    return 0, 0


def looks_like_image(data: bytes) -> bool:
    """Content-Type-қа сенбейміз: Wordwall CDN суретті
    application/octet-stream деп береді. Файлдың өз қолтаңбасын қараймыз."""
    return (data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n"
            or data[:6] in (b"GIF87a", b"GIF89a")
            or (data[:4] == b"RIFF" and data[8:12] == b"WEBP"))


def fetch(url: str, base: str, limit: int = 300_000) -> bytes:
    if url.startswith("/"):
        url = base.rstrip("/") + url
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read(limit)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv_path")
    ap.add_argument("--max-share", type=int, default=10,
                    help="бір суретке рұқсат етілген карточка саны")
    ap.add_argument("--base", default="https://ustazon.com",
                    help="салыстырмалы жолдар осыған қатысты шешіледі")
    args = ap.parse_args()

    rows = [(c, u.strip()) for c, u in csv.reader(open(args.csv_path)) if u.strip()]
    share = collections.Counter(u for _, u in rows)

    # Тексеруге тұратын күдіктілер: әр хосттан бір өкіл + жиі кездесетіндер
    seen_host: set[str] = set()
    suspects: set[str] = set()
    for u, n in share.items():
        host = u.split("/")[2] if "://" in u else ""
        if n > args.max_share:
            suspects.add(u)
        elif host not in seen_host:
            seen_host.add(host)
            suspects.add(u)

    verdict: dict[str, str] = {}
    for u in sorted(suspects):
        try:
            data = fetch(u, args.base)
        except Exception as exc:
            verdict[u] = f"ашылмады ({str(exc)[:38]})"
            continue
        if not looks_like_image(data):
            verdict[u] = "сурет емес"
            continue
        if len(data) < MIN_BYTES:
            verdict[u] = f"бос сурет ({len(data)} байт)"
            continue
        w, h = image_size(data)
        if w and h:
            if max(w, h) < MIN_SIDE:
                verdict[u] = f"тым кіші ({w}×{h})"
                continue
            if (w, h) in SOCIAL_CARD_SIZES:
                verdict[u] = f"жарнама карточкасы ({w}×{h})"
                continue
        if share[u] > args.max_share:
            verdict[u] = f"ортақ ({share[u]} карточкада) - шаблон/логотип"

    base = os.path.splitext(args.csv_path)[0]
    clean = [(c, u) for c, u in rows if u not in verdict]
    bad = [(c, u, verdict[u]) for c, u in rows if u in verdict]
    csv.writer(open(f"{base}.clean.csv", "w", newline="")).writerows(clean)
    csv.writer(open(f"{base}.rejected.csv", "w", newline="")).writerows(bad)

    print(f"  тексерілді : {len(rows)} жол, {len(share)} бірегей сурет")
    print(f"  желі арқылы: {len(suspects)} күдікті")
    print(f"  өтті       : {len(clean)}")
    print(f"  қабылданбады: {len(bad)}")
    for reason, n in collections.Counter(v for _, _, v in bad).most_common(8):
        print(f"      {n:5d}  {reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
