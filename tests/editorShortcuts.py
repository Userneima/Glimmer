"""Run with Python Playwright against an isolated local Glimmer dev server.

Presses every shortcut listed in settings, then checks the default text colour.
"""
import sys
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:" + str(int(sys.argv[1]))
shots = sys.argv[2] if len(sys.argv) > 2 else None
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=["--password-store=basic", "--use-mock-keychain"])
    page = browser.new_page(viewport={"width": 1280, "height": 860})
    page.set_default_timeout(8000)
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(origin + "/") else route.abort())
    page.add_init_script("localStorage.glimmer_last_user_id = 'shortcut-test'")
    page.goto(origin)
    editor = page.locator(".ProseMirror")
    editor.click()

    def html():
        return editor.evaluate("el => el.editor.getHTML()")

    def reset(content="<p>重点普通</p>", start=1, end=3):
        editor.evaluate("""(el, a) => {
            el.editor.commands.setContent(a[0])
            el.editor.chain().focus().setTextSelection({from: a[1], to: a[2]}).run()
        }""", [content, start, end])
        page.wait_for_timeout(80)

    def settings(tab):
        page.locator("button[title*='设置'], button[aria-label*='设置']").first.click()
        page.get_by_role("button", name=tab).click()

    keys = {
        "加粗": ("ControlOrMeta+b", "<strong>"),
        "斜体": ("ControlOrMeta+i", "<em>"),
        "下划线": ("ControlOrMeta+u", "<u"),
        "删除线": ("ControlOrMeta+Shift+s", "<s>"),
        "高亮": ("ControlOrMeta+Shift+h", "<mark"),
        "行内代码": ("ControlOrMeta+e", "<code>"),
        "默认颜色 / 恢复": ("ControlOrMeta+Shift+x", "color:"),
        "标题 1": ("ControlOrMeta+Alt+1", "<h1"),
        "标题 2": ("ControlOrMeta+Alt+2", "<h2"),
        "标题 3": ("ControlOrMeta+Alt+3", "<h3"),
        "标题 4": ("ControlOrMeta+Alt+4", "<h4"),
        "标题 5": ("ControlOrMeta+Alt+5", "<h5"),
        "标题 6": ("ControlOrMeta+Alt+6", "<h6"),
        "有序列表": ("ControlOrMeta+Shift+7", "<ol"),
        "无序列表": ("ControlOrMeta+Shift+8", "<ul"),
        "任务列表": ("ControlOrMeta+Shift+9", "taskList"),
        "引用": ("ControlOrMeta+Shift+b", "<blockquote"),
        "段内换行": ("Shift+Enter", "<br"),
    }
    for label, (key, expected) in keys.items():
        reset()
        page.keyboard.press(key)
        assert expected in html(), (label, html())
    reset("<h2>重点</h2>")
    page.keyboard.press("ControlOrMeta+Alt+0")
    assert "<h2" not in html(), html()
    nested = "<ul><li><p>一</p></li><li><p>二</p></li></ul>"
    reset(nested, 8, 8)
    flat = html()
    page.keyboard.press("Tab")
    assert html().count("<ul") == 2, html()
    page.keyboard.press("Shift+Tab")
    assert html() == flat, html()

    # Tab in a plain paragraph: only the first line moves in by two characters, like Feishu.
    long_text = "做 AI 产品，最能说明你判断力的往往是这样一个细节。" * 4
    reset("<p>" + long_text + "</p>", 5, 5)
    page.keyboard.press("Tab")
    assert html() == '<p data-first-indent="" style="text-indent: 2em;">' + long_text + "</p>", html()
    lines = editor.evaluate("""el => {
        const p = el.querySelector('p'), range = document.createRange();
        range.selectNodeContents(p);
        const rects = [...range.getClientRects()];
        const size = parseFloat(getComputedStyle(p).fontSize);
        return { first: (rects[0].left - p.getBoundingClientRect().left) / size,
                 second: (rects[rects.length - 1].left - p.getBoundingClientRect().left) / size,
                 count: new Set(rects.map(r => Math.round(r.top))).size };
    }""")
    assert lines["count"] > 1 and abs(lines["first"] - 2) < 0.1 and lines["second"] < 0.1, lines
    # Enter keeps the indent on the new paragraph; Backspace at its start takes the indent away first.
    page.keyboard.press("End")
    editor.evaluate("el => el.editor.commands.focus('end')")
    page.keyboard.press("Enter")
    page.keyboard.type("下一段")
    assert html().count("data-first-indent") == 2, html()
    page.keyboard.press("Home")
    editor.evaluate("el => { const e = el.editor; e.commands.setTextSelection(e.state.doc.content.size - 4) }")
    page.keyboard.press("Backspace")
    assert html().count("data-first-indent") == 1 and html().endswith("<p>下一段</p>"), html()
    page.keyboard.press("Backspace")
    assert html().endswith(long_text + "下一段</p>"), html()
    # Shift+Tab removes it; a stored indent survives reopening.
    reset('<p data-first-indent="">已缩进</p>', 2, 2)
    assert "data-first-indent" in html(), html()
    page.keyboard.press("Shift+Tab")
    assert html() == "<p>已缩进</p>", html()
    # Old entries indented with spaces still outdent; headings keep inserting spaces.
    reset("<p>  旧缩进</p>", 4, 4)
    page.keyboard.press("Shift+Tab")
    assert html() == "<p>旧缩进</p>", html()
    reset("<h2>标题</h2>", 2, 2)
    page.keyboard.press("Tab")
    assert html().startswith("<h2>  标题</h2>"), html()
    reset()
    page.wait_for_timeout(600)
    page.keyboard.press("ControlOrMeta+b")
    page.keyboard.press("ControlOrMeta+z")
    assert "<strong>" not in html(), html()
    page.keyboard.press("ControlOrMeta+Shift+z")
    assert "<strong>" in html(), html()

    # Default colour: on, off, one undo, mixed selection, manual bold kept.
    toggle = "ControlOrMeta+Shift+x"
    plain = "<p>重点普通</p>"
    reset()
    page.wait_for_timeout(600)
    page.keyboard.press(toggle)
    red = html()
    assert "<strong>重点" in red and red.endswith("普通</p>"), red
    page.keyboard.press(toggle)
    assert html() == plain, html()
    reset(red, 1, 5)  # half coloured: colours the rest, then clears all
    page.keyboard.press(toggle)
    assert "普通</p>" not in html(), html()
    page.keyboard.press(toggle)
    assert html() == plain, html()
    bold = "<p><strong>重点</strong>普通</p>"
    reset(bold)
    page.keyboard.press(toggle)
    page.keyboard.press(toggle)
    assert html() == bold, html()
    reset("<p>重点<code>码</code></p>", 1, 4)  # inline code cannot be coloured
    mixed = html()
    page.keyboard.press(toggle)
    assert "color:" in html(), html()
    page.keyboard.press(toggle)
    assert html() == mixed, html()

    # Caret only: applies to what is typed next, pressing again stops it.
    reset(plain, 5, 5)
    page.keyboard.press(toggle)
    page.keyboard.type("ab")
    page.keyboard.press(toggle)
    page.keyboard.type("cd")
    assert "<strong>ab</strong></span>cd</p>" in html(), html()

    settings("快捷键")
    listed = page.locator("dl dt").all_inner_texts()
    assert set(keys) | {"普通正文", "缩进", "撤回缩进", "撤销", "重做", "搜索日记", "加链接 / 改链接"} == set(listed), listed
    page.wait_for_timeout(300)
    if shots:
        page.screenshot(path=shots + "/shortcuts.png")
    page.get_by_role("button", name="外观").click()
    page.get_by_text("文字变色时自动加粗").wait_for()
    assert page.get_by_text("默认文字颜色").count() == 0
    page.keyboard.press("Escape")
    # Colours sit in the selection menu itself, one click deep.
    menu = page.locator("[data-text-menu]")

    def rgb(value):
        return "rgb(%d, %d, %d)" % tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))

    def clear_of_selection():
        box = menu.bounding_box()
        rect = page.evaluate("(() => { const r = getSelection().getRangeAt(0).getBoundingClientRect(); return [r.top, r.bottom] })()")
        size = page.viewport_size
        assert box["y"] >= 0 and box["y"] + box["height"] <= size["height"], box
        assert box["x"] >= 0 and box["x"] + box["width"] <= size["width"], box
        area = page.locator("[data-editor-scroll]").first.bounding_box()
        bar = page.locator(".editor-toolbar").first.bounding_box()
        assert box["x"] >= area["x"] and box["y"] >= bar["y"] + bar["height"], (box, area, bar)
        assert box["y"] + box["height"] <= rect[0] or box["y"] >= rect[1], (box, rect)

    names = ["红色", "橙色", "黄色", "绿色", "青色", "蓝色", "紫色", "粉色", "灰色"]
    for theme in ("light", "dark"):
        reset("<p>" + "上文" * 20 + "</p>" * 1 + "<p>重点普通</p>", 43, 45)
        page.locator("html").evaluate("(el, t) => { el.dataset.theme = t }", theme)
        for name in names:
            menu.get_by_label(name).click()
            page.wait_for_timeout(60)
            swatch = menu.get_by_label(name).locator("span").first.evaluate("el => getComputedStyle(el).backgroundColor")
            text = editor.locator("span[style]").evaluate("el => getComputedStyle(el).color")
            assert swatch == text, (theme, name, swatch, text)
            assert menu.get_by_label(name).get_attribute("aria-pressed") == "true", (theme, name)
            clear_of_selection()
        if shots:
            page.wait_for_timeout(250)
            page.screenshot(path=f"{shots}/menu-{theme}.png")
    page.locator("html").evaluate("el => { el.dataset.theme = 'light' }")
    # Same colour again takes it off.
    reset()
    menu.get_by_label("绿色").click()
    menu.get_by_label("绿色").click()
    assert html() == plain, html()
    # Text coloured by earlier versions is recognised and left as it is.
    old = '<p><span style="color: #E21313; --dark-ink: #EF4444">重点</span>普通</p>'
    reset(old)
    assert menu.get_by_label("红色").get_attribute("aria-pressed") == "true"
    # Edges: first line, narrow window, a selection longer than the window.
    clear_of_selection()
    page.set_viewport_size({"width": 390, "height": 760})
    page.wait_for_timeout(300)
    if editor.is_visible():
        reset()
        clear_of_selection()
        if shots:
            page.screenshot(path=shots + "/menu-phone.png")
    page.set_viewport_size({"width": 1280, "height": 860})
    page.wait_for_timeout(300)
    reset("<p>长文</p>" * 60, 1, 230)
    box = menu.bounding_box()
    assert 0 <= box["y"] and box["y"] + box["height"] <= 860, box
    # Follows the text while scrolling, goes away with it, comes back.
    reset("<p>长文</p>" * 60, 29, 31)
    scroller = page.locator("[data-editor-scroll]").first
    scroller.evaluate("el => { el.scrollTop = 0 }")
    page.wait_for_timeout(200)
    state = page.evaluate("""() => {
        const r = getSelection().getRangeAt(0).getBoundingClientRect()
        const areas = [...document.querySelectorAll('[data-editor-scroll]')].map(e => [e.scrollTop, e.clientHeight, e.scrollHeight])
        return [r.top, r.bottom, areas, document.activeElement.className.slice(0, 30)]
    }""")
    assert menu.is_visible(), state
    before = menu.bounding_box()["y"]
    scroller.evaluate("el => { el.scrollTop += 60 }")
    page.wait_for_timeout(150)
    assert abs(before - menu.bounding_box()["y"] - 60) < 2, (before, menu.bounding_box())
    clear_of_selection()
    if shots:
        page.screenshot(path=shots + "/menu-scroll.png")
    scroller.evaluate("el => { el.scrollTop = el.scrollHeight }")
    menu.wait_for(state="hidden")
    scroller.evaluate("el => { el.scrollTop = 0 }")
    menu.wait_for()
    # An image's menu leaves with the image, its slider stays under the pointer during a
    # drag, and it closes once the focus has left the text.
    pixel = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
    editor.evaluate("""(el, src) => {
        el.editor.commands.setContent('<p>图</p><img src="' + src + '" style="width: 30%;">' + '<p>长文</p>'.repeat(60))
        el.editor.chain().focus().setNodeSelection(3).run()
    }""", pixel)
    slider = menu.locator("input[type=range]")
    slider.wait_for()
    scroller.evaluate("el => { el.scrollTop = el.scrollHeight }")
    slider.wait_for(state="hidden")
    scroller.evaluate("el => { el.scrollTop = 0 }")
    slider.wait_for()
    box = slider.bounding_box()
    grab, y = box["x"] + 7 + (box["width"] - 14) * 20 / 90, box["y"] + box["height"] / 2
    page.mouse.move(grab, y)
    page.mouse.down()
    page.mouse.move(grab + (box["width"] - 14) / 3, y, steps=6)
    page.wait_for_timeout(100)
    assert slider.bounding_box() == box, (box, slider.bounding_box())
    page.mouse.up()
    page.wait_for_timeout(100)
    assert 58 <= int(slider.input_value()) <= 62, slider.input_value()
    assert f"width: {slider.input_value()}%" in html() and editor.evaluate("el => el.editor.isFocused")
    page.get_by_placeholder("搜索").first.click()
    slider.wait_for(state="hidden")
    page.evaluate("window.dispatchEvent(new Event('scroll'))")
    page.wait_for_timeout(150)
    assert not slider.is_visible()
    # Dragging a selection: only after the button is released.
    reset(plain, 1, 1)
    line = editor.locator("p").first.bounding_box()
    y = line["y"] + line["height"] / 2
    page.mouse.move(line["x"] + 1, y)
    page.mouse.down()
    page.mouse.move(line["x"] + 40, y, steps=4)
    page.wait_for_timeout(100)
    assert not menu.is_visible()
    page.mouse.up()
    menu.wait_for()
    # Default colour: colour the text, then pin.
    reset()
    page.get_by_label("设为默认颜色").click(force=True)  # nothing coloured yet
    menu.locator("[data-default-color=red]").wait_for()
    menu.get_by_label("蓝色").click()
    page.get_by_label("设为默认颜色").click()
    menu.locator("[data-default-color=blue]").wait_for()
    page.reload()
    editor.wait_for()
    reset(red)  # already coloured differently: switches, then clears
    page.keyboard.press(toggle)
    blue = html()
    assert "color:" in blue and blue != red, blue
    page.keyboard.press(toggle)
    assert html() == plain, html()

    # A default stored as hex by the first builds still counts.
    page.evaluate("localStorage.setItem('glimmer-default-text-color', '#22C55E')")
    page.reload()
    editor.wait_for()
    reset()
    page.keyboard.press(toggle)
    assert "#22C55E" in html(), html()
    menu.get_by_title("加粗（").wait_for()

    # Custom keys.
    def record(name, key):
        page.get_by_label(f"修改{name}快捷键").click()
        page.keyboard.press(key)

    def bold_key():
        return page.get_by_label("修改加粗快捷键").inner_text()

    settings("快捷键")
    original = bold_key()
    record("加粗", "Escape")
    page.get_by_text("点右边的按键就能改").wait_for()  # Esc kept settings open
    record("加粗", "k")
    page.get_by_text("要带上").wait_for()
    page.keyboard.press("ControlOrMeta+c")
    page.get_by_text("系统或常用按键").wait_for()
    page.keyboard.press("ControlOrMeta+z")
    page.get_by_text("系统或常用按键").wait_for()
    assert page.evaluate("localStorage.getItem('glimmer-shortcuts')") is None
    page.keyboard.press("ControlOrMeta+Shift+k")
    assert "K" in bold_key() and bold_key() != original, bold_key()
    record("斜体", "ControlOrMeta+u")
    page.get_by_text("现在是「下划线」").wait_for()
    if shots:
        page.screenshot(path=shots + "/conflict.png")
    page.get_by_role("button", name="换过来").click()
    assert page.get_by_label("修改下划线快捷键").inner_text() == "未设置"
    page.keyboard.press("Escape")
    menu.wait_for(state="hidden")

    def pressed(key):
        reset()
        page.keyboard.press(key)
        return html()

    def check_custom():
        assert "<strong>" in pressed("ControlOrMeta+Shift+k"), html()
        assert pressed("ControlOrMeta+b") == plain, html()  # the old key is dead
        assert "<em>" in pressed("ControlOrMeta+u") and "<u" not in html(), html()
        assert pressed("ControlOrMeta+i") == plain, html()

    check_custom()
    assert "K" in menu.get_by_title("加粗（").get_attribute("title")
    page.reload()
    editor.wait_for()
    check_custom()

    settings("快捷键")
    record("加粗", "Delete")
    assert bold_key() == "未设置"
    page.get_by_label("加粗恢复默认").click()
    assert bold_key() == original
    page.get_by_role("button", name="全部恢复默认").click()
    page.reload()
    editor.wait_for()
    assert "<strong>" in pressed("ControlOrMeta+b"), html()
    assert "<u" in pressed("ControlOrMeta+u"), html()
    browser.close()
