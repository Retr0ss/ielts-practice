import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './helpers/d1.mjs';
import worker, {sha256} from '../../../cloud/worker.mjs';
import { createDailyService } from '../../../cloud/analysis/daily.mjs';
import { studyDay, parseTargets, validateLesson } from '../../../cloud/analysis/lesson.mjs';
import { createAnalysisService } from '../../../cloud/analysis/service.mjs';
import '../../../learn/sample.js';

const sample=globalThis.AtlasSample;
function rawLesson() {
    const data=structuredClone(sample);
    for (const s of data.sentences) for (const c of s.chunks) {
        c.tokens=c.text.split(' ').map((word,i)=>[word,c.glosses[i],c.hints[i]]);
    }
    return data;
}
const review={revision:'Councils should maintain green streets.',strength:'立场清楚',corrections:['给出一个具体地点。'],nextStep:'尝试让步从句。'};
const output=value=>Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify(value)}]}]});
const setup=t=>{
    const db=createDatabase(); t.after(()=>db.close());
    return {DB:db,GEMINI_API_KEY:'test-only-google-key',AI_DAILY_LIMIT:'100',AI_BASE_URL:'https://example.test'};
};
const date=Date.parse('2026-12-07T15:59:50Z'), day=studyDay(date);
test('China midnight, target vocabulary and aligned lesson risk checks',()=>{
    assert.equal(day,'2026-12-07');
    assert.equal(studyDay(date+10000),'2026-12-08');
    assert.deepEqual(parseTargets('  Absorb,route，Route'),['absorb','route']);
    for(const value of ['()','a','aa bb cc dd ee ff gg hh ii jj kk ll mm']) assert.throws(()=>parseTargets(value));
    const lesson=validateLesson(rawLesson(),day,['access','route'],'test');
    assert.equal(lesson.sentences[0].text,sample.sentences[0].text);
    assert.throws(()=>validateLesson(rawLesson(),day,['missing'],'test'));
    for(const breakData of [
        d=>d.questions.pop(),d=>d.questions[0].answer=3,d=>d.words[0].word='wordnotinpassage',
        d=>d.sentences[0].chunks[0].tokens[0].pop(),d=>d.sentences[0].paragraph=3
    ]) {const data=rawLesson();breakData(data);assert.throws(()=>validateLesson(data,day,[],'test'));}
});
test('daily lessons are private with same-origin writes, no key required to reopen or save',async t=>{
    const env={...setup(t),OWNER_ACCESS_HASH:await sha256('local-owner')};
    delete env.GEMINI_API_KEY;
    const call=(path,body,cookie='',origin='https://private.test')=>worker.fetch(new Request('https://private.test'+path,{
        headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-Atlas-Request':'1'},
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),env);
    assert.equal((await call('/api/daily')).status,401);
    assert.equal((await call('/api/daily/lesson',{})).status,401);
    assert.equal((await call('/learn/daily.html')).headers.get('location'),'https://private.test/learn/login.html?next=daily');
    const cookie=(await call('/api/login',{accessCode:'local-owner'})).headers.get('set-cookie').split(';')[0];
    const config=await (await call('/api/daily',null,cookie)).json();
    assert.equal(config.enabled,false);assert.deepEqual(config.history,[]);
    assert.equal((await call('/api/daily/lesson',{day:config.today},cookie)).status,503);
    for(const op of ['lesson','review','save','quiz']) assert.equal((await call('/api/daily/'+op,{},cookie,'https://example.test')).status,403);
});
test('one generation, locked server score, partial save, conflict handling, draft feedback and history',async t=>{
    const env=setup(t);
    let ts=date,calls=0;
    const api=createDailyService({now:()=>ts,fetchImpl:async(url,opts)=>{
        calls++;
        assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');
        assert.equal(opts.redirect,'manual');assert.equal(opts.headers['x-goog-api-key'],env.GEMINI_API_KEY);
        const body=JSON.parse(opts.body);
        assert.equal(body.model,'gemini-3.5-flash-lite');assert.equal(body.store,false);
        assert.ok(!opts.body.includes('test-only-google-key'));
        if(calls===1) {assert.match(body.input,/absorb/);return output(rawLesson());}
        assert.match(body.input,/We should/);assert.ok(!body.input.includes(sample.sentences[0].text));return output(review);
    }});
    const input={day,words:'absorb,route',model:'untrusted'};
    const result=await Promise.allSettled([api.generate(env,input,'lesson'),api.generate(env,input,'lesson')]);
    assert.equal(calls,1);assert.ok(result.some(r=>r.status==='fulfilled'));
    const record=await api.generate(env,input,'lesson');
    assert.equal(calls,1);assert.equal(record.score,null);
    assert.ok(record.lesson.questions.every(q=>!('answer'in q)&&!('explanation'in q)));
    const progress={day,version:1,draft:'We should maintain trees and improve access to parks.',answers:[1,null,null,0]};
    await assert.rejects(api.save(env,progress,true),{status:400});
    const partial=await api.save(env,progress,false);
    assert.equal(partial.version,2);
    assert.deepEqual((await api.status(env)).record.answers,progress.answers);
    await assert.rejects(api.save(env,progress,false),{status:409});
    const graded=await api.save(env,{...partial,answers:[1,2,0,0],score:4},true);
    assert.equal(graded.score,3);assert.equal(graded.lesson.questions[3].answer,2);
    await assert.rejects(api.save(env,{...graded,answers:[1,2,0,2]},true),{status:409});
    await assert.rejects(api.generate(env,partial,'review'),{status:409});
    const revised=await api.generate(env,graded,'review');
    assert.equal(revised.feedback.revision,review.revision);assert.equal(revised.feedback.draft,progress.draft);
    await api.generate(env,graded,'review');assert.equal(calls,2);
    await assert.rejects(api.save(env,{...revised,draft:'modified'},false),{status:409});
    ts+=9*86400000;
    const latest=await api.status(env);
    assert.equal(latest.record,null);assert.equal(latest.history[0].score,3);
    assert.deepEqual((await api.status({...env,GEMINI_API_KEY:null},day)).record,revised);
    await assert.rejects(api.generate(env,input,'lesson'),{status:409});
});
test('invalid lessons never save and attempts are bounded independently from the shared UTC cap',async t=>{
    const env=setup(t); let calls=0;
    const api=createDailyService({now:()=>date,fetchImpl:async()=>{calls++;return output(rawLesson());}});
    for(let n=0;n<2;n++) await assert.rejects(api.generate(env,{day,words:'unknown'},'lesson'),{status:502});
    await assert.rejects(api.generate(env,{day},'lesson'),{status:429});
    assert.equal(calls,2);assert.equal((await api.status(env)).record,null);
    const regular=createAnalysisService({now:()=>date,fetchImpl:async()=>{throw Error('should not call');}});
    assert.equal((await regular.settings(env)).usage.used,2);
    await assert.rejects(regular.analyze({...env,AI_DAILY_LIMIT:'2'},{category:'grammar',text:'Hello.',requestId:'analysis-shares-limit'}),{code:'DAILY_LIMIT'});
});
test('Gemini notebook aligns phrase translations and rejects rearranged groups without losing word meanings',async t=>{
    const env=setup(t);
    const details={kind:'sentence',meaning:'我们可以去。',structure:'We can go.',components:[],grammar:[],collocations:[],notes:[],
        examples:[{english:'We can go.',chinese:'我们可以去。'},{english:'We can go there.',chinese:'我们可以去那里。'}],
        sentences:[{translation:'我们可以去。',words:['We','can','go'].map(word=>({word,lemma:word,pos:'词性',meaning:'词义',usage:'用法'})),
            phrases:[{text:'We',translation:'我们'},{text:'can go',translation:'可以去'}]}]};
    const api=createAnalysisService({fetchImpl:async()=>output(details)});
    const request={category:'grammar',text:'We can go.',requestId:'gemini-phrase-test'};
    assert.match((await api.analyze(env,request)).analysis,/意群 · can go｜可以去/);
    details.sentences[0].phrases.reverse();
    const bad=await api.analyze(env,{...request,text:'We can go!',requestId:'gemini-reorder-test'});
    assert.doesNotMatch(bad.analysis,/意群 · /); assert.match(bad.analysis,/go｜go/);
});
