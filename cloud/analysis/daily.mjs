import { configuration, generateDailyJSON } from './service.mjs';
import { studyDay, TaskError, parseTargets, exercise, review, validateLesson, validateReview } from './lesson.mjs';

function record(row) {
    if (!row) return null;
    const lesson=JSON.parse(row.lesson);
    if (row.score===null) {
        // Scoring and explanations stay on the server until all four answers are locked.
        lesson.questions=lesson.questions.map(({type,prompt,options})=>({type,prompt,options}));
    }
    return {day:row.day,lesson,answers:JSON.parse(row.answers),score:row.score,draft:row.draft,
        feedback:JSON.parse(row.feedback),version:row.version};
}
const find=(db,day)=>db.prepare('SELECT * FROM daily_lessons WHERE day=?').bind(day).first();
const conflict=()=>new TaskError(409,'另一台设备已更新课程，请保留本机草稿后刷新。');
function checkDay(day) {
    if (typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new TaskError(400,'课程日期无效');
}
export function createDailyService({now=()=>Date.now(),fetchImpl=(...args)=>fetch(...args)}={}) {
    async function status(env,date) {
        const today=studyDay(now()), day=date??today;
        checkDay(day);
        const config=configuration(env,'gemini');
        const history=await env.DB.prepare('SELECT day,title,score,feedback IS NOT NULL AS reviewed FROM daily_lessons ORDER BY day DESC LIMIT 200').all();
        return {today,day,enabled:config.enabled,issue:config.issue,model:config.model,
            history:history.results,record:record(await find(env.DB,day))};
    }

    async function save(env,input,submit) {
        const {day,answers,draft,version}=input;
        checkDay(day);
        if (!Number.isSafeInteger(version) || typeof draft!=='string' || draft.length>1400 ||
            !Array.isArray(answers) || answers.length!==4 || !answers.every(a=>[0,1,2].includes(a) || (!submit && a===null))) {
            throw new TaskError(400,'请检查答案和草稿长度，交卷前须完成四道题。');
        }
        const db=env.DB, row=await find(db,day);
        if (!row) throw new TaskError(404,'课程不存在');
        if (row.version!==version || (row.feedback && draft!==row.draft) ||
            (row.score!==null && JSON.stringify(answers)!==row.answers)) throw conflict();
        const score=submit ? JSON.parse(row.lesson).questions.filter((q,i)=>q.answer===answers[i]).length : row.score;
        const updated=await db.prepare(`UPDATE daily_lessons SET answers=?,score=?,draft=?,version=version+1
            WHERE day=? AND version=? AND NOT EXISTS (SELECT 1 FROM analysis_requests
            WHERE cache_key=? AND status='pending' AND created_ms>?)`)
            .bind(JSON.stringify(answers),score,draft,day,version,'daily:'+day+':review',now()-120000).run();
        if (!updated.meta.changes) throw conflict();
        return record(await find(db,day));
    }

    async function generate(env,input,kind) {
        const db=env.DB, timestamp=now(), day=studyDay(timestamp);
        if (input.day!==day) throw new TaskError(409,'北京时间已换日，请打开今天的课程。');
        const row=await find(db,day);
        if (kind==='lesson' ? row : row?.feedback) return record(row);
        const config=configuration(env,'gemini');
        if (!config.enabled) throw new TaskError(503,'Gemini 未配置或已关闭，请在学习笔记中检查连接。');
        let task, validate;
        if (kind==='lesson') {
            const targets=parseTargets(input.words);
            task=exercise(day,targets);
            validate=raw=>validateLesson(raw,day,targets,config.model);
        } else {
            if (!row || row.version!==input.version) throw conflict();
            const draft=row.draft.trim();
            if (draft.length<30 || !/[A-Za-z]/.test(draft)) throw new TaskError(400,'请先保存至少 30 个字符的英文段落。');
            task=review(JSON.parse(row.lesson),draft);
            validate=raw=>validateReview(raw,draft);
        }
        // Share the existing UTC site budget. The dated cache key separately
        // enforces one successful generation per action per Beijing day.
        const key='daily:'+day+':'+kind, id=crypto.randomUUID(), utc=new Date(timestamp).toISOString().slice(0,10);
        await db.batch([
            db.prepare("UPDATE analysis_requests SET status='failed',error_code='TIMEOUT',finished_ms=? WHERE status='pending' AND created_ms<?").bind(timestamp,timestamp-120000),
            db.prepare('DELETE FROM analysis_requests WHERE created_ms<?').bind(timestamp-7*86400000)
        ]);
        const inserted=await db.prepare(`INSERT INTO analysis_requests(request_id,cache_key,day,status,created_ms)
            SELECT ?,?,?,'pending',? WHERE (SELECT count(*) FROM analysis_requests WHERE day=?)<?
            AND NOT EXISTS (SELECT 1 FROM analysis_requests WHERE cache_key=? AND status IN ('pending','complete'))
            AND (SELECT count(*) FROM analysis_requests WHERE cache_key=? AND status='failed'
                AND COALESCE(error_code,'') NOT IN ('PROVIDER_AUTH','PROVIDER_LIMIT','PROVIDER_BALANCE','MODEL_UNAVAILABLE','PROVIDER_REQUEST'))<2
            AND (?='lesson' OR EXISTS(SELECT 1 FROM daily_lessons WHERE day=? AND version=?))
            ON CONFLICT DO NOTHING`).bind(id,key,utc,timestamp,utc,config.dailyLimit,key,key,kind,day,row?.version??0).run();
        if (!inserted.meta.changes) {
            const current=await find(db,day);
            if (kind==='lesson' ? current : current?.feedback) return record(current);
            if (kind==='review' && current?.version!==row.version) throw conflict();
            if (await db.prepare("SELECT 1 FROM analysis_requests WHERE cache_key=? AND status='pending'").bind(key).first()) {
                throw new TaskError(409,'正在生成，请稍候刷新查看。');
            }
            throw new TaskError(429,'已达到本项每日两次尝试或站点每日上限，请稍后再试。');
        }
        try {
            const data=validate(await generateDailyJSON(config,task,fetchImpl));
            const write=kind==='lesson' ? db.prepare(`INSERT INTO daily_lessons(day,title,lesson)
                SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM analysis_requests WHERE request_id=? AND status='pending')`)
                .bind(day,data.title,JSON.stringify(data),id)
                : db.prepare(`UPDATE daily_lessons SET feedback=?,version=version+1 WHERE day=? AND version=?
                    AND EXISTS(SELECT 1 FROM analysis_requests WHERE request_id=? AND status='pending')`)
                    .bind(JSON.stringify(data),day,row.version,id);
            const result=await db.batch([write,db.prepare(`UPDATE analysis_requests SET status='complete',finished_ms=?
                WHERE request_id=? AND status='pending'`).bind(now(),id)]);
            if (!result[0].meta.changes) throw conflict();
        } catch (e) {
            await db.prepare("UPDATE analysis_requests SET status='failed',error_code=?,finished_ms=? WHERE request_id=? AND status='pending'")
                .bind(e.code || 'INVALID_LESSON',now(),id).run();
            if (e instanceof TypeError) throw new TaskError(502,'Gemini 返回的内容不完整，可以稍后重试。');
            throw e;
        }
        return record(await find(db,day));
    }
    return {status,save,generate};
}
