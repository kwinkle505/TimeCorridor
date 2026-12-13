import { migrateApi, tokenStorage } from '@/api'
import storage from '@/utils/storage'

const sources = {
  letters: ['letters', '信件'], treehole: ['treehole_messages', '树洞'],
  capsules: ['capsules', '胶囊'], wall: ['wall_messages', '留言']
}

export function readLegacyData() {
  const data = {}
  const summary = []
  let total = 0
  for (const [kind, [key, name]] of Object.entries(sources)) {
    const rows = storage.get(key, [])
    if (!Array.isArray(rows)) throw new Error(name + '格式不正确')
    data[kind] = rows
    total += rows.length
    if (rows.length) summary.push(name + ' ' + rows.length + ' 条')
  }
  const visible = row => [true, 'true', 1, '1'].includes(row?.isPublic ?? row?.is_public)
  const letters = data.letters.filter(row => visible(row) && !row.deliverOn && !row.deliver_on).length
  const capsules = data.capsules.filter(visible).length
  return {
    data, total, summary: summary.join('、'),
    visibility: '标为公开的信件 ' + letters + ' 封、胶囊 ' + capsules + ' 个。留言 ' + data.wall.length +
      ' 条也将公开。公开胶囊到期后可查看内容。'
  }
}

export async function importBatches(data, session, progress) {
  const encoder = new TextEncoder()
  const counts = { added: 0, skipped: 0, failed: 0, ignored: 0, issues: [] }
  for (const [kind, rows] of Object.entries(data)) {
    const name = sources[kind][1]
    let start = 0
    while (start < rows.length) {
      let bytes = 64
      let end = start
      while (end < rows.length && end - start < 200) {
        const size = encoder.encode(JSON.stringify(rows[end])).length + 1
        if (bytes + size > 3 * 1024 * 1024) break
        bytes += size
        end++
      }
      if (end === start) {
        counts.failed++
        counts.issues.push(name + '第 ' + (start + 1) + ' 条过大，无法导入')
        start++
      } else {
        if (!session || session !== tokenStorage.getToken()) throw new Error('登录账号已变化')
        const batch = await migrateApi.importData({ [kind]: rows.slice(start, end) })
        counts.added += batch[kind]
        counts.skipped += batch.skipped
        counts.failed += batch.failed
        counts.ignored += batch.ignoredReplies
        for (const issue of batch.issues) {
          counts.issues.push(name + '第 ' + (start + issue.index) + ' 条：' + issue.reason)
        }
        start = end
      }
      progress(counts)
    }
  }
  return counts
}
