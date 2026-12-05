"""
Pours AI-generated slide data into a design template (.pptx).

A template is any PowerPoint file whose slide layouts carry the design
(background, decoration, fonts, colours) and placeholders. We keep the
template's master/layouts, drop whatever example slides it contains, then add
one slide per item using the matching layout:

    title        -> a layout with a (centre) title + subtitle
    content      -> a layout with a title + one body
    two_column   -> a layout with a title + two bodies
    image        -> treated as content (title + text); no picture fetching here

Layouts are recognised by their placeholders, not by name or index, so a
template made by hand in PowerPoint works as long as it has those layouts.
Text formatting is left to the layout - that is the point of a template.
"""
from io import BytesIO
from pathlib import Path

from lxml import etree
from pptx import Presentation
from pptx.enum.shapes import PP_PLACEHOLDER as P
from pptx.oxml.ns import qn
from pptx.util import Pt

TITLES = (P.TITLE, P.CENTER_TITLE)
BODIES = (P.BODY, P.OBJECT)


def _kinds(layout):
    return [ph.placeholder_format.type for ph in layout.placeholders]


def find_layouts(prs) -> dict:
    """Pick a layout per role. Prefers layouts named 'UstazOn · …' (our own
    templates), otherwise the first layout whose placeholders fit."""
    roles = {}
    named = {lay.name: lay for lay in prs.slide_layouts}
    for role, name in (("title", "UstazOn · Титул"), ("content", "UstazOn · Мазмұн"),
                       ("two", "UstazOn · Екі баған"), ("section", "UstazOn · Бөлім")):
        if name in named:
            roles[role] = named[name]
    for lay in prs.slide_layouts:
        k = _kinds(lay)
        bodies = sum(1 for x in k if x in BODIES)
        has_title = any(x in TITLES for x in k)
        if "title" not in roles and P.CENTER_TITLE in k and P.SUBTITLE in k:
            roles["title"] = lay
        if "content" not in roles and has_title and bodies == 1 and P.SUBTITLE not in k:
            roles["content"] = lay
        if "two" not in roles and has_title and bodies == 2:
            roles["two"] = lay
    if "content" not in roles:
        raise ValueError("Шаблонда «Тақырып және мәтін» макеті жоқ")
    roles.setdefault("title", roles["content"])
    roles.setdefault("two", roles["content"])
    return roles


def _drop_all_slides(prs):
    sld_ids = prs.slides._sldIdLst
    for sld_id in list(sld_ids):
        prs.part.drop_rel(sld_id.rId)
        sld_ids.remove(sld_id)


def _fit(ph, items):
    """Shrink long text ourselves. PowerPoint's own autofit (normAutofit) is
    not used: LibreOffice, which renders the classroom slide images, applies
    it unevenly and shrinks text that already fits."""
    body_pr = ph.text_frame._txBody.find(qn("a:bodyPr"))
    for child in list(body_pr):
        if child.tag in (qn("a:normAutofit"), qn("a:spAutoFit"), qn("a:noAutofit")):
            body_pr.remove(child)
    # explicit, or the master's autofit is inherited
    etree.SubElement(body_pr, qn("a:noAutofit"))
    chars = sum(len(i) for i in items)
    lines = len(items)
    width_in = (ph.width or 0) / 914400
    narrow = width_in and width_in < 7
    budget = 260 if narrow else 480
    if chars > budget * 1.6 or lines > 9:
        size = 14
    elif chars > budget or lines > 6:
        size = 16
    else:
        return
    for p in ph.text_frame.paragraphs:
        for r in p.runs:
            r.font.size = Pt(size)


def _set_lines(ph, items):
    if isinstance(items, str):
        items = [items]
    items = [str(i) for i in items if str(i).strip()]
    tf = ph.text_frame
    tf.clear()
    for n, item in enumerate(items or [""]):
        p = tf.paragraphs[0] if n == 0 else tf.add_paragraph()
        p.text = item
    _fit(ph, items)


def _placeholders(slide):
    title = next((ph for ph in slide.placeholders if ph.placeholder_format.type in TITLES), None)
    subtitle = next((ph for ph in slide.placeholders if ph.placeholder_format.type == P.SUBTITLE), None)
    bodies = sorted((ph for ph in slide.placeholders if ph.placeholder_format.type in BODIES),
                    key=lambda ph: (ph.left or 0, ph.top or 0))
    return title, subtitle, bodies


def _remove_empty(slide):
    for ph in list(slide.placeholders):
        if ph.has_text_frame and not ph.text_frame.text.strip():
            ph._element.getparent().remove(ph._element)


def fill_template(template_path: str | Path, data: dict) -> BytesIO:
    prs = Presentation(str(template_path))
    roles = find_layouts(prs)
    _drop_all_slides(prs)

    for item in data.get("slides", []):
        kind = item.get("type", "content")
        if kind == "title":
            slide = prs.slides.add_slide(roles["title"])
            title, subtitle, bodies = _placeholders(slide)
            if title:
                title.text = item.get("title", "")
            sub = item.get("subtitle", "")
            if subtitle:
                subtitle.text = sub
            elif bodies:
                _set_lines(bodies[0], sub)
        elif kind == "two_column":
            slide = prs.slides.add_slide(roles["two"])
            title, _, bodies = _placeholders(slide)
            if title:
                title.text = item.get("title", "")
            left, right = item.get("left_content", []), item.get("right_content", [])
            if len(bodies) >= 2:
                _set_lines(bodies[0], left)
                _set_lines(bodies[1], right)
            elif bodies:
                _set_lines(bodies[0], list(left) + list(right))
        else:  # content, image and anything unknown
            slide = prs.slides.add_slide(roles["content"])
            title, _, bodies = _placeholders(slide)
            if title:
                title.text = item.get("title", "")
            lines = item.get("content") or item.get("description") or item.get("text") or []
            if bodies:
                _set_lines(bodies[0], lines)
        _remove_empty(slide)

    out = BytesIO()
    prs.save(out)
    out.seek(0)
    return out
