(() => {
    'use strict';
    const app=window.AtlasPrivate, tools=window.AtlasSentenceTools;
    const $=selector=>document.querySelector(selector);
    const stage=$('#stage'), reader=$('#reader');
    const node=(tag,text,cls)=>{
        const el=document.createElement(tag);
        if(text!==undefined) el.textContent=text;
        if(cls) el.className=cls;
        return el;
    };
    function button(text,fn,cls='') {
        const el=node('button',text,cls);
        el.type='button'; el.onclick=fn;
        return el;
    }
    let timer, state, current, busy=false, changed=false, selected=0;
    let revealed=new Set();
    const demo=()=>current?.lesson.source==='sample';
    function tell(message,keep=false) {
        clearTimeout(timer);
        const el=$('#notice');
        el.hidden=!message; el.textContent=message;
        if (!keep) timer=setTimeout(()=>el.hidden=true,5200);
    }
    if (!app) return tell('请通过私人网站打开每日学习。',true);
    async function run(task,message='正在保存…') {
        if (busy) return;
        busy=true;
        reader.inert=true; $('#home').inert=true;
        tell(message,true);
        try {
            const result=await task();
            tell(result||'');
        } catch(e) {
            tell(e.name==='AbortError'?'等待超时，请刷新查看已保存的课程。':e.message||'暂时无法连接，请稍后重试。',true);
        } finally {busy=false;reader.inert=false;$('#home').inert=false;}
    }
    function showHome(data) {
        state=data; current=null; changed=false; tools.stop();
        $('#home').hidden=false; reader.hidden=true;
        $('#date').textContent=data.today.replaceAll('-',' / ');
        const available=data.enabled;
        $('#setup').hidden=!!data.record;
        $('#ready').hidden=!data.record;
        $('.generate h2').textContent=data.record?'今天的精读':'今天想练哪些词？';
        if(data.record) {
            const c=data.record, done=c.score!==null;
            $('#ready').replaceChildren(node('h3',c.lesson.title,'prompt'),node('p',c.lesson.intro),
                node('p',(done?'阅读已完成 · '+c.score+'/4':'阅读待完成')+(c.feedback?'　写作已批改':c.draft?'　草稿已保存':''),'muted'),
                button(done?'复习今日课程 →':'继续学习 →',()=>open(c,done?2:0)));
        }
        if (available) {
            $('#availability').textContent='使用 '+data.model+'。生成时仅发送日期、主题和目标词，可能产生 API 费用。每日一篇，可反复打开。';
        } else {
            const link=node('a','检查连接');
            link.href='/learn/index.html#analysis-provider';
            $('#availability').replaceChildren('Gemini 尚未配置或已关闭。可先试读体验课，或在学习笔记中',link,'。');
        }
        $('#generate').disabled=!available;
        $('#demo').classList.toggle('secondary',available);
        const list=$('#history'); list.replaceChildren();
        if(!data.history.length) list.append(node('p','完成第一篇精读后，这里会显示文章、阅读得分和写作反馈。','empty-history'));
        for(const item of data.history) {
            const link=button('',()=>run(async()=>{
                const result=await app.api('/api/daily?day='+item.day);
                state.today=result.today; state.enabled=result.enabled;
                if(!result.record) throw new Error('没有找到这篇课程。');
                open(result.record,item.score===null?0:2);
            },'正在打开课程…'),'history-row');
            const meta=node('span',undefined,'byline');
            meta.append(node('span',item.day),node('b',(item.score===null?'待完成':item.score+' / 4')+(item.reviewed?' · 已批改':'')));
            link.append(meta,node('strong',item.title)); list.append(link);
        }
        window.scrollTo(0,0);
    }
    const load=async()=>showHome(await app.api('/api/daily'));
    $('#create').onsubmit=e=>{
        e.preventDefault();
        if(!state?.enabled) return;
        run(async()=>{
            const record=await app.api('/api/daily/lesson',{day:state.today,words:$('#targets').value},{timeoutMs:123000});
            open(record);
        },'正在生成精读与四道练习题，通常需要一两分钟，请勿关闭页面。');
    };
    $('#pick').onclick=()=>run(async()=>{
        const list=$('#suggestions'); list.replaceChildren();
        const words=new Set((await app.store.list()).filter(row=>row.kind==='note'&&!row.deleted&&row.data?.status==='review')
            .map(row=>row.data.text.trim().toLowerCase()).filter(w=>/^[a-z]{2,30}$/.test(w)));
        for(const word of [...words].slice(0,30)) {
            list.append(button(word,()=>{
                const field=$('#targets');
                const chosen=new Set(field.value.toLowerCase().split(/[\s,，、;；]+/).filter(Boolean));
                if(chosen.has(word)) chosen.delete(word);
                else if(chosen.size>=12) return tell('最多选 12 个词。');
                else chosen.add(word);
                field.value=[...chosen].join(', ');
            },'secondary'));
        }
        if(!words.size) list.textContent='待复习笔记里还没有独立英文单词，可以手动输入。';
    },'正在读取本机笔记…');
    $('#demo').onclick=()=>open({lesson:window.AtlasSample,score:null,answers:[null,null,null,null],draft:'',feedback:null});
    function open(record,index=0) {
        current=record; changed=false; selected=0; revealed=new Set();
        const lesson=record.lesson;
        $('#home').hidden=true; reader.hidden=false; $('#save').hidden=demo();
        $('#category').textContent=(demo()?'体验课 · 不计入每日记录':record.day+' · GEMINI')+'　/　'+lesson.topic;
        $('#title').textContent=lesson.title;
        $('#intro').textContent=lesson.titleZh+'　·　'+lesson.intro;
        setStep(index,false);
        window.scrollTo(0,0);
    }
    function indicator() {
        $('#record-state').textContent=demo()?'仅本次体验':changed?'有未保存的更改':current.feedback?'写作已批改':current.score===null?'云端已保存':'阅读 '+current.score+'/4';
        $('#save').disabled=!changed;
    }
    function edit() { changed=!demo(); indicator(); }
    async function save(quiz=false) {
        if (demo()) {
            if(quiz) current.score=current.lesson.questions.filter((q,i)=>q.answer===current.answers[i]).length;
            return;
        }
        if(!changed&&!quiz) return;
        const {day,answers,draft,version}=current;
        // Keep the same object for live input callbacks after a manual save.
        const saved=await app.api(quiz?'/api/daily/quiz':'/api/daily/save',{day,answers,draft,version});
        Object.assign(current,saved);
        changed=false; indicator();
    }
    $('#save').onclick=()=>run(async()=>{await save();return '进度已保存，可在其他设备继续。';});
    $('#back').onclick=()=>run(async()=>{await save();await load();},'正在返回每日学习…');
    window.addEventListener('beforeunload',event=>{if(changed){event.preventDefault();event.returnValue=true;}});
    window.addEventListener('pageshow',event=>{if(event.persisted&&!changed&&!current)run(load,'正在更新…');});
    $('#export').onclick=()=>{
        const blob=new Blob([JSON.stringify(current,null,2)],{type:'application/json'});
        const link=node('a'); link.href=URL.createObjectURL(blob);
        link.download='IELTS-'+(current.day||'sample')+'.json'; link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    };
    function setStep(n,scroll=true) {
        tools.stop(); stage.replaceChildren(); indicator();
        document.querySelectorAll('[data-step]').forEach(el=>{
            if(Number(el.dataset.step)===n) el.setAttribute('aria-current','step');
            else el.removeAttribute('aria-current');
        });
        [cards,reading,quiz,writing][n]();
        if(scroll) $('.steps').scrollIntoView({block:'start'});
    }
    function go(n) {
        if(changed) run(async()=>{await save();setStep(n);});
        else setStep(n);
    }
    document.querySelectorAll('[data-step]').forEach(el=>el.onclick=()=>go(Number(el.dataset.step)));
    function actions(...items) {
        const row=node('div',undefined,'actions'); row.append(...items); return row;
    }
    function reference(i) {
        const s=current.lesson.sentences[i];
        return {sentence:s.text,translation:s.zh,anchor:(current.day||'sample')+'-s'+(i+1),
            origin:'每日学习 · '+(current.day||'体验课')+' · '+current.lesson.title};
    }
    function cards() {
        const words=current.lesson.words, grid=node('div',undefined,'vocab-grid');
        const head=node('div',undefined,'section-head');
        const all=words.length===revealed.size;
        head.append(node('h2','词卡自测 · '+revealed.size+' / '+words.length),button(all?'全部隐藏':'全部揭晓',()=>{
            revealed=all?new Set():new Set(words.map(w=>w.word));setStep(0,false);
        },'link'));
        stage.append(head,grid);
        for(const w of words) {
            const card=node('article',undefined,'vocab panel');
            const top=node('div',undefined,'card-top');
            const flip=button('',()=>{
                const i=current.lesson.sentences.findIndex(s=>s.text.split(/[^a-z'-]+/i)
                    .some(word=>word.toLowerCase()===w.word.toLowerCase()));
                tools.lookup(w.word,w,i<0?{}:reference(i));
            },'flip');
            flip.dataset.word=w.word;
            flip.setAttribute('aria-haspopup','dialog');
            flip.append(node('strong',w.word),node('small',w.pos));
            const audio=button('听发音',()=>tools.speak(w.word,audio),'link');
            audio.disabled=!tools.supported;
            top.append(flip,audio); card.append(top);
            const shown=revealed.has(w.word);
            if(shown) card.append(node('p',w.meaning,'sense'),node('p',w.usage,'word-hint'));
            const reveal=button(shown?'隐藏释义':'回忆词义，点此揭晓',()=>{
                if(shown) revealed.delete(w.word); else revealed.add(w.word);
                setStep(0,false); gridFocus(w.word);
            },'link');
            reveal.setAttribute('aria-expanded',String(shown));
            card.append(reveal);
            grid.append(card);
        }
        stage.append(actions(button('开始精读 →',()=>go(1))));
    }
    function gridFocus(word) {
        [...stage.querySelectorAll('.flip')].find(el=>el.dataset.word===word)?.focus({preventScroll:true});
    }
    function group(s,i) {
        const words=s.chunks.flatMap(chunk=>chunk.text.split(' ').map((raw,index)=>{
            const word=raw.replace(/^[^a-z]+|[^a-z]+$/gi,'').replace(/[‐‑]/g,'-');
            const match=current.lesson.words.find(w=>w.word.toLowerCase()===word.toLowerCase());
            return {raw,word,lemma:word,pos:match?.pos||'用法',meaning:chunk.glosses[index],
                usage:chunk.hints[index]+(match?' · '+match.usage:''),translation:s.zh,target:!!match};
        }));
        return {number:i+1,original:s.text,translation:s.zh,ref:reference(i),words,phrases:s.chunks.map(c=>({text:c.text,translation:c.zh}))};
    }
    async function collect(s,g) {
        const lines=['逐句精读','原句 1 · '+s.text,'译文 · '+s.zh,
            ...g.words.map(w=>[w.word,w.lemma,w.pos,w.meaning,w.usage].join('｜')),
            ...g.phrases.map(p=>'意群 · '+p.text+'｜'+p.translation),'','句子主干',s.structure,'','语法提示',s.grammar];
        const now=new Date().toISOString(), source='每日学习 · '+(current.day||'体验课')+' · '+current.lesson.title;
        if((await app.store.list()).some(row=>!row.deleted&&row.data?.source===source&&row.data?.text===s.text)) return '这句已在学习笔记中。';
        await app.saveNote({id:crypto.randomUUID(),text:s.text,source,analysis:'词义 / 句意\n'+s.zh+'\n\n'+lines.join('\n'),
            category:'grammar',status:'review',createdAt:now,updatedAt:now});
        return '已将原句、意群和词义加入待复习笔记。';
    }
    function reading() {
        const list=current.lesson.sentences;
        const grid=node('div',undefined,'read-grid'), article=node('article',undefined,'article panel');
        const detail=node('aside',undefined,'detail panel');
        const rows=[];
        stage.append(node('p','点单词看本句义，点「译」展开整句、意群和语法。下划线标出目标词。','muted'),grid);
        grid.append(article,detail);
        function show(i,scroll=false) {
            tools.stop(); selected=i;
            rows.forEach((row,index)=>row.classList.toggle('active',i===index));
            const s=list[i], g=group(s,i);
            const prev=button('← 上一句',()=>show(i-1,true),'link'), next=button('下一句 →',()=>show(i+1,true),'link');
            prev.disabled=!i; next.disabled=i===list.length-1;
            const back=button('回到原文',()=>rows[i].scrollIntoView({block:'center'}),'link');
            detail.replaceChildren(tools.alignedCard(g),node('h3','句子主干'),node('p',s.structure),node('h3','语法提示'),node('p',s.grammar),
                actions(button('＋ 收进笔记',()=>run(()=>collect(s,g)),'secondary'),back),actions(prev,next));
            detail.scrollTop=0;
            if(scroll && matchMedia('(max-width:800px)').matches) detail.scrollIntoView({block:'start'});
            else if(scroll) rows[i].scrollIntoView({block:'center'});
        }
        let p;
        list.forEach((s,i)=>{
            if(!i||s.paragraph!==list[i-1].paragraph){ p=node('p'); p.lang='en'; article.append(p); }
            const row=node('span');
            row.id=reference(i).anchor;
            const aligned=group(s,i);
            const links=window.AtlasWordStudy.ranges(s.text,aligned.phrases);
            for(const [position,item] of aligned.words.entries()) {
                const b=button(item.raw,()=>tools.lookup(item.word,item,{...aligned.ref,links:links[position]}),'sentence-word'+(item.target?' target':''));
                row.append(b,' ');
            }
            const translate=button('译',()=>show(i,true),'translate');
            translate.lang='zh-CN'; translate.setAttribute('aria-label','翻译第 '+(i+1)+' 句');
            row.append(translate); p.append(row,' '); rows.push(row);
        });
        show(selected);
        stage.append(actions(button('完成阅读，去答题 →',()=>go(2))));
    }
    function quiz() {
        const locked=current.score!==null;
        const list=node('section',undefined,'questions');
        const head=node('div',undefined,'section-head');
        head.append(node('h2',locked?'阅读得分　'+current.score+' / 4':'读后小测'),button('查看原文',()=>go(1),'link'));
        list.append(head);
        current.lesson.questions.forEach((q,i)=>{
            const field=node('fieldset',undefined,'panel');
            field.append(node('legend','0'+(i+1)+'　'+q.type),node('p',q.prompt,'prompt'));
            q.options.forEach((option,j)=>{
                const label=node('label',undefined,'option'), radio=node('input');
                radio.type='radio';radio.name='q'+i;radio.value=j;radio.checked=current.answers[i]===j;radio.disabled=locked;
                radio.onchange=()=>{current.answers[i]=j;edit();};
                if(locked&&j===q.answer) label.classList.add('correct');
                if(locked&&radio.checked&&j!==q.answer) label.classList.add('incorrect');
                label.append(radio,node('span','ABC'[j]+'. '+option));field.append(label);
            });
            if(locked) field.append(node('p',(current.answers[i]===q.answer?'答对了':'正确答案 '+ 'ABC'[q.answer])+' · '+q.explanation,'explanation'));
            list.append(field);
        });
        const submit=button('交卷并查看解析',()=>{
            if(current.answers.includes(null)) return tell('请先完成全部四道题。');
            run(async()=>{await save(true);setStep(2);return demo()?'本次体验已评分。':'得分和解析已保存。';});
        });
        list.append(actions(locked?button('练习写作 →',()=>go(3)):submit)); stage.append(list);
    }
    function writing() {
        const c=current, lesson=c.lesson;
        const box=node('section',undefined,'panel'), input=node('textarea'), counter=node('p',undefined,'muted');
        const label=node('label','我的段落');label.htmlFor='draft';
        input.id='draft';input.rows=7;input.maxLength=1400;input.value=c.draft; input.readOnly=!!c.feedback;
        input.lang='en';input.placeholder='Write a short paragraph…';
        const count=()=>{
            const words=input.value.toLowerCase().match(/[a-z]+/g)||[];
            const used=lesson.words.filter(w=>words.includes(w.word.toLowerCase())).length;
            counter.textContent=words.length+' 词 · 已用 '+used+' 个目标词 · '+input.value.length+' / 1400 字符';
        };
        input.oninput=()=>{c.draft=input.value;count();edit();}; count();
        box.append(node('h2','用两个目标词写一段话'),node('p',lesson.writing,'prompt'),
            node('p',lesson.words.map(w=>w.word).join('　·　'),'muted'),label,input,counter);
        if(c.feedback) {
            const f=c.feedback;
            const result=node('section',undefined,'feedback');
            result.append(node('h3','写得好的地方'),node('p',f.strength),node('h3','修改建议'),
                ...f.corrections.map((item,i)=>node('p',(i+1)+'. '+item)),node('h3','润色参考'),node('p',f.revision,'prompt'),
                node('h3','下次练习'),node('p',f.nextStep));
            box.append(result);
        } else if(!demo()&&state.enabled&&c.day===state.today) {
            box.append(node('p','点击批改会保存进度，并将本题、目标词和段落发给 Gemini，可能产生费用。每日限批改一稿，提交后锁定原稿。','muted'),
                actions(button('提交 Gemini 批改',()=>{
                    if(c.draft.trim().length<30||!/[A-Za-z]/.test(c.draft)) return tell('请写至少 30 个字符的英文段落。');
                    run(async()=>{
                        await save();
                        current=await app.api('/api/daily/review',{day:current.day,version:current.version},{timeoutMs:123000});
                        setStep(3); $('.feedback').scrollIntoView({block:'center'});return '写作反馈已保存。';
                    },'正在保存原稿并批改，请勿关闭页面…');
                })));
        } else box.append(node('p',demo()?'体验课可练笔并导出，不调用 Gemini。正式课程可提交批改。':'仅当天的正式课程可提交 Gemini 批改。','muted'));
        box.append(actions(button('返回每日学习',()=>$('#back').click(),'secondary')));stage.append(box);
    }
    run(async()=>{
        await load();
        const match=location.hash.match(/^#(sample|\d{4}-\d\d-\d\d)-s(\d+)$/);
        if (!match) return;
        const [,day,number]=match;
        history.replaceState(null,'',location.pathname);
        if (day==='sample') $('#demo').click();
        else {
            const record=(day===state.today?state:await app.api('/api/daily?day='+day)).record;
            if (!record) return '这篇课程已不可用，原句仍保存在笔记中。';
            open(record);
        }
        selected=Number(number)-1;
        setStep(1,false);
        const target=document.getElementById(day+'-s'+number);
        if (target) target.scrollIntoView({block:'center'});
    },'正在读取今日课程…');
})();
