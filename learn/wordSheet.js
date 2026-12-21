// One native dialog per page. It traps focus while open and returns it to the
// original tapped word, so a lookup never replaces or scrolls away the lesson.
(() => {
    'use strict';
    const study=window.AtlasWordStudy;
    const tools=()=>window.AtlasSentenceTools;
    const make=(tag,cls,text)=>{
        const el=document.createElement(tag);
        if(cls) el.className=cls;
        if(text) el.textContent=text;
        return el;
    };
    const button=(cls,label,click)=>{
        const el=make('button',cls,label);
        el.type='button';
        el.onclick=click;
        return el;
    };
    function sound(text,label) {
        const b=button('wc-sound','',()=>tools().speak(text,b));
        b.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z M16 8q4 4 0 8 M19 5q7 7 0 14"/></svg>';
        b.setAttribute('aria-label',label||'朗读 '+text);
        b.setAttribute('aria-pressed','false');
        b.disabled=!tools().supported;
        return b;
    }
    function star(entry,note,onSave) {
        let marked=!!note?.card?.favorite && study.includesContext(note,entry);
        const b=button('wc-star','',async()=>{
            b.disabled=true;
            try {
                const changed=await study.favorite(entry,!marked);
                marked=!!changed.card.favorite;
                update();
                onSave(marked?(entry.sentence?'已收藏，原句已存入学习笔记。':'已收藏到学习笔记。'):'已取消收藏，笔记和复习记录仍保留。',changed);
            } catch(error) {onSave(error.message);}
            finally {b.disabled=false;}
        });
        const update=()=>{
            b.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="m12 2 3.1 6.5 7.1 1-5.1 5 1.2 7L12 18l-6.3 3.5 1.2-7-5.1-5 7.1-1Z"/></svg>';
            b.append(marked?'已收藏':'收藏');
            b.setAttribute('aria-label',marked?'取消收藏':'加入收藏');
            b.setAttribute('aria-pressed',String(marked));
        };
        update();
        return b;
    }
    function inline(target,text,translation='',focus='',group,links,record) {
        const key=study.clean(focus);
        const article=record?.anchor?.startsWith('s') && record.anchor.includes('-w');
        const matches=article?study.articleTokens(text):study.tokens(text);
        const known={};
        if (record?.meaning && key.includes(' ')) known[key]=record.meaning;
        if (record?.phrase && record.phraseMeaning) known[study.clean(record.phrase)]=record.phraseMeaning;
        links ||= record ? study.linkPhrases(matches,text,known) : study.ranges(text);
        let offset=0;
        matches.forEach((m,index)=>{
            target.append(text.slice(offset,m.index));
            const term=m[0], hit=study.clean(term), options=links[index]||[];
            const ref={...group?.ref,sentence:text,translation,links:options};
            if (record) {
                ref.origin=record.source;
                ref.anchor=record.anchor?.replace(/-w\d+$/,'-w'+(index+1));
                if (hit===key) {
                    ref.anchor=record.anchor;
                    ref.meaning=record.meaning;
                    ref.phrase=record.phrase;
                    ref.phraseMeaning=record.phraseMeaning;
                }
            }
            const context=group?.words[index] || (record?.meaning && hit===key ? {meaning:record.meaning,pos:'词义'} : null);
            const btn=button('wc-token',term,()=>lookup(term,context?{...context,translation}:undefined,ref));
            if(focus && (hit===key||hit===key+"'s"||options.some(link=>study.clean(link.text)===key))) btn.classList.add('wc-hit');
            btn.setAttribute('aria-label','查词 '+term);
            target.append(btn);
            offset=m.index+term.length;
        });
        target.append(text.slice(offset));
    }
    function examples(pairs,term,titleLabel) {
        const section=make('section','wc-examples');
        const title=make('div','wc-row');
        title.append(make('h3','','双语例句'));
        if(!pairs.some(pair=>pair[1])) title.firstChild.textContent='例句';
        else {
            const toggle=button('wc-link','隐藏译文',()=>{
                const off=section.classList.toggle('wc-no-zh');
                toggle.textContent=off?'显示译文':'隐藏译文';
                toggle.setAttribute('aria-pressed',String(off));
            });
            title.append(toggle);
        }
        if (titleLabel) title.firstChild.textContent=titleLabel;
        section.append(title);
        for(const [text,zh,source,record] of pairs) {
            const block=make('div','wc-example');
            const line=make('p','wc-en'); line.lang='en';
            inline(line,text,zh,term,undefined,undefined,record || (source?{source}:undefined));
            block.append(sound(text,'朗读例句 '+text.slice(0,50)),line);
            if(zh) block.append(make('p','wc-zh',zh));
            else {
                const status=make('span','wc-help','会使用 API 额度');
                const translate=button('wc-translate','Gemini 翻译',async()=>{
                    translate.disabled=true;status.textContent='正在逐词解析…';
                    try {
                        const result=await study.analyze(text,'grammar');
                        if(!block.isConnected) return;
                        const textLines=result.analysis.split('\n');
                        const groups=[];
                        for(let i=0;i<textLines.length;i++) {
                            const group=tools().groupAt(textLines,i);
                            if(group) {groups.push(group); i=group.end-1;}
                        }
                        const zh=groups.map(g=>g.translation).join('')||textLines[1];
                        if(!zh) throw new Error('未取得译文，请重试。');
                        if(groups.length && groups.map(g=>g.original).join(' ')===text) {
                            line.replaceChildren();
                            for (const group of groups) {
                                if(line.childNodes.length) line.append(' ');
                                inline(line,group.original,group.translation,term,group);
                            }
                        }
                        status.remove();translate.replaceWith(make('p','wc-zh',zh));
                    } catch(error) {status.textContent=error.message;translate.disabled=false;}
                });
                block.append(translate,status);
            }
            if(record?.meaning) block.append(make('p','wc-zh wc-sense','本句义 · '+record.meaning));
            if(record?.phrase) block.append(make('p','wc-zh wc-sense',record.phrase+' · '+record.phraseMeaning));
            if(source || record?.anchor) {
                const cite=make('p','wc-citation',source?'选自 · '+source:'');
                const url=study.sourceURL(record?.anchor);
                if(url) {
                    const link=make('a','wc-origin','回到原文 ↗');
                    link.href=url;
                    cite.append(link);
                }
                block.append(cite);
            }
            section.append(block);
        }
        return section;
    }
    function facts(info,note) {
        const box=make('div','wc-facts');
        for (const [title,value] of [['用法与助记',info.usage],['词形变化',info.forms.join('　')]]) {
            if(value) box.append(make('h3','',title),make('p','',value));
        }
        const history=Array.isArray(note?.card?.history)?note.card.history:[];
        const row=make('div','wc-row');
        row.append(make('h3','','记忆记录'),make('span','',history.length?'已复习 '+(note.card.count||history.length)+' 次':'尚未复习'));
        box.append(row);
        const tags=make('div','wc-history');
        for(const event of history.slice(-20)) {
            if(!Number.isFinite(event?.at)) continue;
            const date=new Date(event.at);
            const tag=make('span','',(date.getMonth()+1)+'/'+date.getDate()+' '+event.label);
            tag.dataset.label=event.label;
            tag.title=date.toLocaleString('zh-CN');
            tags.append(tag);
        }
        if(history.length) box.append(tags);
        if(Number.isFinite(note?.card?.due)) box.append(make('p','wc-next','下次复习 · '+new Date(note.card.due).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})));
        return box;
    }
    function grades(entry,note,done,report) {
        const group=make('div','wc-grades');
        study.intervals(note?.card).forEach((opt,i)=>{
            const b=button('wc-grade',opt.label,async()=>{
                for (const el of group.children) el.disabled=true;
                try {const saved=await study.grade(entry,i); done(saved,opt);}
                catch(error){ report(error.message);for(const el of group.children) el.disabled=false; }
            });
            b.append(make('small','',opt.hint)); group.append(b);
        });
        return group;
    }
    // A lookup never writes a note. A tap on either action stores the current
    // word or phrase with the same sentence, even if the dictionary is offline.
    const inDeck=!!document.getElementById('word-deck');
    const dialog=make('dialog','wc-sheet');
    dialog.id='word-dialog';
    dialog.setAttribute('aria-labelledby','word-title');
    dialog.innerHTML='<div class="wc-tabs" aria-label="单词与词组"></div>'+
        '<div class="wc-panel"><div class="wc-head"><h2 id="word-title"></h2><div id="wc-audio"></div><div id="wc-fav"></div>'+
        '<button id="word-close" type="button" autofocus aria-label="关闭查词">×</button></div>'+
        '<div class="wc-body"><p id="word-phonetic"></p><section id="word-context" hidden></section>'+
        '<p id="word-meaning" role="status"></p><p id="wc-rank"></p><div id="wc-detail"></div><p id="word-source"></p></div>'+
        '<div class="wc-bottom"><p id="wc-message" role="status"></p><div id="wc-controls"></div></div></div>';
    document.body.append(dialog);
    const $=selector=>dialog.querySelector(selector);
    const set=(selector,value)=>{$(selector).textContent=value;};
    let epoch=0, stack=[], current;
    function close() { tools().stop(); dialog.close(); }
    $('#word-close').onclick=close;
    dialog.addEventListener('click',e=>{if(e.target===dialog) close();});
    dialog.addEventListener('close',()=>{
        if(dialog.open) return;
        epoch++; stack=[]; current=null;
    });
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    function lookup(word,context,ref={},detail=false) {
        if(dialog.open && current?.detail) stack.push(current);
        else stack=[];
        const items=[{text:word,meaning:context?.meaning || ref.meaning},...(ref.links||[])];
        return select({items,index:0,context,ref,detail});
    }
    async function collectActions(entry,fresh,report) {
        const controls=$('#wc-controls');
        let saved;
        try { saved=await study.find(entry.text); }
        catch { report('暂时无法读取学习笔记，请刷新重试。'); return; }
        if(!fresh()) return;
        const draw=()=>{
            const included=study.includesContext(saved,entry);
            const reviewing=saved?.status==='review';
            const marked=!!saved?.card?.favorite && included;
            const keep=button('wc-secondary wc-save-star',marked?'★ 已收藏':saved?.card?.favorite?'☆ 收藏此句':'☆ 收藏',
                ()=>persist('star',!marked));
            keep.setAttribute('aria-label',marked?'取消收藏':'收藏');
            keep.setAttribute('aria-pressed',String(marked));
            const add=button('wc-primary wc-enqueue',reviewing?(included?'已加入复习':'补存原句'):'加入复习',()=>persist('due'));
            add.disabled=reviewing && included;
            controls.replaceChildren(keep,add);
        };
        async function persist(mode,value) {
            for (const b of controls.children) b.disabled=true;
            try {
                saved=await (mode==='due'?study.enqueue(entry):study.favorite(entry,value));
                if(!fresh()) return;
                if(mode==='star'&&!value) report('已取消收藏，笔记和复习记录保留。');
                else {
                    report('已保存原句 · ');
                    const link=make('a','wc-notes-link',mode==='due'?'查看复习词卡 ↗':'我的收藏 ↗');
                    link.href=mode==='due'?'/learn/cards.html#term='+encodeURIComponent(entry.text):'/learn/cards.html#list=stars';
                    $('#wc-message').append(link);
                }
            } catch(error) {report(error.message);}
            finally {if(fresh()) draw();}
        }
        draw();
    }

    async function select(state) {
        current=state;
        const stamp=++epoch;
        const fresh=()=>stamp===epoch && dialog.open;
        tools().stop();
        const {items,index,ref}=state;
        const entry={...items[index],sentence:ref.sentence,translation:ref.translation,
            origin:ref.origin,anchor:ref.anchor,phonetic:index?undefined:state.context?.phonetic};
        if (!index) {
            entry.phrase=ref.phrase||ref.links?.[0]?.text;
            entry.phraseMeaning=ref.phraseMeaning||ref.links?.[0]?.meaning;
        }
        const word=entry.text, contextual=$('#word-context');
        $('.wc-tabs').replaceChildren();
        if(stack.length) $('.wc-tabs').append(button('wc-chip','← 返回',()=>select(stack.pop())));
        if(items.length>1) items.forEach((option,i)=>{
            const b=button('wc-chip',option.text,()=>select({...state,index:i,detail:false}));
            b.setAttribute('aria-pressed',String(i===index));
            $('.wc-tabs').append(b);
        });
        const play=sound(word,'单词发音');play.id='word-speak';
        $('#wc-audio').replaceChildren(play);
        set('#word-title',word);
        const knownMeaning=index || (!inDeck && !state.context) ? entry.meaning : '';
        set('#word-meaning',knownMeaning || '正在查词…');
        for(const key of ['#wc-fav','#wc-rank','#word-phonetic','#word-source','#wc-message','#wc-detail','#wc-controls']) set(key,'');
        const context=index===0?state.context:null;
        contextual.hidden=!context;
        contextual.replaceChildren();
        if(context) {
            const lemma=context.lemma && study.clean(word)!==study.clean(context.lemma)?' · 原形 '+context.lemma:'';
            contextual.append(make('strong','','本句 · '+(context.pos||'用法')+lemma),make('p','current-meaning',context.meaning),make('p','',context.usage));
            if(context.translation) contextual.append(make('p','wc-muted',context.translation));
        }
        if (ref.reading) {
            const phrase=ref.links[0];
            if (context && phrase) contextual.querySelector('.current-meaning').after(
                make('p','read-phrase',phrase.text+' · '+phrase.meaning));
            const note=make('details','reading-note');
            note.append(make('summary','','查看整句翻译与解析'),make('p','',ref.translation));
            if (ref.note) note.append(make('small','',ref.note));
            $('#wc-detail').append(note);
        }
        $('.wc-body').scrollTop=0;
        if(!dialog.open) dialog.showModal();
        $('.wc-tabs [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
        const report=msg=>{if(fresh())set('#wc-message',msg);};
        if (!inDeck && window.AtlasPrivate && ref.sentence && study.valid(word)) {
            if (!entry.origin) entry.origin=document.getElementById('notes')?'学习笔记':'例句背词';
            collectActions(entry,fresh,report);
        }
        try {
            if (!inDeck && index) {
                set('#word-source','来源 · '+entry.source);
                return;
            }
            const [dictionary,note]=inDeck
                ? await Promise.all([window.ensureReadingDictionary(),study.find(word),study.loadReadings()])
                : [await window.ensureReadingDictionary()];
            if(!fresh()) return;
            const result=dictionary.lookup(word);
            const info=study.describe(entry,result,note);
            const full=tools().dictionaryText(result,word);
            const compact=index ? entry.meaning : result.zh ? result.term+'  '+result.zh.replace(/；/g,'\n') : full||info.meaning;
            entry.meaning=info.meaning||compact;
            const phonetic=(ref.reading && context?.phonetic)||info.phonetic;
            set('#word-phonetic',phonetic?'/'+phonetic+'/':'');
            set('#word-source',index?'来源 · '+entry.source:result.found?'来源 · '+(result.sourceLabel||'本地词典'):full?'基础释义':'本次查询未调用模型服务。');
            if (!inDeck) {
                set('#word-meaning',compact || '本地词典未收录这个词。');
                if (!result.found && !full) set('#word-source', info.meaning ? '来源 · 学习材料' : '');
                return;
            }
            set('#wc-rank',info.rank);
            let saved=note;
            $('#wc-fav').replaceChildren(star(entry,note,(msg,data)=>{if(data) saved=data;report(msg);}));
            const controls=$('#wc-controls');
            function showDetails(open) {
                state.detail=open;
                const extra=$('#wc-detail');
                extra.replaceChildren();
                set('#word-meaning',compact||'本地词典未收录这个词，可用 Gemini 解析原句。');
                if(open) {
                    if(info.examples.length) extra.append(examples(info.examples,word));
                    if(full && compact!==full && !index) {
                        const more=make('details','wc-more');
                        more.append(make('summary','','完整词典释义'),make('p','',full));extra.append(more);
                    }
                    extra.append(facts(info,saved));
                }
                $('.wc-body').scrollTop=0;
                const review=button('wc-primary','提前复习',()=>{
                    report('这次记得怎么样？选择后会更新下次复习时间。');
                    const group=grades(entry,saved,(data,opt)=>{
                        if(!fresh()) return;
                        saved=data;showDetails(open);report('已记录「'+opt.label+'」 · '+opt.hint+'复习');
                    },report);
                    controls.replaceChildren(group);
                });
                const detail=button('wc-secondary',open?'收起详情':'查看详情',()=>showDetails(!open));
                controls.replaceChildren(review,detail);
            }
            showDetails(state.detail);
        } catch(error) {
            if(fresh()) set('#word-meaning',(!context && entry.meaning) || '词典暂时无法加载，请联网后重新点词。');
        }
    }
    function attachExample(target,word) {
        const box=make('div','wc-attached');
        target.replaceChildren(box);
        if(word.example && !study.placeholder(word.example)) {
            box.append(examples([[word.example,'']],word.word));
        } else {
            box.textContent='正在查找原文例句…';
            study.loadReadings().then(()=>{
                if(!box.isConnected) return;
                const source=study.passages(word.word)[0];
                if(source) box.replaceChildren(examples([[source[0],'',source[1]]],word.word));
                else box.textContent='暂无例句';
            });
        }
    }
    function attachTerm(target,text,meaning) {
        if(!target || !text) return;
        const trigger=button('wc-term',text,()=>lookup(text,undefined,{meaning}));
        trigger.setAttribute('aria-haspopup','dialog');
        trigger.setAttribute('aria-label','查看 '+text+' 的词义');
        target.replaceChildren(trigger);
    }
    window.AtlasWordSheet=Object.freeze({lookup,inline,examples,facts,sound,star,grades,attachExample,attachTerm});
})();
