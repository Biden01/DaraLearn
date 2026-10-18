"""Әр пәнге өз мұқабасын жасау.

Неге өзіміз жасаймыз: 17 пәннің бәрі бір Freepik сілтемесіне - балабақша
тәрбиешісінің суретіне - қарап тұрған. Математикаға да, Химияға да сол
сурет. Оның үстіне ол сыртқы hotlink: нобайлармен болған жағдай
қайталануы мүмкін, әрі лицензиясы бұлыңғыр.

Сондықтан SVG-ді өзіміз саламыз: файл өз серверімізде жатады, жүктелуі
лезде, кез келген экранда анық, ал түстер бренд палитрасымен үйлеседі.

Өлшемі 600×400, бірақ карточкада ол 2:1 болып қиылады, сондықтан негізгі
нысан ортада, жоғары-төменде бос орын қалдырылған.
"""
import os, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'media' / 'subject' / 'generated'
OUT.mkdir(parents=True, exist_ok=True)

def art(bg1, bg2, ink, soft, body):
    """Ортақ қаңқа: жұмсақ градиент фон + солғын геометрия + нысан."""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" width="600" height="400" role="img">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="{bg1}"/><stop offset="1" stop-color="{bg2}"/>
</linearGradient>
</defs>
<rect width="600" height="400" fill="url(#g)"/>
<circle cx="80" cy="60" r="110" fill="{soft}" opacity=".5"/>
<circle cx="540" cy="350" r="130" fill="{soft}" opacity=".45"/>
<g transform="translate(300 200)" fill="none" stroke="{ink}" stroke-width="9"
   stroke-linecap="round" stroke-linejoin="round">
{body}
</g>
</svg>'''

S = {}

# ── Балабақша: мұнара блоктар + жұлдыз
S['bala'] = art('#eef7f1', '#dcefe3', '#2f8450', '#c9e6d4', '''
<rect x="-96" y="6" width="74" height="74" rx="10"/>
<rect x="-10" y="6" width="74" height="74" rx="10"/>
<rect x="-53" y="-76" width="74" height="74" rx="10"/>
<path d="M78-92l12 26 28 3-21 20 6 28-25-14-25 14 6-28-21-20 28-3z"/>''')

# ── Бастауыш: қарындаш + әріптер
S['bastau'] = art('#fdf4e8', '#f8e8d2', '#a3680d', '#f3dcbb', '''
<path d="M-92 60L-70-14l86-86 44 44-86 86z"/>
<path d="M-70-14l44 44"/><path d="M-92 60l30-8"/>
<text x="20" y="54" font-family="Georgia,serif" font-size="80" font-weight="700"
      fill="#a3680d" stroke="none">Аа</text>''')

# ── Математика: амалдар
S['algebra,geometry'] = art('#eaf1fb', '#d8e6f8', '#2f6bbd', '#cadcf3', '''
<path d="M-96-54v72M-132-18h72"/>
<path d="M-18-6h72"/>
<path d="M92-56l56 56M148-56l-56 56"/>
<circle cx="-96" cy="62" r="7" fill="#2f6bbd" stroke="none"/>
<circle cx="-96" cy="96" r="7" fill="#2f6bbd" stroke="none"/>
<path d="M-128 79h64"/>''')

# ── Қазақ тілі | әдебиеті: ашық кітап + қалам
S['kaz,lit'] = art('#f3eefb', '#e6dcf6', '#6d4bbd', '#dcd0f0', '''
<path d="M-120 60V-44c40-22 80-22 120 0v104c-40-22-80-22-120 0z"/>
<path d="M120 60V-44c-40-22-80-22-120 0v104c40-22 80-22 120 0z"/>
<path d="M0 -44v104"/>''')

# ── Тарих: бағана + шиыршық
S['history_kaz,history_d'] = art('#faf0e6', '#f2e0cb', '#9a6b2f', '#eed9bd', '''
<path d="M-110 76h90M-104-56h78M-96-56v132M-34-56v132"/>
<path d="M-124-56h118l-59-34z"/>
<path d="M30 78c0-20 14-30 34-30h60V-54H64c-20 0-34 10-34 30z"/>
<path d="M58 6h50M58 36h50"/>''')

# ── Биология: жапырақ + жасушалар
S['bio'] = art('#eaf6ee', '#d6ecdf', '#1f7a4a', '#c6e4d2', '''
<path d="M-6 92C-104 20-72-82 56-96c10 104-56 160-62 188z"/>
<path d="M-4 88C16 24 38-28 56-92"/>
<path d="M-4 40C-36 24-56 2-62-26"/>
<path d="M8-16C34-32 52-54 58-82"/>''')

# ── Информатика: монитор + код
S['info'] = art('#eef0f3', '#dde2e8', '#3d4b5c', '#d2d9e1', '''
<rect x="-130" y="-86" width="260" height="160" rx="14"/>
<path d="M-40 110h80M0 74v36"/>
<path d="M-58-32l-30 26 30 26" stroke-width="11"/>
<path d="M58-32l30 26-30 26" stroke-width="11"/>
<path d="M14-40L-14 46" stroke-width="11"/>''')

# ── Физика: атом
S['phys'] = art('#ecedfb', '#dcdef6', '#4a52ab', '#d0d3f0', '''
<circle cx="0" cy="0" r="22" fill="#4a52ab" stroke="none"/>
<ellipse cx="0" cy="0" rx="130" ry="52"/>
<ellipse cx="0" cy="0" rx="130" ry="52" transform="rotate(60)"/>
<ellipse cx="0" cy="0" rx="130" ry="52" transform="rotate(120)"/>''')

# ── Химия: колба
S['chem'] = art('#eaf5f5', '#d6ebeb', '#1f7a7a', '#c6e3e3', '''
<path d="M-34-92v62l-74 118c-8 14 2 30 18 30h180c16 0 26-16 18-30L34-30v-62z"/>
<path d="M-48-92h96"/>
<path d="M-82 42h164"/>
<circle cx="-14" cy="74" r="12" fill="#1f7a7a" stroke="none"/>
<circle cx="34" cy="56" r="8" fill="#1f7a7a" stroke="none"/>''')

# ── Орыс тілі
S['rus'] = art('#fbeef0', '#f4dce1', '#b0455b', '#eecdd4', '''
<path d="M-120 60V-44c40-22 80-22 120 0v104c-40-22-80-22-120 0z"/>
<path d="M120 60V-44c-40-22-80-22-120 0v104c40-22 80-22 120 0z"/>
<text x="0" y="16" text-anchor="middle" font-family="Georgia,serif" font-size="60"
      font-weight="700" fill="#b0455b" stroke="none">Рр</text>''')

# ── Ағылшын тілі: сөйлеу көпіршігі + Aa
S['eng'] = art('#eaf1fb', '#d6e4f6', '#2f6bbd', '#c8dcf2', '''
<path d="M-130-80h260v140H-10l-58 52V60h-62z"/>
<text x="0" y="12" text-anchor="middle" font-family="Georgia,serif" font-size="78"
      font-weight="700" fill="#2f6bbd" stroke="none">Aa</text>''')

# ── Еңбек: балға + кілт
S['enbek'] = art('#f6f0e8', '#ebe0d0', '#8a6334', '#e2d3bd', '''
<circle cx="-48" cy="-16" r="62"/>
<circle cx="-48" cy="-16" r="24"/>
<path d="M14 -16L34 -16"/>
<path d="M-4 28L10 42"/>
<path d="M-48 46L-48 66"/>
<path d="M-92 28L-106 42"/>
<path d="M-110 -16L-130 -16"/>
<path d="M-92 -60L-106 -74"/>
<path d="M-48 -78L-48 -98"/>
<path d="M-4 -60L10 -74"/>
<circle cx="78" cy="70" r="38"/>
<circle cx="78" cy="70" r="14"/>
<path d="M116 70L136 70"/>
<path d="M102 100L114 115"/>
<path d="M70 107L65 127"/>
<path d="M44 86L26 95"/>
<path d="M44 54L26 45"/>
<path d="M70 33L65 13"/>
<path d="M102 40L114 25"/>''')

# ── Геометрия: үшбұрыш + циркуль
S['GEOM'] = art('#eef0f3', '#dce1e7', '#3d4b5c', '#d0d7df', '''
<path d="M-122 76h180L-32-74z"/>
<path d="M-122 76l70-40"/>
<circle cx="86" cy="-70" r="12"/>
<path d="M86-58L44 86M86-58l42 144"/>
<path d="M58 30h56"/>''')

# ── Қазақ тілі: Әә
S['ҚАЗ'] = art('#eef7f1', '#d9eee2', '#2f8450', '#c6e5d3', '''
<path d="M-124 60V-44c40-22 80-22 120 0v104c-40-22-80-22-120 0z"/>
<path d="M116 60V-44c-40-22-80-22-120 0v104c40-22 80-22 120 0z"/>
<text x="0" y="18" text-anchor="middle" font-family="Georgia,serif" font-size="60"
      font-weight="700" fill="#2f8450" stroke="none">Әә</text>''')

# ── Қазақ әдебиеті: қауырсын қалам + кітап
S['ҚАЗ_17'] = art('#f7eff6', '#edddf0', '#91408a', '#e4cfe4', '''
<path d="M-122 70V-40c38-20 76-20 114 0v110c-38-20-76-20-114 0z"/>
<path d="M-8-40v110"/>
<path d="M126-96c-70 18-104 70-114 128 36-6 96-40 114-128z"/>
<path d="M12 50C40 6 74-22 112-74"/>''')

# ── Қазақстан тарихы: шаңырақ
S['history_kaz'] = art('#eaf6ee', '#d4ecdf', '#1f7a4a', '#c2e3d1', '''
<circle cx="0" cy="-26" r="62"/>
<path d="M-62-26h124M0-88v124"/>
<path d="M-44-70l88 88M44-70l-88 88"/>
<path d="M-128 96c0-62 54-112 128-112s128 50 128 112"/>
<path d="M-128 96h256"/>''')

# ── Дүниежүзі тарих: глобус
S['history_d'] = art('#eaf1fb', '#d4e4f6', '#2f6bbd', '#c2dcf2', '''
<circle cx="0" cy="0" r="106"/>
<path d="M-106 0h212"/>
<ellipse cx="0" cy="0" rx="50" ry="106"/>
<path d="M-92-52h184M-92 52h184"/>''')

for code, svg in S.items():
    safe = code.replace(',', '_').replace('|', '_')
    (OUT / f'{safe}.svg').write_text(svg, encoding='utf-8')
print(f"  жасалды: {len(S)} SVG → {OUT}")
for f in sorted(os.listdir(OUT))[:4]:
    print(f"    {f}  {os.path.getsize(OUT/f)} байт")
