import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Miniflare, convertV4MiniflareOptions, Response as RuntimeResponse } from '../../../cloud/node_modules/miniflare/dist/src/index.js';
import '../../../learn/sample.js';

test('workerd routes, D1 transactions, authentication and Google requests support the full daily session',async()=>{
    const url=path=>new URL('../../../cloud/'+path,import.meta.url);
    const modelOutput=structuredClone(globalThis.AtlasSample);
    for(const s of modelOutput.sentences) for(const c of s.chunks){
        c.tokens=c.text.split(' ').map((word,i)=>[word,c.glosses[i],c.hints[i]]);
    }
    const files=['worker.mjs','reading.mjs','analysis/daily.mjs','analysis/lesson.mjs','analysis/service.mjs'];
    let requests=0;
    const mf=new Miniflare(convertV4MiniflareOptions({
        compatibilityDate:'2026-11-01', modulesRoot:fileURLToPath(url('')),
        modules:files.map(file=>({type:'ESModule',path:fileURLToPath(url(file)),contents:readFileSync(url(file),'utf8')})),
        d1Databases:{DB:'daily-test'},
        bindings:{GEMINI_API_KEY:'google-mock',OWNER_ACCESS_HASH:createHash('sha256').update('unit-test-only').digest('hex')},
        outboundService:async request=>{
            requests++;
            assert.equal(request.url,'https://generativelanguage.googleapis.com/v1beta/interactions');
            assert.equal(request.headers.get('x-goog-api-key'),'google-mock');
            const body=await request.json();
            const result=body.response_format.schema.properties.sentences?modelOutput:{
                revision:'Trees help pedestrians.',strength:'观点明确',corrections:['表达更具体'],nextStep:'举例'
            };
            return RuntimeResponse.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify(result)}]}]});
        }
    }));
    try {
        const db=await mf.getD1Database('DB');
        for(const name of ['0001_private_learning','0002_analysis','0003_daily_lessons']){
            const migration=readFileSync(url('migrations/'+name+'.sql'),'utf8');
            for(const sql of migration.split(';').map(x=>x.trim()).filter(Boolean)) await db.prepare(sql).run();
        }
        let cookie='';
        const api=async(path,input)=>{
            const response=await mf.dispatchFetch('https://runtime.test/api/'+path,{
                method:input?'POST':'GET',headers:{Origin:'https://runtime.test',Cookie:cookie,'Content-Type':'application/json','X-Atlas-Request':'1'},
                body:input?JSON.stringify(input):undefined});
            if(path==='login') cookie=response.headers.get('set-cookie').split(';')[0];
            const data=await response.json();
            assert.equal(response.status,200,JSON.stringify(data).slice(0,220));
            return data;
        };
        await api('login',{accessCode:'unit-test-only'});
        const {day}=await api('daily');
        const course=await api('daily/lesson',{day,words:'maintain, shelter'});
        assert.equal(course.lesson.questions[0].answer,undefined);
        const draft='Trees should provide shelter along major streets.';
        const saved=await api('daily/save',{day,answers:[1,null,null,null],draft,version:1});
        const graded=await api('daily/quiz',{day,answers:[1,2,0,2],draft,version:saved.version});
        assert.equal(graded.score,4);
        await api('daily/review',{day,version:graded.version});
        const result=await api('daily?day='+day);
        assert.equal(result.record.feedback.draft,draft);
        assert.equal(result.history[0].reviewed,1);
        assert.equal((await api('analysis/config')).usage.used,2);
        assert.equal(requests,2);
    } finally {await mf.dispose();}
});
