"""Optional browser checks. Run python -B build.py first, then this file."""
from base64 import b64decode
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1] / "dist"
COURSES = (("analog", 27, "运放"), ("circuit", 150, "戴维南"), ("complex-math", 67, "洛朗"))


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_home(page, base):
    page.goto(base)
    nav = page.locator(".site-nav a[aria-current=location]")
    expect(nav).to_have_attribute("href", "#home")
    for target in ("works", "notes", "stars", "about", "home"):
        page.locator(f'.site-nav a[href="#{target}"]').click()
        expect(nav).to_have_attribute("href", "#" + target)
    assert page.locator("a[download],a[href$='.apk'],a[href$='.sha256']").count() == 0
    assert page.locator("html").evaluate("root => root.scrollWidth <= root.clientWidth")
    page.keyboard.press("/")
    search = page.locator("#star-search")
    expect(search).to_be_focused()
    expect(nav).to_have_attribute("href", "#stars")
    visible = page.locator(".star-list li:visible")
    total = page.locator(".star-list li").count()
    expect(visible).to_have_count(min(9, total))
    search.evaluate("""field => {
        field.value = 'zz-no-match';
        field.dispatchEvent(new InputEvent('input', { isComposing: true }));
    }""")
    expect(visible).to_have_count(min(9, total))
    search.dispatch_event("compositionend")
    expect(visible).to_have_count(0)
    expect(nav).to_have_attribute("href", "#stars")
    page.locator("[data-reset]").click()
    expect(search).to_have_value("")
    for topic in page.locator(".topics button").all()[1:]:
        topic.click()
        expect(topic).to_have_attribute("aria-pressed", "true")
        assert visible.count() > 0
        assert set(visible.evaluate_all("items => items.map(item => item.dataset.topic)")) == {topic.inner_text()}
    page.locator(".topics button").first.click()
    if total > 9:
        page.locator(".show-all").click()
        expect(visible).to_have_count(total)
        page.locator(".show-all").click()
        expect(visible).to_have_count(9)
    page.locator(".site-nav a[href='#notes']").click()
    expect(nav).to_have_attribute("href", "#notes")
    page.locator(".theme-toggle").click()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")


def check_course(page, course, total, keyword):
    target = page.locator(f'.study-links a[href="/{course}/"]')
    target.click()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(page.locator("#top-progress")).to_contain_text(f"0 / {total}")
    mobile = page.locator("#question-picker-trigger").is_visible()
    nav = "#picker-groups" if mobile else "#navigation"
    field = page.locator(nav + "-search")
    entries = page.locator(nav + " .nav-item:not([hidden])")
    page.keyboard.press("/")
    expect(field).to_be_focused()
    field.fill("zz-no-match")
    expect(entries).to_have_count(0)
    field.press("Escape")
    expect(field).to_have_value("")
    expect(entries).to_have_count(total)
    field.fill(keyword)
    assert 0 < entries.count() < total
    if course == "circuit":
        expect(entries.first).to_contain_text("戴维南")
        field.fill("第 5 周作业")
        expect(entries).to_have_count(21)
    field.press("ArrowRight")
    expect(page.locator("#pager-label")).to_have_text(f"1 / {total}")
    field.fill(f"#{total}")
    expect(entries).to_have_count(1)
    field.press("Enter")
    expect(page.locator("#pager-label")).to_have_text(f"{total} / {total}")
    expect(page.locator("#question-picker")).to_be_hidden()
    if not mobile:
        field.press("Escape")
        field.blur()
    page.keyboard.press("ArrowLeft")
    expect(page.locator("#pager-label")).to_have_text(f"{total - 1} / {total}")
    page.keyboard.press("ArrowRight")
    expect(page.locator("#pager-label")).to_have_text(f"{total} / {total}")
    page.locator("#show-answer").click()
    page.locator("#mastered").click()
    expect(page.locator("#top-progress")).to_contain_text(f"1 / {total}")
    page.locator(".to-notes").click()
    expect(target).to_contain_text(f"已掌握 1 / {total} · 继续第 {total} 题")
    target.click()
    expect(page.locator("#pager-label")).to_have_text(f"{total} / {total}")
    expect(page.locator("#mastered")).to_have_attribute("aria-pressed", "true")
    page.go_back()
    expect(page.locator(".study-links")).to_be_visible()


def check_frameshelf(page):
    page.locator('.project[href="/frameshelf/"]').click()
    expect(page.locator("#welcome")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    requests = []
    page.on("request", lambda r: requests.append(r.url) if r.url.startswith("http") else None)
    # Synthetic one-pixel PNG. Never load the operator's images or change their clipboard.
    pixel = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
    def fixture(name):
        return {"name": name + ".png", "mimeType": "image/png", "buffer": pixel}

    photos = [fixture("人物"), fixture("姿势"), fixture("服饰")] + [fixture(f"风景-{i}") for i in range(35)]
    page.locator("#files").set_input_files(photos)
    expect(page.locator("#count")).to_have_text("38 项")
    page.wait_for_function("document.querySelector('.thumb img').naturalWidth === 1")
    page.locator("#next").click()
    expect(page.locator(".thumb")).to_have_count(2)
    page.locator("#previous").click()
    page.locator("#density").click()
    favorite = page.locator('#cards [data-action="favorite"]').first
    favorite.focus()
    favorite.press("Space")
    expect(favorite).to_be_focused()
    expect(favorite).to_have_attribute("aria-pressed", "true")
    page.locator("#tabs").get_by_text("收藏", exact=True).click()
    expect(page.locator(".thumb")).to_have_count(1)
    page.locator(".thumb").click()
    page.locator("#detail textarea").fill("侧光")
    page.locator('#detail [data-action="pick"]').click()
    page.keyboard.press("Escape")
    expect(page.locator(".thumb")).to_be_focused()
    page.locator("#tabs").get_by_text("最近浏览").click()
    page.keyboard.press("/")
    expect(page.locator("#search")).to_be_focused()
    page.locator("#search").fill("侧光 人物")
    expect(page.locator("#count")).to_have_text("1 项")
    page.locator("#reset").click()
    page.locator("#tabs").get_by_text("服饰", exact=True).click()
    page.locator('#cards [data-action="pick"]').click()
    page.locator("#studio-open").click()
    expect(page.locator("#selected .ref")).to_have_count(2)
    page.locator("#mode").select_option(label="只换服饰")
    page.locator("#notes").fill("保留发型")
    prompt = page.locator("#prompt").input_value()
    assert all(text in prompt for text in ("只替换底图中的服饰", "侧光", "图 2 · 服饰", "保留发型"))
    page.locator("#language").select_option(label="English")
    assert "Only change the clothing" in page.locator("#prompt").input_value()
    page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => window.testCopy = text}})")
    page.locator("#copy").click()
    assert page.evaluate("window.testCopy") == page.locator("#prompt").input_value()
    assert page.evaluate("document.querySelector('#studio').scrollWidth <= document.querySelector('#studio').clientWidth")
    page.locator("#studio [data-close]").click()
    page.locator("#clear").click()
    page.locator("#confirm [data-close]").click()
    expect(page.locator("#picked-count")).to_have_text("2")
    page.locator("#clear").click()
    page.locator("#remove-all").click()
    expect(page.locator("#welcome")).to_be_visible()
    expect(page.locator(".ref, .thumb, .preview")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not requests, requests


def run(browser, base, width, height):
    with browser.new_context(viewport={"width": width, "height": height},
                             color_scheme="light", has_touch=width <= 768,
                             reduced_motion="reduce" if width in (320, 1920) else "no-preference") as context:
        page = context.new_page()
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        check_home(page, base)
        for course in COURSES:
            check_course(page, *course)
        page.goto(base + "notes/")
        expect(page.locator(".site-nav [aria-current]")).to_have_attribute("href", "#notes")
        assert page.locator(".study-links small").evaluate_all("labels => labels.every(el => el.textContent.includes('已掌握 1'))")
        check_frameshelf(page)
        assert not errors, errors
        print(f"{width} × {height} passed", flush=True)


if __name__ == "__main__":
    handler = partial(QuietHandler, directory=ROOT)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with pw.chromium.launch(channel="chrome") as browser:
                for width, height in [(1920, 1080), (1440, 900), (768, 1024), (390, 844), (320, 640)]:
                    run(browser, f"http://127.0.0.1:{server.server_port}/", width, height)
        finally:
            server.shutdown()
