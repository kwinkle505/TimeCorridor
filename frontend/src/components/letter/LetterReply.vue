<template>
  <div class="letter-reply" :class="{ opening, comparing: fresh && compare }" @focusin="opening = false" @pointerdown="opening = false">
    <div v-if="opening" class="arrival" aria-hidden="true" @animationend.self="opening = false">
      <div class="envelope">
        <span class="flap"></span>
        <span class="sheet"></span>
        <span class="pocket"></span>
        <span class="wax">信</span>
      </div>
    </div>
    <div v-if="fresh || (letter.reply && !preview)" class="reader-tools">
      <span v-if="fresh" role="status">已存入信箱 · {{ letter.isPublic ? (letter.reply_shareable ? '已公开' : '仅原信公开') : '仅自己可见' }}</span>
      <span v-else>{{ story ? '公开信件' : letter.is_public ? (letter.reply_shareable ? '已公开' : '仅原信公开') : '仅自己可见' }}</span>
      <button v-if="fresh" class="compare" :aria-expanded="compare" @click="compare = !compare">
        <AppIcon name="el-icon-message" />{{ compare ? '收起原信' : '对照原信' }}
      </button>
      <button v-if="!fresh || compare" class="jump" @click="jump(replyPage)">读回信 ↓</button>
    </div>
    <div class="pages">
      <LetterPaper v-if="!fresh || compare" ref="originalPage" :letter="letter" />
      <LetterPaper v-if="letter.reply" ref="replyPage" :letter="letter" reply />
    </div>
    <div v-if="!preview && letter.reply" class="paper-actions">
      <button v-if="!fresh || compare" class="jump" @click="jump(originalPage)">回到原信 ↑</button>
      <template v-if="!story">
        <button :disabled="savingImage" @click="saveImage"><AppIcon name="el-icon-camera" />{{ savingImage ? '正在存图' : '保存图片' }}</button>
        <button @click="handleCopy"><AppIcon name="el-icon-document-copy" />复制回信</button>
        <button v-if="fresh && !letter.isPublic" @click="$emit('share')"><AppIcon name="el-icon-share" />分享到故事墙</button>
      </template>
    </div>
    <div v-if="fresh" class="reply-actions">
      <router-link class="inbox-link" :to="{ name: 'Inbox', query: { letter: String(letter.id) } }">
        去信箱查看 <AppIcon name="el-icon-arrow-right" />
      </router-link>
      <button class="write-again" @click="$emit('reset')"><AppIcon name="el-icon-edit" />再写一封</button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { copyToClipboard } from '@/utils/helpers'
import LetterPaper from './LetterPaper.vue'

const props = defineProps({ letter: { type: Object, required: true }, fresh: Boolean, story: Boolean, preview: Boolean })
defineEmits(['share', 'reset'])
const originalPage = ref(null)
const replyPage = ref(null)
const compare = ref(false)
const savingImage = ref(false)
const opening = ref(props.fresh && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)

function jump(page) {
  page.paper.focus({ preventScroll: true })
  page.paper.scrollIntoView({ block: 'start' })
}

async function saveImage() {
  if (savingImage.value) return
  const paper = replyPage.value.paper
  savingImage.value = true
  try {
    const { default: renderCanvas } = await import('html2canvas')
    if (!paper.isConnected) return
    const scale = Math.min(2, 15000 / paper.offsetHeight, Math.sqrt(15000000 / (paper.offsetHeight * paper.offsetWidth)))
    const canvas = await renderCanvas(paper, {
      backgroundColor: null, scale, logging: false,
      onclone: (_, clonedPaper) => {
        clonedPaper.style.animation = 'none'
        clonedPaper.style.boxShadow = 'none'
        clonedPaper.querySelector('.reply-text').style.backgroundImage = 'none'
        // 信箱弹窗只露出部分长信，导出时解除祖先的滚动裁剪。
        for (let node = clonedPaper.parentElement; node; node = node.parentElement) {
          node.style.overflow = 'visible'
          node.style.animation = 'none'
        }
      }
    })
    const link = document.createElement('a')
    link.download = '时空回廊回信_' + Date.now() + '.png'
    link.href = canvas.toDataURL('image/png')
    if (link.href === 'data:,') throw new Error()
    link.click()
  } catch {
    ElMessage.error('保存图片失败，请重试')
  } finally {
    savingImage.value = false
  }
}
async function handleCopy() {
  if (await copyToClipboard(props.letter.reply)) ElMessage.success('回信已复制')
  else ElMessage.error('复制失败，请重试')
}
</script>

<style scoped>
.letter-reply { position: relative; max-width: 720px; margin: 0 auto; min-width: 0; }
.letter-reply.comparing { max-width: 1120px; }
.pages { display: grid; grid-template-columns: minmax(0,1fr); gap: 20px; align-items: start; }
.reader-tools, .paper-actions, .reply-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 20px; }
.reader-tools { color: var(--tc-teal); font-size: .875rem; margin-bottom: 8px; gap: 0 14px; }
.reader-tools > span { margin-right: auto; color: var(--tc-muted); }
.letter-reply button, .inbox-link {
  font: inherit; min-height: 44px; border: 0; color: inherit; background: transparent; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
}
.letter-reply button:not(.write-again):hover, .inbox-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.paper-actions { margin-top: 10px; color: var(--tc-teal); font-size: .875rem; }
.reply-actions { margin: 18px auto; color: var(--tc-teal); gap: 10px 26px; font-size: .94rem; }
.reply-actions .write-again { background: var(--tc-teal); border-radius: 24px; padding: 0 22px; color: var(--tc-on-teal); }
.reply-actions .write-again:hover { filter: brightness(1.08); }
@media (min-width: 900px) {
  .comparing .pages { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .comparing .jump { display: none; }
  .comparing .reply-paper { padding: 32px; }
}
@media (max-width: 480px) {
  .paper-actions { gap: 0 14px; }
  .reader-tools { gap: 0 8px; font-size: .8125rem; }
  .reader-tools .jump { margin-left: auto; }
  .comparing .reader-tools > span { flex-basis: 100%; }
}
.arrival { display: none; }
@media (prefers-reduced-motion: no-preference) {
  .arrival { display: grid; place-items: center; position: absolute; inset: 0 0 auto; height: 320px; pointer-events: none; animation: arrive 1350ms both; z-index: 1; }
  .envelope { width: 208px; height: 130px; position: relative; background: #b87c53; box-shadow: 0 16px 26px #512c1933; perspective: 700px; }
  .envelope span:not(.wax) { position: absolute; inset: 0; }
  .flap { background: linear-gradient(#f7dfbc,#d9b88a); clip-path: polygon(0 0, 100% 0, 50% 65%); transform-origin: top; animation: lift 520ms 240ms ease-in-out both; }
  .wax { position: absolute; top: 60%; left: 50%; transform: translate(-50%,-50%) rotate(-9deg); z-index: 3; border: 3px double #e0a88a; border-radius: 50%; background: #973f2d; color: #ffe2bb; width: 36px; text-align: center; font: 17px/30px SimSun,serif; animation: unseal 260ms 160ms ease-out both; }
  .sheet { margin: 8px 12px; border: 8px solid #fff9ed; background: repeating-linear-gradient(#fff9ed 0 14px, #decdb4 14px 15px); animation: pull 500ms 590ms ease-out both; }
  .pocket { background: linear-gradient(32deg, #eac49c 49%, #f4d6b3 50%); clip-path: polygon(0 0, 50% 59%, 100% 0, 100% 100%, 0 100%); }
  .opening > :not(.arrival) { animation: reveal-letter 370ms 940ms ease-out backwards; }
}
@keyframes unseal { to { transform: translate(-50%,-80%) rotate(5deg) scale(1.18); opacity: 0; } }
@keyframes lift { 0% { transform: rotateX(0); z-index: 2; } 49% { z-index: 2; } 50% { z-index: 0; } 100% { transform: rotateX(180deg); z-index: 0; } }
@keyframes pull { to { transform: translateY(-78px); } }
@keyframes arrive {
  0% { transform: translateY(22px); opacity: 0; }
  20%, 66% { transform: translateY(0); opacity: 1; }
  92%, 100% { transform: translateY(26px); opacity: 0; visibility: hidden; }
}
@keyframes reveal-letter { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
</style>
