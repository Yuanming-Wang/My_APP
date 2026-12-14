# 旧时光 Web 技术现状与路线

> 本文回答：**现在的代码是什么样、有哪些问题、参考了谁、技术上准备怎么改。**  
> 本文以当前代码实现为准；[PRODUCT.md](PRODUCT.md) 是原始目标，不代表已经实现，差异见第 3.1 节。  
> 产品目标见 [WEB_STRATEGY.md](WEB_STRATEGY.md)，视觉规范见 [DESIGN.md](DESIGN.md)；每批加固改了什么、怎么验证、还剩什么，见 [OPTIMIZATION_LOG.md](OPTIMIZATION_LOG.md)。

---

## 1. 当前结构

```
D:\Old_time
├── oldtime-web/                 Web 主应用（唯一开发的端）
│   ├── src/                     React 前端
│   │   ├── components/pages/    7 个页面文件（Home、Create、Stories、Generating、Reader、Share、Collaborate）
│   │   ├── components/home/     首页区块（HeroCollage 实体册子样机、StepsSection、SampleSpread、SiteFooter）
│   │   ├── components/books/    纪念册编辑、回收站
│   │   ├── components/layout/   PageContainer、StepRail、TopBar
│   │   ├── components/story/    StoryCard（录音 + 文字）
│   │   ├── components/ui/       Button、Card、Modal、Toast、BookMedia、BrandMark、Reveal、ErrorBoundary 等
│   │   ├── hooks/useStore.ts    Zustand 单一 store
│   │   ├── hooks/useAudioRecorder.ts  MediaRecorder 录音
│   │   ├── lib/                 api、config、constants、generator、mappers、media、image、pool、draftStorage、qrcode、utils、demo
│   │   ├── lib/__tests__/       vitest 单元测试（generator、mappers、pool、utils）
│   │   ├── styles/tokens.css
│   │   └── types/
│   ├── server/                  Express API（本地开发 / 自建部署）
│   │   ├── index.js             启动 HTTP/HTTPS
│   │   ├── app.js               Express app、CORS、安全头、限流、静态、错误处理
│   │   ├── db.js                SQLite 连接 + 迁移入口
│   │   ├── db/migrations.js     版本化迁移（user_version）
│   │   ├── routes/              books、drafts、upload（薄路由）
│   │   ├── services/            books、drafts、assets、backup
│   │   ├── middleware/          owner、validate（Zod）、security、rate-limit
│   │   ├── lib/                 paths、HttpError、logger
│   │   ├── openapi.js           OpenAPI 3.1 契约
│   │   ├── scripts/             旧书归属、资产清理、维护、备份、恢复
│   │   └── tests/api.test.js    Node test API 测试
│   ├── sites-function/          同一套 API 的 Qoder Sites Edge Function（index.ts + routes.mjs）
│   ├── sites-backend/           托管库 schema.sql + 函数测试（tests/function.test.mjs）
│   ├── scripts/                 check-budgets（性能预算门禁）、generate-icons、acceptance
│   ├── public/                  PWA 壳（manifest、sw.js、图标、hero 预载脚本）
│   └── package.json             前端 + 服务端依赖已合并
├── docs/                        产品目标、原始方案、技术现状、视觉规范、优化日志
├── AGENTS.md                    Web-only 工程约定
└── README.md                    仓库首页
```

- 前端：React 19 + Vite 8 + TypeScript 6 + Tailwind 3 + Zustand 5 + TanStack Query 5 + React Router 7 + lucide-react + qrcode-generator；动效只用 Tailwind keyframes 和 CSS transition（Framer Motion 已移除，原因见优化日志批 2.4）
- 后端两套实现、同一套 API 语义：本地 Express 5 + better-sqlite3 + Sharp + Multer + Zod；云端 Qoder Sites Edge Function（`sites-function/routes.mjs`）+ 托管 Postgres（`sites-backend/schema.sql`）+ Storage
- 数据：本地 SQLite（`server/data/oldtime.db`）+ 本地文件（`server/uploads`）+ `assets` 资产表；云端对象在 Storage，库里存对象路径
- 数据归属：匿名 `oldtime_owner` cookie，或 `X-Owner-Id` 请求头（前端把 owner 存在 localStorage `oldtime-owner-id`，每个请求显式带头）
- 迁移：`server/db/migrations.js` + `PRAGMA user_version`（当前 v5，新增 `accounts`、`sessions`）
- 测试：vitest 单元 23 项（`src/lib/__tests__`）、Express 26 项（`server/tests/api.test.js`）、云端函数 17 项（`sites-backend/tests/function.test.mjs`）；`npm run test:all` 三套一起跑
- CI：`.github/workflows/ci.yml`，push/PR 时跑 `npm ci`、`lint`、`test:all`、`build`、`build:sites`、`npm audit --omit=dev --audit-level=high`
- PWA：`public/manifest.json` + `public/sw.js`（`oldtime-v7`），导航网络优先回退外壳、带哈希产物缓存优先，`/api`、`/functions`、`/uploads` 一律不缓存；断网只兜底文字与草稿，照片和录音仍需联网

## 2. 当前运行链路

```
浏览器
├── 路由：React Router HashRouter（#/home、#/reader/:bookId、#/reader/:bookId/share、#/share/:slug、#/help/:draftId）
├── 服务端状态：TanStack Query（书架、个人阅读、公开阅读、回收站、协作草稿）
├── 客户端状态：Zustand（draftMedia、ownerName、books、activeBookId、toast）
├── 兜底缓存：localStorage["oldtime-books"]（书架与整本书文字）、IndexedDB oldtime/draft/current（草稿源文件与文本）、localStorage["oldtime-help-edits:<draftId>"]（协作页没存完的文字）
├── 本地 Express：/api/upload | /api/upload/batch | /api/upload/video | /api/upload/audio -> multipart -> Sharp 压缩 + 缩略图 + assets 登记
├── 云端 Sites：POST /api/uploads/intent（按该 owner 已用字节查配额、签发直传地址）-> 浏览器直传 Storage -> POST /api/uploads/:id/complete（回读对象、核对体积与文件头）-> GET /api/media/:id 302 到签名地址
├── /api/books         -> owner 隔离；books + pages -> SQLite / Postgres
├── /api/drafts        -> 协作草稿
├── /api/books/slug/:slug -> 随机 share_token 分享阅读（兼容旧 share_slug）
└── /api/s/:slug     -> 分享卡片页（HTML：书名、封面、篇数的 OG 标签；真人打开跳到 #/share/:slug）
```

已验证可用：

- 选图 -> 上传 -> 生成 -> 阅读 -> 分享链接跨浏览器打开
- 录音 -> 上传 -> 阅读页原声播放（真实 WAV 已验证 `readyState=4`）
- 协作草稿创建 -> 孩子打开 `#/help/:draftId` -> 填故事 -> 完成生成书籍
- `npm run lint`、`npm run test:all`（单元 34 + Express 27 + 云端函数 18）、`npm run build`、`npm run build:sites`（含性能预算门禁）通过
- `npm run server` 可启动，上传/建书/按 slug 查询/列表/删除已实测
- owner 隔离、随机分享 token、assets 级联清理、上传校验、配额、限流、安全头、请求编号、备份恢复已由 API 测试覆盖；云端链路的桌面与移动实测记录见优化日志

开发环境中 Vite 将 `/api` 和 `/uploads` 都代理到 Express，用于让上传后的相对路径可以直接在浏览器里读取。构建期用 `VITE_BACKEND` 固定后端形态：`npm run build` 走 `/api`，`npm run build:sites` 走 `/functions/v1/app/api`。

## 3. 功能现状

| 能力 | 状态 |
|---|---|
| 选照片/视频、上传、缩略图 | 可调整顺序，首项生成封面；无效文件单独提示。主图在浏览器端压缩，云端形态的缩略图也在浏览器生成后直传（本地由 Sharp 生成）；3 路并发上传 + 失败自动补传一次，重试只补传失败的那份 |
| 文字讲故事 | 每页可选填，正文保留完整文字和换行 |
| 语音讲述 / 原声回放 | 每页最多录 30 秒；按住按钮说话、松手结束，轻点则变成「点一下开始、再点一下结束」，键盘也能用；录音中显示电平条、3 秒无声给出提示；上传后可在阅读页播放 |
| 规则生成标题和章节 | 由 `src/lib/generator.ts` 处理（非 AI） |
| 阅读（封面/内页/证书） | 目录、照片、视频、原声、大字模式（偏好持久化）、触控与方向键翻页；媒体加载失败有提示和「重新加载」，恢复联网自动重试 |
| 分享（按 token 从服务端加载） | 链接是真实路径的卡片页（`/api/s/:slug`，带书名、封面、篇数，微信等爬虫读得到），二维码、支持设备上的系统分享、微信内置浏览器里的右上角引导；公开阅读和书架编辑使用独立路由与缓存，兼容旧 `share_slug` |
| 书架与成书后编辑 | 搜索书名或姓名；书主可修改书名、从内页选封面、改章节标题和文字；编辑未保存时关闭会先确认 |
| 协作编辑 | 可直接复制邀请链接，家人能先保存再成册；停笔自动保存、离开页面冲刷、条件写入（家人先改过返回 409，由本人拍板）；7 天有效，支持回访查看完成状态。邀请只携带照片与文字，实时状态和通知仍待实现 |
| 账号/数据归属 | 匿名 owner cookie / `X-Owner-Id`；书籍按 owner 隔离；旧数据 `owner_id NULL` 兼容。注册账号后 owner 是 `u:<账号 id>`，会话用 `oldtime_session` cookie 或 `X-Session-Token`；云端未建账号表时按匿名处理 |
| 媒体资产 | 上传登记 `assets`；绑定与清理都带 owner 条件，仍被 `draft_photos` / `pages` 引用的地址不删；删除书籍为软删除，维护脚本到期清理资产行和文件 |
| 软删除和恢复 | 书主可从回收站恢复；原分享链接同步恢复，`npm run maintenance` 到期彻底清理 |
| 草稿过期/状态机 | 7 天过期；`pending` / `completed` / `expired`；完成或过期后不能编辑 |
| 旧书归属迁移 | 只有 CLI：`npm run db:claim-legacy -- <owner-uuid>`；公开认领接口已下线（两侧 404） |
| 孤儿资产清理 | `npm run assets:cleanup -- --days=7`；`npm run maintenance` 一并处理；两者都跳过仍在用的地址 |
| 上传安全与配额 | 扩展名白名单 + 文件头魔数校验；每 owner 2 GB、全站 20 GB（`OWNER_STORAGE_MAX_BYTES` / `STORAGE_MAX_BYTES`），超限 413；云端单个对象上限 10 MiB |
| 限流与安全头 | 按 IP 限流（`/api` 300 次/分、上传 60 次/分、`/api/auth` 30 次/15 分）；`trust proxy` 默认关闭，`TRUST_PROXY=1` 才信任反代；生产启用 CSP，HSTS 仅在 https 下发 |
| 可观测性 | `server/lib/logger.js` 每条一行 JSON（`LOG_LEVEL`）；每个响应带 `X-Request-Id`，出错正文带同一个 `requestId`；日志路径里的分享 token、草稿与照片 ID 打码，不记查询串和 owner 标识 |
| 数据库备份与恢复 | `npm run db:backup -- --keep=14`（在线导出 + `integrity_check` 与行数校验 + 按份数清理）；`npm run db:restore -- <文件> --yes`（先另存现库再覆盖）。定时调度尚未落地 |
| 请求校验 | Zod（`server/middleware/validate.js`），统一 400 + `details`；书与草稿都最多 12 页/张 |
| OpenAPI 契约 | `GET /api/openapi.json`，定义在 `server/openapi.js` |
| 数据库迁移 | 版本化迁移，`user_version = 5` |
| 云端后端 | Qoder Sites Edge Function 实现同一套接口；数据库 SDK 只有 `select(含 count)/eq/is/gte/order/limit/range/single/insert/update/delete`，没有 `.in/.not/.like/.or/.maybeSingle`，改动语义时两侧一起改 |
| 测试 | 单元 34 项（vitest）、Express 27 项、云端函数 18 项；`npm run test:all` 一起跑 |
| CI | GitHub Actions：`npm ci` + lint + `test:all` + `build` + `build:sites` + `npm audit --omit=dev --audit-level=high` |
| 性能预算 | `scripts/check-budgets.mjs` 挂在 `build:sites` 链尾：入口 50 / vendor 65 / runtime 5 / 首屏 115 / 单个惰性块 15 / 合计 168 KB（gzip），超限构建失败 |
| 草稿续作 | 草稿源文件与文本持久化在 IndexedDB，重开页面自动恢复并提示；`pagehide` / 切后台时补写，清空草稿时删除记录 |
| 真 PWA（安装/离线/分享目标/推送） | 安装与外壳缓存已可用；最近读过的两本书的照片和录音缓存在本机，断网可翻；装订到一半断网会等联网后自动续传；视频、推送仍缺失 |
| PDF / 打印导出 | 阅读页可调起浏览器打印，包含封面、各篇和证书；录音与视频在电子书中播放 |
| 主题 / BGM / 会员 | 缺失 |

### 3.1 与原始产品方案的差异

原始方案 [PRODUCT.md](PRODUCT.md) 是目标，不是现状。当前实现与它的关系如下：

| 原始方案 | 当前实现 | 处理 |
|---|---|---|
| 按住说话、原声回放 | 已实现录音/回放（点击开始/结束，30 秒上限） | 按住手势和转写未做 |
| AI 提取章节标题 / 润色 | `src/lib/generator.ts` 关键词规则 | 按“不接 AI”原则，保持规则生成 |
| 3D 翻页、BGM、15 秒视频 | 目录与轻量翻页动效，支持用户上传视频；BGM 待实现 | 保持便于连续阅读的纸张排版 |
| 3 套馆藏主题 | 只有 `years_gold` | 待做 |
| 每本最多 12 张照片 | `MAX_PHOTOS = 12` | 已一致 |
| 视频支持 | 支持照片/视频上传与播放，`MAX_VIDEOS = 10` | 超出原方案范围，保留 |
| 亲子协作 | 邀请链接、分次保存与成册、完成状态 | 实时协作和通知待实现 |
| 分享 | 服务端随机 token 加载，兼容旧 slug | 已实现 |
| 登录/账号 | 匿名 owner cookie；演示验证码接口已移除 | 按“无登录”处理 |
| 留言/点赞 | 未实现 | 目标能力，不宣称已完成 |
| 会员/支付/水印 | 未实现 | 后置 |
| PWA | manifest + SW（外壳、带哈希产物、最近两本书的照片和录音）；书籍文本靠 localStorage / IndexedDB 兜底 | 离线视频、推送待做 |

结论：**产品方案和当前实现确实有差距，但不是文档错误，而是“目标 vs 现状”。** 文档已按这个边界标注：目标和现状分开，避免把未实现的能力写成已完成。

## 4. 工程问题

### P0：不先解决会阻碍后续功能

| 问题 | 现状 | 建议 |
|---|---|---|
| 生产 TLS 私钥在 git 历史里 | `oldtime-web/server/key.pem`（证书 CN=47.99.121.214）存在于首个提交 `7aeb514` 的历史中；现在已被 `.gitignore` 忽略、当前未被跟踪，但历史里仍可取到 | 在服务器上轮换证书与私钥，并重写 git 历史。破坏性操作，等用户明确授权后再执行 |
| 备份和清理没有定时调度 | 脚本齐了（`db:backup` 在线导出 + 校验 + 保留份数、`maintenance`、`assets:cleanup`），但都只能手动跑，线上数据没有自动备份 | 接 Windows 计划任务 / cron：每天 `npm run db:backup -- --keep=14`，定期 `npm run maintenance` |
| 已发布站点不在当前账号下 | 线上 Qoder 站点仍在运行，但当前账号 `list_sites` 看不到它，本地加固批次（优化日志第 3 轮）无法发布 | 确认站点归属：换回原账号，或授权在当前账号新建站点承接 |
| 匿名接口缺限流 | 云端 Edge Function 没有任何限流，匿名 owner 可以无限调用；本地 Express 的限流是单进程内存实现（`server/middleware/rate-limit.js`），多实例部署会失效 | 云端依赖平台边缘能力；Express 侧在多实例前换成共享存储计数 |

### P1：影响可维护性和体验

| 问题 | 说明 |
|---|---|
| API 契约不统一 | 响应仍是 snake_case 直接透出；请求边界有 Zod、契约有 OpenAPI，前端靠 `src/lib/mappers.ts` 映射 |
| 无类型边界 | 请求边界已用 Zod；`src/lib/api.ts`、`src/lib/mappers.ts` 仍有 `any` |
| 浏览器 E2E 尚未接入 CI | 有本地验收脚本 `scripts/acceptance.mjs`（无头 Chrome 跑桌面与移动关键流程），但没挂到 `package.json` 和 CI；CI 只跑 lint、`test:all`、两套 build、audit |
| PWA 不完整 | SW 缓存外壳、带哈希产物和最近两本书的照片录音，`/api` 其余接口不缓存；离线视频、推送缺失；线上站点的媒体会 302 到跨域签名地址，这条离线路径没有在真实站点上验证过 |
| 两侧体积上限不一致 | 本地 Express 视频 200 MB、录音 20 MB，云端单个对象 10 MiB；前端按构建形态切换拦截值，用户体验不一致 |
| 云端档案编号用 UTC 年 | Sites 侧 `archive_no` 按 `getUTCFullYear()` 取号，元旦 00:00–08:00（北京时间）会差一年；本地 Express 用服务器本地年 |
| 写入冲突只覆盖草稿文字 | 条件写入（带 `base`，冲突返回 409）只作用于协作草稿的照片文字；成书后的书籍编辑仍是最后写入者获胜，本机暂存也只在同一浏览器有效 |
| 孤儿上传没有清理入口 | 邀请链接的照片全部上传成功但 `POST /drafts` 失败时，照片留在存储里等下一次重试，界面上没有清理入口 |
| 字体依赖外部 CDN | 已改为自托管：`@fontsource-variable/noto-serif-sc` 和 `@fontsource-variable/noto-sans-sc`，在 `src/index.css` 按包名引入 |
| 适老化不足 | 已改善：暖米白高对比配色 + 衬线标题，关键触控区 ≥56px，普通控件 ≥44px，正文 16-19px；仍需逐页验收 |

## 5. 高星项目研究

这次改版参考了 Immich 的封面书架、公开链接和私有管理入口，以及 Remento 将每段原声和对应故事放在一起的阅读方式。Artifact Uprising 的封面与校样流程为书封和打印提供了参考。[Immich GitHub](https://github.com/immich-app/immich) · [Immich 分享文档](https://docs.immich.app/features/sharing/) · [Remento](https://www.remento.co/how-it-works) · [Artifact Uprising](https://www.artifactuprising.com/diy/whats-new-editor)

检索日期：2026-11-18，star 数为约数。方法：读 `package.json` 和根目录结构，不只看描述。

| 项目 | Stars | 技术栈 / 结构 | 可借鉴 |
|---|---:|---|---|
| [TREK](https://github.com/liketrek/TREK) | 1.6 万 | React + Vite + React Router + Zustand + Tailwind + vite-plugin-pwa；Express/NestJS + SQLite/Postgres + MikroORM + Zod + WebSocket；`client/` `server/` `shared/` | 和本项目最接近：不换 Next.js 也能做现代 Web |
| [Cal.com](https://github.com/calcom/cal.com) | 5.0 万 | Next.js + TanStack Query + tRPC + Prisma + Tailwind + Radix；Turborepo `apps/*` + `packages/features/*` | 按业务功能拆模块；类型安全 API |
| [Immich](https://github.com/immich-app/immich) | 12.0 万 | SvelteKit + TanStack Query + Socket.IO；NestJS/Express + Postgres + Kysely + BullMQ + Sharp + Zod | 资产模型、缩略图、分享、队列 |
| [Actual Budget](https://github.com/actualbudget/actual) | 3.0 万 | React + Redux + TanStack Query + Vite + PWA；`packages/api` `crdt` `sync-server` `desktop-client` | 本地优先、离线、同步层 |
| [Excalidraw](https://github.com/excalidraw/excalidraw) | 13.6 万 | React + Vite + PWA + Firebase + Socket.IO；`packages/` 核心库 + `excalidraw-app/` 应用壳 | 核心与壳分离；离线与协作 |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | 12.8 万 | React + Radix + Tailwind，代码即组件 | 可定制、可访问的 UI |
| [TanStack Query](https://github.com/TanStack/query) | 5.1 万 | 服务端状态与缓存 | 替代“Zustand 存服务器数据” |

### 5.1 2025-2026 新项目补充

| 项目 | 时间 / Stars | 技术栈与结构 | 可借鉴 |
|---|---|---|---|
| [Yuvomi](https://github.com/ulsklyc/yuvomi) | 2026-03 / 2.4 千 | Express 5 + Vite 8 + TypeScript 7 + better-sqlite3 + express-session + PWA；单 SQLite 文件；`server/` 按 api/routes/authorize/db 分层；OpenAPI；大量测试脚本 | 同样用 Express + SQLite，也能做到产品级；重点在模块、迁移、测试、安全 |
| [TREK](https://github.com/liketrek/TREK) | 2026-03 / 1.6 万 | React + Vite + React Router + Zustand + vite-plugin-pwa；Express/NestJS + SQLite/Postgres + MikroORM + Zod + WebSocket；`client/` `server/` `shared/` | PWA、离线、实时协作、shared 类型 |
| [TrailSnap](https://github.com/LC044/TrailSnap) | 2025-05 / 914 | FastAPI + SQLAlchemy + Alembic + SQLite/Postgres；照片/旅行记忆相册；桌面/CLI 多端 | 媒体资产、数据库迁移、同品类产品结构 |
| [Journiv](https://github.com/journiv/journiv-app) | 2025-10 / 1.3 千 | FastAPI + SQLAlchemy + Alembic + aiosqlite；私人日记/自托管 | 单文件 SQLite + 迁移纪律 + 数据归属 |
| [Memex](https://github.com/memex-lab/memex) | 2026-03 / 843 | Flutter；本地优先；文字/照片/语音日记；数据留在本机 | 语音优先、本地优先的产品形态（AI 部分不借鉴） |

这些项目说明：**2025-2026 年仍然有高星项目使用 Express + Vite + SQLite**，当前技术选型没有过时。差距不在框架，而在工程化和产品能力。

共同规律：

1. 业务核心与应用壳分离。
2. 按功能分目录，不按文件类型分。
3. 服务端状态与客户端状态分离。
4. 媒体资产化（文件在磁盘，数据库存 asset）。
5. 本地优先 / 离线可用。
6. 类型安全的边界（tRPC/Zod/OpenAPI/shared）。
7. PWA 是产品能力，不只是 manifest。
8. 协作有明确的共享文档模型，不是只加 WebSocket。

不要照搬：Turborepo、Next.js、Redis、微服务。TREK 证明当前技术栈足够。Postgres 只出现在云端托管库里（Qoder Sites 的平台约束），自建部署仍是 SQLite。

### 5.2 对当前架构的判断

**技术选型够好，工程化已经补到可上线，但运维和离线还差一截。**

够用的部分：

- React + Vite + Express 5 + SQLite + 本地文件 + Sharp，适合当前单人/小规模、低并发、单机部署。
- 2026 年的 Yuvomi、TREK 仍在用同类栈，说明不需要为了“新”去换 Next.js 或 Postgres。
- 语音、图片、音频都走服务端文件，方向正确。

已经补上的：

1. **模块边界**：后端 `routes/` 只做参数和响应，`services/` 放业务，`middleware/` 放 owner/validate/security/rate-limit，脚本在 `scripts/`。
2. **数据库迁移**：版本化迁移到 v5，测试断言 `user_version`。
3. **测试与 CI**：单元、Express、云端函数三套测试；GitHub Actions 跑 lint、`test:all`、两套 build、audit。
4. **数据归属与分享安全**：owner 隔离 + 随机 `share_token`，公开认领接口已下线。
5. **媒体资产模型**：`assets` 表 + 软删除 + 引用感知清理 + 每 owner / 全站配额。
6. **服务端状态与路由**：TanStack Query + React Router。
7. **契约**：Zod 请求校验 + OpenAPI。
8. **安全加固**：上传扩展名白名单 + 文件头魔数校验、按 IP 限流、安全响应头、成书原子化（Express 事务、云端条件更新 + 回滚）。
9. **可观测性**：结构化 JSON 日志 + 全链路请求编号。
10. **备份与恢复**：SQLite 在线备份、自校验、按份数保留，带安全副本的恢复脚本。
11. **离线兜底**：书架与整本书文字存 localStorage，草稿源文件和文本存 IndexedDB。
12. **双后端**：同一套 API 的云端 Edge Function 实现，两侧语义对等。

还不够的部分：

1. **前端目录**：仍按 pages/components 分，没有按 feature 拆分。
2. **测试深度**：浏览器验收脚本没进 CI；没有真正的端到端回归。
3. **运维**：备份和 `maintenance` 没有接定时任务；已发布站点不在当前账号下，新批次发不出去。
4. **类型**：`src/lib/api.ts`、`src/lib/mappers.ts` 仍有 `any`。
5. **安全**：生产 TLS 私钥留在 git 历史里；云端没有限流。

优先级：

- **P0**：轮换 TLS 私钥并清历史、备份与维护定时化、确认线上站点归属。
- **P1**：浏览器验收进 CI、PWA 完整化（离线媒体）、补齐类型边界。
- **P2**：实时协作、更多主题。

结论：**保留现有技术栈，把“原型架构”升级成“产品架构”**。地基（模块、迁移、测试、数据归属、资产模型、路由与查询、安全与可观测性）已经补完，接下来是运维定时化、离线和协作。

## 6. 目标架构

### 前端

```
src/
├── app/                 router、providers、App
├── features/
│   ├── books/           api + hooks + components
│   ├── media/           上传、选择、音频
│   ├── reader/
│   ├── collaboration/
│   └── owner/
├── components/ui/
├── lib/                 apiClient、db(IndexedDB)、audio、share
├── styles/
└── types/
```

- React Router
- TanStack Query
- Zustand 只放 UI/草稿
- 原生 IndexedDB 做离线草稿（已落地在 `src/lib/draftStorage.ts`）
- CSS 动画 + View Transitions（Framer Motion 已因首屏体积移除）
- `vite-plugin-pwa` / Workbox
- MediaRecorder + Web Audio
- speechSynthesis（语音引导）
- 打印样式导出 PDF

### 后端

当前已落地：

```
server/
├── index.js             启动 HTTP/HTTPS
├── app.js               Express app、CORS、安全头、限流、静态、错误处理
├── db.js                SQLite 连接 + 迁移入口
├── db/migrations.js     版本化迁移
├── routes/              books、drafts、upload（薄路由）
├── services/            books、drafts、assets、backup
├── middleware/          owner、validate（Zod）、security、rate-limit
├── lib/                 paths、HttpError、logger
├── openapi.js           OpenAPI 3.1 契约
├── scripts/             claim-legacy、cleanup-assets、maintenance、backup、restore
├── tests/api.test.js    API 测试
└── uploads/             图片、缩略图、视频、音频

sites-function/          同一套接口的云端实现
├── index.ts             Deno.serve 入口，注入平台 db / storage
└── routes.mjs           全量路由 + 签名直传 + /api/media/:id 302
sites-backend/
├── schema.sql           托管库 app schema（5 张表）
└── tests/               function.test.mjs + fakes.mjs（严格镜像平台 SDK）
```

后续再加：`realtime/`（SSE）。

### 数据模型

当前实际表（本地 SQLite）：

```
users(id, name, created_at)
books(id, owner_id, title, subtitle, theme, cover_image_url, archive_no,
      owner_name, certificate_text, share_slug, share_token, created_at, deleted_at)
pages(id, book_id, page_index, image_url, media_type, thumbnail_url,
      audio_url, raw_story, chapter_title, polished_story)
drafts(id, owner_name, owner_id, status, expires_at, book_id, created_at, updated_at)
draft_photos(id, draft_id, photo_index, image_url, story)
assets(id, owner_id, book_id, kind, url, thumbnail_url,
       mime_type, size, original_name, created_at)
```

云端 `app` schema 是其中的 5 张表（没有 `users`），字段语义一致，`owner_id` 为 NOT NULL；`assets` 多出 `object_path` / `thumbnail_path` / `status`（直传完成前为 `pending`），几张表多出 `updated_at`。

未落地：`asset_id` 外键、owner 独立表。

### API

本地 Express 已实现：

```
POST   /api/upload
POST   /api/upload/batch
POST   /api/upload/video
POST   /api/upload/audio
POST   /api/books
GET    /api/books
GET    /api/books/trash
GET    /api/books/:id
PATCH  /api/books/:id
DELETE /api/books/:id
POST   /api/books/:id/restore
GET    /api/books/slug/:slug
GET    /api/s/:slug
POST   /api/drafts
GET    /api/drafts/:id
PUT    /api/drafts/:id/photos/:photoId
POST   /api/drafts/:id/complete
DELETE /api/drafts/:id
GET    /api/health
GET    /api/openapi.json
```

云端用同一批书籍与草稿接口，上传换成 `POST /api/uploads/intent`、`POST /api/uploads/:id/complete`、`GET /api/media/:id`；路径前缀是 `/functions/v1/app/api`。分享卡片页在云端是 `/functions/v1/app/s/:slug`（不在 `/api` 下）。OpenAPI 契约目前只描述本地这一套。

后续再加：`GET /api/books/:id/events`（SSE）、`POST /api/books/:id/audio`、`GET /api/share/:token`。

## 7. 技术路线

### Phase 0：地基

已完成：

- 匿名 owner + 书籍归属
- 数据库版本化迁移（v4）
- `assets` 表 + 随机分享 token
- 旧书归属迁移（CLI）
- 孤儿资产清理脚本（跳过仍在用的地址）
- 草稿过期和状态机
- OpenAPI 契约
- 单元 + Express + 云端函数三套测试（`npm run test:all`）
- React Router + TanStack Query
- 软删除、恢复与 `maintenance` 脚本
- 语音讲述、原声回放与浏览器打印
- Zod 请求校验
- GitHub Actions CI（含两套 build、性能预算门禁、`npm audit`）
- 上传校验、配额、限流、安全响应头、成书原子化
- 结构化日志与全链路请求编号
- SQLite 在线备份与恢复脚本
- 同一套 API 的 Qoder Sites Edge Function 实现

### Phase 1：创新 MVP

已完成：草稿持久化（IndexedDB）、上传并发与失败自动补传、断网时书架与阅读器回退本机缓存。

待做：

- 离线媒体（照片、录音）与上传队列
- PWA 完整化（离线阅读、推送）

### Phase 2：体验

- View Transitions 翻书
- 语音引导
- 三套主题

### Phase 3：协作与上线

- SSE 协作状态
- Web Push 通知
- 浏览器验收脚本接入 CI
- 备份与 `maintenance` 定时化
- 部署 runbook（本地 Express / 生产 Windows / Qoder Sites 三条链路）

## 8. 明确不做

- AI Agent / LLM / 语音转写
- React Native / 原生 App
- Next.js 重构 / Turborepo / 微服务
- Postgres / Redis / BullMQ（自建部署不换；云端托管库是平台约束）
- 3D WebGL / 视频生成
