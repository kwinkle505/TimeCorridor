const fs = require('node:fs')
const path = require('node:path')
const sqlite3 = require('sqlite3')
const { loadEnv, databasePath } = require('../config')

async function backup() {
  loadEnv()
  const source = databasePath()
  if (!process.argv[2]) throw new Error('用法：npm run backup -- <备份文件路径>')
  const destination = path.resolve(process.argv[2])
  if (!fs.statSync(source, { throwIfNoEntry: false })?.isFile()) throw new Error('源数据库不存在')

  // 独占创建目标文件，防止覆盖已有备份或主数据库。
  const fd = fs.openSync(destination, 'wx', 0o600)
  fs.closeSync(fd)
  try {
    const db = await new Promise((resolve, reject) => {
      const connection = new sqlite3.Database(source, sqlite3.OPEN_READONLY, err => {
        if (err) reject(err)
        else resolve(connection)
      })
    })
    db.configure('busyTimeout', 5000)
    try {
      await new Promise((resolve, reject) => {
        db.run('VACUUM INTO ?', [destination], err => err ? reject(err) : resolve())
      })
    } finally {
      await new Promise((resolve, reject) => {
        db.close(err => err ? reject(err) : resolve())
      })
    }
  } catch (err) {
    fs.unlinkSync(destination)
    throw err
  }
  console.log('备份完成：' + destination)
}

backup().catch(err => {
  console.error('备份失败：' + err.message)
  process.exitCode = 1
})
