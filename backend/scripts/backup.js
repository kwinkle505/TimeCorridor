const fs = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { loadEnv, databasePath } = require('../config')

function backup() {
  loadEnv()
  const source = databasePath()
  if (!process.argv[2]) throw new Error('用法：npm run backup -- <备份文件路径>')
  const destination = path.resolve(process.argv[2])
  if (!fs.statSync(source, { throwIfNoEntry: false })?.isFile()) throw new Error('源数据库不存在')

  // 独占创建目标文件，防止覆盖已有备份或主数据库。
  const fd = fs.openSync(destination, 'wx', 0o600)
  fs.closeSync(fd)
  try {
    const db = new DatabaseSync(source, { readOnly: true })
    try {
      db.exec('PRAGMA busy_timeout = 5000')
      db.prepare('VACUUM INTO ?').run(destination)
    } finally {
      db.close()
    }
  } catch (err) {
    fs.unlinkSync(destination)
    throw err
  }
  console.log('备份完成：' + destination)
}

try {
  backup()
} catch (err) {
  console.error('备份失败：' + err.message)
  process.exitCode = 1
}
