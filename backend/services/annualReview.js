const { transaction } = require('../db')
const { getLocalDateString } = require('../utils/validate')
const { getChallengeProgress } = require('./challengeProgress')
const { journalMoods } = require('./journal')

async function getAnnualReview(userId, year, today = getLocalDateString()) {
  const currentYear = today.slice(0, 4)
  const start = year + '-01-01'
  const end = year === currentYear ? today : year + '-12-31'

  return transaction(async ({ all }) => {
    // 将 UTC 创建时间转换为应用日历日，与打卡、日记和投递日期一致。
    const events = `
      SELECT 'letters' AS kind, date(created_at, 'localtime') AS day FROM letters WHERE user_id = $userId
      UNION ALL SELECT 'delivered', deliver_on FROM letters WHERE user_id = $userId AND deliver_on <= $today
      UNION ALL SELECT 'journal', entry_date FROM journal_entries WHERE user_id = $userId
      UNION ALL SELECT 'treehole', date(created_at, 'localtime') FROM treehole_messages WHERE user_id = $userId
      UNION ALL SELECT 'capsules', date(created_at, 'localtime') FROM capsules WHERE user_id = $userId
      UNION ALL SELECT DISTINCT 'checkIns', date FROM challenge_records WHERE user_id = $userId
    `
    const params = { $userId: userId, $today: today }
    const grouped = await all(`
      WITH events AS (${events})
      SELECT kind, substr(day, 1, 7) AS month, COUNT(*) AS count FROM events
      WHERE day IS NOT NULL AND day <= $today GROUP BY kind, month ORDER BY month
    `, params)
    const years = new Set([currentYear, year])
    const totals = { letters: 0, delivered: 0, journal: 0, treehole: 0, capsules: 0, checkIns: 0 }
    const months = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1, letters: 0, journal: 0, treehole: 0, capsules: 0, checkIns: 0
    }))
    for (const { kind, month, count } of grouped) {
      years.add(month.slice(0, 4))
      if (!month.startsWith(year + '-')) continue
      totals[kind] += count
      if (kind !== 'delivered') months[Number(month.slice(5, 7)) - 1][kind] = count
    }
    const checkIns = await all(
      'SELECT date FROM challenge_records WHERE user_id = ? AND date BETWEEN ? AND ?',
      [userId, start, end]
    )
    const moodRows = await all(`
      SELECT mood, COUNT(*) AS count FROM journal_entries
      WHERE user_id = ? AND entry_date BETWEEN ? AND ? GROUP BY mood
    `, [userId, start, end])
    const moodCounts = new Map(moodRows.map(row => [row.mood, row.count]))
    return {
      year,
      years: [...years].sort().reverse(),
      totals,
      months,
      moods: journalMoods.map(mood => ({ ...mood, count: moodCounts.get(mood.value) || 0 })),
      longestStreak: getChallengeProgress(checkIns, end).longestStreak
    }
  })
}

module.exports = { getAnnualReview }
