import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


dist = Path(__file__).resolve().parents[1] / "dist"
url = os.getenv("SQUISH_TEST_URL")
local_origin = "http://localhost:4193"


def serve_local(route):
    path = urlsplit(route.request.url).path.removeprefix("/") or "index.html"
    route.fulfill(path=dist / path)


with sync_playwright() as playwright:
    for browser_type in (playwright.chromium, playwright.webkit):
        with browser_type.launch() as browser:
            page = browser.new_page(viewport={"width": 390, "height": 844})
            if not url:
                page.route(f"{local_origin}/**", serve_local)
            page.route("**/api/**", lambda route: route.fulfill(status=503, json={}))
            page.route("https://fonts.*/**", lambda route: route.abort())
            page.add_init_script("""
                localStorage.setItem('squish-pocket-lab-best:conical-flask', '900');
                localStorage.setItem('squish-pocket-lab-best:heated:conical-flask', '246');
            """)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(f"{url or local_origin}/?merge=three", wait_until="domcontentloaded")
            page.wait_for_function("document.querySelector('#mode-heated-lab').onclick !== null")
            expect(page.locator("#mode-lab")).to_have_count(0)
            expect(page.locator("#mode-heated-lab h2")).to_have_text("加热实验室")
            page.locator("#language-select").click()
            expect(page.locator("#mode-heated-lab h2")).to_have_text("Heated Lab")
            page.locator("#mode-heated-lab").click()
            expect(page.locator("#mode-title")).to_have_text("Heated Lab")
            expect(page.locator("#mode-eyebrow")).to_have_text("Two Combine")
            expect(page.locator("#heated-rules")).to_be_visible()
            expect(page.locator("[data-bottle]:visible")).to_have_count(1)
            page.locator('[data-bottle="conical-flask"]').click()
            page.locator("#classic-play").click()

            canvas = page.locator("#canvas")
            expect(canvas).to_have_attribute("data-game-mode", "heated-lab")
            expect(canvas).to_have_attribute("data-rule", "two")
            expect(page.locator("#best")).to_have_text("246")
            expect(page.locator("#heated-console")).to_be_visible()
            for control in ("#toggle-heating", "#toggle-stir"):
                page.locator(control).click()
                expect(page.locator(control)).to_have_attribute("aria-pressed", "true")
            canvas.press("Space")
            expect(canvas).to_have_attribute("data-shots", "1")
            page.locator("#restart").click()
            page.locator("#confirm-reset").click()
            expect(canvas).to_have_attribute("data-game-mode", "heated-lab")
            expect(canvas).to_have_attribute("data-shots", "0")
            expect(page.locator("#toggle-heating")).to_have_attribute("aria-pressed", "false")
            expect(page.locator("#toggle-stir")).to_have_attribute("aria-pressed", "false")
            expect(page.locator("#best")).to_have_text("246")

            page.locator("#game-home").click()
            page.locator("#confirm-home").click()
            page.locator("#menu-achievements").click()
            expect(page.locator("#achievements-dialog")).to_be_visible()
            expect(page.locator("#lab-achievements")).to_have_count(0)
            page.keyboard.press("Escape")
            page.locator("#mode-classic").click()
            page.locator('[data-bottle="classic"]').click()
            page.locator("#classic-play").click()
            expect(canvas).to_have_attribute("data-game-mode", "classic")
            expect(canvas).to_have_attribute("data-rule", "three")
            expect(page.locator("#heated-console")).to_be_hidden()
            assert not errors, errors
            print(f"{browser_type.name}: Heated Lab, restart, saved best and Classic passed")
