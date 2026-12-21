(() => {
    'use strict';
    const $=s=>document.querySelector(s);
    const app=window.AtlasPrivate, study=window.AtlasWordStudy, sheet=window.AtlasWordSheet;
    const list=$('#wc-list'), card=$('#wc-card'), rate=$('#wc-rate'), paste=$('#wc-paste');
    let queue=[], cursor=0, epoch=0, noticeTimer, lastCheck=0;
    let core=[], redraw=null;
    const node=(tag,cls,text)=>{
        const el=document.createElement(tag);
        if(cls) el.className=cls;
        if(text) el.textContent=text;
        return el;
    };
    function tell(message) {
        clearTimeout(noticeTimer);
        $('#wc-live').textContent=message;
        noticeTimer=setTimeout(()=>$('#wc-live').textContent='',3600);
    }
    function words(rows,mode) {
        if(mode==='starter') return Object.keys(study.cards);
        // New cards are drawn from the original list. Scheduled cards stay in
        // the due queue instead of starting each visit at the same word.
        if(mode==='core') return core.filter(term=>!rows.get(study.clean(term))?.data.card?.count && rows.get(study.clean(term))?.data.status!=='mastered').slice(0,30);
        const notes=Array.from(rows.values(),r=>r.data);
        if(mode==='due') return notes.filter(n=>n.status==='review' && !(n.card?.due>Date.now()))
            .sort((a,b)=>(a.card?.due||0)-(b.card?.due||0)).map(n=>n.text);
        return notes.filter(n=>mode==='all'||n.card?.favorite)
            .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).map(n=>n.text);
    }
    function counts(rows) {
        const due=words(rows,'due').length, stars=words(rows,'stars').length;
        list.options[2].textContent='到期复习 · '+due;
        list.options[3].textContent='我的收藏 · '+stars;
        list.options[4].textContent='词汇笔记 · '+rows.size;
    }
    async function start(mode=list.value) {
        const id=++epoch;
        tell('');
        if(mode==='core' && !core.length) {
            try {
                await window.ensureReadingDictionary();
                await study.loadReadings();
                const entries=window.__EMBEDDED_WORDLISTS__.ielts_core;
                // Prefer real examples, then words for which the learner can add an example.
                const hasExample=item=>!study.placeholder(item.example)||study.passages(item.word).length>0;
                const ordered=entries.filter(hasExample).concat(entries.filter(item=>!hasExample(item)));
                core=[...new Set(ordered.map(item=>item.word).filter(study.valid))];
            } catch {tell('词库暂时无法加载，请刷新后重试。');return;}
        }
        const rows=await study.list();
        if(id!==epoch) return;
        list.value=mode;
        counts(rows);
        paste.hidden=true;
        queue=words(rows,mode);
        show(0);
    }
    function empty() {
        const end=cursor>0;
        const box=node('div','wc-empty');
        const name=list.value==='core'?'核心词已学完':list.value==='stars'?'还没有收藏的词':list.value==='all'?'还没有词汇笔记':'暂时没有到期的词';
        box.append(node('h2','',end?'这一组复习完了':name),
            node('p','',end?'复习记录已保存。你可以切换词单，或等下次复习。':'点例句中的单词，再点星号收藏。单词和词组都可以单独复习。'));
        const restart=node('button','wc-primary','浏览精选例句');
        restart.onclick=()=>start('starter');
        const due=node('button','wc-secondary',list.value==='core'&&end?'下一组核心词':'检查到期复习');
        due.onclick=()=>start(list.value==='core'&&end?'core':'due');
        box.append(restart,due); card.replaceChildren(box);
    }
    // The model only receives the selected term, and only on the explicit tap.
    async function supplement(entry) {
        const result=await study.analyze(entry.text,'vocabulary');
        await study.save(entry,card=>({card:{...card,analysis:result.analysis}}));
    }
    function extra(entry,note,seq) {
        const wrap=node('section','wc-ai');
        if(note?.card?.analysis) {
            const more=node('details','wc-more');
            more.append(node('summary','','Gemini 解析与搭配'));
            const detail=node('div','interactive-text');
            more.append(detail);
            more.ontoggle=()=>{if(more.open&&!detail.childNodes.length) window.AtlasSentenceTools.render(detail,note.card.analysis);};
            wrap.append(more);
        } else {
            const generate=node('button','wc-link','用 Gemini 补充双语例句');
            const status=node('p','','点击将发送此词并保存到词卡，可能消耗 API 额度。');
            generate.type='button';
            generate.onclick=async()=>{
                generate.disabled=true; status.textContent='正在生成例句…';
                try {
                    await supplement(entry);
                    if(seq===epoch) {show(cursor);tell('双语例句已保存到词卡。');}
                } catch (e) {status.textContent=e.message;generate.disabled=false;}
            };
            wrap.append(generate,status);
        }
        return wrap;
    }
    async function show(index) {
        const seq=++epoch;
        window.AtlasSentenceTools.stop();
        cursor=index; redraw=null;
        window.scrollTo(0,0);
        const term=queue[cursor];
        $('#wc-progress').hidden=!term;
        rate.replaceChildren();
        if(!term) {empty();return;}
        $('#wc-progress progress').max=queue.length;
        $('#wc-progress progress').value=cursor+1;
        $('#wc-number').textContent=(cursor+1)+' / '+queue.length;
        $('#wc-prev').disabled=!cursor;
        $('#wc-next').disabled=cursor>=queue.length-1;
        card.replaceChildren(node('p','wc-loading','正在加载词卡…'));
        try {
            const [dictionary,note]=await Promise.all([window.ensureReadingDictionary(),study.find(term),study.loadReadings()]);
            if(seq!==epoch) return;
            const result=dictionary.lookup(term);
            const info=study.describe({text:term},result,note);
            const entry={text:term,meaning:info.meaning};
            // Even when the star is tapped on the headword, retain its first
            // real example. Never replace a reader's source with a stock one.
            if (!study.contexts(note).length && info.examples.length) {
                const [sentence,translation,origin]=info.examples[0];
                Object.assign(entry,{sentence,translation,origin:origin||'例句背词'});
            }
            const head=node('div','wc-hero');
            const top=node('div','wc-head');
            const word=node('h2',term.length>16||info.meaning.length>55?'wc-long':'',term);word.lang='en';
            sheet.attachTerm(word,term,info.meaning);
            top.append(word,sheet.sound(term),sheet.star(entry,note,(msg)=>{if(seq===epoch)tell(msg);}));
            head.append(top);
            if(info.phonetic) head.append(node('div','wc-ipa','/'+info.phonetic+'/'));
            head.append(node('p','wc-gloss',info.meaning||'本地词典未收录，可在学习笔记中补充释义。'));
            const lookup=node('button','wc-link','词典详情 →');
            lookup.onclick=()=>sheet.lookup(term,undefined,{},true);
            const meta=node('div','wc-row');
            meta.append(node('span','',info.rank||'词汇与搭配'),lookup);
            head.append(meta);
            const body=node('div','wc-content');
            if(info.examples.length) body.append(sheet.examples(info.examples,term,info.examples[0][3]?'原句与例句':undefined));
            else body.append(node('p','wc-muted','暂时没有例句。可用下方的 Gemini 按钮补充，或从精读原文中收藏。'));
            if(note?.analysis && note.analysis!==info.meaning && !note.analysis.startsWith('词义 / 句意\n')) {
                const details=node('details','wc-more');
                details.append(node('summary','','我的笔记'),node('p','',note.analysis));
                body.append(details);
            }
            body.append(sheet.facts(info,note),extra(entry,note,seq));
            card.replaceChildren(head,body);
            let shownAt=note?.updatedAt;
            redraw=latest=>{
                if(seq!==epoch || latest?.updatedAt===shownAt) return;
                shownAt=latest?.updatedAt;
                if(JSON.stringify(study.contexts(latest))!==JSON.stringify(study.contexts(note))) {
                    show(cursor);
                    return;
                }
                top.querySelector('.wc-star').replaceWith(sheet.star(entry,latest,msg=>{if(seq===epoch)tell(msg);}));
                body.querySelector('.wc-facts').replaceWith(sheet.facts(info,latest));
                rate.replaceChildren(controls(latest));
            };
            function controls(record) {
                return sheet.grades(entry,record,(saved,choice)=>{
                    if(seq!==epoch) return;
                    tell('已记录「'+choice.label+'」 · '+choice.hint+'复习');
                    show(cursor+1);
                },tell);
            }
            rate.append(controls(note));
        } catch (e) {
            if(seq!==epoch) return;
            card.replaceChildren(node('p','wc-loading','词卡加载失败，请刷新后重试。'));
        }
    }
    list.onchange=()=>start();
    $('#wc-prev').onclick=()=>show(cursor-1);
    $('#wc-next').onclick=()=>show(cursor+1);
    $('#wc-search').onclick=()=>{
        const form=$('#wc-query');form.hidden=!form.hidden;
        $('#wc-search').setAttribute('aria-expanded',String(!form.hidden));
        if(form.hidden) {if(!paste.hidden) start();} else $('#wc-input').focus();
    };
    $('#wc-query').onsubmit=event=>{
        event.preventDefault();
        const text=$('#wc-input').value.trim().replace(/\s+/g,' ');
        if(!/[A-Za-z]/.test(text)) return tell('请输入英文单词或例句。');
        $('#wc-input').blur();
        const matches=text.match(/[a-z]+(?:['’\-][a-z]+)*/gi);
        queue=[...new Set(matches.map(study.clean))];
        if(study.valid(text)&&matches.length<=5) queue=[text,...queue.filter(w=>w!==study.clean(text))];
        const line=node('p','wc-en');
        sheet.inline(line,text);
        const clear=node('button','wc-link','返回词单');clear.onclick=()=>start();
        paste.replaceChildren(line,clear); paste.hidden=false;
        show(0);
    };
    function refresh() {
        const check=++lastCheck;
        study.list().then(rows=>{
            if(check!==lastCheck) return;
            counts(rows);
            if(!document.querySelector('#word-dialog')?.open) redraw?.(rows.get(study.clean(queue[cursor]))?.data);
            if(!queue.length && paste.hidden && words(rows,list.value).length) start();
        }).catch(()=>tell('暂时无法读取学习笔记。'));
    }
    $('#word-dialog').addEventListener('close',refresh);
    for(const type of ['atlas-private-updated','atlas-cards-updated','pageshow']) window.addEventListener(type,refresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
    setInterval(()=>{if(!document.hidden) refresh();},60000);
    Promise.resolve(window.AppData?.ready).then(()=>{
        const query=new URLSearchParams(location.hash.slice(1));
        const term=query.get('term'), mode=query.get('list');
        if(mode==='stars'||mode==='due') return start(mode);
        if(!study.valid(term)) return start('starter');
        history.replaceState(null,'',location.pathname);
        queue=[term]; return show(0);
    }).then(()=>window.AppDiagnostics?.markReady()).catch(error=>{
        tell('学习记录暂时无法加载，请刷新重试。');
        window.AppDiagnostics?.startupFailed(error);
    });
})();
