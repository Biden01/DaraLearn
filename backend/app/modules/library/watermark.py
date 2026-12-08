"""Знак DaraUstaz на слайдах презентаций, сделанных ИИ.

На каждом слайде — небольшая полупрозрачная плашка «[DU] DaraUstaz × ФИО учителя» (высота ≈2% слайда,
ширина по длине текста; длинное ФИО сокращается до «Фамилия И. О.»). Угол выбирается
для каждого слайда свой: тот, где нет текста, картинок и таблиц слайда (правый нижний → правый верхний →
левый нижний → левый верхний); при равенстве — где меньше декора шаблона. Знак ставится в .pptx, поэтому
он есть и в скачанном файле, и на картинках слайдов при показе в классе. Свои загруженные PDF/PPTX учителя
не трогаем — только то, что собрал DaraUstaz (present_editor.build).
"""
from io import BytesIO
from pathlib import Path

from lxml import etree
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_SHAPE_TYPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Pt

MARK = Path(__file__).with_name("assets") / "du-mark.png"
NAME = "DaraUstaz watermark"
TEXT = "DaraUstaz"
INK = RGBColor(0x1E, 0x2A, 0x4A)
CORNERS = ("br", "tr", "bl", "tl")
MAX_NAME = 28  # длиннее — «Фамилия И. О.»


def author_label(name: str | None) -> str:
    parts = " ".join((name or "").split()).split(" ")
    full = " ".join(p for p in parts if p)
    if len(full) <= MAX_NAME or len(parts) < 2:
        return full[:MAX_NAME + 4]
    return " ".join([parts[0][:MAX_NAME]] + [p[0].upper() + "." for p in parts[1:] if p])


def _font_pt(h: int) -> float:
    return max(7, round(h / 12700 * 0.46))


def _width(h: int, author: str) -> int:
    """Ширина плашки по тексту: иконка + «DaraUstaz» (жирный) + « × имя»."""
    pt = _font_pt(h)
    text_pt = len(TEXT) * pt * 0.62 + (len(author) + 3) * pt * 0.55 if author else len(TEXT) * pt * 0.62
    pad = int(h * 0.16)
    return pad + (h - 2 * pad) + int(h * 0.18) + int(text_pt * 12700) + int(h * 0.36)


def _alpha(color_el, pct: int) -> None:
    """Прозрачность заливки/текста: <a:alpha val="80000"/> внутри <a:srgbClr>."""
    a = etree.SubElement(color_el, qn("a:alpha"))
    a.set("val", str(pct * 1000))


def _box(s) -> tuple[int, int, int, int] | None:
    if s.left is None or s.top is None or s.width is None or s.height is None:
        return None
    return int(s.left), int(s.top), int(s.left + s.width), int(s.top + s.height)


def _hits(a, b) -> bool:
    return a[0] < b[2] and a[2] > b[0] and a[1] < b[3] and a[3] > b[1]


def _is_content(s) -> bool:
    """Что нельзя закрывать: текст, картинки, таблицы, диаграммы."""
    if s.shape_type in (MSO_SHAPE_TYPE.PICTURE, MSO_SHAPE_TYPE.TABLE, MSO_SHAPE_TYPE.CHART, MSO_SHAPE_TYPE.GROUP):
        return True
    if getattr(s, "has_graphic_frame", False):
        return True
    return bool(s.has_text_frame and s.text_frame.text.strip())


def _text_box(s, box, H):
    """Текстовое поле обычно выше, чем его текст: прижатый к верху текст занимает лишь часть рамки.
    Оцениваем реальную высоту по числу строк, чтобы большая рамка «содержимого» не занимала все углы."""
    if not s.has_text_frame or s.shape_type == MSO_SHAPE_TYPE.PICTURE:
        return box
    tf = s.text_frame
    anchor = tf.vertical_anchor
    if anchor not in (None, MSO_ANCHOR.TOP):
        return box
    width_in = max(1.0, (box[2] - box[0]) / 914400)
    height_pt = 0.0
    for p in tf.paragraphs:
        txt = "".join(r.text for r in p.runs) or p.text
        sz = next((r.font.size.pt for r in p.runs if r.font.size), None) or (p.font.size.pt if p.font.size else 20)
        per_line = max(10, int(width_in * 72 / (sz * 0.55)))
        height_pt += max(1, -(-len(txt) // per_line)) * sz * 1.3
    est = int(height_pt / 72 * 914400) + int(0.35 * 914400)
    return box[0], box[1], box[2], min(box[3], box[1] + est)


def _place(slide, W, H, w, h, m):
    spots = {"br": (W - m - w, H - m - h), "tr": (W - m - w, m), "bl": (m, H - m - h), "tl": (m, m)}
    content, decor = [], []
    for s in slide.shapes:
        b = _box(s)
        if not b or (b[2] - b[0]) * (b[3] - b[1]) > 0.45 * W * H:
            continue  # фон во весь слайд не считаем
        if _is_content(s):
            content.append(_text_box(s, b, H))
        else:
            decor.append(b)
    for s in list(slide.slide_layout.shapes) + list(slide.slide_layout.slide_master.shapes):
        if s.is_placeholder:
            continue  # пустые плейсхолдеры макета на слайде не видны
        b = _box(s)
        if b and (b[2] - b[0]) * (b[3] - b[1]) <= 0.45 * W * H:
            (content if _is_content(s) else decor).append(b)

    def score(k):
        x, y = spots[k]
        r = (x, y, x + w, y + h)
        return (sum(_hits(r, c) for c in content) * 100 + sum(_hits(r, d) for d in decor), CORNERS.index(k))

    return spots[min(CORNERS, key=score)]


def _stamp(slide, x, y, w, h, author: str = "") -> None:
    pill = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    pill.name = NAME
    pill.adjustments[0] = 0.5
    pill.shadow.inherit = False
    pill.fill.solid()
    pill.fill.fore_color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    _alpha(pill._element.spPr.find(qn("a:solidFill")).find(qn("a:srgbClr")), 78)
    pill.line.fill.background()

    pad = int(h * 0.16)
    icon = h - 2 * pad
    tf = pill.text_frame
    tf.margin_left = pad + icon + int(h * 0.18)
    tf.margin_right = int(h * 0.32)
    tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.word_wrap = False
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    r = p.add_run()
    r.text = TEXT
    f = r.font
    f.size = Pt(_font_pt(h))
    f.bold = True
    f.color.rgb = INK
    _alpha(r._r.find(qn("a:rPr")).find(qn("a:solidFill")).find(qn("a:srgbClr")), 80)
    if author:
        r2 = p.add_run()
        r2.text = f"  ×  {author}"
        f2 = r2.font
        f2.size = Pt(_font_pt(h))
        f2.bold = False
        f2.color.rgb = INK
        _alpha(r2._r.find(qn("a:rPr")).find(qn("a:solidFill")).find(qn("a:srgbClr")), 70)

    pic = slide.shapes.add_picture(str(MARK), x + pad, y + pad, icon, icon)
    pic.name = NAME + " logo"
    blip = pic._element.find(".//" + qn("a:blip"))
    a = etree.SubElement(blip, qn("a:alphaModFix"))
    a.set("amt", "88000")


def add_watermark(pptx: BytesIO, author: str | None = None) -> BytesIO:
    """author — ФИО учителя, сделавшего презентацию (User.name); пусто — только «DaraUstaz»."""
    prs = Presentation(pptx)
    W, H = int(prs.slide_width), int(prs.slide_height)
    author = author_label(author)
    h = int(W * 0.092 * 0.24)
    w = min(_width(h, author), int(W * 0.32))
    m = int(min(W, H) * 0.028)
    for slide in prs.slides:
        if any(s.name == NAME for s in slide.shapes):
            continue
        x, y = _place(slide, W, H, w, h, m)
        _stamp(slide, x, y, w, h, author)
    out = BytesIO()
    prs.save(out)
    out.seek(0)
    return out
