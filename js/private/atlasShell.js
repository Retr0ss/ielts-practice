// Loaded by the private Worker only. Keep the original view buttons and their
// event handlers on the practice page. The other documents link back to them.
(() => {
    'use strict';
    const $ = selector=>document.querySelector(selector);
    const original=$('#app .main-nav');
    const active=original?'overview':$('#reader')?'daily':$('#word-deck')?'cards':'notes';
    const icons={
        overview:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
        browse:'M4 5v15m5-17v17m5-15 5 15M4 9h5m6-1 3-1',
        daily:'M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm2-2v4m10-4v4M3 9h18M8.5 15l2.5 2.5 5-5',
        notes:'M20 12v7q0 2-2 2H5q-2 0-2-2V6q0-2 2-2h7M9 15l1-4L19 2l3 3-9 9Z',
        practice:'M3 12a9 9 0 1 0 2-5.7L3 9m0-5v5h5m4-2v5l3 2',
        more:'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm14 0v7m-3-3.5h6',
        settings:'m10 2-.7 2.5-2.2 1.3-2.6-.5L2.4 9l1.8 2v2l-1.8 2 2.1 3.7 2.6-.5 2.2 1.3.7 2.5h4l.7-2.5 2.2-1.3 2.6.5 2.1-3.7-1.8-2v-2l1.8-2-2.1-3.7-2.6.5-2.2-1.3L14 2ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0',
        sync:'M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5',
        vocab:'M3 6 10 3l4 9M6 6h12q2 0 2 2v11q0 2-2 2H7q-2 0-2-2V8q0-2 2-2M9 17l3.5-8 3.5 8m-5.5-3h4',
        memorize:'M5 3h10l4 4v14H5ZM14 3v5h5M8 12h8m-8 4h5',
        clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
        arrow:'M4 12h16m-6-6 6 6-6 6',
        book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'
    };
    // Only the static paths and strings below are used in markup.
    const icon=id=>'<svg class="atlas-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>';
    const top=document.createElement('header');
    top.id='atlas-header';
    top.innerHTML='<div class="atlas-head-inner"><a class="atlas-logo" href="/index.html"><img src="/learn/atlas-mark.svg" alt="">IELTS Atlas</a><div class="atlas-head-tools"><button class="atlas-sync" type="button" aria-label="立即同步" title="立即同步">'+icon('sync')+'<span>连接中</span></button></div></div>';
    const controls=top.querySelector('.atlas-head-tools');
    const nav=original||document.createElement('nav');
    nav.classList.add('atlas-nav');
    nav.setAttribute('aria-label','主导航');
    controls.before(nav);
    document.body.prepend(top);
    const names={overview:'首页',browse:'题库浏览',daily:'每日学习',notes:'学习笔记',practice:'练习记录',more:'更多工具',settings:'设置'};
    const links={overview:'/index.html',daily:'/learn/daily.html',notes:'/learn/index.html'};
    for (const [key,label] of Object.entries(names)) {
        const button=original?.querySelector('[data-view="'+key+'"]');
        const el=button||document.createElement('a');
        if (!button) el.href=links[key]||'/index.html?view='+key;
        el.classList.add('atlas-item');
        el.dataset.page=key;
        el.innerHTML=icon(key)+'<span>'+label+'</span>';
        if (!original&&active===key) el.classList.add('active');
        nav.append(el);
        if(key==='more'||key==='settings') {
            const aux=document.createElement(button?'button':'a');
            if(button){aux.type='button';aux.onclick=()=>button.click();}
            else aux.href=el.href;
            aux.setAttribute('aria-label',label); aux.title=label;
            aux.className='atlas-aux'; aux.dataset.page=key;
            aux.innerHTML=icon(key)+(key==='more'?'<span>工具</span>':'');
            controls.append(aux);
        }
    }
    const sync=$('.atlas-sync');
    function syncLabel(status) {
        const done=status.startsWith('已同步'), running=status.startsWith('正在');
        sync.dataset.state=done?'done':running?'running':'check';
        sync.title=status;
        sync.setAttribute('aria-label',status+'，点击同步');
        sync.querySelector('span').textContent=done?'已同步':running?'同步中':'待同步';
        if($('#atlas-status')) $('#atlas-status').textContent=status;
    }
    sync.onclick=()=>window.AtlasPrivate?.sync().catch(()=>{});
    window.addEventListener('atlas-private-status',e=>syncLabel(e.detail));
    function markActive() {
        const page=nav.querySelector('.atlas-item.active')?.dataset.page;
        for (const el of top.querySelectorAll('[data-page]')) {
            if (el.dataset.page===page) el.setAttribute('aria-current','page');
            else el.removeAttribute('aria-current');
        }
    }
    markActive();
    if (!original) return;
    new MutationObserver(markActive).observe(nav,{subtree:true,attributes:true,attributeFilter:['class']});
    // Retain upstream attribution and links without consuming the first screen.
    const footer=document.createElement('footer');
    footer.className='atlas-footer';
    const source=$('.hero-header');
    footer.innerHTML='<span data-atlas-status id="atlas-status" role="status">正在同步…</span><a href="/LICENSE">GPL-3.0</a>';
    footer.append(...source.querySelectorAll('.hero-brand-subtitle,a'));
    source.remove();
    $('#app').append(footer);
    const home=$('#overview-view');
    const card=document.createElement('section');
    card.className='atlas-cover';
    card.innerHTML='<img src="/learn/westminster.svg" class="atlas-art" alt=""><div class="atlas-copy">'+
        '<p class="atlas-kicker"></p><h1>学习总览</h1><div class="atlas-cta"><button type="button">浏览题库 '+icon('arrow')+
        '</button><a href="/learn/daily.html">'+icon('daily')+'每日学习</a></div></div>';
    const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'long'});
    const stamp=()=>card.querySelector('p').textContent=date.format(new Date());
    stamp();window.addEventListener('pageshow',stamp);
    card.querySelector('button').onclick=()=>nav.querySelector('[data-view=browse]').click();
    home.querySelector('.hero-panel__header').replaceWith(card);
    const shortcuts=document.createElement('nav');
    shortcuts.className='atlas-shortcuts';shortcuts.setAttribute('aria-label','常用工具');
    const shortcutsList=[
        ['open-vocab','vocab','单词背诵','间隔复习'],
        ['open-reading-memorize','memorize','阅读背题','原文定位'],
        ['open-clock','clock','全屏时钟','专注计时'],
        ['cards','book','例句背词','点词与复习']
    ];
    for (const [action,id,title,hint] of shortcutsList) {
        const el=document.createElement(action==='cards'?'a':'button');
        el.innerHTML='<span>'+icon(id)+'</span><span><b>'+title+'</b><small>'+hint+'</small></span>'+icon('arrow');
        if (action==='cards') el.href='/learn/cards.html';
        else {
            el.type='button';
            el.onclick=async()=>{
                el.disabled=true;
                try {
                    await window.AppEntry.ensureMoreToolsGroup();
                    if(home.classList.contains('active')) $('#more-view [data-action="'+action+'"]').click();
                } catch (_) {
                    nav.querySelector('[data-view=more]').click();
                } finally {el.disabled=false;}
            };
        }
        shortcuts.append(el);
    }
    card.after(shortcuts);
    const themes=$('#theme-options-scroller');
    if(themes) {
        const paper=document.createElement('div');
        paper.className='theme-card';
        paper.innerHTML='<div class="theme-card-bg" style="background:#f5f5ef"></div><div class="theme-card-glass-layer"><div class="theme-card-header"><h4 class="theme-card-title">浅色纸张</h4><div class="theme-card-subtitle">Atlas</div></div><div class="theme-card-footer"><span class="theme-card-tag">静态</span><button class="theme-card-btn" data-index-action="switch-bg-theme" data-action-value="atlas-paper">应用</button></div></div>';
        themes.prepend(paper);
    }
})();
