"""Run against local Wrangler with an annotated article packaged from either source."""
from playwright.sync_api import sync_playwright, expect
from os import environ
import re

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=environ.get('ATLAS_CHROMIUM'))
    page = browser.new_page(ignore_https_errors=True, viewport={'width':390, 'height':844},
                            has_touch=True, is_mobile=True)
    page.set_default_timeout(9000)
    errors, api = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda req: api.append(req.url) if '/api/analysis' in req.url else None)
    url = 'https://127.0.0.1:8791/learn/gil-2027.html'
    page.goto(url)
    expect(page).to_have_url(re.compile(r'/learn/login.html\?next=gil-2027$'))
    page.locator('#access-code').fill('local-test-access-code-not-for-production')
    page.locator('button[type=submit]').click()
    page.wait_for_url(url)
    expect(page.locator('#original button')).to_have_count(2936)
    article = page.locator('#original')
    initial = article.inner_text()
    assert 'on this journey.' in initial and not re.search(r'[\u4e00-\u9fff]',initial)
    expect(page.locator('#word-dialog')).not_to_be_visible()
    page.screenshot(path='/tmp/reading-open.png')
    for w in [320,390,768,1280,390]:
        page.set_viewport_size({'width':w, 'height':844})
        assert page.evaluate('document.documentElement.scrollWidth') == w
    term = article.locator('.intro').get_by_role('button', name='musings', exact=True)
    term.tap()
    expect(page.locator('#word-context')).to_contain_text('感想')
    expect(page.locator('.read-phrase')).to_contain_text('Some random musings')
    expect(page.locator('#word-meaning')).not_to_contain_text('正在查词')
    expect(page.locator('#word-phonetic')).to_contain_text('zɪŋz')
    page.screenshot(path='/tmp/reading-word.png')
    page.locator('.reading-note summary').tap()
    expect(page.locator('.reading-note p')).to_contain_text('随手写下')
    page.locator('#word-close').tap()
    expect(page.locator('#word-dialog')).not_to_be_visible()
    paragraph = article.locator('p',has_text='come up with new drugs')
    for part in ['come','up','with']:
        t = paragraph.get_by_role('button',name=part,exact=True).first
        t.evaluate("el=>el.scrollIntoView({block:'center'})")
        before = page.evaluate('scrollY')
        t.tap()
        expect(page.locator('.read-phrase')).to_contain_text('come up with')
        expect(page.locator('.read-phrase')).to_contain_text('想出')
        page.locator('.wc-chip',has_text='come up with').tap()
        expect(page.locator('#word-meaning')).to_contain_text('想出')
        page.locator('#word-close').tap()
        expect(page.locator('#word-dialog')).not_to_be_visible()
        assert abs(page.evaluate('scrollY')-before) < 3
    article.get_by_role('button',name='accelerate',exact=True).first.tap()
    expect(page.locator('.current-meaning')).to_have_text('加速')
    page.keyboard.press('Escape')
    expect(page.locator('#word-dialog')).not_to_be_visible()
    assert article.inner_text() == initial
    page.locator('.read-nav a').tap()
    page.wait_for_url('**/learn/daily.html')
    page.screenshot(path='/tmp/reading-daily.png')
    page.locator('.reading-link').tap()
    page.wait_for_url(url)
    expect(page.locator('#original button')).to_have_count(2936)
    assert not errors and not api, (errors,api)
    print('OK: sign-in, source-only text, phrase from each position, close & retain scroll, lesson link, no AI calls.')
    browser.close()
