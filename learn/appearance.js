// This preference belongs to the display, not the synced learning records.
(() => {
    const link=document.getElementById('atlas-look');
    if (!link) return;
    const key='atlas.appearance';
    // The listening wrapper loads the original player into a same-origin iframe.
    function syncPlayer() {
        const doc=document.getElementById('listening-practice-frame')?.contentDocument;
        if (!doc?.head) return;
        const existing=doc.getElementById('atlas-look');
        if (existing) existing.media=link.media;
        else doc.head.append(link.cloneNode());
    }
    if (document.documentElement.hasAttribute('data-listening-wrapper')) {
        document.addEventListener('load',event=>{
            if (event.target.id==='listening-practice-frame') syncPlayer();
        },true);
    }
    function apply(name) {
        const classic=name==='classic';
        link.media=classic?'not all':'all';
        syncPlayer();
        document.documentElement.dataset.atlasLook=classic?'classic':'aqua';
        for (const control of document.querySelectorAll('#atlas-appearance [data-look]')) {
            control.setAttribute('aria-pressed',String(control.dataset.look===document.documentElement.dataset.atlasLook));
        }
    }
    function restore() {
        let name;
        try { name=localStorage.getItem(key); } catch { return apply('aqua'); }
        apply(name);
    }
    restore();
    window.addEventListener('pageshow',restore);
    window.addEventListener('storage',event=>{if(event.key===key||event.key===null)restore();});
    document.addEventListener('DOMContentLoaded',()=>{
        const group=document.querySelector('#settings-view .hero-settings-group');
        if(!group) return;
        const options=document.createElement('section');
        options.id='atlas-appearance';
        options.innerHTML='<h3>界面风格</h3><div role="group" aria-label="界面风格">'+
            '<button type="button" data-look="aqua">青绿简洁</button>'+
            '<button type="button" data-look="classic">插画卡片</button></div>'+
            '<p role="status" hidden>当前浏览器无法保存选择，仅本页生效。</p>';
        group.before(options);
        options.addEventListener('click',event=>{
            const value=event.target.closest('button[data-look]')?.dataset.look;
            if(!value) return;
            apply(value);
            try {localStorage.setItem(key,value);} catch {options.querySelector('p').hidden=false;}
        });
        restore();
    },{once:true});
})();
