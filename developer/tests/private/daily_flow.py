"""Daily lesson UI using the real local app, public sample and no Google requests."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(ignore_https_errors=True, viewport={'width':393,'height':852})
    try:
        page = context.new_page()
        page.set_default_timeout(6500)
        errors, calls = [], []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.on('request', lambda req: calls.append(req.url) if '/api/daily/' in req.url else None)
        page.goto('https://127.0.0.1:8791/learn/daily.html')
        page.locator('#access-code').fill('local-test-access-code-not-for-production')
        page.locator('button[type=submit]').click()
        page.wait_for_url('**/learn/daily.html')
        expect(page.locator('#availability')).to_contain_text('Gemini')
        page.screenshot(path='/tmp/daily-home.png', full_page=True)
        page.set_viewport_size({'width':1280,'height':888})
        page.screenshot(path='/tmp/daily-wide.png', full_page=True)
        page.set_viewport_size({'width':393,'height':852})
        page.locator('#demo').click()
        expect(page.locator('.flip')).to_have_count(8)
        expect(page.locator('.vocab .sense')).to_have_count(0)
        page.locator('.flip strong').first.click()
        expect(page.locator('#word-title')).to_have_text('shelter')
        expect(page.locator('#word-context .current-meaning')).to_contain_text('庇护')
        page.locator('#word-close').click()
        expect(page.locator('.vocab .sense')).to_have_count(0)
        page.get_by_role('button', name='回忆词义，点此揭晓').first.click()
        expect(page.locator('.vocab .sense')).to_have_count(1)
        page.locator('[data-step="1"]').click()
        page.locator('.article .sentence-word',has_text='shelter').first.click()
        expect(page.locator('#word-context .current-meaning')).to_have_text('遮蔽')
        page.locator('#word-close').click()
        page.locator('.translate').nth(1).click()
        expect(page.locator('.detail .sense-groups dt')).to_have_count(3)
        page.screenshot(path='/tmp/daily-translation.png')
        page.locator('.detail .aligned-word').nth(2).click()
        expect(page.locator('#word-context .current-meaning')).to_have_text('街道')
        page.locator('#word-close').click()
        page.get_by_role('button',name='＋ 收进笔记').click()
        expect(page.locator('#notice')).to_contain_text('笔记')
        page.locator('[data-step="2"]').click()
        for i,answer in enumerate([1,2,0,0]):
            page.locator(f'[name="q{i}"]').nth(answer).check()
        page.get_by_role('button',name='交卷并查看解析').click()
        expect(page.locator('#stage h2')).to_contain_text('3 / 4')
        expect(page.locator('.explanation')).to_have_count(4)
        page.locator('[data-step="3"]').click()
        page.locator('#draft').fill('We should prioritise shade.')
        assert not calls
        page.locator('#back').click()
        expect(page.locator('#home')).to_be_visible()
        sample = page.evaluate('window.AtlasSample')
        sample['source'] = 'gemini'
        day = '2026-12-16'
        state = {'today':day, 'day':day,'history':[], 'enabled':True, 'record':None, 'model':'mocked'}
        record = {'lesson':sample,'day':day,'version':1,'score':None,'draft':'','feedback':None,'answers':[None]*4}
        page.route('**/api/daily*', lambda r:r.fulfill(json=state))

        def post(route):
            body = route.request.post_data_json
            operation = route.request.url.split('/')[-1]
            if operation == 'lesson':
                assert body['words']=='access, route'
            elif operation == 'review':
                assert record['draft'].startswith('Every') and record['draft'].endswith('schools.')
                record['feedback']={'revision':'Example revision','strength':'观点明确','corrections':['举例说明'],'nextStep':'继续练习'}
            else:
                record.update(body)
                if operation=='quiz':
                    record['score']=4
            record['version']+=1
            state['record']=record
            state['history']=[{'day':day,'title':sample['title'],'score':record['score'],'reviewed':bool(record['feedback'])}]
            route.fulfill(json=record)
        page.route('**/api/daily/*',post)
        page.reload()
        expect(page.locator('#generate')).to_be_enabled()
        page.locator('#targets').fill('access, route')
        page.locator('#generate').click()
        page.locator('[data-step="2"]').click()
        for i,answer in enumerate([1,2,0,2]):
            page.locator(f'[name="q{i}"]').nth(answer).check()
        page.get_by_role('button',name='交卷并查看解析').click()
        expect(page.locator('#stage h2')).to_contain_text('4 / 4')
        page.locator('[data-step="3"]').click()
        page.locator('#draft').fill('Every city should maintain cooler pedestrian routes.')
        page.locator('#save').click()
        expect(page.locator('#save')).to_be_disabled()
        page.locator('#draft').fill('Every city should maintain cooler pedestrian routes near schools.')
        page.get_by_role('button',name='提交 Gemini 批改').click()
        expect(page.locator('.feedback')).to_contain_text('Example revision')
        page.reload()
        page.locator('.history-row').first.click()
        expect(page.locator('#stage h2')).to_contain_text('4 / 4')
        page.locator('[data-step="3"]').click()
        expect(page.locator('#draft')).to_have_attribute('readonly','')
        expect(page.locator('.feedback')).to_contain_text('举例说明')
        assert [url.split('/')[-1] for url in calls]==['lesson','quiz','save','save','review'],calls
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors, errors
        print('PASS: Daily sample, progress, quiz, writing, history, mobile layout, no paid calls.')
    finally:
        context.close()
        browser.close()
