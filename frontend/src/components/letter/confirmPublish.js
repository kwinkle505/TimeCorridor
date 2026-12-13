import { h } from 'vue'
import { ElMessageBox } from 'element-plus'
import LetterReply from './LetterReply.vue'
import '@/assets/styles/letter-reading.less'

export function confirmPublish(letter) {
  return ElMessageBox.confirm(
    h('div', { class: 'publish-check' }, [
      h('p', '访客将看到昵称、收信人、日期、心情标记及以下信件内容。回信可能提到便笺或旧记录中的私人细节，请先检查。'),
      h('div', { class: 'publish-scroll', tabindex: 0 }, [h(LetterReply, { letter, preview: true })])
    ]),
    '公开到故事墙', {
      customClass: 'publish-letter', confirmButtonText: '确认公开', cancelButtonText: '暂不公开'
    }
  )
}
