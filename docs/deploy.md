# 时空回廊部署

生产模式下，Node 服务通过同一个站点提供页面、静态文件和 `/api/`。运行环境建议使用已验证的 Node.js 24 LTS。后端使用 Node 自带的 SQLite 接口，直接读取原有数据库文件。 [Node.js 发布状态](https://nodejs.org/en/about/previous-releases) · [Node.js SQLite 文档](https://nodejs.org/api/sqlite.html)

## 构建与启动

保留项目根目录下的 `shared/`。前端构建和后端运行都需要 `shared/support.mjs` 和 `shared/capsule.mjs`。如果只在服务器上运行后端，也要让 `shared/` 与 `backend/` 并列。升级现有站点前先做数据库快照，并在副本上演练升级。

当前按单个 Node.js 进程部署。寄信回执和每日 AI 用量存入 SQLite，正在处理的请求、临时回信和分钟级限流计数保存在进程内。重启后有回执但未保存信件的请求会显示为失败，用户可以核对草稿后重试。寄信与查询按账号分别限制为每分钟 60 次和 120 次。即时信新生成、树洞和旧版预览共用每账号每分钟 10 次的请求限制。

首次启动会补齐缺失的字段和索引，保留已经存在的标记。

- `letters.reply_shareable` 默认为 0。没有公开授权记录的旧回信仅作者可见。
- `users.auth_version` 默认为 0。旧登录凭据仍可使用，改密后同一账号此前的登录凭据统一失效。
- `users.treehole_version` 默认为 0。每次清空树洞或账号内容都会递增，旧请求无法再写入。
- `wall_messages.is_public` 默认为 1。历史留言对登录用户可见，从账号备份恢复的留言仅作者可见。
- `community_moderation` 存放留言和胶囊的下架原因。撤下留言后会移除相应收藏。新增查询索引只用于加快列表和统计查询。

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
| AI 密钥 | 即时回信需至少配置 `DEEPSEEK_API_KEY` 或 `SILICONFLOW_API_KEY`。两者均不可用时即时寄信返回 503、保留草稿。普通树洞回复会标明备用模板。定时信与本地即时帮助无需模型密钥 |
| `AI_DAILY_USER_LIMIT` | 每个账号每日 AI 回复上限，默认 `30`。设为 `0` 仅取消账号上限 |
| `AI_DAILY_GLOBAL_LIMIT` | 全站每日 AI 回复总上限，默认 `500`。设为 `0` 仅取消全站上限 |

### 每日 AI 额度

即时回信、旧版回信预览和两个树洞接口共用额度。按服务器本地日期（`TZ`）划分自然日，任一启用的上限用完后，新的生成请求返回 HTTP 429。两个上限都设为 `0` 时跳过每日计数，分钟级限流仍然生效。

- 服务端先检查回忆的归属与版本，再用 SQLite 短事务在 `ai_usage_daily` 中预占 1 次。模型请求在事务外执行，主备切换和润色共计 1 次。
- 危机帮助、定时信、回执查询、合并的并发请求和复用已有结果的幂等重试不额外扣次。有效回信生成后写库失败，在缓存有效期内重试保存也只计 1 次。
- 未得到有效 AI 回复时，按预占的账号和日期退还，包括寄信或预览返回 503、树洞降级为备用模板或安全提示。跨午夜退回原日，之后重试成功按新请求计次。若进程在结算前被强制终止，未退还的预占只影响原日。

每日额度不能直接换算成模型费用。请按各供应商的计费方式另行管理预算，确认是否支持月度费用上限及超额停用。

### 启动与检查

```sh
npm --prefix backend start
```

在部署机上访问 `http://127.0.0.1:3001/api/health`，确认返回 HTTP 200。随后用浏览器打开首页和 `/inbox` 等直接链接，并验证登录、写信和定时信查看。上线时用本机 HTTPS 反向代理转发请求。

同源部署时留空 `VITE_API_URL`。前后端分开部署时，可设置 `SERVE_FRONTEND=false`，将后端的 `CORS_ORIGIN` 设为前端站点地址，并在前端构建时将 `VITE_API_URL` 设为后端站点地址，例如 `https://api.example.com`。请求路径会自动加上 `/api`。旧配置中的 `VUE_APP_API_URL` 仍可作为后备值。

首页 HTML 会重新验证缓存，带内容哈希的静态资源可以长期缓存。Web 服务根据请求头提供预压缩的 Brotli 或 gzip 文件。将整个 `frontend/dist` 作为同一版本发布。背景音乐文件按 [BGM 配置说明](../frontend/public/BGM-README.md) 放入构建目录对应的公开资源位置。

背景音乐的拖动与续听需要服务器支持单段 HTTP Range。自带服务支持根目录的 `bgm.mp3` 和 `bgm-数字.mp3`。如由其他静态服务器或反向代理提供音频，请保留请求头 `Range` 和响应头 `Content-Range`。用 `curl -sS -D - --range 0-1 http://127.0.0.1:3001/bgm.mp3 -o range-test.bin` 检查，应收到 206 和前两个字节。

## 交付源码

在包含 Git 历史的项目根目录运行 `npm --prefix backend run package:source`。命令使用当前已提交的 `HEAD`，生成 `artifacts/TimeCorridor-<提交前十二位>-source.zip`。同一文件已存在时会停止，工作区内尚未提交的修改不会打入包中。使用从源码包解压的副本时，直接安装依赖即可，无需再次打包。

脚本只选择指定目录和类型的普通文件，保留示例配置，排除真实环境文件、数据库、日志、备份、依赖目录、构建产物及本机音乐。归档时关闭 Git 的自动换行转换，避免 Windows 上换行变化影响 Vue 样式标识和资源哈希。此设置只作用于本次归档。增加必要的源码或资源类型后，请同步更新 `backend/scripts/package-source.js` 并检查输出的排除数量。发布前仍需检查源码、图片和文档中有没有私人信息。压缩包和数据库快照都要放在公开静态目录以外。

若曾将含真实配置或数据库的旧包发到外部，应撤回旧包，轮换相关模型密钥和 JWT 签名密钥，并核查数据暴露范围。更换 JWT 签名密钥会让旧登录凭据失效。

## 数据备份和恢复

生产运行使用一个 Node 进程和一个持久化 SQLite 文件。保持数据库目录可写，服务运行期间 SQLite 会管理同目录的 WAL 文件。

用与服务相同的 `DB_PATH` 执行快照备份，并把目标设为已存在目录下的新文件。备份包含用户记录，部署时把备份目录限于服务人员可访问。

```sh
npm --prefix backend run backup -- /var/backups/timecorridor/snapshot.sqlite
npm --prefix backend run verify:backup -- /var/backups/timecorridor/snapshot.sqlite
```

第二条命令使用刚生成的独立快照。请只检查自己信任的本站快照，确保备份目录下可用空间足够保存两份临时副本和新增索引。脚本在副本上运行现有升级逻辑，检查完整性、原有各表的字段值及重复次数、升级字段默认值、审核表和索引。脚本不启动 HTTP 服务，不输出记录正文，结束后清理临时副本。检查失败时先核对错误并保留原数据和快照。

账号导出的 JSON 不含未拆信和未开胶囊的正文。站点完整恢复请使用 SQLite 快照，不要直接复制正在写入的主数据库或替换带有 WAL 文件的数据库。

恢复验证时，先把该快照复制到新的数据目录。让一个测试实例的 `DB_PATH` 指向副本并使用另一个端口。通过健康检查并验证现有信件、日记和定时信后，再在维护窗口停止生产实例并切换其 `DB_PATH`。保留切换前的数据库和应用版本供回退。快照使用 SQLite 的在线 `VACUUM INTO`。 [SQLite 快照说明](https://www.sqlite.org/lang_vacuum.html)

## 前端开发

前端使用 Vue 3、Vue Router 5、Vuex 4 和 Element Plus。执行 `npm --prefix frontend run serve` 启动 Vite 开发服务，默认端口为 8080。开发时 `/api` 默认代理至 `http://127.0.0.1:3001`，可用 `VITE_API_PROXY_TARGET` 覆盖。 [Vite 文档](https://vite.dev/guide/)
