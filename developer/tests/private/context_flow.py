"""Run with local Wrangler and an empty disposable D1. No access to production."""
from os import environ
from playwright.sync_api import sync_playwright, expect
import re

base = 'https://127.0.0.1:8791/learn/'
errors, calls = [], []

def login(browser, path):
    page = browser.new_page(ignore_https_errors=True, viewport={'width':390,'height':844},
                            is_mobile=True, has_touch=True)
    page.set_default_timeout(10000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda req: calls.append(req.url) if '/api/analysis' in req.url and req.method=='POST' else None)
    page.goto(base+path)
    page.locator('#access-code').fill('local-test-access-code-not-for-production')
    page.locator('#login-form button[type=submit]').click()
    page.wait_for_url(base+path)
    return page

def sync(page):
    page.evaluate('async()=>{await AtlasPrivate.sync(); await AtlasPrivate.sync()}')

def note(page,term):
    return page.evaluate('async term=>AtlasWordStudy.find(term)',term)

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=environ.get('ATLAS_CHROMIUM'))
    page=login(browser,'gil-2027.html')
    original=page.locator('#original')
    sheet=page.locator('#word-dialog')
    favorite=sheet.locator('.wc-save-star')
    enqueue=sheet.locator('.wc-enqueue')
    def close():
        sheet.locator('#word-close').tap()
        expect(sheet).not_to_be_visible()
    first=original.locator('p').filter(has_text='Everything continues').get_by_role('button',name='accelerate',exact=True)
    first.tap()
    expect(favorite).to_be_visible()
    expect(enqueue).to_be_enabled()
    assert not note(page,'accelerate')
    page.screenshot(path='/tmp/ctx-lookup.png')
    favorite.tap()
    expect(favorite).to_have_attribute('aria-pressed','true')
    rec=note(page,'accelerate')
    assert rec['status']=='saved' and rec['card']['favorite']
    item=rec['card']['contexts'][0]
    assert item['meaning']=='加速' and '加速' in item['translation'] and 'Elad Gil' in item['source']
    assert item['sentence']=='Everything continues to accelerate in AI.'
    enqueue.tap()
    expect(enqueue).to_be_disabled()
    expect(sheet.locator('#wc-message')).to_contain_text('查看复习词卡')
    assert note(page,'accelerate')['status']=='review'
    page.screenshot(path='/tmp/ctx-saved.png')
    close()
    second=original.locator('p').filter(has_text='This will 10X').get_by_role('button',name='accelerate',exact=True)
    second.tap()
    expect(favorite).to_contain_text('收藏此句')
    favorite.tap()
    expect(favorite).to_have_attribute('aria-pressed','true')
    close()
    rec=note(page,'accelerate')
    assert rec['card']['contexts'][1]==item and len(rec['card']['contexts'])==2
    row=original.locator('p',has_text='come up with new drugs')
    row.get_by_role('button',name='up',exact=True).first.tap()
    sheet.get_by_role('button',name='come up with',exact=True).tap()
    favorite.tap()
    expect(favorite).to_have_attribute('aria-pressed','true')
    close()
    assert 'new drugs' in note(page,'come up with')['card']['contexts'][0]['sentence']
    assert not note(page,'up')
    sync(page)
    assert not page.evaluate("async()=> (await AtlasWordStudy.list()).get('accelerate').dirty")
    # A separate browser context has no shared IndexedDB.
    other=login(browser,'cards.html#list=stars')
    sync(other)
    expect(other.locator('#wc-list')).to_have_value('stars')
    expect(other.locator('#wc-list option[value=stars]')).to_contain_text('2')
    expect(other.locator('#wc-list option[value=due]')).to_contain_text('1')
    other.locator('#wc-list').select_option('due')
    expect(other.locator('#wc-card h2')).to_have_text('accelerate')
    expect(other.locator('#wc-card .wc-origin')).to_have_count(2)
    expect(other.locator('#wc-card')).to_contain_text('Everything continues to accelerate in AI.')
    other.screenshot(path='/tmp/ctx-review.png')
    other.locator('#wc-card .wc-origin').last.tap()
    expect(other.locator('.read-return')).to_have_text(item['sentence'])
    expect(other.locator('button.read-target')).to_have_text('accelerate')
    expect(other.locator('button.read-target')).to_be_in_viewport()
    other.screenshot(path='/tmp/ctx-return.png')
    page.goto(base+'index.html')
    page.locator('button[data-pane=review]').tap()
    page.select_option('#note-filter','stars')
    page.locator('#note-search').fill('Everything continues')
    expect(page.locator('#notes .note-card')).to_have_count(1)
    expect(page.locator('#notes .wc-example .wc-en')).to_have_text(item['sentence'])
    page.locator('#notes .wc-notebook-examples summary').tap()
    expect(page.locator('#notes .wc-origin')).to_have_count(2)
    page.screenshot(path='/tmp/ctx-notes.png')
    page.locator('#note-search').fill('new drugs')
    expect(page.locator('#notes .note-card h3').first).to_have_text('come up with')
    expect(page.locator('#notes .wc-example .wc-hit')).to_have_count(3)
    page.get_by_role('button',name='加入复习',exact=True).tap()
    expect(page.locator('#notes .actions')).to_contain_text('已掌握')
    sync(page)
    page.goto(base+'daily.html')
    page.locator('#demo').tap()
    page.locator('[data-step="1"]').tap()
    page.locator('.article .sentence-word',has_text='shelter').first.tap()
    enqueue.tap()
    expect(enqueue).to_have_text('已加入复习')
    close()
    sync(page)
    page.goto(base+'cards.html#term=shelter')
    expect(page.locator('#wc-card .wc-origin').first).to_be_visible()
    page.locator('#wc-card .wc-origin').first.tap()
    expect(page.locator('.article .active')).to_contain_text(re.compile('shelter',re.I))
    assert not errors and not calls,(errors,calls)
    browser.close()
    print('PASS: contextual star, review, phrase, multiple sources, sync, notebook, article and lesson links')
