<template>
  <article ref="paper" class="reply-paper" :class="{ original: !reply }" tabindex="-1">
    <header class="paper-header">
      <div>
        <span v-if="reply" class="paper-kind">{{ verified ? 'AI 回信' : '回信' }}</span>
        <span v-else class="paper-kind">原信<span v-if="date"> · {{ date }}</span></span>
        <h2>{{ heading }}</h2>
      </div>
      <LetterStamp :year="year" :reply="reply" />
    </header>
    <div class="reply-text">
      <p v-if="!reply && letter.salutation" class="greeting">{{ letter.salutation }}</p>
      <p class="prose">{{ body }}</p>
      <p v-if="signature" class="signature">{{ signature.slice(0, signature.lastIndexOf('于')) }}<span>{{ signature.slice(signature.lastIndexOf('于')) }}</span></p>
    </div>
    <div class="paper-end" aria-hidden="true"><i></i><span>时空回廊</span><i></i></div>
  </article>
</template>

<script setup>
import { computed, ref } from 'vue'
import LetterStamp from './LetterStamp.vue'

const props = defineProps({ letter: { type: Object, required: true }, reply: Boolean })
const paper = ref(null)
defineExpose({ paper })
const date = computed(() => props.letter.write_date || props.letter.writeDate || props.letter.created_at?.slice(0,10))
const verified = computed(() => props.letter.reply_source === 'ai')
// 只拆分服务端的固定落款。旧信的署名、日期和正文保持原样。
const signed = computed(() => props.reply && verified.value &&
  props.letter.reply?.match(/\n\n(—— (.+?)，于(\d{4})年\d{1,2}月\d{1,2}日)$/))
const signature = computed(() => signed.value?.[1] || '')
const year = computed(() => props.reply ? signed.value?.[3] : date.value?.match(/\d{4}/)?.[0])
const body = computed(() => {
  if (!props.reply) return props.letter.content
  return signed.value ? props.letter.reply.slice(0, signed.value.index) : props.letter.reply
})
const heading = computed(() => {
  if (!props.reply) return '致' + (props.letter.recipient || '未来')
  if (!verified.value) return '收到的回信'
  return signed.value ? '来自' + signed.value[2] : '十年后的来信'
})
</script>

<style scoped>
.reply-paper {
  --ink: #3c3129;
  --muted: #596e63;
  --stock: #fffaf0;
  --edge-ink: #e3d6bf;
  --rule: rgba(139,115,81,.13);
  --leading: 2.04em;
  position: relative;
  overflow-wrap: anywhere;
  color: var(--ink);
  background-color: var(--stock);
  background-image: linear-gradient(114deg, rgba(215,172,112,.06), transparent 46%, rgba(202,162,101,.07));
  padding: clamp(22px, 4.2vw, 48px) clamp(24px, 5vw, 56px) 26px;
  border: 1px solid var(--edge-ink);
  border-radius: 5px;
  box-shadow: 0 2px 3px #58391a0a, 0 12px 30px #58391a0d;
  scroll-margin-top: 88px;
  min-width: 0;
  outline: none;
}
.original { --stock: #fffdf8; --muted: #944930; }
.dark-mode .reply-paper {
  --ink: #f3e7d5;
  --muted: #afcfc2;
  --stock: #242c32;
  --edge-ink: #525250;
  --rule: rgba(218,208,194,.12);
}
.dark-mode .original { --stock: #282b30; --muted: #efb28e; }
.paper-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 26px; }
.paper-header > div { min-width: 0; }
.paper-kind { font-size: .82rem; color: var(--muted); letter-spacing: .08em; line-height: 1.65; }
.paper-header h2 { font: 600 clamp(1.25rem,2.3vw,1.6rem)/1.45 'Songti SC', SimSun, serif; color: var(--ink); margin: 6px 0 0; }
.letter-stamp { width: 142px; flex: none; max-width: 36%; align-self: flex-start; }
.reply-text {
  white-space: pre-wrap;
  font: clamp(1.0625rem,1.6vw,1.1875rem)/var(--leading) 'Songti SC', STSong, SimSun, serif;
  letter-spacing: .035em;
  background-size: 100% var(--leading);
  background-image: linear-gradient(to bottom,transparent calc(100% - 1px),var(--rule) 1px);
}
.reply-text p { font: inherit; margin: 0; color: inherit; }
.signature { text-align: right; padding-top: var(--leading); }
.signature span { display: inline-block; max-width: 100%; }
.paper-end { display: flex; align-items: center; gap: 14px; justify-content: center; margin-top: 32px; font: .75rem/1.5 'Songti SC',SimSun,serif; letter-spacing: .32em; color: var(--muted); }
.paper-end i { width: 30px; border-top: 1px solid var(--edge-ink); }
@media (max-width: 580px) {
  .reply-paper { padding: 22px 18px; --leading: 1.92em; }
  .paper-header { margin-bottom: 18px; }
  .paper-kind { letter-spacing: 0; }
  .letter-stamp { width: 102px; }
  .paper-end { margin-top: 25px; }
}
</style>
