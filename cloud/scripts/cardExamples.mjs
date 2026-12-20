import {readFile, readdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// Only the signed-in Worker serves this derived index. Read JSON payloads as
// data; never evaluate an exam script or use question/answer text as prose.
export async function buildCardExamples(root) {
    const dir=join(root,'assets/generated/reading-exams');
    const entries=JSON.parse(await readFile(join(root,'assets/wordlists/ielts_core.json'),'utf8'));
    const core=new Set(entries.map(x=>x.word.toLowerCase()));
    const candidates=new Map(), segmenter=new Intl.Segmenter('en',{granularity:'sentence'});
    for(const file of (await readdir(dir)).sort()) {
        if(!/^p[123]-[\w-]+\.js$/i.test(file)) continue;
        const source=await readFile(join(dir,file),'utf8');
        const data=source.match(/\.register\("[^"]+",\s*(\{[\s\S]*\})\s*\);/);
        if(!data) continue;
        const {meta,passage}=JSON.parse(data[1]);
        for(const block of passage.blocks) {
            for(const match of (block.html||'').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
                const paragraph=match[1].replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&')
                    .replace(/&(?:rsquo|#39);/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim()
                    .replace(/^(?:[A-Z]|\([A-Z]\))\s+/,'');
                if(/(?:Questions? \d+|answer sheet|you should spend|reading passage|_{2,})/i.test(paragraph)) continue;
                for(const {segment} of segmenter.segment(paragraph)) {
                    const text=segment.trim();
                    if(text.length<34||text.length>154||!/^[A-Z].*[.?!]$/.test(text)
                        ||/[<>&\u4e00-\u9fff]/.test(text)||/\b(Mr|Dr|Prof|Ms|Mrs|e\.g|i\.e)\.$/.test(text)) continue;
                    const words=new Set(text.toLowerCase().match(/[a-z]+(?:['’-][a-z]+)*/g));
                    if(words.size<6) continue;
                    const sentence=[text,meta.title];
                    for(const word of words) {
                        if(!core.has(word)) continue;
                        if(!candidates.has(word)) candidates.set(word,[]);
                        candidates.get(word).push(sentence);
                    }
                }
            }
        }
    }
    const index=Object.create(null);
    for(const [word,lines] of candidates) {
        lines.sort((a,b)=>Math.abs(a[0].length-85)-Math.abs(b[0].length-85));
        const other=lines.find(line=>line[1]!==lines[0][1] && line[0]!==lines[0][0]);
        index[word]=other?[lines[0],other]:[lines[0]];
    }
    await writeFile(join(root,'learn/readingExamples.json'),JSON.stringify(index));
    console.log('Local reading sentences for '+candidates.size+' core terms.');
}
