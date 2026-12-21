# IELTS Atlas 私人学习版（第一阶段）

基础提交：`3510cc61e2a55017bcdab2b42f11bdd6ba1108d4`（main）。

本目录增加 Cloudflare Workers + D1 部署路径。沿用原有阅读网页和 AppData，笔记与练习不依赖 Mac mini、墨墨 API 或模型 API；自动解析可选接入 Gemini、DeepSeek 或 OpenAI。Cloudflare 免费额度内不产生服务器费用；模型 API 单独计量，不包含在 ChatGPT Plus 中。符合条件的 Pro 用户可在官方平台激活 API 额度权益，见下文。请保持免费计划并检查平台用量。

## 已实现的使用路径

- 收藏 `/` 或 `/index.html` 可在登录后进入原项目的学习总览。可按 P1、P2、P3 浏览阅读题库，也可直接打开书架、无尽模式和套题模式。
- `/learn/login.html` 提供单用户私人访问码登录。直接打开题库、练习记录、更多工具、设置、每日学习或学习笔记时，登录后回到所选页面。
- 在手机上，底栏可切换首页、题库、每日学习、笔记和练习记录，右上角可打开工具和设置。桌面浏览器将这些入口放在顶部。题目沿用原版答题界面。
- `/learn/index.html` 提供词汇和语法笔记、今日收集、待复习、已掌握和搜索。备份、恢复、导出和退出登录在「笔记管理」中。
- 保存原句、来源和解析。复用本地词典；也可复制提示词到 ChatGPT 后手工粘贴结果。
- 可选 Gemini / DeepSeek / OpenAI 自动解析，提供中文词义、句子成分、语法结构、搭配和两个原创 IELTS 场景例句。先预览，明确追加或替换解析框，编辑后保存。
- 原句与解析例句支持系统英语朗读、停止播放及点词查义；复用本地词典，不消耗模型解析次数。已保存笔记提供“听读与点词”入口。
- 点击顶部的同步图标可以手动同步，在页脚可查看同步状态。
- 已提交练习（含记录中的答案和注释）、独立学习笔记跨设备同步。
- 笔记本机先保存，网络重试；显式处理版本冲突和删除墓碑。
- JSON 备份与恢复；每日格式 Markdown 导出，可保存到 Obsidian，笔记保留稳定 ID/块引用。
- 可选的 iOS 快捷指令只写收集接口。

未纳入此次同步的内容：未交卷草稿、旧版词表/精读词表和旧版复习调度、浏览偏好、诊断、完整题库配置。JSON 私人备份包含笔记、同步队列及其中的练习，不取代原站点完整数据备份。恢复时笔记另存副本，练习按相同 id 更新；旧游标、版本、删除命令和会话凭证不会导入。恢复中途出错会保留已经成功恢复的数据。

不会自动读取墨墨剪贴板或账号。听力仍需要另行准备有权使用的资源，未增加音频。尚不提供完整离线应用，断网时已加载页面可以本机保存；首次访问或离线重新加载不保证可用。Safari 真机验收仍需完成。

## 私人访问与同步模型

1. 使用生成器生成 256 位随机私人访问码，将原码保存到密码管理器。Worker 只配置 SHA-256 摘要 `OWNER_ACCESS_HASH`。不要换成普通短密码：这里依赖高熵随机码，不是面向弱口令的密码哈希方案。
2. 登录后，随机 Session Cookie 使用 `__Host-`、HttpOnly、Secure、SameSite=Strict；服务端保存摘要，30 天到期。轮换访问码摘要立即使旧会话失效。
3. 未认证时，只放行登录页及必要的公共 JS/CSS。题库、解析、图片和音频都经过 Worker 会话校验。不要把 `dist/private` 直接上传到公开静态托管，也不要关闭 `run_worker_first`。
4. Cookie 写请求要求同源 Origin 与自定义请求头。登录有按来源 IP 的速率限制。Session、访问码和快捷指令凭证不进入学习备份。
5. D1 使用逐条版本比较与原子条件插入。`operationId` 用于幂等重试，`seq` 用于增量拉取，删除保留墓碑。旧设备不能直接覆盖新版本。
6. 浏览器的独立 IndexedDB 保存私人笔记与同步状态。既有练习只通过 AppData 的 canonical API 读取/写入；`readForSync`/`applyFromSync` 使用本地修订令牌，避免网络返回覆盖刚提交的注释。
7. 同源页面用 Web Locks 串行同步。冲突保留本机和云端内容，用户选择后才继续该条写入。未处理冲突不阻止其他记录同步。
8. 清空原站点本地学习数据库后，云同步检测存储身份变化并恢复缓存中的练习，不将本地重置推送为整库删除。网页中的明确删除则正常同步。

退出登录会撤销云端会话，本机学习缓存保留。公用设备退出后还需清除站点数据。删除为逻辑删除，云端变更历史仍保存旧版本；彻底清理历史需另行设计，不能只删除墓碑，否则旧设备可能重新上传旧内容。定期导出备份，Cloudflare 平台恢复能力不能代替外部备份。

## 配置与发布

需要：Cloudflare 账号的 Worker/D1 权限；保留免费计划；可选自己的域名。可以先使用平台网址。项目代码/构建产物和学习内容继续受 GPL-3.0 及第三方内容授权范围约束。

### iPhone：从 Cloudflare 连接 GitHub

本 Fork 已将用户提供的账号标识和真实 D1 数据库标识填入 `cloud/wrangler.jsonc`。它们不是凭证，配置中没有访问码或 Token。此数据库由用户在控制台创建，代码配置不表示已经完成远端绑定或建表。

在 Cloudflare 的 Compute → Workers & Pages 中创建 Worker，连接 GitHub，仅授权 `Retr0ss/ielts-practice`，选择分支 `feature/private-learning-mvp`。保持免费计划。填写：

| 字段 | 值 |
| --- | --- |
| Worker 名称 | `ielts-atlas-private` |
| Root directory | `cloud` |
| Build command | `npm ci && node ../scripts/build-bundles.mjs && npm run build` |
| Deploy command | `npm run deploy:cloudflare` |

部署命令先执行 D1 迁移，再发布 Worker。Cloudflare 的构建身份需要访问这个账号的 Workers 和 D1；若默认 Workers Builds Token 缺少 D1 权限，请在个人 API Tokens 中为构建 Token 增加当前账号的 D1 Edit 权限，然后重试。Token 不需要发到聊天或填入仓库。Wrangler 配置中的 Worker 名称必须与控制台一致。

首次部署后，在平台返回的真实 Worker 域名后加 `/learn/setup.html`，例如 `https://<平台返回的域名>/learn/setup.html`：

1. 点“生成访问码与摘要”。浏览器使用 Web Crypto 生成随机码及 SHA-256 摘要，不发送网络请求或保存到浏览器存储。
2. 把“私人访问码”保存到自己的密码管理器，不要截图或发到聊天。
3. 复制“Cloudflare 配置摘要”。打开这个 Worker → Settings → Runtime variables and secrets → Production → Add variable。不要添加到 Build 的变量区。
4. 类型选择 Secret；名称 `OWNER_ACCESS_HASH`；值粘贴摘要。选择保存并部署。
5. 回到 `/learn/login.html`，使用原始访问码登录。

设置摘要前，学习页面、题库和 API 返回 503；只开放无状态的配置辅助页面和样式。此页面不能修改服务器设置或读取学习数据。摘要配置成功后，学习内容仍需登录。每个用户在配置页生成自己的随机码不会改变服务器现有访问码。

本地开发使用忽略的 `cloud/wrangler.local.jsonc`，从模板复制并使用本地测试标识。不要用生产配置跑本地自动化测试，也不要将本地 `.dev.vars` 提交。

### 命令行部署（可选）

在可联网的云端开发环境中，从仓库根目录：

```bash
npm ci --prefix cloud
node scripts/build-bundles.mjs
npm run build --prefix cloud
cd cloud
npx wrangler login
```

当前仓库已配置用户创建的真实数据库，不需要再次创建。其他账号部署时，请从 `wrangler.example.jsonc` 复制配置，填入自己账号和数据库的真实标识。

在可信的交互式终端运行下面的生成器，保存原访问码；输出不要粘贴到聊天、issue、CI 日志或仓库：

```bash
node scripts/create-access-code.mjs
npx wrangler secret put OWNER_ACCESS_HASH
```

把生成器输出的摘要填入 Wrangler 隐藏输入，原码只保存在自己的密码管理器中。然后：

```bash
npx wrangler d1 migrations apply ielts-atlas-private --remote
npm run deploy
```

首次部署后验证：匿名直接访问题库返回 401；登录后可阅读；两台设备能同步一条笔记和一条练习；退出后无法读取 API。不要创建不受保护的 Pages 镜像或公开音频目录。

平台 Token 仅配置必要 Worker/D1 权限并放入加密 Secrets。当前未添加 GitHub Actions 自动部署 workflow；用户已在 Cloudflare 连接 Workers Builds，生产分支为 `feature/private-learning-mvp`。

## 每日学习

在真题页或笔记页点“每日学习”，也可以从原站打开 `/learn/daily.html`。沿用私人登录和 Worker 的 `GEMINI_API_KEY`、`GEMINI_MODEL`。不需要在网页再次输入密钥。没有密钥时仍可使用体验课，在本机自测、导出或将句子收进笔记。体验课不会生成每日记录。

- 目标词可留空，或从本机待复习的单词笔记选取，最多 12 个。手动点“生成今日精读”后，Worker 将日期、主题和选中的目标词发送给 Gemini。课程包含 8–12 张自测词卡、四段英文、意群翻译、句法提示、四道题和一道短写作题。生成内容可能出错，练习分数仅表示四题答对数。
- 阅读时点单词查义，点“译”逐句练习，点“收进笔记”将长句、词义和语法同步至原笔记库。交卷前可保存进度，交卷后由服务器评分并锁定答案。写作草稿可先保存，点批改后才会将本题、目标词和草稿发给 Google。正式课程、得分、原稿和反馈按北京时间归档。手动保存或切换学习环节时保存修改，跨设备遇到版本冲突时请先导出本课再刷新。
- 每天最多生成一篇精读并批改当日的一份稿件，成功后复用。每项最多尝试两次，服务商明确拒绝授权、配额或参数错误不计入这两次。所有发起的生成请求仍计入与笔记共用的站内 UTC 每日上限。限次不保证有免费额度。只读、朗读、查词、答题和保存不申请模型生成。
- Cloudflare 的现有部署命令应用 `0003_daily_lessons.sql`，新增单用户 D1 表 `daily_lessons`，不修改旧笔记和题库。课程长期保存，与七天的模型请求缓存分开。页面列出最近 200 条课程。课程可逐课导出为 JSON，笔记备份只覆盖原有笔记和练习。既有 Sites 数据不会自动导入。
- 服务器和 workerd 回归测试用 `npm test --prefix cloud`。本机通过局部测试配置启动 HTTPS 8791 后可运行 `python developer/tests/private/daily_flow.py`，浏览器测试与运行时测试均使用模拟模型，未产生 Google 费用。

## 自动解析

### 启用 Gemini 逐句精读

1. 在 [Google AI Studio](https://aistudio.google.com/apikey) 确认项目及 API 计费状态，创建该项目的密钥。会员权益、免费层、可用模型和抵扣金以所选项目实际显示为准。站内次数限制无法保证费用都能抵扣。
2. 在现有 Cloudflare Worker 的 Settings → Runtime variables and secrets → Production 中新增 **Secret** `GEMINI_API_KEY`，填写原始密钥并保存部署。无需重建 D1 或更改 `OWNER_ACCESS_HASH`。不要把密钥写进构建变量、仓库、网页、笔记或聊天。
3. 刷新 `/learn/index.html`，选择 Gemini，点“检查连接”。该操作仅读取模型信息，无法验证可用余额。确认计费后粘贴英文，点“自动解析”。建议先用一两句短文试读。
4. 预览中逐句显示原文、译文和按原顺序排列的词义。点击原文中的词或对照卡，查看本句义、原形、词性、搭配或辨析及本地词典。追加或替换到解析框，再保存笔记。下次展开笔记就能复习，无需再次生成。

Worker 只向 Google 官方 [Interactions API](https://ai.google.dev/gemini-api/docs/interactions) 发送当前材料、类型和从材料中提取的英文词序列，使用 `store:false`。这不会排除服务提供商为安全审查而进行的数据处理。响应须通过结构和逐词顺序校验。遇到截断或缺词，请拆短后再提交。原文和逐词解析会保存在解析结果缓存中，保存笔记后也会随笔记同步、导出。

### 启用 DeepSeek

在已有私人站点上启用时，无需更改登录码或重新创建数据库。部署命令会应用 `0002_analysis.sql`，增加独立的解析请求表，不修改已有笔记和练习记录。

1. 在 DeepSeek 开放平台创建 API Key，并确认有可用 API 余额。ChatGPT Plus 不提供这部分额度。
2. Cloudflare Worker → Settings → **Runtime variables and secrets** → **Production** → **Add variable**。
3. Key 填 `DEEPSEEK_API_KEY`，Value 填原始 API Key，勾选 **Secret**，点 **Add variable and deploy**。这里不计算 SHA-256，也不修改 `OWNER_ACCESS_HASH`。不要把密钥发送到聊天或提交 GitHub。
4. 刷新 `/learn/index.html`，粘贴单词或句子，点“自动解析”。核对预览后追加或替换解析框，再保存笔记。保存后沿用现有跨设备同步、JSON 备份和 Obsidian 导出。

默认使用官方 `https://api.deepseek.com/chat/completions`，模型 `deepseek-flash`，关闭思考模式，使用 JSON 输出并在服务器验证结构。参见 [官方调用示例](https://api-docs.deepseek.com/api_samples/chat_curl/)、[Chat API](https://api-docs.deepseek.com/api/create-chat-completion/) 和 [JSON 模式](https://api-docs.deepseek.com/guides/json_mode/)。模型可用性与价格以官方账号为准；当前测试没有使用真实密钥或产生付费调用。

只有已登录的私人会话能调用解析；快捷指令收集凭证不能调用付费接口。密钥只在 Worker 读取，不进入浏览器、备份或 API 响应。模型仅收到当前输入、从中提取的单词与类型，不会自动上传整本笔记、练习记录或来源字段。请只发送有权使用的内容。

未设置变量时，全站每天最多 **20 次**新解析；本 Fork 的生产配置 `cloud/wrangler.jsonc` 已按用户设置为 **100 次/日**。修改控制台的普通运行时变量后，也需同步该文件的 `vars`，避免下次 GitHub 构建覆盖。UTC 零点恢复；失败尝试也计入。最多输入 4000 字符，Gemini 按词数分配输出，最多 16000 token，90 秒超时。其他服务最多 2500 token，40 秒超时。没有自动重试模型请求：网络超时后重试会优先查询同一请求；同一内容、类型、模型与提示词版本复用最近 7 天结果，并发请求共用结果。缓存命中不额外调用模型；7 天清理在新解析请求时执行，并非定时删除保证。缓存保存校验后的解析内容（Gemini 逐句精读包含原文）、输入摘要和状态。

限额按 D1 原子预留跨设备生效；它限制请求数，不是金额上限。可在同一 **Runtime** 区域设置以下可选变量（普通文本即可）：

| 名称 | 默认值 | 用途 |
| --- | --- | --- |
| `AI_DAILY_LIMIT` | `20` | 每天新请求上限，整数 0–100；`0` 关闭解析 |
| `AI_MODEL` | `deepseek-flash` | DeepSeek 或其兼容服务的模型 ID |
| `AI_BASE_URL` | `https://api.deepseek.com` | 仅 DeepSeek 路径使用的兼容 Chat Completions HTTPS 基础地址；不要填完整 `/chat/completions` 路径 |
| `AI_JSON_MODE` | 开启 | 仅 DeepSeek 兼容服务不支持 JSON 模式时设 `off`，不影响其他服务 |
| `AI_PROVIDER` | 自动选择 | `gemini`、`deepseek` 或 `openai`，指定网页默认选项。未设置时按此顺序选用有密钥的服务 |
| `GEMINI_MODEL` | `gemini-4-neon` | 默认 Neon 需要[付费层](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-neon)。可改用支持 Interactions、结构化输出和 low 思考级别的 Gemini 模型 ID |
| `OPENAI_MODEL` | `gpt-5.4-mini` | 支持 Responses 和严格结构化输出的 OpenAI 模型 ID |

未配置密钥或模型失败时，保留原文及已有解析，手动笔记与同步继续可用。模型结果按纯文本展示，不能执行返回的 HTML。模型可能误解语法或词义，请核对后保存。自动解析目前只在网页主动触发；iOS 快捷指令仍只收集原文。

### 增加 OpenAI（GPT）接口

保留原来的 `DEEPSEEK_API_KEY` 即可，两家密钥独立。以后使用 OpenAI 时：

1. 在 OpenAI API Platform 获取项目 API Key，确认该 API 组织有余额或已激活的额度权益。
2. 在同一 Worker 的 **Runtime variables and secrets → Production** 添加 Secret：名称 `OPENAI_API_KEY`，值为原始 API Key，保存并部署。不要使用 ChatGPT Cookie、登录会话或订阅凭证。
3. 刷新笔记页，在“解析服务”选择 **OpenAI（GPT）**。可选设置文本变量 `AI_PROVIDER=openai` 作为默认；不设置也可每次在网页选择。

OpenAI 使用固定官方地址 `https://api.openai.com/v1/responses`，默认 `gpt-5.4-mini`，关闭默认模型的推理，使用严格 JSON Schema 并执行相同的后端校验。设置 `store:false`，不创建可继续的对话或使用工具；这不代表供应商完全不保留安全审计数据。`AI_BASE_URL` 和 `AI_MODEL` 只影响原来的 DeepSeek 路径，OpenAI 密钥不会被发送到该自定义地址。见 [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create)、[结构化输出](https://developers.openai.com/api/docs/guides/structured-outputs) 与 [默认模型](https://developers.openai.com/api/docs/models/gpt-5.4-mini)。

**ChatGPT Pro 与 API 仍是独立系统。** 根据 [官方 API 额度权益说明](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)，符合条件的 Pro 用户可以领取 API credits；需要满足资格、关联 API 组织并主动激活，订阅本身不证明额度已到账。以后开通 Pro 时，在官方 Billing 检查资格和实际余额，再配置此接口。权益、有效期与可用模型以官方账号显示为准，网站不能直接消耗 ChatGPT 网页消息额度。

三个服务**共用** `AI_DAILY_LIMIT` 指定的新请求上限（本 Fork 生产环境为 100 次/日），缓存按服务地址和模型区分。切换服务会撤销旧预览，迟到结果不会填入新选择；任一服务失败都不会自动切换服务或产生第二次调用。尚未配置的选项仍可看到，但自动解析按钮不可用；已有笔记与手动功能继续可用。

### 自动解析失败时检查连接

选择服务后点“检查连接”，无需填写原句。Gemini 路径只读取 `GET /v1beta/models/{model}`。对其他服务，Worker 用同一运行时密钥发起只读的 `GET /models`，确认授权与所选模型是否在列表中；DeepSeek 官方地址还会读取 `GET /user/balance` 的 `is_available`。不发送原句、不调用生成接口、不预留每日解析次数；不会返回密钥、余额金额或完整服务商错误正文。见 [模型列表](https://api-docs.deepseek.com/api/list-models/) 与 [可用余额](https://api-docs.deepseek.com/api/get-user-balance/)。OpenAI 和兼容服务的只读检查不查询余额，实际生成仍需单独验证。

检查结果可截图用于排查：授权失败 `PROVIDER_AUTH`、余额不可用 `PROVIDER_BALANCE`、模型/地址问题 `MODEL_UNAVAILABLE`、重定向被拒绝 `PROVIDER_REDIRECT`、额度/频率受限 `PROVIDER_LIMIT`、连接失败 `CHECK_NETWORK`、检查超时 `CHECK_TIMEOUT`。同时显示失败步骤和服务商 HTTP 状态（如有）。普通页面提示“已配置”只表示发现配置，不代表真实生成已经成功。

密钥在写入请求头前检查格式。含中文、内部空格/换行或 `Bearer ` 前缀时，显示 `INVALID_KEY_FORMAT`，不发起模型调用、不计每日次数。Secret 中应填写原始 API Key；首尾空白会去除。不要把密钥截图或发送到聊天。

生成接口的连接失败、响应接收中断、结果处理与缓存保存分开处理，只返回固定错误码和安全的阶段信息。若模型已返回有效解析、但缓存或次数刷新失败，仍展示解析并提示先保存，避免误导用户重复付费调用；原文与已有笔记保留。

所有服务端请求使用 Workers 支持的 `redirect: "manual"`，将 3xx 明确作为错误处理，不跟随 `Location` 转发授权信息。Workers 不支持 Fetch 标准的 `redirect: "error"`，使用该值会在构造请求时直接抛异常；Node 下的响应模拟不足以覆盖此平台差异。见 [Cloudflare Request 文档](https://developers.cloudflare.com/workers/runtime-apis/request/)。

## 例句背词

在「单词背诵」里直接点当前词、词表里的单词或例句中的词，可在原页面查看释义。每日词卡、精读原文和词汇笔记标题也支持点词。关闭弹窗回到原处。点词不会提交复习评分或调用模型。「看释义」和「回忆词义，点此揭晓」仍可在卡片内展开答案。

在「每日学习」的原文阅读和精读中，点单词或切换到短语后可以直接收藏或加入复习。首次只收藏时，笔记状态为 `saved`，不进入到期队列。加入复习后，收藏和补存新原句都保留原来的复习时间。取消收藏保留笔记和复习记录。

从「学习笔记 → 我的复习」打开「我的收藏」或「到期复习」。也可以直接访问 `/learn/cards.html#list=stars` 和 `/learn/cards.html#list=due`。用原句或译文搜索笔记，匹配到的原句优先显示。点「回到原文」可回到原文阅读里的相应单词，或当天课程中的相应句子。

每个词的 `card.contexts` 保存读到过的原句、已有的译文、本句义、搭配和出处。旧词卡里的单条例句会保留。原句随私人笔记同步，并包含在 JSON 备份和 Markdown 导出中。

- 点例句中的词，可以在底部切换单词、已收录的常用搭配和已解析的本句意群。单词和短语可以分开收藏、发音和提前复习。取消收藏只移除星标。
- 「认识」按连续记住的次数在 1、3、7、14、30、60、90 天后安排复习。「模糊」和「忘记」分别在 10 分钟、1 分钟后再练，并重置连续次数。每个词的笔记用可选的 `card` 字段保存星标、例句、到期时间、总次数及最近 20 条记录。沿用私人笔记同步与 JSON 备份。
- 私人版构建时从现有阅读文章提取例句，生成仅登录后可读的 `learn/readingExamples.json`。不会把段落摘要当作逐句翻译。词库旧占位句经过过滤，缺例句时可点 Gemini 补充双语例句。
- 普通点词、收藏和复习不会请求模型。仅点击 Gemini 翻译或补充例句按钮才会发送对应句子或词组，沿用原来的解析服务和限额。生成的双语例句保存在个人词卡上。

## 例句朗读与点词查义

在笔记页输入或粘贴原句后，下面会出现听读区。点句旁“▶ 朗读”播放该行的英文，点英文单词打开词义弹窗，显示释义、音标和词典来源；弹窗也支持单词发音。默认优先使用设备的英式英语语音，没有时使用其他可用英语语音。中英混排的行只提取英文朗读，不将中文说明当成英文念。

AI 解析预览中的英文例句可直接播放、点词。填入解析框后，可展开“精读解析 · 听读与点词”；保存后在笔记卡片展开“听读与点词”。词汇笔记先显示一条例句，展开后可查看更多原句。显示控件不进入原文、解析、备份或 Obsidian 导出内容，也不修改笔记结构。

朗读依赖浏览器 Web Speech / 系统英语语音，由用户点按触发，不添加付费 TTS 接口，不使用模型 API 额度或每日解析次数。可点顶部“停止朗读”，再次点当前朗读按钮也会停止；离开页面或切到后台时停止。单次朗读最长 2000 字符，更长材料请分行处理。部分设备的语音可能需要下载或联网加载；无声音时检查设备音量和系统英语语音。系统不支持朗读时会禁用播放，点词仍可使用。

点词复用现有 IELTS 核心词表与 ECDICT，支持该词典已有的词形还原；显示的是一般词典释义，不保证匹配当前语境。未收录或词典加载失败时明确提示，不自动请求付费模型。首次查词需要加载站内词典资源，离线未加载的资源无法保证可用。iPhone Safari 实机声音与语音下载状态需用户试播验证。

## iOS 快捷指令

可先直接在网页粘贴内容。接入快捷指令时，另生成一份随机码：只将其摘要设为 `CAPTURE_TOKEN_HASH`，原码保存在自己的快捷指令中。它与站点登录码不同，不能读取题库、笔记、删除或编辑记录。删除这个 Worker secret 可撤销收集能力。

快捷指令步骤：

1. 获取剪贴板文本；由用户主动运行。
2. 生成 UUID 和当前 ISO-8601 时间，保留到此次请求成功。重试使用同一组值。
3. 用“获取 URL 内容”向 `https://你的站点/api/capture` 发 POST。
4. 请求头：`Authorization: Bearer <设备收集码>`、`Content-Type: application/json`。
5. JSON：`id`（UUID）、`createdAt`（ISO 时间）、`text`（原文）、`category`（`vocabulary` 或 `grammar`）。
6. 收到 201 表示保存成功；失败时保留原文，重试或到网页粘贴。此接口只收集，不自动解析。

不要把凭证放进 URL；导出或分享快捷指令前删除凭证。API 获取的墨墨版权释义/例句与用户自己的笔记分开处理；不要默认批量持久化、发送模型或导出其版权内容。

## 验证与本地开发

```bash
node developer/tests/private/worker.test.mjs
node developer/tests/private/analysis.test.mjs
node developer/tests/private/analysis_runtime.test.mjs
node developer/tests/js/appDataV2.test.js
node scripts/build-bundles.mjs --check
python developer/tests/ci/run_static_suite.py
python developer/tests/e2e/full_reset_flow.py
python developer/tests/e2e/suite_practice_flow.py
```

仅本地开发：从模板创建 `cloud/wrangler.local.jsonc`，在 `cloud/.dev.vars` 设置测试摘要，使用本地 D1（`wrangler d1 migrations apply ... --local --config wrangler.local.jsonc`），然后 `wrangler dev --local --local-protocol https --config wrangler.local.jsonc`。不要复用真实登录码做自动化测试。

在本地服务启动后，运行 `python developer/tests/private/portal_flow.py` 可验证首页登录、手机和桌面导航、P1 答题页、套题入口、个人学习页和三个工具快捷入口。

`developer/tests/private/browser_flow.py` 默认使用本机 `https://127.0.0.1:8791` 和固定的、仅用于本地测试的访问码。支持 Chromium 和 WebKit；可用 `ATLAS_TEST_BROWSERS=chromium` 选择。覆盖手机尺寸、两设备、离线冲突、练习往返、本地修订冲突、删除、导出、HTML 注入、重载和匿名访问。它拒绝连接生产 URL。

## 下一阶段

- iPhone Safari 实机阅读、弹窗/后台切换、词典和音频验收；再决定同标签页练习改造。
- 旧词表、精读词汇、复习计划同步；明确各自写入和冲突模型。
- 按官方授权和实际字段设计墨墨增量同步，保持执行器与手机功能解耦。
- 配置真实 Gemini / DeepSeek / OpenAI API 后分别验收，并在 iPhone Safari 验证后台切换和错误恢复。
- Obsidian 按笔记独立文件导出，以及大规模历史的压缩/清理策略。
