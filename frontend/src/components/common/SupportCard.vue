<template>
  <section ref="card" class="support" role="region" aria-label="即时帮助" tabindex="-1">
    <div class="support-head">
      <strong>{{ heading }}</strong>
      <button type="button" @click="$emit('close')">{{ letter ? '回到信纸' : '收起' }}</button>
    </div>
    <p v-if="level" role="alert">{{ supportText[level] }}</p>
    <p v-else>如果担心自己会受伤，请去有人陪伴的安全地方，联系一个信任的人，或向医护人员求助。</p>
    <div class="numbers">
      <p>若已受伤或眼下有危险，请立即拨打当地紧急电话，或前往最近的急诊。</p>
      <p>在中国大陆，可以拨打</p>
      <div class="calls">
        <a href="tel:120" aria-label="中国大陆医疗急救，拨打 120">120 · 医疗急救</a>
        <a href="tel:110" aria-label="中国大陆紧急报警，拨打 110">110 · 紧急报警</a>
      </div>
      <p>其他地区请使用当地紧急号码。</p>
    </div>
    <p v-if="letter && level">这封信还在编辑器里，尚未寄出或公开。</p>
    <slot />
    <p class="note">本站不会代你报警或联系他人。AI 生成的内容不能替代专业帮助。</p>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { supportText } from '../../../../shared/support.mjs'

const props = defineProps({ level: String, letter: Boolean })
defineEmits(['close'])
const card = ref(null)
const heading = computed(() => {
  if (props.level === 'emergency') return '现在就联系身边的人和急救服务'
  if (!props.level || ['other', 'fallback'].includes(props.level)) return '即时帮助'
  return '此刻，不必独自撑着'
})
onMounted(() => {
  card.value?.focus({ preventScroll: true })
  card.value?.scrollIntoView({ block: 'center' })
})
</script>

<style lang="less" scoped>
.support {
  margin: 16px auto;
  max-width: 720px;
  padding: clamp(16px, 3vw, 26px);
  border-radius: 12px;
  color: var(--tc-ink);
  background: color-mix(in srgb, var(--tc-teal) 6%, var(--tc-paper));
  border: 1px solid var(--tc-edge);
  border-left: 4px solid var(--tc-teal);
  line-height: 1.75;
  font-size: 15px;
  text-align: left;
  scroll-margin: 85px 0 18px;
}
.support-head, .calls { display: flex; gap: 8px 14px; align-items: center; flex-wrap: wrap; }
.support-head { justify-content: space-between; }
.support-head strong { font: 600 20px/1.5 var(--tc-serif); }
.support-head button {
  border: 0; background: transparent; padding: 0 6px; min-width: 44px; min-height: 44px;
  color: var(--tc-teal); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 4px;
}
.support:focus-visible { outline: 2px solid var(--tc-teal); outline-offset: 3px; }
p { margin: 6px 0; color: inherit; }
.numbers { margin: 12px 0; padding: 10px 14px; border-radius: 8px; background: var(--tc-paper); }
.calls a { padding: 9px 14px; min-height: 44px; background: var(--tc-teal); color: var(--tc-on-teal); border-radius: 8px; font-weight: 600; }
.note { font-size: 13px; color: var(--tc-muted); }
</style>
