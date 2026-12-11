# 时空回廊部署

生产模式下，Node 服务通过同一个站点提供页面、静态文件和 `/api/`。运行环境建议使用已验证的 Node.js 24 LTS。后端使用 Node 自带的 SQLite 接口，直接读取原有数据库文件。 [Node.js 发布状态](https://nodejs.org/en/about/previous-releases) · [Node.js SQLite 文档](https://nodejs.org/api/sqlite.html)

## 构建与启动

在项目根目录执行：

```sh
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix backend ci --omit=dev
```

用 `backend/.env.example` 创建 `backend/.env`，或在服务管理器中设置下列环境变量。已有本地配置时，逐项更新即可。

| 设置 | 起步值或说明 |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `127.0.0.1`，供本机反向代理访问 |
| `PORT` | `3001` |
| `JWT_SECRET` | 用 `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` 生成并存入服务配置 |
| `DB_PATH` | 使用服务账号可读写的持久目录和绝对路径，例如 `/var/lib/timecorridor/data.sqlite` |
| `TZ` | `Asia/Shanghai`。打卡、日记、年度回顾和投递按服务端日历计算 |
| `TRUST_PROXY` | 反向代理部署时设为 `1`。代理需覆盖来自客户端的 `X-Forwarded-For` 和 `X-Forwarded-Proto` |
| AI 密钥 | 按需配置 `DEEPSEEK_API_KEY` 和 `SILICONFLOW_API_KEY`。留空使用内置回复 |

```sh
npm --prefix backend start
```

在部署机上访问 `http://127.0.0.1:3001/api/health`，确认返回 HTTP 200。随后用浏览器打开首页和 `/inbox` 等直接链接，并验证登录、写信和定时信查看。上线时用本机 HTTPS 反向代理转发请求。

同源部署时留空 `VUE_APP_API_URL`。前后端分开部署时，可设置 `SERVE_FRONTEND=false`，将后端的 `CORS_ORIGIN` 设为前端站点地址，并在前端构建时将 `VUE_APP_API_URL` 设为后端站点地址，例如 `https://api.example.com`。请求路径会自动加上 `/api`。

首页 HTML 会重新验证缓存，带内容哈希的静态资源可以长期缓存。Web 服务根据请求头提供预压缩的 Brotli 或 gzip 文件。将整个 `frontend/dist` 作为同一版本发布。背景音乐文件按 [BGM 配置说明](../frontend/public/BGM-README.md) 放入构建目录对应的公开资源位置。

## 数据备份和恢复

生产运行使用一个 Node 进程和一个持久化 SQLite 文件。保持数据库目录可写，服务运行期间 SQLite 会管理同目录的 WAL 文件。

用与服务相同的 `DB_PATH` 执行快照备份，并把目标设为已存在目录下的新文件。备份包含用户记录，部署时把备份目录限于服务人员可访问。

```sh
npm --prefix backend run backup -- /var/backups/timecorridor/snapshot.sqlite
```

恢复验证时，先把该快照复制到新的数据目录。让一个测试实例的 `DB_PATH` 指向副本并使用另一个端口。通过健康检查并验证现有信件、日记和定时信后，再在维护窗口停止生产实例并切换其 `DB_PATH`。保留切换前的数据库和应用版本供回退。快照使用 SQLite 的在线 `VACUUM INTO`。 [SQLite 快照说明](https://www.sqlite.org/lang_vacuum.html)

## 前端主版本迁移

现有页面使用 Vue 2、Vue Router 3、Vuex 和 Element UI。Vue 2 已结束维护，Vue CLI 处于维护模式。 [Vue 2 支持状态](https://v2.vuejs.org/eol/) · [Vue CLI 文档](https://cli.vuejs.org/guide/)

1. 在单独分支建立 Vue 3、Vite、Vue Router 4 和 Element Plus 的构建入口。先迁移无状态页面，再更换全局消息、弹窗和日期控件。
2. 分批迁移 Vuex 模块到 Pinia，校验账号切换、原有路由和浏览器偏好的持久化。集中处理 Vue 3 中变化的 `.sync`、`.native` 与插槽语法。
3. 用预发布实例复测登录、私密信件、定时信、树洞、胶囊、日记、年度回顾和管理后台。构建、数据库恢复演练和旧链接复测全部通过后再切换线上版本。 [Vue 3 官方迁移指南](https://v3-migration.vuejs.org/)
