// 只从一个确定的 Git 提交取文件。工作区、未跟踪文件和本机运行数据不会进入压缩包。
const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../..')
const required = [
  'README.md', 'LICENSE', 'backend/.env.example', 'backend/server.js',
  'backend/package.json', 'backend/package-lock.json', 'shared/support.mjs', 'shared/capsule.mjs',
  'frontend/index.html', 'frontend/package.json', 'frontend/package-lock.json'
]

function isSourcePath(file) {
  if (file === 'backend/.env.example' || file === '.gitignore') return true
  if (!/^[\w./-]+$/.test(file) || file.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.'))) return false
  if (/(?:^|\/)(?:node_modules|dist|build|coverage|backups?|logs?|cache|artifacts|uploads?|data|private|secrets?)(?:\/|$)/i.test(file)) return false
  if (/\.(?:env|sqlite3?|db|sql|zip|bak|log|pem|key|pfx|mp3|wav|ogg)(?:[.-]|$)/i.test(file)) return false
  return /^(?:LICENSE|README\.md)$/.test(file) ||
    /^(?:backend|frontend)\/package(?:-lock)?\.json$/.test(file) ||
    /^backend\/(?:(?:config|db|seed|server)|(?:middleware|routes|scripts|services|test|utils)\/[\w.-]+)\.js$/.test(file) ||
    /^shared\/[\w.-]+\.m?js$/.test(file) ||
    /^frontend\/(?:index\.html|(?:vite|eslint)\.config\.mjs|src\/.+\.(?:m?js|vue|less|css))$/.test(file) ||
    /^frontend\/public\/(?:BGM-README\.md|.+\.(?:svg|png|jpe?g|webp|ico|woff2?))$/.test(file) ||
    /^docs\/(?:deploy\.md|illustrations\.md|reply-review\.md|performance\.md|tech-overview\.html|screenshots\/[\w.-]+\.png)$/.test(file)
}

function verifyExample(example) {
  for (const row of example.split(/\r?\n/)) {
    const line = row.trim()
    if (!line || line.startsWith('#')) continue
    if (/^(?:PORT=\d+|AI_DAILY_(?:USER|GLOBAL)_LIMIT=\d+|JWT_SECRET=(?:please-change-this-to-a-long-random-string)?|(?:DEEPSEEK_API_KEY|SILICONFLOW_API_KEY|ADMIN_PASSWORD)=|ADMIN_(?:USERNAME|NICKNAME)=[\p{L}\p{N}_-]*)$/u.test(line)) continue
    throw new Error('环境变量示例包含未审核的赋值，请检查已提交的 backend/.env.example')
  }
}

function packageSource() {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true })
  const revision = git('rev-parse', '--verify', 'HEAD').trim()
  const entries = git('ls-tree', '-rz', '--full-tree', revision).split('\0').filter(Boolean)
  const files = entries.filter(entry => /^100(?:644|755) blob /.test(entry))
    .map(entry => entry.slice(entry.indexOf('\t') + 1)).filter(isSourcePath)
  if (!required.every(file => files.includes(file))) throw new Error('当前提交缺少项目必要文件')
  verifyExample(git('show', revision + ':backend/.env.example'))

  const folder = path.join(root, 'artifacts')
  fs.mkdirSync(folder, { recursive: true })
  const archive = path.join(folder, 'TimeCorridor-' + revision.slice(0, 12) + '-source.zip')
  const fd = fs.openSync(archive, 'wx', 0o600)
  try {
    try {
      // 不继承本机检出的 CRLF 转换，否则同一提交会产生不同的 Vue 作用域和资源哈希。
      const result = spawnSync('git', [
        '-c', 'core.autocrlf=false', '-c', 'core.eol=lf', '--literal-pathspecs',
        'archive', '--format=zip', '--prefix=TimeCorridor/', revision, '--', ...files
      ], {
        cwd: root, stdio: ['ignore', fd, 'pipe'], windowsHide: true, encoding: 'utf8'
      })
      if (result.error) throw result.error
      if (result.status !== 0) throw new Error(result.stderr || 'git archive 未完成')
    } finally {
      fs.closeSync(fd)
    }
  } catch (error) {
    fs.unlinkSync(archive)
    throw error
  }
  console.log('已打包提交', revision, '文件数', files.length, '未纳入的版本库条目', entries.length - files.length)
  console.log(archive)
}

if (require.main === module) {
  try {
    packageSource()
  } catch (error) {
    console.error(error.code === 'EEXIST' ? '本次提交的源码包已存在，未覆盖。' : error.message)
    process.exitCode = 1
  }
}

module.exports = { isSourcePath, verifyExample }
