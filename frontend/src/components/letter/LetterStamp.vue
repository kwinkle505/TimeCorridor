<template>
  <svg viewBox="0 0 150 86" class="letter-stamp" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <g transform="rotate(5 112 43)">
      <rect x="79" y="6" width="64" height="74" fill="#fff7e5" stroke="#ccb894" stroke-width="3" stroke-dasharray="2 3" />
      <rect x="83" y="10" width="56" height="66" :fill="reply ? '#b7d3c9' : '#f2c497'" />
      <circle cx="119" cy="28" r="10" fill="#fff0c1" />
      <path d="M83 37L95 30 99 33 106 29 124 41 139 30V56H83Z" :fill="reply ? '#86b0a5' : '#d8996a'" />
      <path d="M83 37Q97 38 113 47L139 35V60H83Z" :fill="reply ? '#51887e' : '#ba704f'" />
      <path d="M83 51Q109 47 139 50V65H83Z" fill="#fff1ce" />
      <path d="M103 52H126M111 54H135M100 56H120" :stroke="reply ? '#86b0a5' : '#d8996a'" stroke-width="0.8" />
      <path d="M83 48Q94 47 118 60L139 53V76H83Z" :fill="reply ? '#325e59' : '#8a4935'" />
      <g fill="none" stroke="#314d48" stroke-linecap="round" stroke-width="1">
        <path d="M90 19q3 -1 5 2q1 -4 5 -4M100 23q2 0 3 2q2 -3 4 -3" />
      </g>
      <text x="111" y="71" text-anchor="middle" font-family="Georgia,serif" font-size="7" letter-spacing="1.7" fill="#fff4d7">TIME</text>
    </g>
    <g :stroke="ink" fill="none" opacity=".76" transform="rotate(-13 53 52)">
      <g stroke-width="1.1">
        <path v-for="y in [44,49,54,59]" :key="y" :d="'M3 ' + y + 'q6 -4 13 0t14 0m51 0q6 -4 13 0t14 0'" />
        <circle cx="55" cy="51" r="25" stroke-width="1.6" />
        <circle cx="55" cy="51" r="22" stroke-width=".65" />
        <path d="M35 45H75M35 57H75" />
      </g>
      <g :fill="ink" stroke="none" text-anchor="middle">
        <text x="55" y="42" font-size="7.5" font-family="SimSun,serif">时空回廊</text>
        <text x="55" y="55" font-size="10" font-family="Georgia,serif" letter-spacing="1.3">{{ year || '✦' }}</text>
        <path d="M52 63h6m-3 -3v6" :stroke="ink" />
      </g>
    </g>
  </svg>
</template>
<script setup>
import { computed } from 'vue'
import { useStore } from 'vuex'
const store = useStore()
const ink = computed(() => store.state.settings.darkMode ? '#f7bc94' : '#86412d')
defineProps({ reply: Boolean, year: String })
</script>
