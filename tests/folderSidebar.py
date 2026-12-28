"""Folder sidebar: counts, folding, pin button, touch menu.

Run against a local Vite server without Supabase:
  python3 tests/folderSidebar.py 5173
"""
import os
import sys
from playwright.sync_api import sync_playwright, expect

origin = 'http://127.0.0.1:' + str(int(sys.argv[1]))
SEED = """if (!localStorage.diaries) {
  const F = (id, name, parentId, c) => ({id, name, parentId, createdAt: c});
  const folders = [F('p1', '寒假', null, 1), F('p2', '研一下', null, 2)];
  for (let m = 10; m <= 12; m++) folders.push(F('m' + m, '2026-' + m, 'p2', m));
  localStorage.folders = JSON.stringify(folders);
  const e = (id, title, folderId) => ({id, title, createdAt: Date.now(), updatedAt: Date.now(), tags: [], folderId, content: '<p>x</p>'});
  localStorage.diaries = JSON.stringify([
    e('a', '20261201', 'm12'), e('b', '20261202', 'm12'), e('c', '20261101', 'm11'),
    e('d', '20260201', 'p1'), e('e', '20261203', null)]);
  localStorage['glimmer-sidebar-pinned'] = 'on';
}"""

with sync_playwright() as pw:
    browser = getattr(pw, os.getenv('ENGINE', 'chromium')).launch()

    def fresh(**options):
        page = browser.new_page(locale='zh-CN', service_workers='block', **options)
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin + '/') else r.abort())
        page.on('pageerror', lambda error: print('page error:', error))
        page.set_default_timeout(5000)
        page.add_init_script(SEED)
        page.goto(origin)
        return page

    def count(page, name):
        return page.locator('.glimmer-folder-row', has_text=name).first.locator('.glimmer-folder-count').inner_text()

    page = fresh(viewport={'width': 1280, 'height': 800})
    # Counts include subfolders. Nothing has been folded yet, so everything is open as before.
    assert count(page, '所有日记') == '5'
    assert count(page, '研一下') == '3'
    assert count(page, '寒假') == '1'
    page.locator('.glimmer-folder-row').get_by_text('2026-12', exact=True).click()
    assert count(page, '2026-12') == '2'

    # Folding hides the months and marks the parent as holding the selection; remembered after reload.
    page.get_by_label('收起「研一下」').click()
    expect(page.locator('.glimmer-folder-row').get_by_text('2026-12', exact=True)).to_have_count(0)
    parent = page.locator('.glimmer-folder-row', has_text='研一下')
    expect(parent).to_have_class(__import__('re').compile('has-hidden-selection'))
    page.reload()
    page.get_by_label('展开「研一下」').wait_for()
    page.wait_for_timeout(300)
    expect(page.locator('.glimmer-folder-row').get_by_text('2026-12', exact=True)).to_have_count(0)
    page.get_by_label('展开「研一下」').click()
    expect(page.locator('.glimmer-folder-row').get_by_text('2026-12', exact=True)).to_have_count(1)

    # Hovering a row swaps its count for the actions.
    row = page.locator('.glimmer-folder-row', has_text='寒假')
    row.hover()
    expect(row.locator('.glimmer-folder-count')).to_be_hidden()
    expect(row.get_by_title('编辑')).to_be_visible()

    # The pin button lives in the panel header.
    # Unpinning keeps the panel floating while the mouse is on it; pin it again from there.
    page.get_by_title('收起侧栏').click()
    page.locator('.glimmer-folder-overlay').get_by_title('固定侧栏，一直显示').click()
    page.reload()
    page.get_by_title('收起侧栏').wait_for()
    page.close()

    # Touch: one ⋯ per row instead of three icons; the menu renames.
    page = fresh(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True)
    page.get_by_label('打开日记列表').click()
    page.get_by_label('显示文件夹').click()
    row = page.locator('.glimmer-folder-row', has_text='寒假')
    expect(row.locator('.glimmer-folder-actions')).to_be_hidden()
    assert row.locator('.glimmer-folder-count').is_visible()
    page.get_by_label('「寒假」的更多操作').click()
    dialog = page.get_by_role('dialog')
    dialog.get_by_role('button', name='重命名文件夹').click()
    field = page.get_by_placeholder('文件夹名称')
    field.fill('寒假2')
    field.press('Enter')
    expect(page.locator('.glimmer-folder-row', has_text='寒假2')).to_have_count(1)
    page.close()
    browser.close()
print('folder sidebar ok')
