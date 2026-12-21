# NavHub 导航

轻量级个人导航页：将常用网站按分类整理，支持多引擎搜索、小组件、站点监控与后台管理，通过 Docker Compose 即可部署。

![NavHub 首页](docs/home.png?v=1.0.0)

## 功能

- **导航首页**：分类分组与筛选、多引擎搜索、实时时钟、深浅色模式、自定义背景与主题色、背景图自适应铺满（`cover` 铺满视口，可切换完整显示整张图片，切换后同样等比缩放铺满窗口）、响应式布局
- **小组件**：天气（UAPI / Open-Meteo / 自定义 API）、系统状态（CPU / 内存 / 运行时长 / 容器数）、磁盘使用率；可独立开关，管理模式下可拖动排序
- **网站管理**：后台或首页直接新增 / 编辑 / 删除网站、分类拖动排序、拖链接建卡；支持内网 / 外网双地址、图标上传与自动获取、Edge / Chrome 收藏夹导入
- **效率工具**：命令面板（`Ctrl / ⌘ + K`）、Docker 容器与本机端口服务发现（首页编辑模式「发现服务」或后台「网站管理 → 服务发现」）
- **安全与监控**：管理员登录、访问密码门禁、登录限流、站点 HTTP 状态与耗时检测；默认仅监听 IPv4（`0.0.0.0`），不监听公网 IPv6
- **数据管理**：内置 SQLite，无外部数据库；支持 JSON 备份导入导出与上传文件管理

## 快速开始

### Docker Compose

```bash
docker compose up -d --build
```

启动后访问 `http://localhost:3456`（或 `http://<服务器IP>:3456`）。可复制 `.env.example` 为 `.env` 修改端口、数据目录与初始账号。

- `docker-compose.yml` 默认挂载 `/var/run/docker.sock`（服务发现与状态板容器数）和 `/:/host:ro`（磁盘小组件读取全部磁盘）；不需要可删除对应配置。
- 数据保存在 `./data` 目录（`navhub.db` 与 `uploads/`），升级或迁移前请做好备份。
- 如需反向代理，将请求转发到 `127.0.0.1:3456` 并设置 `TRUST_PROXY=1`。

### 本地运行

需要 Node.js ≥ 22.13。

```bash
cd server && pnpm install && pnpm start   # 后端 http://localhost:3456
cd web && pnpm install && pnpm build      # 构建前端到 web/dist，由后端托管
```

开发前端时可在 `web/` 运行 `pnpm dev`。

## 首次登录

| 项目 | 默认值 |
| --- | --- |
| 用户名 | `admin` |
| 密码 | `admin123` |

首次登录后请立即在后台「系统设置」修改默认密码；管理员用户名也在同一页面修改。默认账号只在数据库首次初始化时生效，也可通过 `ADMIN_USER` / `ADMIN_PASS` 预设。

> 监听安全：默认只监听 IPv4（`0.0.0.0`），不会监听公网 IPv6。如确有 IPv6 访问需求，请在后台「系统设置 → 基本设置」主动勾选「允许 IPv6 访问」（默认关闭）；开启后会监听所有 IPv6 地址（可能包含公网 IPv6），存在将服务暴露到公网的风险，请先配置防火墙/路由器限制外部访问，保存后需重启应用生效。

## 配置

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `NAVHUB_PORT` | `3456` | 宿主机端口 |
| `NAVHUB_DATA` | `./data` | 数据目录 |
| `ADMIN_USER` / `ADMIN_PASS` | `admin` / `admin123` | 首次初始化的管理员账号 |
| `RUN_AS_NODE` | `1` | 优先降权 `node` 运行，读取失败时回退 root |
| `TRUST_PROXY` | `0` | 位于反向代理后设为 `1` |
| `NODE_IMAGE` / `NPM_REGISTRY` / `APK_MIRROR` | 见 compose | 构建镜像与依赖源 |
| `TZ` | `Asia/Shanghai` | 容器时区 |

其余外观、小组件与访问密码配置可在后台界面完成。

## 数据备份

后台「系统设置 → 数据管理」支持一键导出 / 导入 JSON（包含分类、网站、搜索引擎和设置）；也可以直接备份 `data/` 目录。导入会覆盖当前数据。

## 技术栈

- 后端：Node.js ≥ 22.13、Express 4、内置 `node:sqlite`
- 前端：Vue 3、Vue Router 4、Vite 7，手写 CSS
- 认证：scrypt 密码哈希、HMAC-SHA256 令牌
- 部署：多阶段 Docker 构建，`node:24-alpine`

## 项目结构

```text
server/   后端接口、数据库、天气、系统状态、服务发现、监控
web/      前端 Vue 应用
docs/     README 截图
```

## 许可

[MIT](LICENSE)
