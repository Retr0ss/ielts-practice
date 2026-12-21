(() => {
    'use strict';
    const article = document.querySelector('#original');
    const chapters = document.querySelector('#chapters');
    const status = document.querySelector('#loading');
    const dialog = document.querySelector('#word-dialog');
    const study = window.AtlasWordStudy;
    const entries = new WeakMap();
    let active;

    function appendUnit(target, text, unit, notes) {
        const [, meanings, translation, note] = unit;
        const matches = study.articleTokens(text);
        if (matches.length !== meanings.length) throw new Error('Annotation alignment error');
        const links = study.linkPhrases(matches,text,notes.phrases);
        let cursor = 0;
        matches.forEach((match,i) => {
            const term = match[0];
            const button = document.createElement('button');
            button.type = 'button';
            button.id = target.id+'-w'+(i+1);
            button.textContent = term;
            button.setAttribute('aria-haspopup','dialog');
            const word = study.clean(term);
            const extra = Object.hasOwn(notes.words,word) ? notes.words[word] : '';
            const ipa = extra.match(/^\/([^/]+)\/ /);
            entries.set(button, {
                meaning: meanings[i], sentence: text, translation, note, links: links[i],
                anchor: button.id, origin:'Elad Gil · '+notes.title,
                phonetic: ipa?.[1], usage: ipa ? extra.slice(ipa[0].length) : extra
            });
            target.append(text.slice(cursor,match.index),button);
            cursor = match.index + term.length;
        });
        target.append(text.slice(cursor));
    }

    function render(notes) {
        const root = document.createDocumentFragment();
        let line = 0, list, fig = 0, section = 0, unitNumber = 0;
        const [intro,title,...body] = notes.blocks;
        for (const block of [title,intro,...body]) {
            const {tag, units, image, local} = block;
            if (!['ul','ol'].includes(tag)) list = null;
            if (image) {
                const link = document.createElement('a');
                link.className = 'figure';
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.href = image;
                const label = 'Figure ' + (++fig) + ' ↗';
                if (local) {
                    const img = document.createElement('img');
                    img.alt = label;
                    img.loading = 'lazy';
                    img.width = block.width;
                    img.height = block.height;
                    img.src = local;
                    img.onerror = () => { link.textContent = label; };
                    link.append(img);
                } else link.textContent = label;
                root.append(link);
                continue;
            }
            const text = tag === 'title' ? notes.title : tag === 'intro' ? notes.intro : notes.text[line++];
            if (tag === 'ul' || tag === 'ol') {
                if (list?.localName !== tag) {
                    list = document.createElement(tag);
                    root.append(list);
                }
            }
            const el = document.createElement(list ? 'li' : tag === 'title' ? 'h1' : tag === 'h2' ? 'h2' : 'p');
            if (tag === 'title') el.id = 'opening';
            if (tag === 'intro') el.className = 'intro';
            if (tag === 'h2') {
                el.id = 'section-' + (++section);
                chapters.add(new Option(text,el.id));
            }
            let cursor = 0;
            for (const unit of units) {
                const start = text.slice(cursor).search(/\S/)+cursor;
                el.append(text.slice(cursor,start));
                const sentence = document.createElement('span');
                sentence.id = 's'+(++unitNumber);
                appendUnit(sentence,text.slice(start,start+unit[0]),unit,notes);
                el.append(sentence);
                cursor = start+unit[0];
            }
            if (el.textContent !== text) throw new Error('Invalid paragraph');
            (list || root).append(el);
        }
        if (line !== notes.text.length) throw new Error('Missing paragraphs');
        article.replaceChildren(root);
        locate();
    }

    function locate() {
        article.querySelector('.read-return')?.classList.remove('read-return');
        article.querySelector('.read-target')?.classList.remove('read-target');
        const target = document.getElementById(location.hash.slice(1));
        if (!entries.has(target)) return;
        target.parentElement.classList.add('read-return');
        target.classList.add('read-target');
        requestAnimationFrame(() => target.scrollIntoView({block:'center'}));
    }
    window.addEventListener('hashchange',locate);

    article.addEventListener('click', event => {
        const data = entries.get(event.target);
        if (!data) return;
        active = event.target;
        active.classList.add('selected');
        const context = {meaning:data.meaning,usage:data.usage,phonetic:data.phonetic,pos:'词义'};
        window.AtlasWordSheet.lookup(active.textContent,context,{...data,reading:true});
    });
    dialog.addEventListener('close', () => {
        active?.classList.remove('selected');
        active = null;
    });
    chapters.addEventListener('change', () => {
        document.getElementById(chapters.value)?.scrollIntoView({block:'start'});
        chapters.selectedIndex = 0;
    });

    async function readJSON(url) {
        const response = await fetch(url,{credentials:'same-origin'});
        if (response.status === 401) location.replace('/learn/login.html?next=gil-2027');
        if (!response.ok) throw new Error('Article unavailable');
        return response.json();
    }
    async function start() {
        const notes = await readJSON('/learn/gil-2027.json');
        if (!notes.text) notes.text = await readJSON('/api/reading/gil-2027');
        render(notes);
        status.hidden = true;
    }
    start().catch(error => {
        console.error(error.message);
        status.textContent = '原文暂时无法打开，请刷新重试。';
        const link = document.createElement('a');
        link.href = 'https://blog.eladgil.com/p/ai-10x-in-2027';
        link.textContent = '查看作者原文 ↗';
        status.append(link);
    });
})();
