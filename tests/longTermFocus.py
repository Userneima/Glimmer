"""在推 strip: shows the 在推 section plus deadline items due within 7 days, never 搁置.

Run against a local Vite server without Supabase:
  python3 tests/longTermFocus.py 5173
"""
import os
import sys
from playwright.sync_api import sync_playwright, expect

origin = 'http://127.0.0.1:' + str(int(sys.argv[1]))

SEED = """(() => {
  const day = (offset) => {
    const d = new Date(); d.setDate(d.getDate() + offset);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const item = (name, ...subs) => '<li><p>' + name + '</p><ul>' + subs.map((s) => '<li><p>' + s + '</p></li>').join('') + '</ul></li>';
  const lt = '<h2>今天建议做</h2><ul><li><p>不是长期的事；下一步：不该出现</p></li></ul>'
    + '<h2>在推</h2><ul>' + item('兴趣卡（抖音）', '做到：12-28 测试卡', '下一步：扫码复测') + item('截图记账', '下一步：记几天账') + item('三号', '下一步：a') + item('四号', '下一步：b') + item('五号', '下一步：c') + item('六号', '下一步：d') + '</ul>'
    + '<h2>有截止的事</h2><ul>'
    + item('入党', '下一步：交座谈表', '截止：' + day(3))
    + item('论文', '下一步：写开题', '截止：' + day(20))
    + item('助教', '下一步：复评作业', '截止：材料里没看到')
    + item('实习', '下一步：定底线', '截止：' + day(-2))
    + item('今天的事', '下一步：交表', '截止：' + day(0))
    + '</ul>'
    + '<h2>搁置</h2><ul>' + item('根系图', '下一步：量 CPU', '为什么停：先推别的') + '</ul>';
  const now = Date.now();
  localStorage.diaries = JSON.stringify([
    {id: '00000000-0000-4000-a000-000000000001', title: '长期任务', createdAt: 1, updatedAt: now, tags: [], folderId: null, content: lt},
    {id: 't', title: '20261229-', createdAt: now, updatedAt: now, tags: [], folderId: null, content: '<p>x</p>'},
  ]);
})()"""

with sync_playwright() as pw:
    browser = getattr(pw, os.getenv('ENGINE', 'chromium')).launch()
    page = browser.new_page(locale='zh-CN', service_workers='block', viewport={'width': 1280, 'height': 800})
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin + '/') else r.abort())
    page.on('pageerror', lambda error: print('page error:', error))
    page.set_default_timeout(5000)

    # Dates without a year count as overdue for at most 60 days, otherwise as the next one.
    page.goto(origin)
    years = page.evaluate("""async () => {
      const m = await import('/src/utils/longTermFocus.ts');
      const at = (s) => new Date(s).getTime();
      const year = (t) => t === null ? null : new Date(t).getFullYear();
      return [
        year(m.parseDueDate('1-05 交初稿', at('2026-12-30T10:00'))),
        year(m.parseDueDate('12-28', at('2027-01-03T10:00'))),
        year(m.parseDueDate('3月2日', at('2026-12-30T10:00'))),
        year(m.parseDueDate('2027-06-01', at('2026-12-30T10:00'))),
        m.parseDueDate('材料里没看到', at('2026-12-30T10:00')),
        m.parseDueDate('2-30', at('2026-12-30T10:00')),
        year(m.parseDueDate('7-05 截稿', at('2026-12-30T10:00'))),
        year(m.parseDueDate('12-01', at('2026-12-30T10:00'))),
        m.parseDueDate('112-200', at('2026-12-30T10:00')),
        m.parseDueDate('v1.2 发布', at('2026-12-30T10:00')),
        new Date(m.parseDueDate('1月5日（原定 2026-12-28）', at('2026-12-30T10:00'))).getDate(),
      ];
    }""")
    assert years == [2027, 2026, 2027, 2027, None, None, 2027, 2026, None, None, 5], years

    # With group headings but no 在推 section, only due-soon items show; 搁置 never does.
    only_due = page.evaluate("""async () => {
      const m = await import('/src/utils/longTermFocus.ts');
      const d = new Date(); d.setDate(d.getDate() + 2);
      const due = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
      const html = '<h2>有截止的事</h2><ul><li><p>交表</p><ul><li><p>截止：' + due + '</p></li></ul></li></ul>'
        + '<h2>搁置</h2><ul><li><p>旧项目</p><ul><li><p>下一步：不该出现</p></li></ul></li></ul>';
      return m.parseLongTermFocus(html).map((i) => i.name);
    }""")
    assert only_due == ['交表'], only_due

    page.evaluate(SEED)
    page.reload()
    page.locator('.glimmer-diary-row', has_text='x').first.click()
    strip = page.locator('ul.mt-1\\.5').first
    expect(strip).to_be_visible()
    rows = strip.locator(':scope > li').all_inner_texts()
    names = [row.split('\n')[0].strip() for row in rows]
    # 在推 first in his order, then deadlines by date; the far one, the undated one and 搁置 stay out.
    assert names == ['兴趣卡', '截图记账', '三号', '四号', '五号', '实习', '今天的事', '入党'], rows
    joined = '\n'.join(rows)
    assert '截止已过 2 天' in joined and '今天截止' in joined and '3 天后截止' in joined, joined
    for absent in ['论文', '助教', '根系图', '不该出现']:
        assert absent not in joined, (absent, joined)
    expect(page.get_by_text('在推（6）')).to_be_visible()
    expect(page.get_by_text('还有 1 件')).to_be_visible()
    browser.close()
print('long-term focus ok')
