"""Run with Python Playwright against an isolated local Glimmer dev server.

The everyday paths, with invented diaries: new diary, switching and undo, search,
links, moving, confirming a restore. The desktop window has no confirm / prompt /
window.open, so half of these run against a stand-in for the desktop app.
"""
import json
import sys
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:" + str(int(sys.argv[1]))
shots = sys.argv[2] if len(sys.argv) > 2 else None
USER = "everyday-test"
DAY = 86_400_000
NOW = 1_790_000_000_000
LONG = "".join(f"<p>第 {n} 段，写点别的事。</p>" for n in range(60))


def diary(key, title, content, folder="f1", age=0):
    return {"id": key, "title": title, "content": content, "folderId": folder, "tags": [],
            "createdAt": NOW - age * DAY, "updatedAt": NOW - age * DAY}


DIARIES = [
    diary("a", "20260903", "<h2>流水账</h2><p>早上跑步。</p>"),
    diary("b", "20260902", f"<h2>流水账</h2>{LONG}<p>借了一把<strong>紫色</strong>雨伞，</p><p>第二天又把紫色雨伞还了。</p>{LONG}", age=1),
    diary("c", "20260901-紫色雨伞", '<h2>想法</h2><p>参考<a href="https://example.com/article">这篇文章</a>的做法。</p><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>浇花</p></div></li></ul>', age=2),
]
FOLDERS = [{"id": "f1", "name": "九月", "parentId": None, "createdAt": 1},
           {"id": "f2", "name": "旅行", "parentId": None, "createdAt": 2}]
STORE = {f"diaries-{USER}": json.dumps(DIARIES), f"folders-{USER}": json.dumps(FOLDERS),
         "glimmer-last-opened-diary": "a"}
BACKUP = json.dumps({"userId": USER, "data": {"diaries": [diary("old", "20260801", "<p>备份里的一篇</p>", None)], "folders": []}})

# What the desktop window does: dialogs answer "no" without showing, and the store is a file.
DESKTOP = """(() => {
  window.confirm = () => false; window.prompt = () => null; window.alert = () => {}; window.open = () => null;
  if (!sessionStorage.store) sessionStorage.store = JSON.stringify(%s);
  window.calls = [];
  window.__TAURI_INTERNALS__ = {
    metadata: {currentWindow: {label: 'main'}, currentWebview: {label: 'main'}},
    transformCallback: () => 1, unregisterCallback: () => {}, convertFileSrc: (path) => path,
    invoke: async (name, args) => {
      window.calls.push([name, args]);
      if (name === 'read_desktop_store') return JSON.parse(sessionStorage.store);
      if (name === 'write_desktop_store') {
        if (window.failWrites) throw new Error('disk full');
        sessionStorage.store = JSON.stringify(args.payload.entries); return null;
      }
      if (name === 'write_local_backup') {
        if (window.failBackups) throw new Error('no space');
        sessionStorage.written = args.payload.content; return {path: 'backup'};
      }
      if (name === 'list_local_backups') return [{fileName: 'b.json', modifiedMs: %d, bytes: 99}];
      if (name === 'read_local_backup') return %s;
      if (name.startsWith('list_')) return [];
      return null;
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {unregisterListener: () => {}};
})()""" % (json.dumps(STORE), NOW, json.dumps(BACKUP))
WEB = """(() => { if (localStorage.seeded) return; localStorage.seeded = 1;
  Object.entries(%s).forEach(([key, value]) => { localStorage[key] = value; }); })()""" % json.dumps(STORE)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=["--password-store=basic", "--use-mock-keychain"])
    problems = []

    def open_app(desktop=False, width=1280, height=820):
        context = browser.new_context(viewport={"width": width, "height": height}, timezone_id="Asia/Shanghai", locale="zh-CN")
        page = context.new_page()
        page.set_default_timeout(6000)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(origin + "/") else route.abort())
        page.on("pageerror", lambda error: problems.append(str(error)))
        page.on("dialog", lambda dialog: (problems.append("browser dialog: " + dialog.message), dialog.dismiss()))
        page.add_init_script(f"localStorage.glimmer_last_user_id = '{USER}'")
        page.add_init_script(DESKTOP if desktop else WEB)
        page.goto(origin)
        page.locator(".ProseMirror").wait_for()
        page.wait_for_timeout(300)
        return page

    def html(page):
        return page.locator(".ProseMirror").evaluate("el => el.editor.getHTML()")

    def stored(page):
        return page.evaluate(f"""() => JSON.parse(sessionStorage.store
            ? JSON.parse(sessionStorage.store)['diaries-{USER}'] : localStorage['diaries-{USER}'])""")

    def row(page, text):
        # 列表行把标题里的日期拆到了日期栏，完整标题在行的 title 上。
        return page.locator(f'.glimmer-diary-row[title^="{text}"]')

    def in_text(page):
        return page.evaluate("document.activeElement?.classList.contains('ProseMirror')")

    def caret_block(page):
        return page.locator(".ProseMirror").evaluate(
            "el => { const {$from} = el.editor.state.selection; return [$from.parent.type.name, $from.parent.textContent, $from.parentOffset] }")

    def scroll_top(page):
        return page.evaluate("document.querySelector('[data-editor-scroll]').scrollTop")

    def in_view(page, selector):
        return page.evaluate("""(selector) => {
            const area = document.querySelector('[data-editor-scroll]').getBoundingClientRect();
            const bar = document.querySelector('.editor-toolbar').getBoundingClientRect();
            const hit = document.querySelector(selector)?.getBoundingClientRect();
            return Boolean(hit) && hit.top >= bar.bottom && hit.bottom <= area.bottom;
        }""", selector)

    search = "[data-diary-search]"

    # New diary: write straight away; Enter in the title goes to the text.
    page = open_app()
    page.fill(search, "跑步")
    page.get_by_title("打开今天的日记，还没写就新建").first.click()
    page.wait_for_timeout(150)
    assert in_text(page) and caret_block(page) == ["paragraph", "", 0], caret_block(page)
    assert page.input_value(search) == ""
    page.keyboard.type("today")
    assert "<h2>流水账</h2><p>today</p>" in html(page), html(page)
    title = page.locator("input[value^='20']").first
    title.click()
    title.press("Enter")
    page.wait_for_timeout(80)
    assert in_text(page) and caret_block(page) == ["paragraph", "today", 0], caret_block(page)

    # Each diary keeps its own undo, and undo never reaches into another one.
    row(page, "20260903").click()
    page.locator(".ProseMirror p", has_text="早上跑步").click()
    page.keyboard.press("ControlOrMeta+ArrowDown")
    page.keyboard.type("evening walk")
    page.wait_for_timeout(100)
    row(page, "20260901").click()
    page.wait_for_timeout(100)
    untouched = html(page)
    page.locator(".ProseMirror p", has_text="浇花").click()
    page.keyboard.press("ControlOrMeta+z")
    assert html(page) == untouched, html(page)
    assert page.get_by_title("撤销").is_disabled()
    row(page, "20260903").click()
    page.wait_for_timeout(100)
    assert "evening walk" in html(page)
    page.locator(".ProseMirror p", has_text="早上跑步").click()
    page.keyboard.press("ControlOrMeta+z")
    assert "evening walk" not in html(page) and "早上跑步" in html(page), html(page)
    page.keyboard.press("ControlOrMeta+Shift+z")
    assert "evening walk" in html(page)
    page.wait_for_timeout(400)
    texts = {item["id"]: item["content"] for item in stored(page)}
    assert "evening walk" in texts["a"] and texts["b"] == DIARIES[1]["content"] and texts["c"] == DIARIES[2]["content"], "looking is not editing"

    # Coming back to a long diary returns to where it was.
    row(page, "20260902").click()
    page.wait_for_timeout(100)
    assert scroll_top(page) == 0
    page.evaluate("document.querySelector('[data-editor-scroll]').scrollTop = 900")
    page.wait_for_timeout(100)
    row(page, "20260901").click()
    page.wait_for_timeout(100)
    row(page, "20260902").click()
    page.wait_for_timeout(100)
    assert abs(scroll_top(page) - 900) < 3, scroll_top(page)

    # Toolbar lights follow the caret, with nothing typed.
    row(page, "20260901").click()
    lit = lambda name: page.locator(f".editor-toolbar button[title^='{name}']").get_attribute("aria-pressed")
    page.locator(".ProseMirror h2").click()
    page.wait_for_timeout(80)
    in_heading = lit("标题 2"), lit("任务列表")
    page.locator(".ProseMirror p", has_text="浇花").click()
    page.wait_for_timeout(80)
    in_task = lit("标题 2"), lit("任务列表")
    assert in_heading[0] != in_task[0] and in_heading[1] != in_task[1], (in_heading, in_task)

    # Search: text only, the matching sentence, straight to it, and nothing saved.
    before = stored(page)
    page.keyboard.press("ControlOrMeta+f")
    page.wait_for_timeout(120)
    assert page.evaluate("document.activeElement.matches('[data-diary-search]')")
    page.keyboard.type("data")
    assert page.locator(".glimmer-diary-row").count() == 0
    page.fill(search, "紫色雨伞")
    page.wait_for_timeout(100)
    assert page.locator(".glimmer-diary-row").count() == 2
    assert "借了一把紫色雨伞" in row(page, "20260902").inner_text()
    assert row(page, "20260902").locator("mark").first.inner_text() == "紫色雨伞"
    page.keyboard.press("Enter")
    page.wait_for_timeout(200)
    assert "借了一把" in html(page) and in_view(page, ".ProseMirror .search-hit.is-current")
    first = page.locator(".ProseMirror .search-hit.is-current").first.evaluate("el => el.closest('p').textContent")
    page.keyboard.press("Enter")
    page.wait_for_timeout(100)
    second = page.locator(".ProseMirror .search-hit.is-current").first.evaluate("el => el.closest('p').textContent")
    assert "借了" in first and "还了" in second, (first, second)
    page.keyboard.press("Shift+Enter")
    page.wait_for_timeout(100)
    assert "借了" in page.locator(".ProseMirror .search-hit.is-current").first.evaluate("el => el.closest('p').textContent")
    if shots:
        page.screenshot(path=f"{shots}/search.png")
    page.keyboard.press("ArrowDown")
    page.wait_for_timeout(100)
    assert "这篇文章" in html(page)
    page.keyboard.press("Escape")
    page.wait_for_timeout(400)
    assert page.input_value(search) == "" and page.locator(".ProseMirror .search-hit").count() == 0
    assert stored(page) == before

    # Links: add, open, change, remove, without the browser's own prompt.
    page = open_app()
    row(page, "20260903").click()
    select = lambda start, end: page.locator(".ProseMirror").evaluate(
        "(el, r) => el.editor.chain().focus().setTextSelection({from: r[0], to: r[1]}).run()", [start, end])
    menu = page.locator("[data-link-menu]")
    select(6, 8)
    page.get_by_title("添加链接").click()
    page.keyboard.type("不是 网址")
    page.keyboard.press("Enter")
    assert menu.get_by_role("alert").is_visible() and "<a" not in html(page)
    menu.locator("input").fill("example.com/a")
    if shots:
        page.screenshot(path=f"{shots}/link.png")
    page.keyboard.press("Enter")
    page.wait_for_timeout(100)
    assert 'href="https://example.com/a"' in html(page) and in_text(page), html(page)
    linked = page.locator(".ProseMirror a")
    word = linked.inner_text()
    page.keyboard.type("x")
    assert linked.inner_text() == word, "typing after a new link must not extend it"
    linked.click()
    with page.context.expect_page() as opened:
        menu.get_by_text("打开").click()
    opened.value.close()
    page.wait_for_timeout(550)  # not a double click
    linked.click()
    menu.get_by_title("修改链接").click()
    assert menu.locator("input").input_value() == "https://example.com/a"
    menu.locator("input").fill("me@example.com")
    page.keyboard.press("Enter")
    assert 'href="mailto:me@example.com"' in html(page), html(page)
    page.wait_for_timeout(550)  # not a double click
    linked.click()
    menu.get_by_title("去掉链接").click()
    assert "<a" not in html(page) and word in html(page)
    page.wait_for_timeout(100)
    kept = html(page)
    select(6, 8)
    page.keyboard.press("ControlOrMeta+k")
    page.keyboard.type("example.com")
    page.keyboard.press("Escape")
    page.wait_for_timeout(100)
    assert html(page) == kept and menu.count() == 0 and in_text(page), (html(page), kept, menu.count(), in_text(page))

    # Moving: the bar opens under a dragged diary, one click in the dialog, undo.
    folder_of = lambda key: next(item["folderId"] for item in stored(page) if item["id"] == key)
    drag = """([from, to, end]) => {
        const data = window.dragData ??= new DataTransfer();
        const fire = (el, type) => el.dispatchEvent(new DragEvent(type, {bubbles: true, cancelable: true, dataTransfer: data}));
        if (from) fire(from, 'dragstart');
        fire(to, 'dragenter'); fire(to, 'dragover');
        if (end) fire(to, 'drop');
    }"""
    bar = page.get_by_title("文件夹", exact=True).element_handle()
    page.evaluate(drag, [row(page, "20260903").element_handle(), bar, False])
    target = page.locator(".glimmer-folder-overlay .glimmer-folder-row", has_text="旅行")
    target.wait_for()
    page.evaluate(drag, [None, target.element_handle(), True])
    page.wait_for_timeout(300)
    assert folder_of("a") == "f2" and page.get_by_text("已移到「旅行」").is_visible()
    page.get_by_role("button", name="撤销", exact=True).last.click()
    page.wait_for_timeout(300)
    assert folder_of("a") == "f1"
    page.mouse.move(900, 500)
    page.mouse.move(910, 510)
    page.locator(".glimmer-folder-overlay").wait_for(state="detached")
    row(page, "20260902").hover()
    row(page, "20260902").get_by_title("移动到文件夹").click()
    dialog = page.get_by_role("dialog")
    assert dialog.locator("select").count() == 0
    assert "九月" in dialog.locator("[aria-current=true]").inner_text()
    dialog.get_by_role("button", name="旅行").click()
    page.wait_for_timeout(300)
    assert folder_of("b") == "f2" and dialog.count() == 0

    # Pinned stays pinned.
    page.mouse.move(20, 300)
    page.mouse.move(22, 310)
    page.get_by_title("固定侧栏，一直显示", exact=True).click()
    page.reload()
    page.locator(".ProseMirror").wait_for()
    assert page.get_by_title("收起侧栏").is_visible()

    # Export: everything means everything, even while a search is on.
    page.fill(search, "跑步")
    page.get_by_title("导出").first.click()
    assert page.get_by_text("导出全部数据").count() == 0
    page.get_by_role("dialog").get_by_text("所有日记").first.click()
    everything = sum(1 for item in stored(page) if not item.get("isTemplateDiary"))
    assert everything >= 4 and f"{everything} 篇" in page.get_by_role("dialog").inner_text(), page.get_by_role("dialog").inner_text()

    # Desktop: restoring asks first, backs up what is there, then replaces it.
    page = open_app(desktop=True)
    page.keyboard.press("ControlOrMeta+n")
    page.wait_for_timeout(300)
    assert in_text(page) and len(stored(page)) == 4 + sum(1 for item in stored(page) if item["id"].startswith("00000000")), len(stored(page))
    row(page, "20260901").click()
    page.locator(".ProseMirror a").click()
    page.locator("[data-link-menu]").get_by_text("打开").click()
    page.wait_for_timeout(50)
    assert ["open_external_link", {"url": "https://example.com/article"}] in page.evaluate("window.calls")

    def restore():
        page.mouse.move(800, 700)
        page.wait_for_timeout(250)
        page.get_by_title("设置").first.click()
        page.get_by_role("button", name="数据安全").click()
        page.get_by_role("button", name="恢复", exact=True).first.click()
        page.get_by_text("恢复这份备份？").wait_for()

    restore()
    kept = stored(page)
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    assert stored(page) == kept and page.get_by_role("dialog").count() == 1
    page.keyboard.press("Escape")
    restore()
    assert page.evaluate("document.activeElement.textContent.trim()") == "取消"
    if shots:
        page.wait_for_timeout(400)
        page.screenshot(path=f"{shots}/restore.png")
    confirm = page.get_by_role("dialog").last.get_by_role("button", name="恢复", exact=True)
    page.evaluate("window.failBackups = true")
    confirm.click()
    page.wait_for_timeout(400)
    assert stored(page) == kept, "no backup, no replacing"
    page.evaluate("window.failBackups = false")
    page.get_by_role("button", name="恢复", exact=True).first.click()
    with page.expect_navigation():
        confirm.click()
    page.locator(".ProseMirror").wait_for()
    page.wait_for_timeout(500)
    ids = {item["id"] for item in stored(page) if not item["id"].startswith("00000000")}
    assert ids == {"old"}, ids
    saved = json.loads(page.evaluate("sessionStorage.written"))
    assert {"a", "b", "c"} <= {item["id"] for item in saved["data"]["diaries"]}

    # Phone width: same paths, from the list and back.
    page = open_app(width=390, height=780)
    page.get_by_label("打开日记列表").click()
    page.fill(search, "紫色雨伞")
    row(page, "20260902").click()
    page.wait_for_timeout(250)
    assert in_view(page, ".ProseMirror .search-hit.is-current")
    page.get_by_label("打开日记列表").click()
    page.get_by_title("打开今天的日记，还没写就新建").first.click()
    page.wait_for_timeout(250)
    assert in_text(page) and page.locator(".ProseMirror").is_visible()

    assert not problems, problems
    browser.close()
print("everyday editing ok")
