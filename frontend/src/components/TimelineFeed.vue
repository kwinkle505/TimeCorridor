<template>
  <div class="feed" :class="{ picker: picking }">
    <div v-if="picking" class="search-tools">
      <el-input v-model="keyword" maxlength="60" clearable placeholder="搜索旧信和日记正文" aria-label="搜索回忆"
        @keydown.enter.stop.prevent="search" @clear="search" />
      <el-button @click="search">查找</el-button>
    </div>
    <template v-for="(entry, index) in entries" :key="entry.kind + entry.id">
      <h2 v-if="!picking && entry.day.slice(0, 7) !== entries[index - 1]?.day.slice(0, 7)">
        {{ entry.day.slice(0, 4) }} 年 {{ Number(entry.day.slice(5, 7)) }} 月
      </h2>
      <component :is="picking ? 'button' : RouterLink" class="event"
        v-bind="picking ? { type: 'button' } : { to: destination(entry) }"
        @click="picking && emit('pick', entry)">
        <span class="meta"><time>{{ entry.day }}</time> · {{ names[entry.kind] }}<span v-if="mode === 'anniversary'"> · {{ Number(today.slice(0,4)) - Number(entry.day.slice(0,4)) }} 年前</span></span>
        <strong>{{ entry.label || names[entry.kind] }}</strong>
        <span v-if="entry.excerpt" class="excerpt">{{ entry.excerpt }}</span>
        <span v-if="entry.due" class="meta">{{ entry.due }} {{ entry.kind === 'letter' ? '投递' : '起可开启' }}{{ entry.locked ? ' · 封存中' : entry.unread ? ' · 待拆封' : '' }}</span>
      </component>
    </template>
    <div class="status" role="status">
      <span v-if="busy">正在翻阅…</span>
      <el-button v-else-if="failed" @click="load">加载失败，点击重试</el-button>
      <template v-else-if="!entries.length">
        <p v-if="picking && applied">没有找到匹配的旧信或日记。</p>
        <p v-else-if="picking">还没有可以引用的旧信或日记。</p>
        <p v-else-if="mode === 'anniversary'">往年的 {{ today.slice(5).replace('-', ' 月 ') }} 日还没有记录。</p>
        <p v-else>长廊里还没有记录。</p>
        <router-link v-if="!picking" to="/write">写一封信 →</router-link>
      </template>
      <el-button v-else-if="more" @click="load">翻看更早的记录</el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useStore } from 'vuex'
import { RouterLink } from 'vue-router'
import { userApi, tokenStorage } from '@/api'

const props = defineProps({ mode: { type: String, required: true } })
const emit = defineEmits(['pick'])
const picking = props.mode === 'memory'
const store = useStore()
const session = store.state.auth.token
function checkSession() {
  if (session && session === store.state.auth.token && session === tokenStorage.getToken()) return true
  entries.value = []
  failed.value = true
  return false
}
const names = { letter: '信件', journal: '日记', capsule: '时光胶囊' }
const entries = ref([])
const today = ref('')
const busy = ref(false)
const failed = ref(false)
const more = ref(false)
const keyword = ref('')
const applied = ref('')
let request = 0
let page = 1
function search() {
  applied.value = keyword.value.trim()
  entries.value = []
  page = 1
  busy.value = false
  load()
}
function destination(entry) {
  if (entry.kind === 'letter') return { path: '/inbox', query: { letter: entry.id } }
  if (entry.kind === 'journal') return { path: '/journal', query: { day: entry.day } }
  return { path: '/capsule', query: { capsule: entry.id } }
}
async function load() {
  if (busy.value || !checkSession()) return
  const id = ++request
  busy.value = true
  failed.value = false
  try {
    const data = picking && applied.value
      ? await userApi.searchMemories(applied.value, page)
      : await userApi.getTimeline(props.mode, page)
    if (id !== request || !checkSession()) return
    entries.value.push(...data.list)
    today.value = data.today
    more.value = data.hasMore
    page++
  } catch {
    if (id === request) failed.value = true
  } finally {
    if (id === request) busy.value = false
  }
}
onMounted(() => {
  window.addEventListener('storage', checkSession)
  load()
})
onBeforeUnmount(() => {
  request++
  window.removeEventListener('storage', checkSession)
})
</script>

<style scoped lang="less">
.feed { --line: #ddcfc0; border-left: 1px solid var(--line); padding-left: 22px; margin-left: 6px; }
.dark-mode .feed { --line: #47505b; }
h2 { position: relative; font: bold 22px/1.6 Georgia, SimSun, serif; margin: 30px 0 14px; }
h2::before { content: ''; position: absolute; left: -28px; top: 12px; width: 10px; height: 10px; background: var(--seal); border-radius: 50%; }
.event { display: grid; width: 100%; padding: 18px; gap: 5px; margin-bottom: 12px; border-radius: 4px 14px 14px 14px; background: var(--paper); color: inherit; border: 1px solid var(--line); font: inherit; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
.event:hover, .event:focus-visible { border-color: var(--seal); }
.meta, .status a { color: var(--seal); font-size: 14px; }
.excerpt { white-space: pre-wrap; font: 16px/1.8 'Songti SC', SimSun, serif; }
.feed:not(.picker) .excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.status { text-align: center; padding: 10px; }
.picker { padding: 0; margin: 0; border: none; max-height: 45vh; overflow: auto; }
.search-tools { display: flex; gap: 6px; margin: 8px 0 12px; }
.picker .event { padding: 12px; }
</style>
