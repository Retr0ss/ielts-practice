"""Original practice portal and personal pages on a local Wrangler instance only."""
from playwright.sync_api import sync_playwright, expect

URL = 'https://127.0.0.1:8791'

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(ignore_https_errors=True, viewport={'width': 393, 'height': 852})
    try:
        page = context.new_page()
        page.set_default_timeout(14000)
        page.on('dialog', lambda dialog: dialog.accept())
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def navigate(name):
            page.locator(f'#atlas-header [data-page="{name}"]:visible').click()

        def check_width():
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.url

        page.goto(URL + '/')
        page.locator('#access-code').fill('local-test-access-code-not-for-production')
        page.get_by_role('button', name='进入学习', exact=True).click()
        page.wait_for_url(URL + '/index.html')
        page.wait_for_function('window.app?.isInitialized')
        page.locator('#license-modal .lm-btn').click()
        expect(page.locator('#overview-view.active .category-card').first).to_be_visible()
        for width in (320, 393, 1280, 393):
            page.set_viewport_size({'width': width, 'height': 852})
            check_width()
            expect(page.locator('.atlas-nav .atlas-item:visible')).to_have_count(5 if width < 800 else 7)
            assert page.locator('.category-actions button').evaluate_all('''buttons => buttons.every(button =>
                button.getBoundingClientRect().right <= button.closest('.category-card').getBoundingClientRect().right)''')

        page.locator('[data-action="browse-category"][data-category=P1]').click()
        expect(page.locator('#browse-view.active .exam-item').first).to_be_visible()
        check_width()
        with page.expect_popup() as popup:
            page.locator('.exam-item[data-exam-id="p1-high-01"] [data-action=start]').click()
        exam = popup.value
        expect(exam.locator('body')).to_contain_text('A Brief History of Tea', timeout=12000)
        expect(exam.locator('#atlas-header')).to_have_count(0)
        expect(exam.locator('#atlas-look')).to_have_attribute('href', '/learn/exam.css')
        expect(exam.locator('html')).to_have_attribute('data-atlas-look', 'aqua')

        navigate('daily')
        expect(page.locator('#home')).to_be_visible()
        navigate('notes')
        expect(page.locator('#note-text')).to_be_visible()
        navigate('practice')
        expect(page.locator('#practice-view.active')).to_be_visible(timeout=12000)
        navigate('settings')
        expect(page.locator('#settings-view.active')).to_be_visible()
        for choice in ('classic', 'aqua'):
            toggle = page.locator(f'#atlas-appearance [data-look="{choice}"]')
            toggle.click()
            expect(toggle).to_have_attribute('aria-pressed', 'true')
            expect(exam.locator('html')).to_have_attribute('data-atlas-look', choice)
            page.reload()
            page.wait_for_function('window.app?.isInitialized')
            expect(toggle).to_have_attribute('aria-pressed', 'true')
            expect(page.locator('html')).to_have_attribute('data-atlas-look', choice)
            assert page.evaluate("!!getComputedStyle(document.documentElement).getPropertyValue('--a-primary')") == (choice == 'aqua')
            check_width()
        exam.close()
        navigate('more')
        expect(page.locator('#more-view.active [data-action=open-vocab]')).to_be_visible()
        navigate('overview')
        page.locator('[data-overview-action=suite]').click()
        expect(page.locator('#suite-mode-selector-modal')).to_be_visible()
        for label, selector in [('单词背诵', '#vocab-view.active'),
                                ('阅读背题', '#browse-view.active .exam-item--memorize-selecting'),
                                ('全屏时钟', '#fullscreen-clock-overlay:not(.is-hidden)')]:
            page.goto(URL + '/')
            page.wait_for_function('window.app?.isInitialized')
            page.locator('.atlas-shortcuts button').filter(has_text=label).click()
            page.locator(selector).first.wait_for(state='visible')
            if label=='单词背诵':
                page.locator('#vocab-view [data-action=reveal-meaning]').first.click()
                page.locator('.vocab-side-panel .wc-token').first.click()
                expect(page.locator('#word-dialog #word-source')).not_to_be_empty(timeout=12000)
                page.locator('#word-close').click()
        assert not errors, errors
        print('PASS: root login, mobile and desktop controls, P1 exam, daily, notes, records, settings, tools and suite.')
    finally:
        context.close()
        browser.close()
