# AGENTS.md

## 项目概述

微信聊天记录查看器：读取导出的聊天记录（JSON + 语音文件），以类微信 UI 在网页中展示，支持多对话切换，可部署到 NAS / 服务器。

数据源为磁盘文件，**无数据库**。新增/更新聊天记录 = 往数据目录放文件，无需迁移。

## 技术选型（已确认）

| 层 | 选型 | 说明 |
|---|---|---|
| 后端 | Node.js + Fastify | 扫描数据目录提供 API；静态资源含语音，必须支持 HTTP Range |
| 前端 | Vue 3.5（stable，不用 RC/beta）+ Vite | pnpm 管理；不用 Vue 4（未发布）、不用 React/Next |
| 部署 | Docker Compose | 单容器同时托管 API + 构建后的前端 + 语音文件；Docker 文件放 `./docker/`，镜像 tag `hansyou/wechat-chat-viewer:latest`，compose 以 host 网络运行 |
| 包管理 | pnpm | 不使用 npm/yarn |

版本：`vue` 锁 3.5.x stable。

端口：开发期前端 Vite :9611、后端 Fastify :9610（Vite 代理 `/api`）；生产单端口 :9610（Fastify 托管 API + 前端 + 语音）。

## 数据格式

```
data/
├── records/
│   └── <聊天名>/           # 即会话 slug，取 metadata.chat（不含时间段后缀）
│       └── 聊天记录/
│           ├── 聊天记录.json        # { metadata, messages }
│           ├── 聊天记录.summary.json # 应用生成的摘要缓存（可删除，自动重建；源 json 变更自动失效）
│           ├── 聊天记录.recent.json  # 应用生成的 recent 窗口缓存（最近 1 万条，同上可删重建）
│           └── voice/*.wav          # 语音文件（懒加载）
├── zips/                   # 上传的 zip 归档，与聊天记录分开
│   ├── <聊天名>/
│   │   └── 聊天记录[N].zip     # 重名加序号 _2/_3，永不覆盖
│   └── _failed/               # 解压失败的 zip 供用户自行处理
└── extra/                  # 用户自管，应用不读：导出附带文件（聊天记录.txt、验证报告.json 等）按 <聊天名>/ 存放
```

- `metadata`：`chat`（显示名）、`chat_type`（group/private）、`message_count`、`timezone` 等
- 导出工具附带的 `聊天记录.txt` / `验证报告.json` 等文件应用不依赖，可留在会话目录
- `messages[]`：按时间升序；关键字段 `timestamp`、`time`、`sender`、`type`、`content`
- 语音消息：`voice_file`（相对 `聊天记录/` 的路径，如 `voice/xxx.wav`）、`voice_duration_ms`、`voice_status`
- 媒体消息（图片/视频）大多 `media_exported: false`，**只有语音有实际文件**；无文件的类型展示占位即可
- 消息 `type` 约 20 种：文本、语音、图片、表情、视频、撤回、引用消息、链接分享、位置、红包、转账/收款、小程序、系统消息等，渲染时需按类型分支，未知类型降级为通用卡片

会话 ID：用目录名做 slug（需 URL 编码，中文目录名常见）。目录名由上传流程按 `metadata.chat` 生成（不含时间段后缀，如 `农业农村部中国农村网西南运营中心`）；手工放置时目录名自定，但建议与 `metadata.chat` 一致。

会话状态（列表接口逐项返回，单会话异常不拖垮整体）：`ok` 正常；`error` JSON 缺失/损坏（带 `error_reason`，UI 灰色显示并给修复建议）；`empty` 无消息。单条消息字段缺失时该条降级渲染，不中断整页。

## 开发目录结构

代码默认 TypeScript（前端配合 Vue SFC）；如需改 JS，在开工前提出。结构如下：

```
wechat-chat-viewer/
├── AGENTS.md / README.md
├── package.json              # pnpm workspace 根：dev / build / start 脚本
├── pnpm-workspace.yaml
├── .gitignore                # 排除 data/、node_modules/、web/dist 等
├── .dockerignore             # 构建排除（必须在根目录，Docker 只识别上下文根的 ignore 文件）
│
├── data/                     # 运行时数据（不入 git）
│   ├── zips/                 # 上传的 zip 归档：<会话名>.zip
│   └── records/
│       └── <会话名>/         # 即会话 slug
│           └── 聊天记录/
│               ├── 聊天记录.json
│               └── voice/*.wav
│
├── server/                   # Fastify 后端（:9610）
│   ├── package.json
│   └── src/
│       ├── index.ts          # 入口：注册路由、静态托管 web/dist
│       ├── routes/
│       │   ├── conversations.ts   # 列表 / 消息 / 上传
│       │   └── voice.ts           # 语音静态路由（支持 Range）
│       ├── services/
│       │   ├── scanner.ts    # 扫描 data/records，判定会话状态（摘要 sidecar 快路径）
│       │   └── zip.ts        # 上传 zip 归档到 data/zips/ 并解压：系统 unzip、200MB 限制、Zip Slip 校验
│       └── lib/
│           ├── chatfile.ts   # 聊天记录 JSON 读取层（共用）：readMetaHead 头部读元数据、readChatJson 带缓存全量解析、摘要 sidecar 读写
│           ├── fsutil.ts     # exists 等文件工具
│           └── paths.ts      # 路径安全 + slug 工具（cleanSegment/toSlug）+ ZIP_MAX_BYTES
│
├── web/                      # Vue 3.5 + Vite 前端（:9611）
│   ├── package.json
│   ├── vite.config.ts        # 端口 9611，代理 /api → 127.0.0.1:9610
│   ├── index.html
│   └── src/
│       ├── main.ts
│       ├── App.vue           # 整体布局：左会话列表 + 右消息区
│       ├── api.ts            # fetch 封装
│       ├── styles/           # 微信风 CSS（迁移自参考 index.html）
│       ├── components/
│       │   ├── ConversationList.vue   # 会话列表（含状态角标）
│       │   ├── MessageList.vue        # 分批渲染 + 滚动追加
│       │   ├── MessageItem.vue        # 按消息 type 分支渲染
│       │   └── VoiceBubble.vue        # 语音气泡：点击播放
│       └── composables/
│           └── useVoice.ts   # 语音懒加载：点击时创建 Audio（preload=none），全局单例
│
└── docker/                   # Docker 部署文件
    ├── Dockerfile            # 多阶段构建（node:22-alpine，amd64/arm64 通用；pnpm 走 npmmirror 换源，NPM_REGISTRY build-arg 可覆盖）
    ├── docker-compose.yml    # host 网络 + 挂载 ./data
    └── buildx.sh             # 一键构建多架构镜像（amd64+arm64）并推送 Docker Hub
```

参考原型 `XiaomiMiMoProjects/index.html`（上级目录）只作样式与交互参考，不放入本仓库、不作为运行入口。

## 架构约定

- **后端**（`server/`）
  - `GET /api/conversations` — 扫描 `data/records/` 列出会话摘要（名称、类型、消息数、时间范围、状态）。优先读摘要 sidecar `聊天记录.summary.json`（几百字节，免全量 parse）；缺失/过期（源 json 的 mtime/size 变化）时全量解析一次并回写。列表实测从 1.3s（缓存抖动）降到 <10ms
  - `GET /api/conversations/:id/messages` — 默认返回 **recent 窗口**（`聊天记录.recent.json`：最近 `RECENT_WINDOW` = 10000 条，不足则整份复制；响应含 `total/baseOffset/truncated`）；`?full=1` 返回全量（前端用户确认后使用）。recent 惰性生成 + 源 mtime 失效 + 列表扫描时顺手预生成；>16MB 的 JSON 不入解析缓存（解析对象可达 3~5 倍，防 OOM）。gzip 响应（`@fastify/compress`，`customTypes` 限定只压 JSON，语音 Range/静态资源不压缩）
  - `POST /api/conversations/upload` — 上传：接收聊天记录 zip（multipart），大小上限 200MB，超限拒绝。流程：解压到临时目录并定位 `聊天记录.json` 所在根 → 会话目录名 = `metadata.chat`（头部 64KB 读取，不全量 parse；清洗为安全目录名、限 80 字符；缺失时退化用文件名，再退化 `upload_<ts>`；`聊天记录` 这类通用名视为缺失）→ zip 归档 `data/zips/<会话名>/聊天记录[N].zip`（重名加序号，永不覆盖）→ 导入 `data/records/<会话名>/聊天记录/`。同名会话已存在则 409 拒绝导入（zip 仍归档留底）；解压失败清理残缺目录、zip 归档 `data/zips/_failed/`。超限文件的处理方式：用户手动解压放好，程序只读取
  - `POST /api/conversations/:id/regenerate-summary` — 手动重建摘要缓存（summary + recent）：丢弃解析缓存重读磁盘、删除两个 sidecar 后按慢路径重建，返回新摘要。供会话列表「刷新摘要」按钮使用（缓存损坏、手工替换源文件后自愈）
  - 语音：`GET /api/conversations/:id/voice/:file` 或等价静态路由，支持 Range（音频进度条依赖）
  - 路径安全：`:id`、`:file` 必须防目录穿越（resolve 后校验前缀在数据目录内）
  - zip 解压安全：先 `unzip -Z1` 枚举条目校验（拒绝 `..`/绝对路径）再解压；限制解压总大小、不跟随符号链接。解压用系统 `unzip` 命令（extract-zip 在部分 zip 上会挂起），运行环境需预装
  - zip 内容归一化：标准布局为顶层 `聊天记录.json` + `voice/`；若 zip 多包一层同名目录，剥掉外层后再落盘；找不到 `聊天记录.json` 则报错不落残缺目录
- **前端**（`web/`）
  - 桌面：左侧微信风会话列表 + 右侧消息区；移动端（≤640px）为两级页面——首页全屏会话列表，点进对话，顶栏返回（`inChat` 状态 + 媒体查询切换）
  - 切换对话重新拉取消息
  - 文字一次性加载；分批渲染（200 条/批）：默认只渲染最新一批并定位到底部，向上滚动加载更早消息（追加时保持滚动位置）
  - 大会话 recent 窗口：消息超 1 万条时默认只加载最近 1 万条，顶部横幅显示「已显示最近 N 条 / 共 M 条 · 加载全部记录」；确认弹窗标注估算体积（约 400B/条）与移动端卡顿提醒；全量加载后保持原位置。日期定位早于已加载窗口时走同一确认流。移动端/桌面端一致
  - 会话列表每项「刷新摘要」按钮：手动重建该会话 summary + recent（缓存损坏/手工替换源文件后自愈）；执行中禁用按钮，完成后刷新列表，若为当前打开的会话则重新拉取消息。移动端/桌面端一致
  - 日期定位：顶栏统计数据右侧原生 `input[type=date]`（min/max 为首末消息日期）→ `findFirstByDate`（`time` 前 10 位字符串二分）→ `MessageList.jumpTo(index)`：渲染窗口切到 `[index-100, index+100]`、`scrollIntoView` 并高亮 1.6s。`jumpTo` 是日期/搜索定位的公共能力。**移动端/桌面端功能一致**：移动端顶栏隐藏 meta 文本、保留日期框（第三栏 `auto` 宽度）
  - 语音点击才加载：fetch → objectURL + LRU 缓存（上限约 16 条），切换会话时 revoke
  - UI 样式迁移自参考 `index.html`（位于上级目录 `XiaomiMiMoProjects/index.html`），微信风 CSS 变量、日期分隔、撤回/系统消息居中样式等直接复用

## 规划中（未实现）

- **合并聊天**：同一会话的多个 zip（如分时间段多次导出，归档为 `data/zips/<会话名>/聊天记录_2.zip` 等）合并导入为一个会话——按时间归并消息、语音文件并存（重名加序号）。届时放开「同名会话拒绝导入」的限制（`POST /api/conversations/upload` 409），允许重复上传后合并。注意 `messages[]` 按时间升序的整体约定在合并后仍须成立。
- **搜索对话内容并定位**：左侧栏顶部搜索框，按关键字搜消息内容，结果列表默认 10 条、可「加载更多」，点某条结果跳到对应会话的对应消息并高亮。采用**全局搜索（跨会话）**而非单会话搜索：用户通常不记得内容在哪个会话里，全局搜索同时回答"哪个会话说过"；单会话场景未来可用「仅当前会话」过滤开关覆盖。实现要点：后端 `GET /api/search?q=&limit=10&offset=` 遍历 `data/records` 会话（扩展 scanner 的 JSON 解析缓存，按 mtime 失效），对拍平的可检索文本（正文 + 发送者，小写 `includes` 匹配，不用正则）扫描，返回 `{id, name, index, time, sender, snippet}` 与 total；不引入数据库/搜索引擎——实测 1.4 万条 × 5MB 的会话：解析 ~6ms、拍平 ~9ms、全量扫描 <1ms（开发机；rk3588 NAS 按 3~4 倍折算），**CPU 不是瓶颈，内存才是**：拍平索引约占会话文本大小（50 会话 ≈ 200~250MB），故只缓存拍平索引、丢弃原始对象，并设 LRU 上限（8~16 会话），冷解析逐会话 `setImmediate` 让出事件循环。只索引文本类消息（跳过合并转发 XML 等大块非人读内容），避免垃圾命中。前端输入防抖 300ms、结果浮层展示，定位复用 `jumpTo(index)`。

- **大数据量会话支持（30 万~100 万条，暂不做）**：现有链路按 7MB 会话设计，巨量会话会断在四处——①浏览器全量加载（100 万条 ≈ 500MB，移动端必崩）②scanner 为拿摘要全量 parse 每个会话 ③上传 `readChatName` 全量 parse 只为读 `chat` ④搜索索引数百 MB/会话。实测（NAS 折算）：100 万条 JSON.parse 阻塞 4~6 秒、解析对象+索引 2~3GB（易 OOM），搜索扫描本身仍 <50ms。改造要点（按性价比）：A. 元数据头部读取 + 摘要 sidecar——**已实现**（`lib/chatfile.ts` 的 `readMetaHead` + `聊天记录.summary.json`，列表与上传都不再全量 parse）；A′. recent 窗口——**已实现**（`聊天记录.recent.json` 最近 1 万条 + `?full=1` 用户确认全量，解除 ②③ 并把 ① 的首屏压到 ~4MB；`RECENT_WINDOW` 可调）；B. 消息接口分页 `GET /messages?offset=&limit=`（messages 升序，offset 即下标）——仅当"全量查看成为高频操作"或 100 万级时需要，届时替换 `?full=1` 的整包返回，接口可平滑演进（`baseOffset` 语义已预留）；C. 100 万级需导入时派生 JSONL 分片（`messages/000001.jsonl` 每片 1 万条，按片随机读，原始 json 保留、派生可重建）；D. 搜索对巨型会话流式扫分片（SSD 顺序读 500MB ≈ 0.5~1s），接受 1~2s 大搜索延迟。

实现顺序建议：「按日期定位」已完成（`jumpTo(index)` 公共定位能力就绪）；下一步「搜索」（一个后端接口 + 前端浮层），最后按需做大数据量支持。

## 关键约束

1. 隐私：聊天记录属敏感数据，不读取 `.env`、SSH 密钥等，不把记录内容写入日志、提交信息或外部服务
2. 语音懒加载：页面初始化不下载 wav，仅点击时加载
3. 大 JSON（7MB+/1.4 万条）分批 DOM 渲染，避免一次性挂载全部节点
4. 不引入数据库、不引入后端 SSR 框架，保持"扫目录 + 静态服务"的模型
5. 中文目录名/文件名是常态，URL 编码与解码成对处理
6. 移动端与桌面端功能一致：新功能两端同时提供、能力不缺位（布局可适配不同，但不允许只做桌面端）；验收时两端都要过

## 开发命令

```bash
pnpm install          # 根目录 workspace 安装
pnpm dev              # 并行起 Fastify(:9610) + Vite(:9611，代理 /api)
pnpm build            # 构建前端到 web/dist
pnpm start            # 生产模式：Fastify 托管 API + web/dist + 语音
```

验证以实际输出为准：接口 curl 返回、页面渲染、语音可播。

## 文档分工

- `AGENTS.md`（本文件）：技术约定、数据格式、开发规范
- `README.md`：功能介绍、部署步骤、使用方法
- 功能增删改后，两份文档同步更新

## 目录约定

- 目录结构以上方「开发目录结构」为准；例外：`.dockerignore` 必须在项目根目录（Docker 只识别构建上下文根目录的 ignore 文件）
- 调整顶层目录（`data/`、`web/`、`server/`、`docker/` 等）前，先更新本文件
