// Shared by word cards, reading and the notebook. All lookups are local.
(() => {
    'use strict';
    const {cards, phrases} = window.AtlasCardData;
    const clean = value => String(value || '').trim().replace(/[’‘]/g,"'").replace(/[‐‑]/g,'-').replace(/\s+/g,' ').toLowerCase();
    const termPattern = /^(?=.*[a-z])[a-z0-9]+(?:['-][a-z0-9]+)*(?: [a-z0-9]+(?:['-][a-z0-9]+)*){0,11}$/;
    const valid = text => {
        const key=clean(text);
        return key.length<=100 && (termPattern.test(key) || key==='x.com');
    };
    const tokens = text => Array.from(text.matchAll(/[A-Za-z]+(?:['’\-‐‑][A-Za-z]+)*/g));
    const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;

    const articleTokens = text => Array.from(text.matchAll(/X\.com|\d+(?:,\d{3})*(?:\.\d+)?(?:[-–]\d+)?(?:[%+X])?|[A-Za-z]+[0-9]*(?:[’'][A-Za-z]+)?|[&+]/g));
    // Use occurrence positions, including the particles in multi-word verbs.
    // A phrase can overlap another, but never continues past a sentence break.
    function linkPhrases(matches, sentence, custom) {
        const result = matches.map(() => []);
        for (let i=0; i<matches.length; i++) {
            for (let j=i+1; j<Math.min(i+8,matches.length); j++) {
                const text = sentence.slice(matches[i].index, matches[j].index + matches[j][0].length);
                const key = clean(text);
                const fromArticle = Object.hasOwn(custom,key);
                if (!fromArticle && !Object.hasOwn(phrases,key)) continue;
                const item = {text,meaning:fromArticle ? custom[key] : phrases[key],
                    source:fromArticle ? '本句搭配' : '常用搭配'};
                for (let k=i; k<=j; k++) result[k].push(item);
            }
        }
        for (const links of result) links.sort((a,b) => b.text.length-a.text.length);
        return result;
    }

    // Each occurrence gets its own range. Never use indexOf(word) to align
    // repeated words, and never invent a phrase across punctuation.
    function ranges(text, groups=[]) {
        const matches=tokens(text), links=matches.map(()=>[]);
        function add(start, count, meaning, source) {
            const end=start+count-1;
            if (count<2 || !matches[end]) return;
            const label=text.slice(matches[start].index, matches[end].index+matches[end][0].length);
            const key=clean(label);
            if (!valid(key)) return;
            for (let i=start;i<=end;i++) {
                if (!links[i].some(item=>clean(item.text)===key)) links[i].push({text:label, meaning, source});
            }
        }
        for (let i=0;i<matches.length;i++) {
            for(let count=2;count<=5 && i+count<=matches.length;count++) {
                const last=matches[i+count-1];
                const key=clean(text.slice(matches[i].index,last.index+last[0].length));
                if (own(phrases,key)) add(i,count,phrases[key],'常用搭配');
            }
        }
        let offset=0;
        for(const group of groups) {
            const part=tokens(group.text);
            if (!part.every((m,i)=>clean(m[0])===clean(matches[offset+i]?.[0]))) break;
            // Use the actual aligned translation even across internal commas.
            if(part.length>1) {
                const label=part.map(m=>m[0]).join(' ');
                const key=clean(label);
                if(valid(key)) for(let i=offset;i<offset+part.length;i++) {
                    const item=links[i].find(x=>clean(x.text)===key);
                    if(item) Object.assign(item,{meaning:group.translation,source:'本句意群'});
                    else links[i].push({text:label,meaning:group.translation,source:'本句意群'});
                }
            }
            offset+=part.length;
        }
        return links;
    }
    const day=86400000, steps=[1,3,7,14,30,60,90];
    function intervals(card={}) {
        const days=steps[Math.min(steps.length-1,Math.max(0,Math.floor(Number(card.streak)||0)))];
        return [{label:'认识',hint:days+' 天后',delay:days*day},{label:'模糊',hint:'10 分钟后',delay:600000},
            {label:'忘记',hint:'1 分钟后',delay:60000}];
    }
    function rate(card,index,now=Date.now()) {
        const choice=intervals(card)[index];
        return {...card,streak:index===0?Math.min(steps.length,(Number(card.streak)||0)+1):0,
            due:now+choice.delay, count:(Number(card.count)||0)+1,
            history:[...(Array.isArray(card.history)?card.history:[]), {at:now,label:choice.label}].slice(-20)};
    }
    async function list() {
        const byTerm=new Map();
        for(const row of await window.AtlasPrivate.store.list()) {
            if (row.deleted || row.kind!=='note' || row.data?.category!=='vocabulary' || !valid(row.data.text)) continue;
            const key=clean(row.data.text), old=byTerm.get(key);
            if (!old || (row.data.card && !old.data.card) ||
                (!!row.data.card===!!old.data.card && row.data.updatedAt>old.data.updatedAt)) byTerm.set(key,row);
        }
        return byTerm;
    }
    async function find(term) { return (await list()).get(clean(term))?.data; }
    // Older cards stored just one example. Read it in place and migrate only
    // when the user saves another context, without altering review history.
    function contexts(note) {
        const card=note?.card;
        const records=Array.isArray(card?.contexts) ? card.contexts :
            card?.sentence ? [{sentence:card.sentence,translation:card.translation,source:note.source}] : [];
        return records.filter(item=>typeof item?.sentence==='string' && item.sentence.trim())
            .map(item=>Object.fromEntries(Object.entries(item).filter(([,v])=>typeof v==='string')));
    }
    function sourceURL(anchor) {
        if (/^s\d+-w\d+$/.test(anchor)) return '/learn/gil-2027.html#'+anchor;
        if (/^(sample|\d{4}-\d\d-\d\d)-s\d+$/.test(anchor)) return '/learn/daily.html#'+anchor;
        return '';
    }
    function hasSentence(entry) {
        return !!entry.sentence?.trim() && (entry.anchor || clean(entry.sentence)!==clean(entry.text));
    }
    const sameContext = (item, entry) => clean(item.sentence)===clean(entry.sentence) &&
        (!item.anchor || !entry.anchor || item.anchor===entry.anchor ||
         (item.anchor.split('-w')[0]===entry.anchor.split('-w')[0] && item.meaning===entry.meaning));
    function includesContext(note,entry) {
        return !hasSentence(entry) || contexts(note).some(item=>sameContext(item,entry));
    }
    function withContext(note,entry) {
        const card=note?.card || {};
        if (!hasSentence(entry)) return {...card};
        const records=contexts(note);
        const previous=records.find(item=>sameContext(item,entry));
        const example={...previous,sentence:entry.sentence};
        for (const key of ['translation','anchor','meaning','phrase','phraseMeaning','phonetic']) {
            if (entry[key]) example[key]=entry[key];
        }
        if (entry.origin) example.source=entry.origin;
        const history=[example,...records.filter(item=>item!==previous)];
        return {...card,contexts:history,sentence:example.sentence,translation:example.translation||''};
    }
    async function save(entry, update) {
        const term=entry.text, key=clean(term);
        if (!valid(term)) throw new Error('请选择一个单词或较短的英文词组。');
        const write=async()=>{
            const row=(await list()).get(key);
            if (row?.conflict) throw new Error('请先在学习笔记中处理此词的版本冲突。');
            const stamp=new Date().toISOString();
            const note=row?.data || {id:crypto.randomUUID(),text:term,source:entry.origin?.slice(0,500)||'例句背词',
                category:'vocabulary',status:'review',createdAt:stamp,analysis:entry.meaning?.slice(0,1200)||''};
            const next=update(withContext(note,entry),row?.data);
            const data={...note,...next,updatedAt:stamp};
            // Stay below the Worker's 450 kB request limit without dropping earlier sentences.
            if (new TextEncoder().encode(JSON.stringify(data)).length>440000)
                throw new Error('这条笔记已接近同步上限，请将新例句另存为笔记。');
            await window.AtlasPrivate.saveNote(data,row?.operationId);
            window.dispatchEvent(new Event('atlas-cards-updated'));
            return data;
        };
        return navigator.locks ? navigator.locks.request('atlas-word-card',write) : write();
    }
    const favorite = (entry,value) => save(entry, (card,note)=>({
        card:{...card,favorite:value},status:note?.status||'saved'
    }));
    const enqueue = entry => save(entry,(card,note)=>({
        card:note?.status==='review'?card:{...card,due:0},status:'review'
    }));
    const grade = (entry,index) => save(entry,card=>({card:rate(card,index),status:'review'}));

    function parseAnalysis(analysis) {
        const value=String(analysis||'');
        const examples=[...value.matchAll(/^\d+\. ([^\n]+)\n([^\n]+)/gm)].map(m=>[m[1],m[2]]);
        const usage=value.match(/(?:^|\n)固定搭配\n([\s\S]*?)(?:\n\n|$)/)?.[1]||'';
        const gloss=value.match(/^词义 \/ 句意\n([^\n]+)/)?.[1]||'';
        return {examples,usage,gloss};
    }
    const placeholder = text => /^IELTS learners often encounter the word /i.test(text||'');
    let index, sourceRequest, readings={};
    function loadReadings() {
        if(!sourceRequest) sourceRequest=fetch('/learn/readingExamples.json',{credentials:'same-origin'})
            .then(response=>{if(!response.ok) throw new Error(); return response.json();})
            .then(result=>{readings=result;}).catch(()=>{sourceRequest=null;});
        return sourceRequest;
    }
    function passages(term) { return own(readings,clean(term))||[]; }
    function describe(entry, result, note) {
        if(!index && window.__EMBEDDED_WORDLISTS__?.ielts_core) {
            index=new Map(window.__EMBEDDED_WORDLISTS__.ielts_core.map(item=>[clean(item.word),item]));
        }
        const key=clean(entry.text), lemma=clean(result.lemma||key), core=index?.get(lemma);
        const starter=own(cards,key)||own(cards,lemma);
        const analysis=parseAnalysis(note?.card?.analysis || note?.analysis);
        const examples=[], seen=new Set();
        function add(sentence,translation,source,record) {
            if(typeof sentence!=='string'||!sentence.trim()||placeholder(sentence)||(!record && seen.has(clean(sentence)))) return;
            seen.add(clean(sentence));
            examples.push([sentence,typeof translation==='string'?translation:'',source,record]);
        }
        const saved=contexts(note);
        for(const item of saved) add(item.sentence,item.translation,item.source,item);
        add(entry.sentence,entry.translation,entry.origin);
        for(const pair of analysis.examples) add(...pair);
        for(const pair of starter?.slice(2)||[]) add(...pair);
        add(core?.example); add(result.example);
        if(!starter) for(const [text,source] of passages(lemma)) {
            if(examples.length>=3) break;
            add(text,'',source);
        }
        const names={p:'过去式',d:'过去分词',i:'现在分词','3':'第三人称单数',r:'比较级',t:'最高级',s:'复数','0':'原形'};
        const forms=(result.exchange||'').split('/').map(item=>item.split(':')).filter(([code,form])=>own(names,code)&&form)
            .map(([code,form])=>names[code]+' '+form);
        const rank=result.source==='ecdict' && result.rank?.bnc>0 ? 'BNC 词频排名 '+result.rank.bnc.toLocaleString('zh-CN') : '';
        const meaning=entry.meaning||saved[0]?.meaning||starter?.[0]||own(phrases,key)||analysis.gloss||result.zh||core?.meaning||note?.analysis?.split('\n')[0]||'';
        return {examples,meaning,forms,rank,phonetic:(saved[0]?.phonetic||result.phonetic||core?.phonetic||'').replace(/ә/g,'ə').replace(/'/g,'ˈ'),usage:analysis.usage||starter?.[1]||'',lemma};
    }
    const requests=new Map();
    async function analyze(text,category) {
        const app=window.AtlasPrivate;
        const key=category+' '+text;
        let request=requests.get(key);
        if(!request){request={requestId:crypto.randomUUID()}; requests.set(key,request);}
        let result=await app.api('/api/analysis',{provider:'gemini',category,text,requestId:request.requestId},{timeoutMs:100000});
        for(let i=0;i<20 && result.status==='pending';i++) {
            request.requestId=result.requestId;
            await new Promise(resolve=>setTimeout(resolve,1500));
            result=await app.api('/api/analysis/status?id='+encodeURIComponent(request.requestId));
        }
        if(result.status==='pending') throw new Error('仍在解析中，稍后再点可取回结果。');
        requests.delete(key);
        if(result.status!=='complete'||!result.analysis) throw new Error(result.error||'未取得例句，请重试。');
        return result;
    }
    window.AtlasWordStudy=Object.freeze({analyze,loadReadings,placeholder,passages,cards,clean,valid,ranges,articleTokens,linkPhrases,tokens,intervals,rate,list,find,save,favorite,grade,enqueue,contexts,includesContext,sourceURL,describe});
})();
