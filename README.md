# 时空回廊 · TimeCorridor

> 用时间治愈时间 —— 一个温暖的情感治愈平台

「时空回廊」是一个全栈情感治愈 Web 应用，基于 Vue 3 + Node.js + SQLite 构建。你可以在这里给未来的自己写信、封存时光胶囊、在树洞中倾诉情绪、在故事墙里感受陌生人的温暖。

---

## 私人记录与回信

- 在首页「日积月累」或「我的足迹」打开时光长廊，按月浏览信件、日记和胶囊。「那年今日」只看往年同一天的记录。封存中的信件隐藏正文，胶囊仅展示名称和日期。
- 输入正文后，草稿按账号暂存在当前标签页。刷新或站内跳转可以恢复，关闭标签页后可能丢失。寄出、丢弃或主动退出登录会移除本页草稿。
- 私密即时回信可按关键词搜索旧信和日记全文，预览匹配处附近最多 160 个字符。选定后可编辑，只有确认的摘录随本次来信发送给 AI 服务。恢复草稿、切换公开或定时投递后需重新选择。分享前请检查回信是否提及私人细节。

- 私密即时回信可填写 300 字以内的私人便笺，按需保存到账号。每封信默认不附上，勾选后仅发送确认页显示的文字。删除便笺不会更改已有回信。便笺随账号数据导出和清空。
- 对有明显评语、揣测或答题式套话的回信，同一 AI 服务可能额外润色一次，失败时保留初稿。生成内容属于想象，可能有误。
- 即时回信可选自然随信、静静陪我、轻松一点或直说就好。生成结果页标注本次使用了 AI 或备用模板。语气和来源不存入历史信件。
- 在「时光胶囊」页首可以定位到期胶囊，开启后逐件翻看。公开胶囊的名称立即可见，到期后访客可直接查看内容，即使创建者还没有点击开启。

- 情绪树洞默认只将本条消息及可选心情发给 AI。开启连续对话后，发送时可带上本话题最近 4 轮消息，备用模板回复不参与上下文。换话题、关闭连续对话或离开页面会重置上下文，已有历史保留。页面默认加载最近 100 轮，清空历史会删除该账号全部树洞记录。
- 树洞支持多行输入，Ctrl 或 ⌘ 加 Enter 发送。选心情后会附上歌曲推荐。新回复保留 AI 或备用模板标识。

## 故事墙与留言墙

故事墙支持按心情筛选，搜索公开原信和回信。留言墙支持随机抽取和按类型筛选。两面墙均可按最新或最热排序。共鸣与点赞需要登录，对外只显示次数。

「我的收藏」按账号保存内容引用，不复制正文。撤回公开或删除内容会清除对应收藏，重新公开也不会恢复。账号导出包含收藏引用，清空账号内容时一并清除。

## 项目预览

### 首页

![首页](docs/screenshots/home.png)

### 登录 / 注册

![登录注册](docs/screenshots/login.png)

### 写信

![写信](docs/screenshots/write.png)

### AI 回信

![AI回信](docs/screenshots/reply.png)

### 情绪树洞

![树洞](docs/screenshots/treehole.png)

### 时光胶囊

![时光胶囊](docs/screenshots/capsule.png)

### 胶囊陈列馆

![胶囊陈列馆](docs/screenshots/capsule-gallery.png)

### 故事墙

![故事墙](docs/screenshots/stories.png)

### 留言墙

![留言墙](docs/screenshots/wall.png)

---

## 功能特性

### 给未来写信
- 给未来的自己、爱人、朋友或父母写信
- AI 根据情绪生成回信
- 支持分享到故事墙

### 情绪树洞
- 匿名倾诉你的心事
- AI 根据情绪类型生成回应，推荐歌曲
- 支持清空历史

### 时光胶囊
- 封存照片、歌曲、话语、秘密、愿望
- 设定开启日期，倒计时等待
- 公开陈列馆，浏览他人的时光故事

### 留言墙
- 发布留言，互相鼓励
- 支持鼓励、提醒、分享、提问、感悟、感恩、回忆七种类型
- 每日 3 条限制

### 今日句签
- 每天一句温暖文字
- 收藏喜欢的句签
- 支持保存为图片

### 每日挑战 & 星光收集册
- 每日小任务
- 连续打卡，记录成长
- 8 枚成就徽章

### 个人足迹
- 在时光信箱查看原信与回信。选择定时投递时，按服务器日历日期开放原信，站内信箱显示待查看提示
- 在情绪日记按日期记录心情和正文，支持按月查看和修改
- 在年度回顾按年查看写信热力图、日记心情分布、月度活动、首次记录和年度关键词。足迹按本地日历日去重，包含到期定时信。
- 关键词在本地服务中用预设主题匹配已可读的原信和日记，每篇对同一主题最多计一次。排除未送达的信件、AI 回信、胶囊和树洞，不调用外部模型。
- 年度纪念卡在浏览器中绘制，支持预览与保存 1080 × 1440 PNG。图片仅含年份、足迹天数、信件数、日记天数、胶囊数和最长连续打卡天数。
- 我的时空足迹汇总故事、留言和句签收藏，支持分类、分页和取消收藏。最近动态可直接跳到对应信件、胶囊或日记。
- 统计写信、树洞、打卡数据
- 管理收藏和胶囊
- 数据导入 / 导出

---

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Vue 3 + Vuex 4 + Vue Router 5 + Element Plus + Less |
| 后端 | Koa 2 + Koa Router + JWT + bcryptjs |
| 数据库 | SQLite3 |
| AI 能力 | DeepSeek / SiliconFlow API |
| 构建工具 | Vite |

---

## 项目结构

```
TimeCorridor/
├── frontend/             # 前端 Vue 项目
│   ├── public/           # 静态资源
│   ├── src/
│   │   ├── api/          # API 封装
│   │   ├── assets/       # 样式与资源
│   │   ├── components/   # 组件
│   │   ├── router/       # 路由
│   │   ├── store/        # Vuex 状态管理
│   │   ├── utils/        # 工具函数
│   │   └── views/        # 页面
│   ├── package.json
│   ├── index.html
│   └── vite.config.mjs
│
├── backend/              # 后端 Node.js 项目
│   ├── routes/           # API 路由
│   ├── middleware/       # 中间件（认证、限流）
│   ├── services/         # 服务层（AI 调用）
│   ├── utils/            # 工具函数（输入校验）
│   ├── scripts/          # 脚本
│   ├── server.js         # 入口文件
│   ├── db.js             # 数据库初始化
│   ├── seed.js           # 演示数据种子
│   └── package.json
│
├── docs/
│   └── screenshots/      # 项目截图
├── .gitignore
├── LICENSE
└── README.md
```

---

## 快速开始

### 环境要求

- Node.js 22.13 或更新的 LTS 版本，推荐 Node.js 24。后端使用 Node 自带的 SQLite 接口
- npm

生产启动、SQLite 快照备份与恢复验证见 [部署文档](docs/deploy.md)。

### 安装 & 运行

#### 1. 克隆项目

```bash
git clone https://github.com/kwinkle505/TimeCorridor.git
cd TimeCorridor
```

#### 2. 安装依赖

```bash
npm --prefix frontend ci
npm --prefix backend ci
```

#### 3. 配置环境变量

在 `backend/` 目录下复制 `.env.example` 为 `.env`：

```bash
cd backend
cp .env.example .env
```

| 变量 | 说明 | 必填 |
|------|------|------|
| `PORT` | 后端端口，默认 3001。更改后需同步设置前端开发环境的 `VITE_API_PROXY_TARGET` | 否 |
| `JWT_SECRET` | JWT 签名密钥，生产模式要求至少 32 字节 | 是 |
| `DEEPSEEK_API_KEY` | DeepSeek API Key | 否 |
| `SILICONFLOW_API_KEY` | SiliconFlow API Key（备用） | 否 |

#### 4. 初始化数据库

数据库会在首次启动时自动创建。如需演示数据：

```bash
cd backend
node seed.js
```

#### 5. 创建管理员账号

```bash
cd backend
node scripts/create-admin.js <用户名> <密码>
```

#### 6. 启动服务

```bash
# 终端 1：启动后端（端口 3001）
cd backend
npm start

# 终端 2：启动前端（端口 8080）
cd frontend
npm run serve
```

#### 7. 访问应用

打开浏览器访问：http://localhost:8080

---

## 演示账号

运行 `node seed.js` 后，会生成以下演示用户：

| 用户名 | 密码 | 昵称 |
|--------|------|------|
| `linwanqing` | `demo123` | 林晚晴 |
| `chenyu` | `demo123` | 陈屿 |
| `sunian` | `demo123` | 苏念 |
| `zhoumo` | `demo123` | 周末 |

管理员账号请使用 `scripts/create-admin.js` 手动创建。

---

## License

MIT License - 详见 [LICENSE](LICENSE) 文件。
