# 旧时光 · OldTime

把照片和老人亲口讲述的故事，做成一本能翻阅、能聆听、能分享、能打印的数字纪念册。给爸妈，给伴侣，也给自己。

[![CI](https://github.com/Yuanming-Wang/Old_time/actions/workflows/ci.yml/badge.svg)](https://github.com/Yuanming-Wang/Old_time/actions/workflows/ci.yml)
[线上站点](https://oldtime-memoir-kpgzb3zqblz.qoder.zone) · [产品目标](docs/WEB_STRATEGY.md) · [技术现状](docs/ENGINEERING.md)

![首屏](docs/assets/screenshots/home-desktop.jpg)

## 功能

- **做册**：最多 12 页，每页一张照片、一段故事，可以直接录音；写完自动整理成书。
- **阅读**：翻页、听录音、目录跳转；大字模式整站生效，首页一键切换。
- **分享**：一条链接或二维码，家人打开就能读；分享卡片带封面和标题。
- **打印**：阅读器里一键打印或存成 PDF。
- **账号**：手机号或邮箱加密码登录，16 位恢复码找回；换设备不丢书。
- **回收站**：删掉的书 30 天内可以恢复。
- **离线**：PWA，可装到手机主屏；最近读过的两本书断网也能看。

产品范围和取舍见 [docs/WEB_STRATEGY.md](docs/WEB_STRATEGY.md)，当前实现与差距见 [docs/ENGINEERING.md](docs/ENGINEERING.md)。

| 阅读器 | 手机大字模式 |
|---|---|
| ![阅读器](docs/assets/screenshots/reader-desktop.jpg) | ![手机大字模式](docs/assets/screenshots/home-mobile-large-text.jpg) |

## 快速开始

需要 Node.js 22.12 及以上（推荐 24，CI 用 24）。

```bash
cd oldtime-web
npm install

npm run dev      # 终端 1：前端 http://localhost:5173
npm run server   # 终端 2：后端 http://127.0.0.1:3001
```

Vite 会把 `/api` 和 `/uploads` 请求转发给 Express。服务端环境变量见 [oldtime-web/.env.example](oldtime-web/.env.example)。

## 常用命令

都在 `oldtime-web` 目录下执行。

| 命令 | 作用 |
|---|---|
| `npm run lint` | ESLint |
| `npm run test:all` | 前端单元、本地 Express、云端函数三套测试 |
| `npm run build` | 本地 Express 版构建 |
| `npm run build:sites` | Qoder Sites 版构建，带性能预算门禁 |
| `npm run acceptance` | 无头 Chrome 跑一遍桌面与手机关键流程，出截图和报告（需要本机有 Chrome） |
| `npm run db:backup -- --keep=14` | 在线备份数据库并校验 |
| `npm run maintenance` | 清理回收站书籍和过期未绑定资产 |

全部脚本（恢复、归属迁移、资产清理、图标生成）在 `oldtime-web/package.json` 的 `scripts` 里。

## 目录

```
oldtime-web/    Web 应用：React 前端 + Express 后端 + 云端函数
docs/           产品目标、原始方案、技术现状、视觉规范
.github/        CI、Dependabot、Issue 与 PR 模板
```

## 技术栈

- 前端：React 19、Vite 8、TypeScript 6、Tailwind CSS 3、Zustand 5、TanStack Query 5、React Router 7、lucide-react
- 字体：思源宋体 + 思源黑体自托管（`@fontsource-variable`），不依赖外部 CDN
- 后端：Express 5、better-sqlite3、Sharp、Multer、Zod；云端是同一套 API 的 Edge Function
- 存储：SQLite + 版本化迁移 + `assets` 资产表 + 本地文件
- 测试：Vitest（前端单元）+ Node test runner（Express、云端函数）
- CI：GitHub Actions 跑 lint、三套测试、两套构建、`npm audit`

## 文档

| 文档 | 内容 |
|---|---|
| [docs/WEB_STRATEGY.md](docs/WEB_STRATEGY.md) | 产品目标、范围、成功标准、里程碑 |
| [docs/PRODUCT.md](docs/PRODUCT.md) | 原始产品方案 |
| [docs/ENGINEERING.md](docs/ENGINEERING.md) | 技术现状、已知问题、技术路线 |
| [docs/DESIGN.md](docs/DESIGN.md) | 视觉规范 |

## 部署

线上站点由 Qoder Sites 托管，发布内容就是 `npm run build:sites` 的产物（`oldtime-web/dist-sites`）。

## 版权

© 2026 旧时光 OldTime。保留所有权利。本仓库公开可见，但未授予开源许可。
