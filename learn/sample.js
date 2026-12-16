// An original, offline-model practice lesson. Each phrase keeps its word senses in source order.
(() => {
    const sentence=(paragraph,zh,structure,grammar,parts)=>{
        const chunks=parts.map(([text,zh,gloss])=>{
            const glosses=gloss.split(' ');
            if (text.split(' ').length!==glosses.length) throw new Error('Missing word gloss: '+text);
            return {text,zh,glosses,hints:glosses.map(()=>'意群 · '+zh)};
        });
        return {paragraph,zh,structure,grammar,chunks,text:chunks.map(c=>c.text).join(' ')};
    };
    const words=[
        ['shelter','n.','遮蔽处，庇护','seek shelter 寻找避难处。也可作动词，意为保护。'],
        ['surface','n.','表面，地表','a paved surface 铺装路面。作动词也可指浮现。'],
        ['absorb','v.','吸收','absorb heat 吸热。也可指理解和吸收信息。'],
        ['route','n.','路线，途径','a walking route 步行路线。作动词可指安排运输路线。'],
        ['estimate','v.','估算','estimate the cost 估算成本。作名词可指估价。'],
        ['prioritise','v.','优先考虑','prioritise safety 优先考虑安全。美式拼写为 prioritize。'],
        ['access','n.','使用机会，通道','access to parks 使用公园的机会。作动词可指访问。'],
        ['maintain','v.','维护，保持','maintain a path 维护小径。也可指坚持某种说法。']
    ].map(([word,pos,meaning,usage])=>({word,pos,meaning,usage}));
    const sentences=[
        sentence(0,'炎热的下午，穿过城市最短的路可能并不是最舒适的那条。','The shortest walk 是主语，may not be 连接主语和表语。','one 代替前面提到的 walk，避免重复。',[
            ['On a hot afternoon,','在一个炎热的下午','在 一个 炎热的 下午'],
            ['the shortest walk across a city','横穿城市最短的步行路线','特指 最短的 步行路线 穿过 一座 城市'],
            ['may not be the most comfortable one.','未必是最舒适的那条','可能 不 是 特指 最 舒适的 那条路线']]),
        sentence(0,'一条较长的街道若两旁有树，就能为等公交车的人遮阳。','A longer street 是主语，can offer 是谓语。','waiting for a bus 作后置定语修饰 people。',[
            ['A longer street lined with trees','一条两旁栽着树的较长街道','一条 较长的 街道 两旁排列着 伴有 树木'],
            ['can offer shelter from the sun','可以遮挡阳光','能够 提供 遮蔽 免受 特指 阳光'],
            ['to people waiting for a bus.','为正在等公交车的人','给 人们 等待 为了 一辆 公交车']]),
        sentence(1,'树荫改变了脚下路面接收的太阳能量。','Shade changes 后接 how much 引导的宾语从句。','从句使用陈述语序，receives 的主语是 surface。',[
            ['Shade changes','树荫改变了','树荫 改变'],
            ['how much energy from the sun','来自太阳的能量有多少','程度 多少 能量 来自 特指 太阳'],
            ['the surface beneath our feet receives.','脚下的路面所接收的','特指 地表 在下方 我们的 脚 接收']]),
        sentence(1,'深色铺装材料在白天吸热，并在日落很久之后仍在释放一部分热量。','Dark paving materials 是主语，absorb 和 release 是并列谓语。','some of it 中的 it 回指 heat。',[
            ['Dark paving materials absorb heat','深色铺装材料吸收热量','深色的 铺路的 材料 吸收 热量'],
            ['during the day','在白天','在期间 特指 白天'],
            ['and release some of it','并释放其中一部分','并且 释放 一部分 属于 它'],
            ['long after sunset.','在日落很久之后','很久 在之后 日落']]),
        sentence(1,'随着太阳在天空中移动，一早有树荫的路线到中午可能已完全暴露在阳光下。','A route 是主语，may be exposed 表示可能处于暴露状态。','that 引导限定性定语从句说明路线。',[
            ['A route that is shaded early','一条一早就有树荫的路线','一条 路线 关系代词 处于 被遮蔽的 早先'],
            ['may be fully exposed by noon','到正午可能完全暴晒','可能 处于 完全地 暴露的 到 正午'],
            ['as the sun moves across the sky.','随着太阳在天空中移动','随着 特指 太阳 移动 穿过 特指 天空']]),
        sentence(2,'要估算一条街道能提供多少树荫，规划者可以在不同的时间沿街步行。','Planners can walk 是主干，句首为目的状语。','to estimate 用不定式说明步行的目的。',[
            ['To estimate how much shade','为了估算树荫的多少','表示目的 估算 程度 多少 树荫'],
            ['a street provides,','一条街道所提供的','一条 街道 提供'],
            ['planners can walk along it','规划者可以沿街步行','规划者 可以 步行 沿着 它'],
            ['at different times.','在不同时间','在 不同的 时刻']]),
        sentence(2,'他们也可以询问居民，大家在什么时候、什么地方经常停留，以及这些地点为何重要。','They can also ask residents 后接两个并列的间接问句。','where 和 why 分别引出地点和原因。',[
            ['They can also ask residents','他们也可以询问居民','他们 可以 也 询问 居民'],
            ['where they often stop and when,','经常在何处以及何时停留','哪里 他们 经常 停留 以及 何时'],
            ['and why those places matter.','以及那些地方为何重要','以及 为什么 那些 地点 重要']]),
        sentence(2,'这类信息可以帮助市政部门优先考虑学校、诊所和繁忙的交通站点附近的道路。','Such information 是主语，can help 是谓语。','help somebody do something 表示帮助某人做某事。',[
            ['Such information can help councils','这类信息可以帮助市政部门','这样的 信息 可以 帮助 地方议会'],
            ['prioritise paths near schools,','优先考虑学校附近的道路','优先考虑 道路 靠近 学校'],
            ['clinics and busy transport stops.','以及诊所和繁忙的交通站点','诊所 和 繁忙的 交通 站点']]),
        sentence(3,'然而，如果植物在第一个夏天就枯死，植树也无法让人长久享受阴凉。','Planting trees 作主语，cannot guarantee 是谓语。','if 引出条件状语从句，however 在这里表示转折。',[
            ['Planting trees, however,','然而，植树','种植 树木 然而'],
            ['cannot guarantee lasting access to shade','无法保证长久享有阴凉','无法 保证 持久的 使用机会 通向 阴凉'],
            ['if the plants die in their first summer.','如果树苗第一年夏天就枯死','如果 特指 植物 枯死 在 它们的 第一个 夏天']]),
        sentence(3,'因此，市政部门需要同时安排资金和人力来养护树木，并保证下方人行道畅通。','Councils need 是主干，funds 和 staff 是并列宾语。','both 和 and 突出两个都不可少的条件。',[
            ['Councils therefore need both funds and staff','因此市政部门既需要资金也需要人员','地方议会 因此 需要 两者 资金 和 人员'],
            ['to maintain the trees','用来养护树木','表示目的 养护 特指 树木'],
            ['and keep the pavement below them clear.','并保持树下人行道畅通','并 保持 特指 人行道 在下方 它们 畅通的']])
    ];
    const questions=[
        ['文章主旨','What is the main purpose of the passage?',['To argue for shorter walking routes','To explain how cities can provide useful shade','To compare the cost of paving materials'],1,'第二至四段讨论树荫如何变化、哪些地点需要遮阴，以及如何长期维护。'],
        ['判断题','The passage states that residents prefer walking to taking the bus.',['TRUE','FALSE','NOT GIVEN'],2,'第一段提到等车的人，没有比较两种出行偏好。'],
        ['语境词义','What does “prioritise” mean in paragraph three?',['Give preference to','Replace completely','Draw a map of'],0,'规划者通过调查决定先照顾哪些地点的步行需求。'],
        ['推断题','Why might a single morning visit be misleading?',['Paving materials stop absorbing heat at noon.','All schools close in the afternoon.','An area in shade may be sunny later.'],2,'第二段指出太阳的位置改变，同一条路到中午可能没有遮阴。']
    ].map(([type,prompt,options,answer,explanation])=>({type,prompt,options,answer,explanation}));
    globalThis.AtlasSample={id:'sample',source:'sample',title:'The value of a shady street',titleZh:'一条林荫路的价值',topic:'城市与环境',
        intro:'沿着同一条街走两遍，为什么感受会截然不同？',words,sentences,questions,
        writing:'Should cities prioritise shade along walking routes over planting trees in parks? Explain your view using two of the target words.'};
})();
