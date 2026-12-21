document.querySelector('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.target.querySelector('button[type=submit]');
    const status = document.querySelector('#login-status');
    button.disabled = true;
    status.textContent = '正在进入…';
    try {
        const response = await fetch('/api/login', { method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'X-Atlas-Request': '1' },
            body: JSON.stringify({ accessCode: document.querySelector('#access-code').value.trim() }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '登录失败');
        document.querySelector('#access-code').value = '';
        const next = new URLSearchParams(location.search).get('next');
        const fragment = location.hash;
        if (next === 'gil-2027') location.replace('/learn/gil-2027.html'+(/^#s\d+-w\d+$/.test(fragment)?fragment:''));
        else if (next === 'cards') location.replace('/learn/cards.html'+(/^#list=(stars|due)$/.test(fragment)?fragment:''));
        else if (next === 'notes') location.replace('/learn/index.html');
        else if (next === 'daily') location.replace('/learn/daily.html'+(/^#(sample|\d{4}-\d\d-\d\d)-s\d+$/.test(fragment)?fragment:''));
        else if (['browse','practice','more','settings'].includes(next)) location.replace('/index.html?view='+next);
        else location.replace('/index.html');
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
});

const reveal = document.querySelector('#reveal-code');
reveal.addEventListener('click', () => {
    const field = document.querySelector('#access-code');
    const show = field.type==='password';
    field.type=show ? 'text' : 'password';
    reveal.setAttribute('aria-pressed',String(show));
    reveal.setAttribute('aria-label',show ? '隐藏访问码' : '显示访问码');
});
