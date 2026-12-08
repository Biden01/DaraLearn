"""Знак DaraUstaz × ФИО: на каждом слайде ровно один, в свободном углу, не поверх текста; повторно не ставится."""
from pptx import Presentation

from app.modules.library.present_editor import normalize, plain_pptx
from app.modules.library.watermark import NAME, add_watermark, author_label

DATA = normalize({"title": "T", "slides": [
    {"type": "title", "title": "Фотосинтез", "subtitle": "7-сынып"},
    {"type": "content", "title": "Не?", "content": ["бір", "екі", "үш"]},
    {"type": "two_column", "title": "Екі", "left_content": ["a"], "right_content": ["b"]},
]})


def _marks(prs):
    return [[s for s in sl.shapes if s.name == NAME] for sl in prs.slides]


def test_every_slide_marked_in_free_corner():
    prs = Presentation(add_watermark(plain_pptx(DATA)))
    W, H = prs.slide_width, prs.slide_height
    for sl, marks in zip(prs.slides, _marks(prs)):
        assert len(marks) == 1
        m = marks[0]
        assert m.text_frame.text == "DaraUstaz"
        assert m.width < W * 0.13 and m.left + m.width <= W and m.top + m.height <= H
        for s in sl.shapes:
            if s.name.startswith(NAME) or not (s.has_text_frame and s.text_frame.text.strip()):
                continue
            # знак не налезает на заголовок/текст слайда (по оценке реальной высоты текста)
            assert not (m.top < s.top + s.height and s.top < m.top + m.height
                        and m.left < s.left + s.width and s.left < m.left + m.width) or s.top + Emu_text(s) < m.top


def Emu_text(s):
    from app.modules.library.watermark import _text_box
    b = (int(s.left), int(s.top), int(s.left + s.width), int(s.top + s.height))
    return _text_box(s, b, 0)[3] - b[1]


def test_not_marked_twice():
    once = add_watermark(plain_pptx(DATA))
    twice = Presentation(add_watermark(once))
    assert all(len(m) == 1 for m in _marks(twice))


def test_author_in_mark():
    prs = Presentation(add_watermark(plain_pptx(DATA), "Аманова Айгүл"))
    for marks in _marks(prs):
        assert marks[0].text_frame.text == "DaraUstaz  ×  Аманова Айгүл"
        assert marks[0].width <= prs.slide_width * 0.32


def test_author_label_shortens_long_names():
    assert author_label("  Аманова   Айгүл ") == "Аманова Айгүл"
    assert author_label("Нұрмағанбетова Гүлжаһан Сейітқалиқызы") == "Нұрмағанбетова Г. С."
    assert author_label(None) == ""
