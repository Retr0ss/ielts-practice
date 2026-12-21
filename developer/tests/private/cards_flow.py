"""Exercise the mobile word sheet, real local dictionary and synced review queue."""
import re
from playwright.sync_api import sync_playwright, expect

URL = 'https://127.0.0.1:8791'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(ignore_https_errors=True, viewport={'width':393, 'height':852})
    try:
        page = context.new_page()
        page.set_default_timeout(15000)
        errors, calls = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))

        def analysis(route):
            data = route.request.post_data_json
            calls.append(data)
            body = '词义 / 句意\n皇帝\n\nIELTS 场景原创例句\n1. The emperor smiled.\n皇帝笑了。\n\n2. The emperor left.\n皇帝离开了。'
            if data['category']=='grammar':
                body = '词义 / 句意\n测试例句译文\n\n逐句精读\n原句 1 · ' + data['text'] + '\n译文 · 测试例句译文\n'
                body += '\n'.join(w+'｜'+w+'｜词性｜本句词义｜用法' for w in re.findall(r"[A-Za-z]+(?:['’-][A-Za-z]+)*",data['text']))
            route.fulfill(json={'status':'complete','analysis':body})

        page.route('**/api/analysis',analysis)
        page.goto(URL+'/learn/cards.html')
        page.locator('#access-code').fill('local-test-access-code-not-for-production')
        page.locator('#login-form button[type=submit]').click()
        page.wait_for_url('**/learn/cards.html')
        expect(page.locator('#wc-card h2')).to_have_text('selfish',timeout=15000)
        for width in [320,1280,393]:
            page.set_viewport_size({'width':width,'height':852})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        dialog = page.locator('#word-dialog')
        page.locator('#wc-card h2').click()
        expect(dialog.locator('#word-title')).to_have_text('selfish')
        expect(dialog.locator('#word-meaning')).to_contain_text('自私')
        dialog.locator('#word-close').click()
        page.locator('#wc-card .wc-token',has_text='whole').first.click()
        expect(dialog.locator('#word-meaning')).to_contain_text('整体')
        dialog.get_by_role('button',name='the whole',exact=True).click()
        expect(dialog.locator('#word-title')).to_have_text('the whole')
        expect(dialog.locator('#word-meaning')).to_contain_text('整个')
        dialog.locator('#wc-controls .wc-secondary').click()
        expect(dialog.locator('.wc-example')).to_have_count(1)
        dialog.locator('.wc-token',has_text='selfish').first.click()
        expect(dialog.locator('#word-title')).to_have_text('selfish')
        dialog.locator('.wc-chip').filter(has_text='返回').click()
        expect(dialog.locator('#word-title')).to_have_text('the whole')
        if dialog.locator('.wc-star').get_attribute('aria-pressed')=='false':
            dialog.locator('.wc-star').click()
        expect(dialog.locator('.wc-star')).to_have_attribute('aria-pressed','true')
        dialog.locator('#wc-controls .wc-primary').click()
        dialog.locator('.wc-grade').nth(1).click()
        expect(dialog.locator('#wc-message')).to_contain_text('10 分钟后')
        page.mouse.click(12,90)
        expect(dialog).to_be_hidden()
        page.locator('#wc-card .wc-token',has_text='know').first.click()
        dialog.get_by_role('button',name='I know',exact=True).click()
        expect(dialog.locator('#word-meaning')).to_contain_text('我知道')
        page.keyboard.press('Escape')
        page.locator('#wc-rate .wc-grade').first.click()
        expect(page.locator('#wc-card h2')).to_have_text('whole')
        page.evaluate('async()=>{await AtlasPrivate.sync();await AtlasPrivate.sync()}')
        page.reload()
        page.wait_for_selector('#wc-card .wc-hero')
        page.select_option('#wc-list','stars')
        expect(page.locator('#wc-card h2')).to_have_text('the whole')
        expect(page.locator('.wc-history')).to_contain_text('模糊')
        assert page.evaluate("async()=> (await AtlasWordStudy.list()).get('the whole').dirty") is False
        page.select_option('#wc-list','core')
        expect(page.locator('#wc-card h2')).to_have_text('emperor')
        expect(page.locator('.wc-citation').first).to_contain_text('选自')
        assert not calls
        page.locator('#wc-card .wc-translate').first.click()
        expect(page.locator('#wc-card .wc-zh').first).to_have_text('测试例句译文')
        page.locator('#wc-card .wc-token').first.click()
        expect(dialog.locator('.current-meaning')).to_have_text('本句词义')
        page.keyboard.press('Escape')
        page.locator('#wc-card .wc-ai button').click()
        expect(page.locator('#wc-card')).to_contain_text('皇帝笑了。')
        assert [x['category'] for x in calls]==['grammar','vocabulary']
        page.locator('#wc-search').click()
        page.locator('#wc-input').fill('I know the whole story.')
        page.locator('#wc-query button').click()
        page.locator('#wc-paste .wc-token',has_text='whole').first.click()
        expect(dialog.locator('.wc-chip').last).to_have_text('the whole')
        assert not errors, errors
        print('PASS: cards, local phrases, nested sheets, favorites, sync, scheduling, real article sources, explicit mocked translations, paste.')
    finally:
        context.close()
        browser.close()
