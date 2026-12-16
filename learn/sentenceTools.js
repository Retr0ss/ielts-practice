(function () {
    'use strict';
    const dialog = document.querySelector('#word-dialog');
    if (!dialog) return;
    const speechStatus = document.querySelector('#speech-status');
    const stopButton = document.querySelector('#speech-stop');
    const wordAudio = document.querySelector('#word-speak');
    const supported = Boolean(window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function');
    let utterance = null;
    let activeButton = null;
    let speechEpoch = 0;
    let lookupEpoch = 0;
    let selectedWord = '';
    const element = (tag, text, className) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    };
    function stop(message = '') {
        const wasPlaying = Boolean(utterance);
        speechEpoch += 1;
        if (activeButton) activeButton.setAttribute('aria-pressed','false');
        activeButton = null;
        utterance = null;
        stopButton.disabled = true;
        if (supported) { try { window.speechSynthesis.cancel(); } catch (_) { /* Still release UI state. */ } }
        if (message || wasPlaying) speechStatus.textContent = message || '朗读已停止。';
    }
    function speak(text, button) {
        if (!supported) { speechStatus.textContent = '此浏览器暂不支持系统朗读，请使用新版 Safari。'; return; }
        if (activeButton === button && utterance) return stop('朗读已停止。');
        if (!text.trim()) return;
        if (text.length > 2000) { speechStatus.textContent = '这段英文过长，请分成较短的例句后朗读。'; return; }
        stop();
        const epoch = speechEpoch;
        try {
            // Keep speak synchronous with the user's tap for iPhone Safari.
            // A retained reference also avoids premature utterance collection.
            utterance = new window.SpeechSynthesisUtterance(text);
            utterance.lang = 'en-GB';
            utterance.rate = 0.9;
            const voices = window.speechSynthesis.getVoices();
            const voice = voices.find(item=>/^en[-_]GB$/i.test(item.lang)) || voices.find(item=>/^en\b/i.test(item.lang));
            if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
            const finish = message => {
                if (epoch !== speechEpoch) return;
                if (activeButton) activeButton.setAttribute('aria-pressed','false');
                activeButton = null; utterance = null; stopButton.disabled = true;
                speechStatus.textContent = message;
            };
            utterance.onend = ()=>finish('朗读结束。');
            utterance.onerror = event=>finish(['canceled','interrupted'].includes(event.error) ? '朗读已停止。' : '语音播放失败，请检查设备音量、英语语音是否可用，然后重试。');
            activeButton = button;
            button.setAttribute('aria-pressed','true');
            stopButton.disabled = false;
            speechStatus.textContent = '正在朗读英文…';
            window.speechSynthesis.speak(utterance);
        } catch (_) { stop('暂时无法朗读，请检查系统英语语音后重试。'); }
    }
    // Function words missing from the small offline reading vocabulary.
    const basics = new Map(Object.entries({
        a:'不定冠词 · 一个，某个。也可表示每一，如 twice a day。',an:'不定冠词 · 一个，某个。用于元音音素前。',the:'定冠词 · 特指、泛指某类事物或构成比较结构，中文常省译。',
        i:'代词 · 我。作主语，宾格为 me。',you:'代词 · 你，你们。也可以泛指任何人。',he:'代词 · 他。宾格 him。',she:'代词 · 她。宾格 her。',it:'代词 · 它。也可作形式主语。',we:'代词 · 我们。宾格 us。',they:'代词 · 他们、她们、它们，也可指性别不明的某人。',
        to:'介词 · 到，向，给。也作不定式标记，可引出目的。',of:'介词 · 表所属、部分或内容。如 a lack of 缺少。',for:'介词 · 为了，给，持续，因。也可以作连词表示原因。',from:'介词 · 从，来自。也可表示原因或区别。',by:'介词 · 通过，在旁边，被，最迟在…前。',on:'介词 · 在…上，关于，在特定日期。',at:'介词 · 在某地或时刻，以某种速度。',in:'介词 · 在…里，用某种语言或方式，在一段时间后。',with:'介词 · 和，带着，用，随着。',as:'连词或介词 · 作为，当…时，由于，如同。',
        and:'连词 · 和，而且，接着。连接并列成分。',or:'连词 · 或者，否则。',but:'连词或介词 · 但是，除了。',if:'连词 · 如果，是否。',that:'代词或连词 · 那，那个。也可引出名词性从句或定语从句。',which:'代词 · 哪一个，也可引导定语从句，指代事物或前面整句话。',not:'副词 · 不。not necessarily 不一定。'
    }));
    for (const [forms, explanation] of [
        ['be am is are was were been being','be 的形式 · 是，处于。与现在分词构成进行时，与过去分词构成被动语态。'],
        ['do does did done doing','do 的形式 · 做。也可构成否定、疑问和强调。'],
        ['have has had having','have 的形式 · 拥有，经历。与过去分词构成完成时。'],
        ['can could','情态动词 · 能，会，可以，可能。could 也可表达委婉请求。'],
        ['will would','情态动词 · 将会，愿意。would 也可表示假设、过去的习惯或委婉语气。'],
        ['may might','情态动词 · 可能，或许，可以。表示不确定性或许可。']
    ]) for (const form of forms.split(' ')) basics.set(form,explanation);

    function dictionaryText(result,word) {
        const fallback = basics.get(word.toLowerCase());
        const entries = result.found ? result.parts || [result] : [];
        const lines = entries.map(entry => {
            const heading = [entry.term,entry.pos].filter(Boolean).join(' · ');
            const senses = (entry.zh || '').split(/；|;\s+(?=[a-z]+\.)/).map(item=>item.trim()).filter(Boolean);
            const parts = [heading,...senses];
            if (entry.en && entry.en!==entry.zh) parts.push('英文释义\n'+entry.en.replace(/;\s+(?=[a-z]+\.?\s)/g,'\n'));
            if (entry.example) parts.push('例句\n'+entry.example);
            return parts.join('\n');
        });
        if (fallback) lines.push(fallback);
        return lines.join('\n\n');
    }
    // Read aligned lines from plain-text notes, so exports, sync and old notes
    // keep working without changing the backup or database schema.
    const wordPattern = /[A-Za-z]+(?:['’\-][A-Za-z]+)*/g;
    function parseWord(line) {
        const fields=line.split('｜');
        if (fields.length!==5 || !/^[A-Za-z]+(?:['’\-][A-Za-z]+)*$/.test(fields[0])) return null;
        const [word,lemma,pos,meaning,usage]=fields;
        return {word,lemma,pos,meaning,usage};
    }
    function groupAt(lines,index) {
        const match=/^原句 (\d+) · (.+)$/.exec(lines[index]);
        if (!match || !lines[index+1]?.startsWith('译文 · ')) return null;
        const words=[];
        let j=index+2;
        while(j<lines.length) {
            const item=parseWord(lines[j]);
            if (!item) break;
            words.push(item); j++;
        }
        const original=match[2], tokens=original.match(wordPattern)||[];
        if (!words.length || words.length!==tokens.length || words.some((item,i)=>item.word!==tokens[i])) return null;
        const translation=lines[index+1].slice('译文 · '.length);
        const phrases=[];
        while(lines[j]?.startsWith('意群 · ')) {
            const [text,translation]=lines[j++].slice('意群 · '.length).split('｜');
            if (text && translation) phrases.push({text,translation});
        }
        return {number:match[1],original,translation,words,phrases,end:j};
    }
    function contextFor(source,analysis) {
        const lines=String(analysis||'').split('\n');
        const groups=[];
        for(let i=0;i<lines.length;i++) {
            const group=groupAt(lines,i);
            if (!group) continue;
            if (group.number==='1') groups.length=0;
            groups.push(group);
            i=group.end-1;
        }
        const normalize = value=>value.trim().replace(/\s+/g,' ').replace(/([.!?。？！]) /g,'$1');
        if (normalize(groups.map(group=>group.original).join(' '))!==normalize(source)) return [];
        return groups.flatMap(group=>group.words.map(item=>({...item,translation:group.translation})));
    }
    function alignedCard(group) {
        const card=element('section',undefined,'aligned-card');
        const play=element('button','▶ 朗读','sentence-play secondary');
        play.type='button'; play.disabled=!supported;
        play.setAttribute('aria-label','朗读英文：'+group.original.slice(0,80));
        play.setAttribute('aria-pressed','false');
        play.onclick=()=>speak(group.original,play);
        const header=element('div',undefined,'aligned-heading');
        header.append(element('strong','第 '+group.number+' 句'),play);
        const english=element('p',group.original,'aligned-original'); english.lang='en';
        const grid=element('div',undefined,'aligned-words');
        for(const item of group.words) {
            const button=element('button',undefined,'aligned-word');
            button.type='button';
            button.setAttribute('aria-label','查看 '+item.word+' 的词义');
            const term=element('strong',item.word); term.lang='en';
            button.append(term,element('span',item.meaning));
            button.onclick=()=>lookup(item.word,{...item,translation:group.translation});
            grid.append(button);
        }
        card.append(header,english,element('p',group.translation,'aligned-translation'));
        if (group.phrases?.length) {
            const pairs=element('dl',undefined,'sense-groups');
            for (const phrase of group.phrases) pairs.append(element('dt',phrase.text),element('dd',phrase.translation));
            card.append(pairs);
        }
        card.append(grid);
        return card;
    }
    async function lookup(word, context) {
        const contextual=document.querySelector('#word-context');
        contextual.hidden=!context;
        contextual.replaceChildren();
        if (context) {
            const lemma=context.word.toLowerCase()===context.lemma.toLowerCase() ? '' : ' · 原形 '+context.lemma;
            contextual.append(element('strong','本句 · '+context.pos+lemma),element('p',context.meaning,'current-meaning'),
                element('p',context.usage),element('p',context.translation,'muted'));
        }
        dialog.scrollTop=0;
        const epoch = ++lookupEpoch;
        if (activeButton === wordAudio) stop();
        selectedWord = word;
        document.querySelector('#word-title').textContent = word;
        document.querySelector('#word-phonetic').textContent = '';
        document.querySelector('#word-meaning').textContent = '正在查询本地词典…';
        document.querySelector('#word-source').textContent = '';
        wordAudio.disabled = !supported;
        if (!dialog.open) dialog.showModal();
        try {
            const dictionary = await window.ensureReadingDictionary();
            if (epoch !== lookupEpoch || !dialog.open) return;
            const result = dictionary.lookup(word);
            const entries=result.parts || [result];
            const description=dictionaryText(result,word);
            document.querySelector('#word-phonetic').textContent = result.phonetic ? '词典音标 /'+result.phonetic+'/' : '';
            document.querySelector('#word-meaning').textContent = description || '本地词典未收录这个词，可用 Gemini 解析原句。';
            document.querySelector('#word-source').textContent = result.found
                ? '来源：'+[...new Set(entries.map(entry=>entry.sourceLabel || '本地词典'))].join('、')+' · 词典列出常见用法。'
                : description ? '基础释义 · 具体含义请结合原句判断。' : '本次查询未调用模型服务。';
        } catch (_) {
            if (epoch === lookupEpoch && dialog.open) document.querySelector('#word-meaning').textContent = '词典暂时无法加载，请联网后重新点词。';
        }
    }
    function render(target, text, analysis = '') {
        if (!target) return;
        const fragment = document.createDocumentFragment();
        // Preserve punctuation, whitespace, Chinese explanations and literal
        // markup. All user/model content goes through text nodes, never HTML.
        const lines = String(text || '').split('\n');
        const contexts=contextFor(String(text || ''), analysis);
        let position=0;
        for(let index=0;index<lines.length;index++){
            const line=lines[index];
            const group=groupAt(lines,index);
            if (group) {
                fragment.append(alignedCard(group));
                index=group.end-1;
                continue;
            }
            if (index) fragment.append(document.createTextNode('\n'));
            const row = element('span',undefined,'sentence-line');
            const spoken = (line.match(/[A-Za-z0-9][A-Za-z0-9\s.,!?;:'’"“”()\-–—…/]*[A-Za-z0-9.!?'"]|[A-Za-z]/g) || [])
                .filter(part=>/[A-Za-z]/.test(part)).map(part=>part.trim()).join('. ');
            if (spoken) {
                const play = element('button','▶ 朗读','sentence-play secondary');
                play.type = 'button'; play.disabled = !supported;
                play.setAttribute('aria-label','朗读英文：'+spoken.slice(0,80));
                play.setAttribute('aria-pressed','false');
                play.onclick = ()=>speak(spoken,play);
                row.append(play,document.createTextNode(' '));
            }
            let cursor = 0;
            for (const match of line.matchAll(wordPattern)) {
                row.append(document.createTextNode(line.slice(cursor,match.index)));
                const word = element('button',match[0],'sentence-word');
                word.type = 'button'; word.setAttribute('aria-label','查看 '+match[0]+' 的词义');
                const context=contexts[position++];
                if (context) word.classList.add('has-context');
                word.onclick = ()=>lookup(match[0],context);
                row.append(word); cursor = match.index + match[0].length;
            }
            row.append(document.createTextNode(line.slice(cursor)));
            fragment.append(row);
        }
        target.replaceChildren(fragment);
    }
    wordAudio.onclick = ()=>speak(selectedWord,wordAudio);
    document.querySelector('#word-close').onclick = ()=>dialog.close();
    dialog.addEventListener('close',()=>{
        if (!dialog.open) { lookupEpoch += 1; if(activeButton === wordAudio)stop(); }
    });
    stopButton.onclick = ()=>stop('朗读已停止。');
    window.addEventListener('pagehide',()=>{stop('朗读已停止。');lookupEpoch+=1;if(dialog.open)dialog.close();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('朗读已停止。');});
    window.AtlasSentenceTools = Object.freeze({render,stop,speak,lookup,alignedCard,dictionaryText,updateSource,supported});
    if (!document.querySelector('#note-text')) return;
    const source = document.querySelector('#note-text');
    const analysis = document.querySelector('#note-analysis');
    const analysisStudy = document.querySelector('#analysis-study');
    let sourceTimer;
    let previewText='';
    function updateSource(preview) {
        if (preview==='' && !previewText) return;
        if (typeof preview==='string') previewText=preview;
        document.querySelector('#source-study').hidden = !source.value.trim();
        render(document.querySelector('#source-sentences'),source.value,previewText || analysis.value);
    }
    function updateAnalysis() {
        if (!previewText) updateSource();
        if (analysisStudy.open) render(document.querySelector('#analysis-study-text'),analysis.value);
    }
    source.addEventListener('input',()=>{if(utterance)stop();clearTimeout(sourceTimer);sourceTimer=setTimeout(updateSource,150);});
    analysis.addEventListener('input',updateAnalysis);
    analysisStudy.addEventListener('toggle',updateAnalysis);
    window.addEventListener('atlas-note-editor-changed',()=>{clearTimeout(sourceTimer);previewText='';updateAnalysis();});
    window.addEventListener('pageshow',updateSource);
    updateSource();
    if (!supported) speechStatus.textContent = '此浏览器暂不支持系统朗读；仍可点词查看释义。';
})();
