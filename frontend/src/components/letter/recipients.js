export const recipients = [
  { value: '十年后的父母', greeting: '亲爱的爸爸妈妈', scene: '屋舍' },
  { value: '十年后的朋友', greeting: '老朋友', scene: '双帆' },
  { value: '十年后的爱人', greeting: '亲爱的', scene: '花枝' },
  { value: '十年后的自己', greeting: '亲爱的我', scene: '灯塔' }
]

// 寄出时服务端可能将「父母」细化成一位家长的称呼，沿用信纸上的小屋。
const parentNames = new Set([
  '妈妈', '母亲', '妈咪', '妈', '娘', '老妈', '阿妈', '麻麻',
  '爸爸', '父亲', '爸比', '爹爹', '爸', '爹', '老爸', '阿爸'
])

export function stampScene(recipient = '') {
  const name = (recipient || '').replace(/^十年后的/, '').trim()
  if (parentNames.has(name)) return '屋舍'
  return recipients.find(item => item.value === '十年后的' + name)?.scene
}
