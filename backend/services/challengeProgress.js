const { getLocalDateString } = require('../utils/validate')

const DAY_MS = 24 * 60 * 60 * 1000

function dayNumber(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN
  const timestamp = Date.parse(date)
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) return NaN
  return timestamp / DAY_MS
}

function getChallengeProgress(records, today = getLocalDateString()) {
  const todayNumber = dayNumber(today)
  const days = [...new Set(records.map(record => dayNumber(record.date)).filter(day => day <= todayNumber))]
    .sort((a, b) => a - b)

  let streak = 0
  let longestStreak = 0
  let previous = -Infinity
  for (const day of days) {
    streak = day === previous + 1 ? streak + 1 : 1
    longestStreak = Math.max(longestStreak, streak)
    previous = day
  }

  return {
    today,
    total: days.length,
    checkedInToday: previous === todayNumber,
    currentStreak: previous >= todayNumber - 1 ? streak : 0,
    longestStreak
  }
}

module.exports = { getChallengeProgress }
