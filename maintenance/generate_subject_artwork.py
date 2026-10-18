#!/usr/bin/env python3
"""Әр пәнге өз мұқабасын салу.

Неге өзіміз саламыз: каталогтағы 17 пәннің бәрі бір Freepik сілтемесіне -
балабақша тәрбиешісінің суретіне - қарап тұрған, Математика мен Химия да
соның ішінде. Оның үстіне ол сыртқы hotlink: дәл сондай сілтемелер
нобайларда қалай сынғыш болғанын жаңа ғана көрдік, әрі бөтен сайттың
суретін осылай пайдаланудың лицензиясы бұлыңғыр.

Файлдар media/subject/generated/ ішіне жазылады. media/ қалтасы git-те
бақыланбайды, сондықтан репозиторийде осы скрипт сақталады: оны қайта
іске қосса, 17 файл бірдей қалпында жасалады.

КОМПОЗИЦИЯ. Сурет 600×400 болып сақталады, бірақ карточкада ол 390×200
болып, яғни 2:1 етіп ҚИЫЛАДЫ. Сондықтан негізгі нысан ортадағы 200
пиксельдік белдеуге сыюы керек - әйтпесе асты-үсті кесіледі. Әр көрініс
`scale()` арқылы соған келтірілген.
"""
import math
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'media' / 'subject' / 'generated'


def scene(bg1: str, bg2: str, blob: str, body: str) -> str:
    """Ортақ қаңқа: жұмсақ градиент + фондағы дөңгелектер + көрініс."""
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" '
        'width="600" height="400">\n'
        '<defs><linearGradient id="bg" x1="0" y1="0" x2=".4" y2="1">'
        f'<stop offset="0" stop-color="{bg1}"/>'
        f'<stop offset="1" stop-color="{bg2}"/></linearGradient></defs>\n'
        '<rect width="600" height="400" fill="url(#bg)"/>\n'
        f'<circle cx="66" cy="54" r="118" fill="{blob}" opacity=".55"/>\n'
        f'<circle cx="548" cy="356" r="140" fill="{blob}" opacity=".45"/>\n'
        f'<circle cx="498" cy="60" r="26" fill="{blob}" opacity=".7"/>\n'
        f'<circle cx="86" cy="340" r="16" fill="{blob}" opacity=".7"/>\n'
        f'{body}\n</svg>'
    )


def gear(cx: int, cy: int, r: int, teeth: int, ink: str, fill: str) -> str:
    spokes = []
    for i in range(teeth):
        a = 2 * math.pi * i / teeth
        x1, y1 = cx + math.cos(a) * (r - 4), cy + math.sin(a) * (r - 4)
        x2, y2 = cx + math.cos(a) * (r + 22), cy + math.sin(a) * (r + 22)
        spokes.append(f'<path d="M{x1:.0f} {y1:.0f}L{x2:.0f} {y2:.0f}"/>')
    return (
        f'<g stroke="{ink}" stroke-width="15" stroke-linecap="round">{"".join(spokes)}</g>'
        f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" stroke="{ink}" stroke-width="12"/>'
        f'<circle cx="{cx}" cy="{cy}" r="{r // 3}" fill="#ffffff" stroke="{ink}" stroke-width="10"/>'
    )


def book(ink: str, tint: str, label: str = '', label_size: int = 66) -> str:
    """Ашық кітап: екі бет + омыртқа, қаласа ортасында әріп."""
    # Әріп омыртқаның үстінде тұрса екіге бөлініп көрінеді, сондықтан
    # оны сол беттің ортасына қоямыз.
    text = (
        f'<text x="-68" y="18" text-anchor="middle" font-family="Georgia,serif" '
        f'font-size="{label_size}" font-weight="700" fill="{ink}">{label}</text>'
        if label else ''
    )
    return (
        f'<path d="M-134 62V-48c42-24 84-24 126 0v110c-42-24-84-24-126 0z" fill="#ffffff"/>'
        f'<path d="M134 62V-48c-42-24-84-24-126 0v110c42-24 84-24 126 0z" fill="#ffffff"/>'
        f'<path d="M-134 62V-48c42-24 84-24 126 0v110c-42-24-84-24-126 0z" fill="{tint}" opacity=".35"/>'
        f'<g fill="none" stroke="{ink}" stroke-width="11" stroke-linejoin="round">'
        f'<path d="M-134 62V-48c42-24 84-24 126 0v110c-42-24-84-24-126 0z"/>'
        f'<path d="M134 62V-48c-42-24-84-24-126 0v110c42-24 84-24 126 0z"/></g>'
        f'{text}'
    )


S: dict[str, str] = {}

# ── Балабақша: әріпті текшелер + доп
S['bala'] = scene('#eef7f1', '#dcefe3', '#c9e6d4', f'''
<g transform="translate(296 200) scale(.78)">
  <rect x="-130" y="-4" width="92" height="92" rx="14" fill="#ffffff" stroke="#2f8450" stroke-width="11"/>
  <rect x="-26" y="-4" width="92" height="92" rx="14" fill="#2f8450" opacity=".2"/>
  <rect x="-26" y="-4" width="92" height="92" rx="14" fill="none" stroke="#2f8450" stroke-width="11"/>
  <rect x="-78" y="-104" width="92" height="92" rx="14" fill="#ffffff" stroke="#2f8450" stroke-width="11"/>
  <text x="-84" y="62" font-family="Georgia,serif" font-size="56" font-weight="700" fill="#2f8450">А</text>
  <text x="20" y="62" font-family="Georgia,serif" font-size="56" font-weight="700" fill="#2f8450">Б</text>
  <text x="-32" y="-38" font-family="Georgia,serif" font-size="56" font-weight="700" fill="#2f8450">В</text>
  <circle cx="128" cy="-46" r="40" fill="#f6b73c"/>
  <path d="M88-46h80M128-86v80" stroke="#b97f12" stroke-width="7" stroke-linecap="round"/>
</g>''')

# ── Бастауыш: дәптер + қарындаш
S['bastau'] = scene('#fdf5ea', '#f8e7d0', '#f1dcbd', '''
<g transform="translate(286 200) scale(.76)">
  <rect x="-126" y="-110" width="236" height="216" rx="16" fill="#ffffff" stroke="#a3680d" stroke-width="11"/>
  <path d="M-72-110v216" stroke="#a3680d" stroke-width="7" opacity=".5"/>
  <g stroke="#a3680d" stroke-width="9" stroke-linecap="round" opacity=".75">
    <path d="M-40-48h118M-40 2h118M-40 52h74"/>
  </g>
  <text x="-116" y="-50" font-family="Georgia,serif" font-size="52" font-weight="700" fill="#a3680d">Aa</text>
</g>
<g transform="translate(452 258) rotate(-28) scale(.82)">
  <rect x="-20" y="-96" width="40" height="150" rx="9" fill="#f6b73c" stroke="#b97f12" stroke-width="9"/>
  <path d="M-20 54h40l-20 44z" fill="#ffffff" stroke="#b97f12" stroke-width="9" stroke-linejoin="round"/>
</g>''')

# ── Математика: тақта + амалдар + сызғыш
S['algebra,geometry'] = scene('#eef3fc', '#dde8f8', '#c9dcf4', '''
<g transform="translate(300 200) scale(.74)">
  <rect x="-168" y="-116" width="336" height="212" rx="16" fill="#ffffff"/>
  <rect x="-168" y="-116" width="336" height="42" rx="16" fill="#2f6bbd" opacity=".12"/>
  <rect x="-168" y="-116" width="336" height="212" rx="16" fill="none" stroke="#2f6bbd" stroke-width="11"/>
  <g stroke="#2f6bbd" stroke-width="13" stroke-linecap="round" fill="none">
    <path d="M-110-10h56M-82-38v56"/><path d="M-14-10h56"/>
    <path d="M86-40l44 44M130-40l-44 44"/>
  </g>
  <g fill="#2f6bbd"><circle cx="-96" cy="56" r="8"/><circle cx="-62" cy="56" r="8"/><circle cx="-28" cy="56" r="8"/></g>
  <rect x="24" y="44" width="124" height="24" rx="12" fill="#2f6bbd" opacity=".25"/>
</g>
<g transform="translate(470 272) rotate(-24) scale(.8)">
  <rect x="-16" y="-70" width="32" height="140" rx="8" fill="#f6b73c" stroke="#b97f12" stroke-width="7"/>
  <g stroke="#b97f12" stroke-width="5" stroke-linecap="round">
    <path d="M-16-42h14M-16-14h14M-16 14h14M-16 42h14"/></g>
</g>''')

# ── Қазақ тілі | әдебиеті: кітап + бетбелгі
S['kaz,lit'] = scene('#f4eefc', '#e7ddf7', '#dbcff1', f'''
<g transform="translate(300 198) scale(.8)">{book('#6d4bbd', '#6d4bbd')}
  <path d="M74-56h34v104l-17-18-17 18z" fill="#f6b73c" stroke="#b97f12" stroke-width="8" stroke-linejoin="round"/>
</g>''')

# ── Тарих: бағана + шиыршық
S['history_kaz,history_d'] = scene('#fbf2e8', '#f3e2cd', '#eed9bd', '''
<g transform="translate(276 200) scale(.8)">
  <path d="M-130-60h130l-65-42z" fill="#ffffff" stroke="#9a6b2f" stroke-width="11" stroke-linejoin="round"/>
  <rect x="-108" y="-60" width="86" height="140" fill="#ffffff" stroke="#9a6b2f" stroke-width="11"/>
  <path d="M-86-60v140M-44-60v140" stroke="#9a6b2f" stroke-width="8" opacity=".6"/>
  <rect x="-128" y="80" width="126" height="22" rx="6" fill="#9a6b2f" opacity=".25"/>
  <path d="M32 86c0-22 16-34 38-34h78V-62H70c-22 0-38 12-38 34z"
        fill="#ffffff" stroke="#9a6b2f" stroke-width="11" stroke-linejoin="round"/>
  <g stroke="#9a6b2f" stroke-width="8" stroke-linecap="round" opacity=".7">
    <path d="M62-14h66M62 16h66"/></g>
</g>''')

# ── Биология: жапырақ + өскін
S['bio'] = scene('#edf7f0', '#d9eee1', '#c6e5d2', '''
<g transform="translate(296 200) scale(.78)">
  <path d="M-10 104C-128 22-88-104 62-120c12 122-58 186-72 224z" fill="#3aa06a" opacity=".25"/>
  <path d="M-10 104C-128 22-88-104 62-120c12 122-58 186-72 224z"
        fill="none" stroke="#1f7a4a" stroke-width="12" stroke-linejoin="round"/>
  <path d="M-8 98C14 28 38-30 60-116" fill="none" stroke="#1f7a4a" stroke-width="10" stroke-linecap="round"/>
  <g stroke="#1f7a4a" stroke-width="8" stroke-linecap="round" fill="none" opacity=".8">
    <path d="M-2 56C-32 40-50 20-58-6"/>
    <path d="M6 16C-18 6-34-10-42-32"/>
    <path d="M18-28C34-44 46-62 52-84"/></g>
</g>
<g transform="translate(146 276) scale(.88)">
  <path d="M0 44V-10" stroke="#1f7a4a" stroke-width="10" stroke-linecap="round"/>
  <path d="M0-8c-30 0-44-18-46-40 26-4 44 12 46 40z" fill="#3aa06a" opacity=".55"/>
  <path d="M0-8c30-4 42-24 42-46-26-2-42 16-42 46z" fill="#3aa06a" opacity=".8"/>
</g>''')

# ── Информатика: монитор + код
S['info'] = scene('#eff1f4', '#dee3e9', '#d2d9e1', '''
<g transform="translate(300 196) scale(.78)">
  <rect x="-156" y="-110" width="312" height="190" rx="16" fill="#ffffff" stroke="#3d4b5c" stroke-width="12"/>
  <rect x="-156" y="-110" width="312" height="38" rx="16" fill="#3d4b5c" opacity=".14"/>
  <g fill="#3d4b5c" opacity=".55"><circle cx="-128" cy="-91" r="8"/><circle cx="-102" cy="-91" r="8"/><circle cx="-76" cy="-91" r="8"/></g>
  <g fill="none" stroke="#3d4b5c" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-66-22l-34 28 34 28"/><path d="M66-22l34 28-34 28"/><path d="M18-38L-18 50"/></g>
  <path d="M-44 118h88M0 80v38" stroke="#3d4b5c" stroke-width="13" stroke-linecap="round" fill="none"/>
</g>''')

# ── Физика: атом
S['phys'] = scene('#eff0fc', '#dee0f7', '#d0d3f0', '''
<g transform="translate(300 200) scale(.82)">
  <g fill="none" stroke="#4a52ab" stroke-width="11">
    <ellipse cx="0" cy="0" rx="128" ry="52"/>
    <ellipse cx="0" cy="0" rx="128" ry="52" transform="rotate(60)"/>
    <ellipse cx="0" cy="0" rx="128" ry="52" transform="rotate(120)"/>
  </g>
  <circle cx="0" cy="0" r="30" fill="#4a52ab"/>
  <circle cx="0" cy="0" r="30" fill="none" stroke="#ffffff" stroke-width="7"/>
  <circle cx="110" cy="-34" r="15" fill="#f6b73c" stroke="#b97f12" stroke-width="6"/>
  <circle cx="-74" cy="80" r="13" fill="#f6b73c" stroke="#b97f12" stroke-width="6"/>
</g>''')

# ── Химия: колба + молекула
S['chem'] = scene('#ebf6f5', '#d7ecea', '#c3e3e0', '''
<g transform="translate(292 202) scale(.72)">
  <path d="M-36-118v70l-92 146c-12 20 2 44 26 44h204c24 0 38-24 26-44L36-48v-70z"
        fill="#ffffff" stroke="#1f7a7a" stroke-width="12" stroke-linejoin="round"/>
  <path d="M-108 44h216l32 54c12 20-2 44-26 44H-114c-24 0-38-24-26-44z" fill="#2fb3a6" opacity=".6"/>
  <path d="M-54-124h108" stroke="#1f7a7a" stroke-width="14" stroke-linecap="round"/>
  <circle cx="-40" cy="88" r="13" fill="#ffffff" opacity=".8"/>
  <circle cx="18" cy="110" r="9" fill="#ffffff" opacity=".8"/>
  <circle cx="62" cy="80" r="7" fill="#ffffff" opacity=".8"/>
</g>
<g transform="translate(456 136) scale(.85)" fill="none" stroke="#1f7a7a" stroke-width="9" opacity=".7">
  <path d="M14-8l20-12M12 12l20 14"/>
  <circle cx="0" cy="0" r="16" fill="#ffffff"/><circle cx="46" cy="-28" r="12" fill="#ffffff"/>
  <circle cx="40" cy="34" r="10" fill="#ffffff"/>
</g>''')

# ── Орыс тілі
S['rus'] = scene('#fceff1', '#f5dee2', '#efcfd5', f'''
<g transform="translate(300 198) scale(.8)">{book('#b0455b', '#b0455b', 'Рр', 62)}</g>''')

# ── Ағылшын тілі: сөйлеу көпіршіктері
S['eng'] = scene('#eef3fc', '#dbe7f8', '#c8dcf2', '''
<g transform="translate(286 196) scale(.78)">
  <path d="M-150-96h300v152H-16l-62 54V56h-72z" fill="#ffffff" stroke="#2f6bbd" stroke-width="12" stroke-linejoin="round"/>
  <text x="0" y="6" text-anchor="middle" font-family="Georgia,serif" font-size="80" font-weight="700" fill="#2f6bbd">Aa</text>
</g>
<g transform="translate(466 272) scale(.6)">
  <path d="M-80-54h160v96H10l-34 32V42h-56z" fill="#f6b73c" stroke="#b97f12" stroke-width="12" stroke-linejoin="round"/>
  <g fill="#b97f12"><circle cx="-34" cy="-6" r="9"/><circle cx="0" cy="-6" r="9"/><circle cx="34" cy="-6" r="9"/></g>
</g>''')

# ── Еңбек: тісті дөңгелектер
S['enbek'] = scene('#f8f1e8', '#ece1d0', '#e2d3bd', f'''
<g transform="translate(286 196) scale(.74)">{gear(-44, -14, 70, 8, '#8a6334', '#ffffff')}</g>
<g transform="translate(286 196) scale(.74)">{gear(96, 84, 44, 7, '#8a6334', '#f6b73c')}</g>''')

# ── Геометрия: үшбұрыш + циркуль
S['GEOM'] = scene('#eff1f4', '#dce2e8', '#d0d7df', '''
<g transform="translate(286 200) scale(.78)">
  <path d="M-140 92h206L-44-82z" fill="#ffffff" stroke="#3d4b5c" stroke-width="12" stroke-linejoin="round"/>
  <path d="M-112 92a28 28 0 0 1 28-28" fill="none" stroke="#3d4b5c" stroke-width="8" opacity=".7"/>
</g>
<g transform="translate(428 206) scale(.78)" fill="none" stroke="#3d4b5c" stroke-width="12" stroke-linecap="round">
  <circle cx="0" cy="-92" r="14" fill="#f6b73c" stroke="#b97f12"/>
  <path d="M0-78L-44 92M0-78l44 170"/>
  <path d="M-28 22h56"/>
</g>''')

# ── Қазақ тілі
S['ҚАЗ'] = scene('#eef7f1', '#d9eee2', '#c6e5d3', f'''
<g transform="translate(300 198) scale(.8)">{book('#2f8450', '#2f8450', 'Әә', 62)}</g>''')

# ── Қазақ әдебиеті: кітап + қауырсын
S['ҚАЗ_17'] = scene('#f8eff7', '#eedef1', '#e4cfe4', f'''
<g transform="translate(268 200) scale(.74)">{book('#91408a', '#91408a')}</g>
<g transform="translate(452 192) scale(.78)">
  <path d="M74-104c-80 20-118 80-130 146 42-6 110-46 130-146z" fill="#ffffff" stroke="#91408a" stroke-width="11" stroke-linejoin="round"/>
  <path d="M-56 42C-22-10 24-50 66-96" fill="none" stroke="#91408a" stroke-width="9" stroke-linecap="round"/>
  <path d="M-56 42l-30 50" stroke="#91408a" stroke-width="11" stroke-linecap="round"/>
</g>''')

# ── Қазақстан тарихы: киіз үй + шаңырақ
S['history_kaz'] = scene('#edf7f0', '#d7eee0', '#c4e4d2', '''
<g transform="translate(300 202) scale(.72)">
  <!-- кереге: тік қабырға -->
  <path d="M-156 110V26h312v84z" fill="#ffffff" stroke="#1f7a4a" stroke-width="12" stroke-linejoin="round"/>
  <!-- уық: күмбез -->
  <path d="M-156 26Q0-128 156 26" fill="#ffffff" stroke="#1f7a4a" stroke-width="12" stroke-linejoin="round"/>
  <!-- уық сүйеніштері: шаңырақтан керегеге қарай -->
  <g stroke="#1f7a4a" stroke-width="7" stroke-linecap="round" opacity=".55">
    <path d="M35-31L120 26"/><path d="M26-21L62 26"/><path d="M0-12V26"/>
    <path d="M-26-21L-62 26"/><path d="M-35-31L-120 26"/>
  </g>
  <!-- кереге торы -->
  <g stroke="#1f7a4a" stroke-width="6" stroke-linecap="round" opacity=".35">
    <path d="M-156 26h312"/><path d="M-100 26v84M-50 26v84M50 26v84M100 26v84"/>
  </g>
  <!-- есік -->
  <path d="M-34 110V62a34 34 0 0 1 68 0v48z" fill="#1f7a4a" opacity=".16"/>
  <path d="M-34 110V62a34 34 0 0 1 68 0v48" fill="none" stroke="#1f7a4a" stroke-width="10" stroke-linejoin="round"/>
  <!-- шаңырақ -->
  <circle cx="0" cy="-54" r="44" fill="#ffffff" stroke="#1f7a4a" stroke-width="12"/>
  <g stroke="#1f7a4a" stroke-width="7" stroke-linecap="round">
    <path d="M-44-54h88M0-98v88M-31-85l62 62M31-85l-62 62"/>
  </g>
  <!-- жер сызығы -->
  <rect x="-176" y="108" width="352" height="18" rx="7" fill="#1f7a4a" opacity=".28"/>
</g>''')

# ── Дүниежүзі тарих: глобус + тұғыр
S['history_d'] = scene('#eef3fc', '#d9e6f8', '#c6dcf4', '''
<g transform="translate(300 192) scale(.78)">
  <circle cx="0" cy="-14" r="112" fill="#ffffff" stroke="#2f6bbd" stroke-width="12"/>
  <g fill="none" stroke="#2f6bbd" stroke-width="9" opacity=".75">
    <path d="M-112-14h224"/><ellipse cx="0" cy="-14" rx="52" ry="112"/>
    <path d="M-96-70h192M-96 42h192"/></g>
  <path d="M-56-40c22-18 48-10 62 8 14 18 44 12 54-8" fill="none" stroke="#2f6bbd" stroke-width="10"
        stroke-linecap="round" opacity=".55"/>
  <path d="M0 98v34M-48 132h96" stroke="#2f6bbd" stroke-width="13" stroke-linecap="round" fill="none"/>
</g>''')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for code, svg in S.items():
        (OUT / f'{code.replace(",", "_")}.svg').write_text(svg, encoding='utf-8')
    print(f'  жасалды: {len(S)} SVG → {OUT}')


if __name__ == '__main__':
    main()
