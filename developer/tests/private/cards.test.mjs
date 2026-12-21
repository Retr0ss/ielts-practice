import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const ctx=vm.createContext({window:{}});
for (const src of ['cardData','wordStudy']) {
    vm.runInContext(readFileSync(new URL('../../../learn/'+src+'.js',import.meta.url),'utf8'),ctx);
}
const study=ctx.window.AtlasWordStudy;

test('local collocations use exact token positions and respect punctuation',()=>{
    const refs=study.ranges('I know the whole story. Do you know, the whole world?');
    assert.equal(refs[1][0].text,'I know');
    assert.equal(refs[3][0].text,'the whole');
    assert.equal(refs[7][0].text,'Do you know');
    assert.equal(refs[9].some(x=>x.text==='the whole world'),true);
    assert.equal(study.ranges('I. Know')[0].length,0);
    assert.equal(study.ranges('I must know.')[2].length,0);
});
test('the same word in two sense groups stays aligned with the correct meaning',()=>{
    const refs=study.ranges('the river bank, the local bank',[
        {text:'the river bank',translation:'河岸'},{text:'the local bank',translation:'当地银行'}]);
    assert.equal(refs[2][0].meaning,'河岸');
    assert.equal(refs[5][0].meaning,'当地银行');
    assert.equal(study.ranges('the green bank',[{text:'the river bank',translation:'河岸'}])[2].length,0);
});
test('review intervals are real, reset after misses, and preserve a bounded history',()=>{
    let card={favorite:true};
    card=study.rate(card,0,0);
    assert.equal(card.due,86400000);
    card=study.rate(card,0,10);
    assert.equal(card.due,3*86400000+10);
    assert.equal(study.rate(card,1,0).due,600000);
    card=study.rate(card,2,0);
    assert.equal(card.due,60000);
    assert.equal(card.streak,0);
    for(let i=0;i<24;i++) card=study.rate(card,0,i);
    assert.equal(card.count,27);
    assert.equal(card.history.length,20);
    assert.equal(card.favorite,true);
    assert.equal(study.intervals(card)[0].hint,'90 天后');
});
test('real examples and forms replace the old generic example template',()=>{
    const info=study.describe({text:'know'},{exchange:'p:knew/d:known',example:"IELTS learners often encounter the word 'know' in practice exercises."});
    assert.equal(info.forms.join(' '),'过去式 knew 过去分词 known');
    assert.ok(info.examples.some(([text,zh])=>text.includes('know') && zh));
    assert.ok(info.examples.every(([text])=>!study.placeholder(text)));
});

test('saving a context keeps legacy examples, notes and review dates and ignores duplicate taps',async()=>{
    let row;
    const context=vm.createContext({
        navigator:{},crypto,Event,TextEncoder,window:{dispatchEvent(){},AtlasPrivate:{
            store:{list:async()=>row?[row]:[]},
            async saveNote(data){row={kind:'note',data};}
        }}
    });
    for(const name of ['cardData','wordStudy']) {
        vm.runInContext(readFileSync(new URL('../../../learn/'+name+'.js',import.meta.url),'utf8'),context);
    }
    const api=context.window.AtlasWordStudy;
    const entry={text:'Bank',sentence:'A path follows the river bank.',translation:'一条小路沿着河岸延伸。',
        meaning:'河岸',anchor:'s7-w6',origin:'Example article'};
    const fresh=await api.favorite(entry,true);
    assert.equal(fresh.status,'saved');
    assert.equal(fresh.card.favorite,true);
    const queued=await api.enqueue(entry);
    assert.equal(queued.status,'review');
    assert.equal(queued.card.contexts.length,1);
    const rated=await api.grade({text:'bank'},0);
    const legacy={...rated.card,sentence:'The bank is closed.',translation:'银行关门了。'};
    delete legacy.contexts;
    row.data={...rated,analysis:'my own note',card:legacy};
    const saved=await api.enqueue(entry);
    assert.equal(saved.card.contexts.length,2);
    assert.equal(saved.card.contexts[1].translation,'银行关门了。');
    assert.equal(saved.analysis,'my own note');
    assert.equal(saved.card.due,rated.card.due);
    assert.equal(saved.card.count,1);
    assert.equal(saved.card.history.length,1);
    assert.equal(saved.id,fresh.id);
    assert.equal(api.describe({text:'bank'},{},saved).examples[0][0],entry.sentence);
    const unstarred=await api.favorite(entry,false);
    assert.equal(unstarred.status,'review');
    assert.equal(unstarred.card.contexts.length,2);
    assert.equal(unstarred.card.favorite,false);
    assert.equal(api.sourceURL('javascript:alert(1)'),'');
    assert.equal(api.sourceURL('s7-w6'),'/learn/gil-2027.html#s7-w6');
    assert.equal(api.sourceURL('sample-s3'),'/learn/daily.html#sample-s3');
});
