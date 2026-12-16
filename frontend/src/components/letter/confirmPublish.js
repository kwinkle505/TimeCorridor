import { h } from 'vue'
import { ElMessageBox } from 'element-plus'
import LetterReply from './LetterReply.vue'
import '@/assets/styles/letter-reading.less'

export function confirmPublish(letter) {
  const privateReply = letter.reply && !letter.reply_shareable
  const preview = privateReply ? { ...letter, reply: '', reply_source: null } : letter
  return ElMessageBox.confirm(
    h('div', { class: 'publish-check' }, [
      h('p', '访客将看到昵称、收信人、日期、心情标记及以下信件内容。' +
        (privateReply ? '只公开原信，回信仍然仅自己可见。' : '请检查有无不想公开的细节。')),
      h('div', { class: 'publish-scroll', tabindex: 0 }, [h(LetterReply, { letter: preview, preview: true })])
    ]),
    '公开到故事墙', {
      customClass: 'publish-letter', confirmButtonText: '确认公开', cancelButtonText: '暂不公开'
    }
  )
}
