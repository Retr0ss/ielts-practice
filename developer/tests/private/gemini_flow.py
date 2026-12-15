"""Check repeated words and persistence in a mobile-sized Gemini preview."""
from playwright.sync_api import sync_playwright, expect

URL = 'https://127.0.0.1:8791'
text = 'They produce produce. The price was low.'
analysis = """词义 / 句意
他们生产农产品。价格曾经很低。

逐句精读
原句 1 · They produce produce.
译文 · 他们生产农产品。
They｜they｜代词｜他们｜第三人称复数
produce｜produce｜动词｜生产｜produce food 生产食物
produce｜produce｜名词｜农产品｜fresh produce 新鲜农产品

原句 2 · The price was low.
译文 · 价格曾经很低。
The｜the｜冠词｜特指｜修饰 price
price｜price｜名词｜价格｜price of goods 商品价格
was｜be｜系动词｜过去是｜一般过去时
low｜low｜形容词｜低｜此处描述价格

补充与不确定之处
<img src=x onerror="window.__injected=true">"""
config = {'enabled': True, 'defaultProvider': 'gemini', 'providers': [
    {'id': 'gemini', 'label': 'Gemini', 'model': 'gemini-3.5-flash-lite', 'enabled': True}
], 'usage': {'remaining': 100, 'dailyLimit': 100}}
result = {'status': 'complete', 'analysis': analysis,
          'metadata': {'provider': 'gemini', 'model': 'gemini-3.5-flash-lite',
                       'generatedAt': '2026-12-15T01:00:00Z'},
          'usage': {'remaining': 99, 'dailyLimit': 100}}
requests = []


def analyze(route):
    requests.append(route.request.post_data_json)
    route.fulfill(json=result)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(ignore_https_errors=True, viewport={'width': 393, 'height': 852})
    try:
        page = context.new_page()
        page.route('**/api/analysis/config', lambda route: route.fulfill(json=config))
        page.route('**/api/analysis', analyze)
        page.goto(URL + '/learn/login.html')
        page.locator('#access-code').fill('local-test-access-code-not-for-production')
        page.locator('button[type=submit]').click()
        page.wait_for_url('**/learn/index.html')
        expect(page.locator('#analyze')).to_be_enabled()
        page.locator('#note-text').fill(text)
        source = page.locator('#source-sentences .sentence-word')
        expect(source).to_have_count(7)
        source.nth(3).click()
        expect(page.locator('#word-meaning')).to_contain_text('定冠词')
        expect(page.locator('#word-context')).to_be_hidden()
        page.locator('#word-close').click()
        assert not requests
        page.locator('#analyze').click()
        preview = page.locator('#analysis-preview-text')
        expect(preview.locator('.aligned-card')).to_have_count(2)
        expect(preview.locator('.aligned-word')).to_have_count(7)
        assert requests[0]['provider'] == 'gemini'
        assert not preview.locator('img').count()
        assert page.evaluate('window.__injected === undefined')
        preview.locator('.aligned-card').first.evaluate('el=>el.scrollIntoView({block:"center"})')
        page.screenshot(path='/tmp/atlas-precision.png')
        for index, meaning in [(1, '生产'), (2, '农产品'), (5, '过去是')]:
            source.nth(index).click()
            expect(page.locator('#word-context .current-meaning')).to_have_text(meaning)
            if index == 2:
                expect(page.locator('#word-context')).to_contain_text('fresh produce')
                expect(page.locator('#word-source')).not_to_be_empty()
                page.screenshot(path='/tmp/atlas-context.png')
            if index == 5:
                expect(page.locator('#word-context')).to_contain_text('原形 be')
            page.locator('#word-close').click()
        page.locator('#analysis-replace').click()
        page.locator('button[type=submit]').click()
        expect(page.locator('#note-text')).to_have_value('')
        page.evaluate('async()=>{await AtlasPrivate.sync();await AtlasPrivate.sync()}')
        page.reload()
        card = page.locator('#notes .note-card').filter(has=page.locator('h3', has_text=text)).first
        card.locator('.sentence-study summary').click()
        expect(card.locator('.aligned-card')).to_have_count(2)
        card.locator('.aligned-word').nth(2).click()
        expect(page.locator('#word-context .current-meaning')).to_have_text('农产品')
        page.locator('#word-close').click()
        assert len(requests) == 1
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print('Gemini mobile preview, local lookup, word senses, sync and reload passed (mocked model).')
    finally:
        context.close()
        browser.close()
