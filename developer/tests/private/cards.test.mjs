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
