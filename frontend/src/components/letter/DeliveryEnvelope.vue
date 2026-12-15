<template>
  <section class="envelope" :aria-busy="opening">
    <header>
      <div class="posted">封存于<strong>{{ sent }}</strong></div>
      <LetterStamp :recipient="letter.recipient" :year="sent.match(/\d{4}/)?.[0]" />
    </header>
    <h2>致{{ letter.recipient || '未来' }}</h2>
    <p class="arrival"><time :datetime="letter.deliver_on">{{ letter.deliver_on }}</time> {{ letter.locked ? '送达信箱' : '已送达' }}</p>
    <div class="fold" aria-hidden="true"><span>信</span></div>
    <p v-if="letter.locked" class="waiting">等约定的那天，再来拆开它。</p>
    <template v-else>
      <button type="button" :disabled="opening" @click="$emit('open')">
        {{ opening ? '正在拆封…' : error ? '重新拆开' : '拆开这封信' }}
      </button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </template>
  </section>
</template>

<script setup>
import LetterStamp from './LetterStamp.vue'
defineProps({
  letter: { type: Object, required: true },
  sent: { type: String, required: true },
  opening: Boolean,
  error: String
})
defineEmits(['open'])
</script>

<style scoped>
.envelope {
  --edge: #dac6a9;
  --stock: #fff9ed;
  --ink: var(--tc-ink);
  --pocket: #c5965517;
  text-align: center;
  color: var(--ink);
  background: var(--stock);
  border: 1px solid var(--edge);
  border-radius: 5px;
  box-shadow: 0 4px 8px #35220c0c;
  overflow-wrap: anywhere;
  overflow: clip;
  padding-bottom: 26px;
  position: relative;
  isolation: isolate;
}
.dark-mode .envelope {
  --edge: var(--tc-edge);
  --stock: var(--tc-paper);
  --pocket: #070e2330;
}
header { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 20px 6% 0; }
.posted { text-align: left; font-size: 13px; letter-spacing: .08em; color: var(--seal); }
.posted strong { display: block; font: 16px/1.7 Georgia, var(--tc-serif); letter-spacing: normal; }
.letter-stamp { width: min(37%, 136px); flex: none; }
h2 { font: 600 clamp(21px, 4vw, 28px)/1.55 var(--tc-serif); margin: 20px 8% 8px; color: var(--ink); }
.arrival, .waiting { font-size: 14px; margin: 0 12px; }
.arrival time { font: 16px Georgia, serif; margin-right: 4px; }
.fold { position: relative; margin: 22px auto; }
.fold::before, .fold::after {
  content: ''; position: absolute; z-index: -1; top: 50%; width: 50%; height: 240px;
  border-top: 1px solid var(--edge); background: var(--pocket);
}
.fold::before { right: 50%; transform: skewY(10deg); transform-origin: top right; }
.fold::after { left: 50%; transform: skewY(-10deg); transform-origin: top left; }
.fold span {
  display: inline-grid; place-items: center; width: 46px; height: 46px;
  border-radius: 49% 52% 46% 51%; background: #993d29; color: #ffe6be;
  font: 21px 'Songti SC', SimSun, serif; transform: rotate(-8deg);
  border: 3px solid #882f1f; outline: 1px solid #e09762; outline-offset: -6px;
  box-shadow: 0 3px 5px #53331f40, inset 1px 2px 4px #cf633e;
}
button {
  font: inherit; border-radius: 24px; padding: 10px 28px; min-height: 44px;
  background: var(--tc-teal); color: var(--tc-on-teal); border: none; cursor: pointer;
}
button:focus-visible { outline: 2px solid var(--seal); outline-offset: 4px; }
button:hover { filter: brightness(1.1); }
button:disabled { cursor: wait; }
.error { margin: 10px 12px 0; color: var(--seal); }
</style>
