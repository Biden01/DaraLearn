"""Exercise the real local student UI with a disposable account and the isolated preview DB."""
import asyncio
import json
import os
from pathlib import Path
import uuid

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "review/browser"

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        context = await browser.new_context(viewport={"width": 1366, "height": 900})
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        base = os.environ.get("PREVIEW_URL", "http://127.0.0.1:3001")
        response = await context.request.post(base + "/api/auth/register", data={
            "email": f"it-ui-{uuid.uuid4().hex[:12]}@example.com", "password": "isolated-preview-only",
            "name": "Информатика тексеруі", "grade": 11, "lang": "kk"})
        assert response.status == 201, await response.text()
        app = base + "/app"
        await page.goto(app + "#/subjects")
        await page.get_by_role("heading", name="Менің пәндерім", exact=True).wait_for()
        later = page.get_by_role("button", name="Кейінірек", exact=True)
        if await later.count(): await later.click()
        await page.get_by_text("ҰБТ-ға дайындық", exact=False).wait_for()
        await page.screenshot(path=str(OUT / "subjects-desktop.png"), full_page=True)
        await page.goto(app + "#/quiz?subject=it")
        await page.get_by_role("heading", name="Өзіме quiz құрастырамын", exact=True).wait_for()
        await page.get_by_role("checkbox", name="SQL сұраныстары", exact=False).check()
        card = page.locator(".card").filter(has=page.get_by_role("heading", name="Өзіме quiz құрастырамын", exact=True))
        await page.screenshot(path=str(OUT / "quiz-desktop.png"), full_page=True)
        await card.get_by_role("button", name="Бастау", exact=True).click()
        await page.wait_for_url("**#/test/*")
        await page.locator(".learning-options .option, .learning-short textarea").first.wait_for()
        for i in range(5):
            if await page.locator(".learning-short textarea").count():
                await page.locator(".learning-short textarea").fill("0")
            else:
                await page.locator(".learning-options .option").first.click()
            await page.locator(".focus-foot .btn").last.click()
        await page.wait_for_url("**#/result/*")
        await page.locator(".result-row").first.wait_for()
        await page.screenshot(path=str(OUT / "quiz-result.png"), full_page=True)
        await page.goto(app + "#/lesson/it-unt-databases")
        await page.locator(".learning-content img").first.wait_for()
        await page.locator(".learning-content img").first.scroll_into_view_if_needed()
        await page.wait_for_function("Array.from(document.querySelectorAll('.learning-content img')).some(i => i.complete && i.naturalWidth > 0)")
        await page.screenshot(path=str(OUT / "lesson-slides.png"))
        await page.set_viewport_size({"width": 360, "height": 800})
        await page.goto(app + "#/quiz?subject=it")
        await page.get_by_role("heading", name="Өзіме quiz құрастырамын", exact=True).wait_for()
        await page.get_by_role("checkbox", name="SQL сұраныстары", exact=False).wait_for()
        await page.screenshot(path=str(OUT / "quiz-mobile.png"), full_page=True)
        overflow = await page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        assert not overflow, "mobile_horizontal_overflow"
        await page.goto(app + "#/tutor?lesson=it-unt-databases")
        await page.get_by_role("textbox").last.wait_for()
        await page.screenshot(path=str(OUT / "tutor-mobile.png"), full_page=True)
        assert not errors, errors
        (OUT / "report.json").write_text(json.dumps({"passed": True, "javascript_errors": errors,
            "mobile_horizontal_overflow": overflow, "quiz_answers": 5,
            "api": "isolated local preview; no production mutation or external LLM calls"}, indent=2))
        await browser.close()
        print("Student UI flow passed; screenshots in", OUT)

if __name__ == "__main__": asyncio.run(main())
