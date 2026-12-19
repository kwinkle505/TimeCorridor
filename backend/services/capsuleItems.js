const { ValidationError } = require('../utils/validate')
const { capsuleTextLimit, isCapsulePhoto } = require('../../shared/capsule.mjs')

const types = new Set(['photo', 'word', 'sentence', 'song', 'secret', 'wish'])
const maxBytes = 3 * 1024 * 1024

function checkText(value, limit) {
  if (typeof value !== 'string' || value.includes('\0')) throw new ValidationError('胶囊文字格式有误')
  if (value.length > limit) throw new ValidationError('胶囊单项文字最多 ' + limit + ' 个字符')
  return value
}

// 旧版本曾允许保存过长的物品。恢复时保留全文，仍限制整份内容、项目数和图片格式。
function encodeCapsuleItems(items, { legacy = false } = {}) {
  const limit = legacy ? 500 : 50
  if (!Array.isArray(items) || (!legacy && !items.length)) throw new ValidationError('请至少选择一种封存物品')
  if (items.length > limit) throw new ValidationError('胶囊最多封存 ' + limit + ' 件物品')
  const clean = items.map(item => {
    if (typeof item === 'string' && item.trim()) return checkText(item, legacy ? maxBytes : 100)
    if (!item || !types.has(item.type)) throw new ValidationError('胶囊物品类型有误')
    const content = checkText(item.content ?? '', legacy ? maxBytes : capsuleTextLimit)
    const result = { type: item.type, content }
    if (item.image != null && item.image !== '') {
      if (item.type !== 'photo' || !isCapsulePhoto(item.image)) throw new ValidationError('胶囊照片格式有误')
      result.image = item.image
    }
    if (!legacy && !content.trim() && !result.image) throw new ValidationError('封存的物品不能为空')
    return result
  })
  const raw = JSON.stringify(clean)
  if (Buffer.byteLength(raw) > maxBytes) throw new ValidationError('胶囊内容过大，请减少文字或缩小照片')
  return raw
}

module.exports = { encodeCapsuleItems }
