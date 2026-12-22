"""Run with Python Playwright against an isolated local Glimmer dev server.

A pasted picture is still there after the entry is reopened and edited.
"""
import sys
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=["--password-store=basic", "--use-mock-keychain"])
    page = browser.new_page(viewport={"width": 1280, "height": 860})
    page.set_default_timeout(8000)
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(origin + "/") else route.abort())
    page.add_init_script("localStorage.glimmer_last_user_id = 'image-test'")
    page.goto(origin)
    editor = page.locator(".ProseMirror")
    picture = editor.locator("img")
    editor.click()
    page.keyboard.type("before")
    page.evaluate("""async () => {
        const canvas = document.createElement('canvas')
        canvas.width = 300
        canvas.height = 160
        const blob = await new Promise(done => canvas.toBlob(done, 'image/png'))
        const clipboardData = new DataTransfer()
        clipboardData.items.add(new File([blob], 'shot.png', {type: 'image/png'}))
        document.querySelector('.ProseMirror').dispatchEvent(
            new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}))
    }""")
    picture.wait_for()

    def wait_saved(text):
        page.wait_for_function("""text => JSON.parse(localStorage['diaries-image-test'] ?? '[]')
            .some(diary => diary.content.includes('data:image/png') && diary.content.includes(text))""", arg=text)

    wait_saved("before")
    page.reload()
    picture.wait_for()
    assert picture.evaluate("el => el.naturalWidth") == 300
    editor.locator("p").first.click()
    page.keyboard.type("after")
    wait_saved("after")
    page.reload()
    picture.wait_for()
    browser.close()
print("pasted image: ok")
