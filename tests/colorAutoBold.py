"""Run with Python Playwright against an isolated local Glimmer dev server."""
import sys
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:" + str(int(sys.argv[1]))
shot = sys.argv[2] if len(sys.argv) > 2 else None
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=["--password-store=basic", "--use-mock-keychain"])
    page = browser.new_page(viewport={"width": 1280, "height": 860})
    page.set_default_timeout(8000)
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(origin + "/") else route.abort())
    page.add_init_script("localStorage.glimmer_last_user_id = 'color-bold-test'")
    page.goto(origin)
    editor = page.locator(".ProseMirror")
    editor.click()

    def html():
        return editor.evaluate("el => el.editor.getHTML()")

    def select(start, end):
        editor.evaluate("(el, r) => { el.editor.chain().focus().setTextSelection(r).run() }", {"from": start, "to": end})
        page.locator("[data-text-menu]").wait_for()

    def reset(content):
        editor.evaluate("(el, c) => { el.editor.commands.setContent(c) }", content)
        page.wait_for_timeout(600)  # past the undo grouping window
        select(1, 3)

    def color(index):
        page.locator("[data-text-menu]").get_by_label(["红色", "蓝色", "绿色"][index]).click()

    def clear():
        page.get_by_label("清除颜色").click()

    def bold_button():
        page.locator("[data-text-menu]").get_by_title("加粗").click()

    plain = "<p>重点普通</p>"
    reset(plain)
    color(0)
    colored = html()
    assert "<strong>" in colored and "color:" in colored and colored.endswith("普通</p>"), colored
    editor.evaluate("el => { el.editor.commands.undo() }")
    assert html() == plain, html()

    reset(plain)
    color(0)
    bold_button()
    first = html()
    assert "<strong>" not in first and "color:" in first, first
    color(1)
    assert "<strong>" not in html() and html() != first, html()

    # The cancelled state survives a reload.
    page.wait_for_timeout(1500)
    saved = html()
    page.reload()
    editor.wait_for()
    assert html() == saved, html()
    select(1, 3)
    color(2)
    assert "<strong>" not in html() and html() != saved, html()

    reset(plain)
    color(0)
    clear()
    assert html() == plain, html()

    # Half of the selection has the colour already: picking it fills in the rest,
    # and only a fully coloured selection is taken back to plain text.
    reset(plain)
    color(0)
    select(1, 5)
    menu = page.locator("[data-text-menu]")
    page.wait_for_timeout(100)
    assert menu.get_by_label("红色").get_attribute("aria-pressed") == "false"
    color(0)
    assert editor.evaluate("el => el.querySelector('p').children.length") == 1, html()
    assert editor.evaluate("el => el.querySelector('p > span').textContent") == "重点普通", html()
    page.wait_for_timeout(100)
    assert menu.get_by_label("红色").get_attribute("aria-pressed") == "true"
    color(0)
    assert html() == plain, html()

    already_bold = "<p><strong>重点</strong>普通</p>"
    reset(already_bold)
    color(0)
    clear()
    assert html() == already_bold, html()

    page.locator("button[title*='设置'], button[aria-label*='设置']").first.click()
    page.get_by_role("button", name="外观").click()
    page.get_by_text("文字变色时自动加粗").scroll_into_view_if_needed()
    page.wait_for_timeout(400)
    if shot:
        page.screenshot(path=shot)
    page.get_by_role("button", name="关闭", exact=True).last.click()
    page.reload()
    editor.wait_for()
    reset(plain)
    color(0)
    assert "<strong>" not in html() and "color:" in html(), html()
    browser.close()
