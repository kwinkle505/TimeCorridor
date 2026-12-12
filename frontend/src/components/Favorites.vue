<template>
  <section class="favorites card">
    <h2>我的收藏</h2>
    <div class="filters">
      <button v-for="(label, key) in labels" :key="key" :aria-pressed="kind === key" @click="select(key)">{{ label }}</button>
    </div>
    <p v-if="loading" role="status">正在整理收藏…</p>
    <p v-else-if="failed" role="alert">暂时无法获取收藏 <el-button @click="load(page)">重试</el-button></p>
    <p v-else-if="!items.length">还没有这类收藏。</p>
    <ul v-else>
      <li v-for="item in items" :key="item.kind + item.id">
        <div>
          <small>{{ labels[item.kind] }}{{ item.label ? ' · ' + item.label : '' }}</small>
          <router-link v-if="item.kind === 'story'" :to="{ path: '/stories', query: { letter: item.id } }">{{ item.content }} →</router-link>
          <p v-else>{{ item.content }}</p>
        </div>
        <el-button link :disabled="removing" @click="remove(item)">取消收藏</el-button>
      </li>
    </ul>
    <el-pagination v-if="total > 6" :total="total" :page-size="6" :current-page="page" layout="prev, pager, next" :pager-count="5" @current-change="load" />
  </section>
</template>
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useStore } from 'vuex'
import { ElMessage } from 'element-plus'
import { userApi, letterApi, wallApi, quoteApi, tokenStorage } from '@/api'
const emit = defineEmits(['changed'])
const store = useStore()
const labels = { all: '全部', story: '故事', wall: '留言', quote: '句签' }
const items = ref([])
const kind = ref('all')
const page = ref(1)
const total = ref(0)
const loading = ref(true)
const failed = ref(false)
const removing = ref(false)
let request = 0
function select(key) {
  kind.value = key
  load(1)
}
async function load(n) {
  const id = ++request
  loading.value = true
  failed.value = false
  try {
    const data = await userApi.getFavorites(kind.value, n)
    if (id !== request) return
    if (!data.list.length && n > 1) return load(Math.max(1, Math.ceil(data.total / 6)))
    items.value = data.list
    page.value = n
    total.value = data.total
  } catch {
    if (id === request) failed.value = true
  } finally {
    if (id === request) loading.value = false
  }
}
async function remove(item) {
  if (removing.value) return
  if (store.state.auth.token !== tokenStorage.getToken()) return ElMessage.error('账号已变化，请刷新页面')
  removing.value = true
  try {
    if (item.kind === 'quote') {
      await quoteApi.removeFavorite(item.id)
      await store.dispatch('settings/syncCollectedQuotes')
      emit('changed')
    } else {
      await (item.kind === 'story' ? letterApi : wallApi).bookmark(item.id, false)
    }
    await load(page.value)
    ElMessage.success('已移出收藏')
  } catch (err) { ElMessage.error(err.message || '操作失败') }
  finally { removing.value = false }
}
const refresh = () => load(page.value)
onMounted(() => {
  refresh()
  window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => window.removeEventListener('focus', refresh))
</script>
<style scoped>
.favorites { margin-bottom: 24px; }
h2 { font-size: 21px; }
.filters { display: flex; gap: 6px; flex-wrap: wrap; margin: 16px 0; }
.filters button { background: transparent; color: inherit; font: inherit; font-size: 14px; padding: 8px 13px; border-radius: 24px; min-height: 40px; border: 1px solid var(--el-border-color); cursor: pointer; }
.filters button[aria-pressed=true] { background: var(--seal); color: var(--paper); }
li { display: flex; justify-content: space-between; flex-wrap: wrap; align-items: center; gap: 10px; border-top: 1px solid var(--el-border-color); padding: 12px 0; }
li > div { flex: 1 1 180px; overflow-wrap: anywhere; }
small { display: block; color: var(--seal); margin-bottom: 4px; }
li p, li a { color: inherit; white-space: pre-wrap; font: 17px/1.8 'Songti SC', SimSun, serif; }
li a:hover { text-decoration: underline; }
.el-pagination { justify-content: center; flex-wrap: wrap; }
</style>
