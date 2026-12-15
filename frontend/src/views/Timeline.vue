<template>
  <div class="container timeline">
    <h1 class="page-title">时光长廊</h1>
    <p class="page-subtitle">按日期翻看信件、日记和时光胶囊。</p>
    <div class="switcher" role="group" aria-label="时光长廊的日期范围">
      <button v-for="item in modes" :key="item.id" :aria-pressed="mode === item.id" @click="mode = item.id">{{ item.name }}</button>
    </div>
    <TimelineFeed :key="mode" :mode="mode" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import TimelineFeed from '@/components/TimelineFeed.vue'
const mode = ref('all')
const modes = [{ id: 'all', name: '全部时光' }, { id: 'anniversary', name: '那年今日' }]
</script>

<style scoped lang="less">
.timeline { max-width: 780px; padding-block: 38px 80px; }
.switcher { display: flex; justify-content: center; margin: 0 auto 28px; gap: 6px; }
.switcher button { padding: 10px 20px; font: inherit; border: 0; border-radius: 24px; cursor: pointer; color: inherit; background: transparent; }
.switcher [aria-pressed=true] { background: var(--tc-teal); color: var(--tc-on-teal); }
</style>
