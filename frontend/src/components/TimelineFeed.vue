<template>
  <div class="feed" :class="{ picker: picking, populated: entries.length }">
    <div v-if="picking" class="search-tools">
      <el-input v-model="keyword" maxlength="60" clearable placeholder="搜索旧信和日记正文" aria-label="搜索回忆"
        @keydown.enter.stop.prevent="search" @clear="search" />
      <el-button @click="search">查找</el-button>
    </div>
    <template v-for="(entry, index) in entries" :key="entry.kind + entry.id">
      <h2 v-if="!picking && entry.day.slice(0, 7) !== entries[index - 1]?.day.slice(0, 7)">
        {{ entry.day.slice(0, 4) }} 年 {{ Number(entry.day.slice(5, 7)) }} 月
      </h2>
      <component :is="picking ? 'button' : RouterLink" class="event" :class="entry.kind"
        v-bind="picking ? { type: 'button', disabled: !entry.canAttach } : { to: destination(entry) }"
        @click="picking && emit('pick', entry)">
        <time v-if="!picking && entry.day !== entries[index - 1]?.day" class="postmark" :datetime="entry.day" :aria-label="entry.day">
          {{ entry.day.slice(-2) }}<small>日</small>
        </time>
        <time v-else-if="!picking" class="same-day" :datetime="entry.day" :aria-label="entry.day" :title="entry.day"></time>
        <span class="meta">
          <time v-if="picking" :datetime="entry.day">{{ entry.day }} · </time>
          <AppIcon v-else :name="icons[entry.kind]" />
          {{ names[entry.kind] }}
          <span v-if="picking"> · {{ entry.canAttach ? '选这段' : '仅翻阅' }}</span>
          <span v-if="mode === 'anniversary'"> · {{ Number(today.slice(0,4)) - Number(entry.day.slice(0,4)) }} 年前</span>
          <AppIcon v-if="!picking" class="entry-link" name="el-icon-right" />
        </span>
        <strong>{{ !picking && entry.kind === 'letter' && entry.label ? '写给' + entry.label : entry.label || names[entry.kind] }}</strong>
        <span v-if="entry.excerpt" class="excerpt">{{ entry.excerpt }}</span>
        <span v-if="entry.due" class="due" :class="{ arrived: entry.unread }">
          <AppIcon v-if="entry.locked" name="el-icon-lock" />
          {{ entry.due }} {{ entry.kind === 'letter' ? '投递' : '起可开启' }}{{ entry.locked ? ' · 封存中' : entry.unread ? ' · 待拆封' : '' }}
        </span>
      </component>
    </template>
    <div class="status" role="status">
      <span v-if="busy">正在翻阅…</span>
      <el-button v-else-if="failed" @click="load">加载失败，点击重试</el-button>
      <template v-else-if="!entries.length">
        <p v-if="picking && applied">没有找到匹配的旧信或日记。</p>
        <p v-else-if="picking">还没有可以引用的旧信或日记。</p>
        <div v-else class="first-day">
          <PaperBoat />
          <p v-if="mode === 'anniversary'">往年的 {{ today.slice(5).replace('-', ' 月 ') }} 日还没有记录。</p>
          <p v-else>长廊里还没有记录</p>
          <router-link to="/write">写一封信</router-link>
          <router-link to="/journal">记下今天</router-link>
        </div>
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
import PaperBoat from '@/components/common/PaperBoat.vue'

const props = defineProps({ mode: { type: String, required: true }, recipient: String, salutation: String })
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
const icons = { letter: 'el-icon-message', journal: 'el-icon-notebook-2', capsule: 'el-icon-box' }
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
    const data = picking
      ? await userApi.searchMemories(applied.value, page, props.recipient, props.salutation)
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
.feed { --line: var(--tc-edge); --gutter: 46px; }
.picker .event:disabled { cursor: default; opacity: 1; color: inherit; }
.feed.populated:not(.picker) {
  border-left: 1px solid var(--line);
  padding-left: var(--gutter);
  margin-left: 25px;
}
.first-day { padding: 16px 0; }
.first-day p { font: 600 20px/1.6 var(--tc-serif); color: var(--tc-ink); text-wrap: balance; }
.first-day a { display: inline-block; padding: 12px; text-decoration: underline; text-underline-offset: 4px; }
h2 { position: relative; display: flex; align-items: center; gap: 18px; font: bold 23px/1.6 Georgia, var(--tc-serif); margin: 34px 0 18px; }
h2::before { content: ''; position: absolute; left: calc(-1 * var(--gutter) - 6px); width: 11px; height: 11px; background: var(--seal); transform: rotate(45deg); outline: 4px solid var(--tc-page); }
h2::after { content: ''; flex: 1; border-top: 1px dashed var(--line); }
.event {
  display: grid; position: relative; min-width: 0; width: 100%; padding: 18px 24px;
  gap: 5px; margin-bottom: 14px; border-radius: 4px 10px 10px;
  background: var(--paper); color: inherit; border: 1px solid var(--line);
  font: inherit; text-align: left; cursor: pointer; overflow-wrap: anywhere;
}
.postmark, .same-day {
  position: absolute;
  left: calc(-1 * var(--gutter) - 1.5px);
  top: 29px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--tc-page);
  color: var(--tc-teal);
}
.postmark {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  width: 48px; height: 48px; border: 3px double currentColor;
  font: 600 18px/1 Georgia, serif;
  outline: 4px solid var(--tc-page);
}
.postmark small { font: 11px/1.3 var(--tc-serif); }
.same-day { width: 9px; height: 9px; border: 2px solid currentColor; }
.event:hover, .event:focus-visible { border-color: var(--tc-teal); }
.meta, .status a, .due { color: var(--tc-teal); font-size: 14px; }
.meta { display: flex; gap: 6px; align-items: center; }
.entry-link { margin-left: auto; font-size: 17px; }
.journal .meta { color: var(--seal); }
.capsule .meta { color: color-mix(in srgb, #4887b0, var(--tc-ink) 60%); }
.feed:not(.picker) strong { color: var(--tc-ink); font: 600 19px/1.6 var(--tc-serif); }
.due { color: var(--tc-muted); }
.due.arrived { color: var(--seal); }
.due .app-icon { vertical-align: -.12em; }
.excerpt { white-space: pre-wrap; font: 16px/1.8 var(--tc-serif); }
.feed:not(.picker) .excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.status { text-align: center; padding: 10px; }
.picker { padding: 0; margin: 0; border: none; max-height: 45vh; overflow: auto; }
.search-tools { display: flex; gap: 6px; margin: 8px 0 12px; }
.picker .event { padding: 12px; }
@media (max-width: 560px) {
  .feed.populated:not(.picker) { --gutter: 30px; margin-left: 18px; }
  .postmark { width: 37px; height: 37px; font-size: 16px; }
  .postmark small { display: none; }
  .event { padding: 14px; }
  .meta, .due { font-size: 13px; }
  .feed:not(.picker) strong { font-size: 17px; }
}
</style>
