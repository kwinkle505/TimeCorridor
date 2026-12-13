export function getFutureDate() {
  const date = new Date()
  const year = date.getFullYear() + 10
  const month = date.getMonth()
  const day = Math.min(date.getDate(), new Date(year, month + 1, 0).getDate())
  return year + '年' + (month + 1) + '月' + day + '日'
}

const aiSignerMap = {
  '自己': '十年后的你',
  '父母': '爱你的爸妈',
  '朋友': '你最好的朋友',
  '爱人': '永远爱你的我'
}

export function getSigner(recipient) {
  const name = (recipient || '自己').replace('十年后的', '')
  return Object.hasOwn(aiSignerMap, name) ? aiSignerMap[name] : name
}
