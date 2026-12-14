# 微信聊天记录查看器

以类微信界面在浏览器中浏览导出的微信聊天记录：支持多对话切换、文字全量展示、语音点击后懒加载播放，可部署到自己的 NAS 或服务器。

## 功能

- **多对话列表**：自动扫描数据目录，左侧会话列表一键切换（群聊 / 单聊均支持）
- **类微信 UI**：气泡、头像、昵称、日期分隔、撤回/系统消息居中等样式
- **文字全量加载**：一次拉取完整记录，分批渲染保证大记录（1 万+ 条）依然流畅
- **按日期定位**：顶栏日期框选择日期，一键跳到该日期第一条消息（高亮提示）
- **语音按需加载**：进入页面不下载任何语音文件，点击气泡才请求播放
- **多种消息类型**：文本、语音、图片、视频、表情、引用、链接分享、红包、转账、小程序、系统消息等
- **免数据库**：数据即文件，往目录里放新聊天记录即可，无需导入迁移
- **上传 ZIP 导入**：网页端直接上传聊天记录 ZIP，自动解压成标准目录结构，压缩包归档到 `data/zips/` 备查

## 数据准备

把导出的聊天记录按以下结构放置（默认读取 `data/records/`，可通过环境变量修改）：

```
data/records/
└── 会话名/                  # 用 metadata.chat 命名（不含时间段后缀）
    └── 聊天记录/
        ├── 聊天记录.json    # 必需：{ metadata, messages }
        └── voice/           # 可选：语音 wav 文件
            └── *.wav
```

> `聊天记录.json` 由导出工具生成，含 `metadata`（会话信息）与 `messages`（消息数组）。没有语音文件时，语音消息会显示为不可播放状态，不影响其他内容。`验证报告.json`、`聊天记录.txt` 等导出附带文件程序不依赖，建议归到 `data/extra/<会话名>/`（应用不读取）。`聊天记录/` 内的 `聊天记录.summary.json`、`聊天记录.recent.json` 是应用自动生成的缓存（加快列表与消息加载），删除后会自动重建。

上传 ZIP 导入时，压缩包归档到 `data/zips/<会话名>/聊天记录.zip`（与 `data/records/` 平级），和聊天记录文件夹分开存放。

## 快速开始（本地开发）

要求：Node.js ≥ 20、pnpm、系统 `unzip` 命令（解压功能依赖，如 `apt install unzip` / `apk add unzip`）。

```bash
pnpm install
pnpm dev
```

- 前端：http://localhost:9611 （已代理 `/api` 到后端）
- 后端：http://localhost:9610

## 部署

### 方式一：Docker Compose（推荐，适合 NAS）

Docker 相关文件（`Dockerfile`、`docker-compose.yml` 等）位于 `./docker/` 目录。

```bash
# 单架构构建（本机）
docker build -t hansyou/wechat-chat-viewer:latest -f docker/Dockerfile .
```

构建时 pnpm 默认走 npmmirror 换源加速（`corepack` 下载与装包均生效）；如需官方源：`docker build --build-arg NPM_REGISTRY=https://registry.npmjs.org ...`。

需要多架构（x64 + arm64）镜像并推送到 Docker Hub 时，用一键脚本（需先 `docker login`，脚本内自动处理 buildx builder 与 arm64 模拟注册）：

```bash
sudo docker/buildx.sh
```

```bash
# 启动，将 compose 文件复制到你的数据目录（挂载 ./data 用）
docker compose up -d
```

`docker-compose.yml` 引用镜像 `hansyou/wechat-chat-viewer:latest`（与构建 tag 一致），并以 host 网络运行。

默认把宿主机 `./data` 挂载到容器内数据目录，聊天记录直接放进宿主机 `./data/records/` 即可，重建容器不丢数据，上传的压缩包放在 `./data/zips/`。

访问：`http://<NAS-IP>:9610`（host 网络下默认 9610，改端口需在 compose 中给容器加 `PORT` 环境变量）。

### 方式二：裸机部署

```bash
pnpm install
pnpm build     # 构建前端到 web/dist
pnpm start     # Fastify 托管 API + 前端 + 语音，默认 :9610
```

可用环境变量：

| 变量 | 说明 | 默认值 |
|---|---|---|
| `PORT` | 监听端口 | `9610` |
| `DATA_DIR` | 数据根目录 | `./data/records` |

## 使用说明

1. 打开页面，左侧显示所有已扫描到的会话（名称、消息数、时间范围）
2. 点击会话，右侧加载聊天记录，自动定位到最新消息；超过 1 万条的大会话默认只加载最近 1 万条
3. 上滑加载更早消息（分批渲染）；大会话加载到窗口顶部时，点「加载全部记录」并确认后加载全量（弹窗标注估算体积，移动端可能卡顿）
4. 点顶栏日期框选日期，跳到该日期第一条消息（黄色高亮）；范围限定在首条~末条消息之间，早于已加载窗口时会提示先加载全部记录
5. 点击语音气泡播放；再点暂停。语音仅在首次点击时下载
6. 会话列表每项右侧「刷新摘要」按钮：手动重建该会话的摘要缓存（summary + recent），缓存异常或手工替换文件后可一键自愈
7. 新增记录：把新的 `会话目录/聊天记录/` 放入数据目录，刷新页面即可看到

### 上传 ZIP 导入

页面上传按钮选择 `聊天记录.zip`（限 200MB），后端解压后按 **`metadata.chat` 字段命名会话目录**（不含时间段后缀），生成 `data/records/<会话名>/聊天记录/`（`聊天记录.json` + `voice/`），压缩包归档到 `data/zips/<会话名>/聊天记录.zip` 备查，完成后刷新列表即可看到新会话。

- 导出的 zip 都叫 `聊天记录.zip`，所以**不以文件名命名**；同名归档自动加序号：`聊天记录_2.zip`、`聊天记录_3.zip`……永不覆盖
- 同名会话已存在时**拒绝导入**（避免覆盖已有记录），zip 仍会归档留底；同一会话多个 zip 的合并功能规划中
- 解压失败（损坏、缺 `聊天记录.json`、空间不足）会返回具体原因，不留下残缺会话目录，zip 归档到 `data/zips/_failed/` 供自行处理

超过 200MB 的 ZIP 不由程序解压：请在服务器上手动解压并按上述结构放好，程序只读取展示。

ZIP 内容要求：顶层包含 `聊天记录.json`（外层多包一层目录也可，会自动剥离）。

### 会话状态说明

| 状态 | 含义 | 处理 |
|---|---|---|
| `ok` | 正常 | 直接浏览 |
| `error` | JSON 缺失或损坏 | 列表中灰色显示，点击后展示原因与修复建议 |
| `empty` | 无消息 | 正常打开为空记录 |

## 技术栈

- 前端：Vue 3.5 + Vite（pnpm）
- 后端：Node.js + Fastify（扫目录 API + 静态托管，语音支持 HTTP Range）
- 部署：Docker Compose，单容器一体化

详细开发约定见 [AGENTS.md](./AGENTS.md)。
