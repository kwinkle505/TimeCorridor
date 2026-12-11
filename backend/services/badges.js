const { transaction, run } = require('../db')
const { getLocalDateString } = require('../utils/validate')
const { readUserStats } = require('./userData')
const { getChallengeProgress } = require('./challengeProgress')

function recordVisit(userId, today = getLocalDateString()) {
  return run('INSERT OR IGNORE INTO user_visit_days (user_id, date) SELECT id, ? FROM users WHERE id = ?', [today, userId])
}

function syncBadges(userId, today = getLocalDateString()) {
  return transaction(async ({ get, all, run }) => {
    const user = await get('SELECT id FROM users WHERE id = ?', [userId])
    if (!user) return null

    await run('INSERT OR IGNORE INTO user_visit_days (user_id, date) VALUES (?, ?)', [userId, today])
    const stats = await readUserStats(get, userId, today)
    const checkIns = await all('SELECT date FROM challenge_records WHERE user_id = ?', [userId])
    const { longestStreak } = getChallengeProgress(checkIns, today)
    const features = [stats.letterCount, stats.treeholeCount, stats.capsuleCount, stats.wallCount, stats.challengeCount]
    const metrics = [
      ['badge_first_letter', stats.letterCount, 1],
      ['badge_treehole_10', stats.treeholeCount, 10],
      ['badge_capsule_opened', stats.openedCapsuleCount, 1],
      ['badge_wall_5_likes', stats.wallLikeCount, 5],
      ['badge_checkin_7', longestStreak, 7],
      ['badge_quote_20', stats.quoteCount, 20],
      ['badge_visit_30', stats.visitDays, 30],
      ['badge_all_in_one', features.filter(Boolean).length, features.length]
    ]
    const earned = new Set((await all('SELECT badge_id FROM user_badges WHERE user_id = ?', [userId])).map(row => row.badge_id))
    const progress = {}
    for (const [id, current, target] of metrics) {
      if (current >= target && !earned.has(id)) {
        await run('INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)', [userId, id])
        earned.add(id)
      }
      progress[id] = { current: Math.min(current, target), target, earned: earned.has(id) }
    }
    return progress
  })
}

module.exports = { recordVisit, syncBadges }
