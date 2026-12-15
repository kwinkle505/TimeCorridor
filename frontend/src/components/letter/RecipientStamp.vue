<template>
  <svg class="recipient-stamp" viewBox="0 0 120 84" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <rect width="120" height="84" :fill="moonlit ? '#234963' : sky" />
    <g v-if="moonlit" fill="#ffedb4">
      <path d="M80 7a14 14 0 1 0 12 20A15 15 0 0 1 80 7" />
      <path d="M18 11l1 4 4 1-4 1-1 4-1-4-4-1 4-1zm88 6 1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
      <circle cx="59" cy="8" r="1.6" /><circle cx="32" cy="6" r="1.2" /><circle cx="52" cy="28" r="1.2" />
    </g>
    <g v-else>
      <circle :cx="scene === '灯塔' ? 79 : 92" cy="23" r="13" fill="#ffedb4" />
      <path d="M-5 20q8-3 16-3 9-14 20 0l20 3zm74 11q17-3 25-3 11-11 18-2l12 2v3z" fill="#fffbea" opacity=".86" />
    </g>
    <path d="M0 47V30l13 4 12 7 12-1 14 4 12 1 17-4 9 1 22-9 9 1v13z" fill="#70999a" opacity=".65" />
    <path d="M0 46h120v38H0z" :fill="moonlit ? '#46758b' : '#5c9e9f'" />
    <path d="M0 46h120M86 50h13m-24 3h19m-9 3h18M2 54h13m6-2h12m-21 5h12" stroke="#fff5cf" stroke-width="1.5" />
    <path d="M0 67l26 2 21-5 23 4 32-5 18 2v19H0z" :fill="moonlit ? '#25556b' : '#387b81'" />
    <path v-if="!moonlit" d="M67 18q-3-3-6-2 4 0 6 4 1-5 7-7-6 1-7 5M55 25q-3-3-6-1 5 0 6 3 1-4 5-5-4 0-5 3" fill="#304b51" />
    <g v-if="scene === '屋舍'">
      <path d="M0 43l18-5 27 8 23 11 26 6 26 9v12H0z" fill="#6e885d" />
      <path d="M14 60V40l15-17 17 16v21z" fill="#ffebbc" />
      <path d="M46 39h26v21H46z" fill="#e7b578" />
      <path d="M53 31v-9h7v10" fill="#a85337" />
      <path d="M10 41l18-21h32l17 21H43L28 25 15 41z" fill="#b94e37" />
      <path d="M28 20h32l17 21H44z" fill="#de7351" />
      <path d="M26 60V46h7v14zM27 37v-5h5v5zm23 15v-6h6v6zm12 0v-6h6v6z" fill="#354c4c" />
      <path d="M0 55q15-10 22 7l16 3q0-16 21-8l4 4q14-13 24 2l33 10v11H0z" fill="#385e4e" />
      <path d="M28 60c4 9 46 6 51 24h-21C60 72 22 72 30 60" fill="#dfbc7a" />
    </g>
    <g v-else-if="scene === '双帆'">
      <path d="M10 64h54l-8 7H20zM73 54h38l-6 5H81z" fill="#2a505a" />
      <path d="M41 61V12m49 40V22" stroke="#684d39" stroke-width="1.4" />
      <path d="M39 13L14 60h25zM92 24v27h15z" fill="#fff8dd" />
      <path d="M44 26v34h16zM88 22L74 51h14z" fill="#d36647" />
      <path d="M39 13v5l-10-3zM91 22l8 2-8 2z" fill="#be5137" />
      <path d="M6 71l26 2 24-2 18 1m3-12h29l9-2m-95 19h24m11 2h14" stroke="#fcedc9" fill="none" stroke-width="1.6" />
    </g>
    <g v-else-if="scene === '花枝'">
      <path d="M0 64q32-19 61 0l39-3 20-9v32H0z" fill="#729056" />
      <path d="M56 88q3-38 25-54M58 87Q50 60 33 36m24 46-1-60m-5 59L16 55m45 29 37-28" fill="none" stroke="#224e49" stroke-width="2" />
      <path d="M59 82q11-19 24-17-6 12-24 17M50 71Q29 72 23 60q17-2 27 11M54 56Q44 45 46 38q10 4 8 18m5 0q-2-14 8-21 1 10-8 21M71 47q7-3 19-1-7 9-19 1" fill="#336553" />
      <g v-for="(flower,i) in ['translate(32 36) rotate(-20)','translate(55 22)','translate(80 32) scale(.87)','translate(94 53) scale(.67)','translate(16 52) scale(.57)']" :key="i" :transform="flower">
        <ellipse v-for="k in 8" :key="k" :transform="'rotate('+ k*45 +')'" cy="-8" rx="4.3" ry="7.8" :fill="i % 2 ? '#fff7db' : '#d66049'" />
        <circle r="4.6" fill="#f7bb58" />
        <circle r="2" fill="#a85b25" />
      </g>
    </g>
    <g v-else>
      <path d="M0 52l30-7 27 9 14 7 20 3 18 20H0z" fill="#435c53" />
      <path d="M12 50l30-2 24 10 12 7-40-4z" fill="#819654" />
      <path d="M28 53l3-31h12l4 31" fill="#fff5d3" />
      <path d="M30 31h14l1 7H29zm2-6v-9h10v9z" fill="#cd5744" />
      <path d="M26 23h22v3H26zm2-7 9-8 9 8zM35 53v-8h5v8z" fill="#263f45" />
      <path d="M34 18h6v4h-6z" fill="#ffeb9c" />
      <path d="M65 72h14l13 4h22m-12-8h18" stroke="#e0f0de" fill="none" />
    </g>
    <g v-if="scene === '屋舍' || scene === '灯塔'">
      <path d="M0 56q6 11 12 14l-1-9 10 10-1-6 8 10 11-6-2 8 18-3-6 10H0z" fill="#244b42" />
      <path d="M6 77l2-11m0 14 12-7m3 10 5-17m2 16 10-6" stroke="#9fab63" stroke-width="1.5" />
      <path d="M4 67l2-4 5 1-2 5zm13 6 3-3 4 2-3 3zm8-8 4-3 2 5-4 1zM37 76l3-4 4 3-5 3z" fill="#ffd881" />
    </g>
    <g v-if="moonlit">
      <rect width="120" height="84" fill="#123551" opacity=".13" />
      <path v-if="scene === '屋舍'" d="M27 37v-5h5v5zm23 15v-6h6v6zm12 0v-6h6v6z" fill="#ffdf89" />
      <path v-if="scene === '灯塔'" d="M34 18h6v4h-6zm6 0 80-11v25L40 22Z" fill="#fff2ac" opacity=".65" />
    </g>
  </svg>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({ scene: { type: String, required: true }, moonlit: Boolean })
const sky = computed(() => ({ 屋舍: '#f1c799', 双帆: '#a7d3dd', 花枝: '#f9d3b4', 灯塔: '#9ac9c8' })[props.scene])
</script>
