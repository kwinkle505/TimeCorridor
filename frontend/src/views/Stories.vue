<template>
  <div class="container community">
    <h1 class="page-title">故事墙</h1>
    <p class="page-subtitle">读一封公开信。共鸣只显示次数，收藏仅自己可见。</p>
    <div class="tools">
      <div class="tools">
        <button v-for="(label, key) in sorts" :key="key" class="choice" :aria-pressed="filters.sort === key" @click="filters.sort = key">{{ label }}</button>
        <button v-if="user" class="choice" :aria-pressed="filters.saved" @click="filters.saved = !filters.saved">我的收藏</button>
      </div>
      <router-link to="/write">写一封信</router-link>
    </div>
    <div class="filters" aria-label="筛选情绪">
      <button v-for="mood in moods" :key="mood" class="choice" :aria-pressed="filters.mood === mood" @click="filters.mood = mood">{{ mood || '全部心情' }}</button>
    </div>
    <el-input v-model="search" clearable maxlength="100" aria-label="搜索原信或回信" placeholder="搜索原信或回信" prefix-icon="el-icon-search" @keyup.enter="apply" @clear="apply" />
    <p v-if="loading" class="status" role="status">正在翻阅公开信…</p>
    <div v-else-if="failed" class="status">加载失败 <el-button @click="load()">重试</el-button></div>
    <div v-else-if="!total" class="status">{{ filters.saved ? '没有符合条件的收藏' : '没有找到故事' }} <el-button @click="reset">查看全部</el-button></div>
    <template v-else>
      <p class="results" role="status">{{ total }} 封信 · {{ likes }} 次共鸣</p>
      <div class="grid">
        <StoryCard v-for="post in posts" :key="post.id" :letter="post" :busy="pending.has(post.id)" @view="view" @react="react" />
      </div>
      <el-pagination v-if="total > size" class="paging" layout="prev,pager,next" :pager-count="5" :current-page="page" :page-size="size" :total="total" @current-change="changePage" />
    </template>
    <el-dialog :model-value="!!route.query.letter" title="公开信件" width="min(94vw, 680px)" top="6vh" @close="close">
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="!letter" role="status">正在拆信…</p>
      <article v-else class="reading">
        <header>致{{ letter.recipient || '未来' }} · {{ letter.write_date || letter.created_at?.slice(0,10) }}</header>
        <p v-if="letter.salutation">{{ letter.salutation }}</p>
        <p>{{ letter.content }}</p>
        <template v-if="letter.reply"><h3>十年后的回信</h3><p>{{ letter.reply }}</p></template>
        <PostActions :post="letter" :busy="pending.has(letter.id)" @react="react" />
        <el-button v-if="user && (user.id === letter.user_id || user.role === 'admin')" type="danger" plain @click="remove">删除信件</el-button>
      </article>
    </el-dialog>
  </div>
</template>
<script setup>
import { reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { letterApi, adminApi } from '@/api'
import { useCommunity } from '@/utils/useCommunity'
import StoryCard from '@/components/letter/StoryCard.vue'
import PostActions from '@/components/PostActions.vue'
import '@/assets/styles/community.less'

const moods = ['', '迷茫', '期待', '遗憾', '感恩', '焦虑', '幸福', '思念', '勇敢']
const sorts = { newest: '最新', hot: '最热' }
const filters = reactive({ sort: 'newest', saved: false, mood: '', q: '' })
const size = 12
const { user, posts, page, total, likes, loading, failed, pending, load, react } = useCommunity('story', filters, size)
const router = useRouter()
const route = useRoute()
const search = ref('')
const letter = ref(null)
const error = ref('')
let timer
function apply() {
  clearTimeout(timer)
  filters.q = search.value.trim()
}
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(apply, 300)
})
onBeforeUnmount(() => clearTimeout(timer))
function reset() {
  search.value = ''
  Object.assign(filters, { saved: false, mood: '', q: '' })
}
function changePage(n) {
  load(n)
  window.scrollTo(0, 0)
}
function view(id) {
  router.replace({ query: { ...route.query, letter: String(id) } })
}
function close() {
  router.replace({ query: { ...route.query, letter: undefined } })
}
let detailRequest = 0
function refreshDetail() {
  if (route.query.letter) openStory(route.query.letter)
}
onMounted(() => window.addEventListener('focus', refreshDetail))
onBeforeUnmount(() => window.removeEventListener('focus', refreshDetail))
watch(() => route.query.letter, openStory, { immediate: true })
async function openStory(id) {
  const request = ++detailRequest
  letter.value = null
  error.value = ''
  if (!id) return
  try {
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id)) throw new Error('信件不存在')
    const result = await letterApi.getLetter(id)
    if (!result.is_public) throw new Error('这封信已不再公开')
    if (request === detailRequest) letter.value = result
  } catch (err) {
    if (request === detailRequest) error.value = err.message || '无法打开信件'
  }
}
async function remove() {
  const post = letter.value
  try {
    await ElMessageBox.confirm('原信和回信都将永久删除。只想撤回公开，可去信箱设为私密。', '确定删除信件？', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
  } catch { return }
  try {
    await (user.value.id === post.user_id ? letterApi : adminApi).deleteLetter(post.id)
    close()
    load(page.value)
  } catch (err) { ElMessage.error(err.message || '删除失败') }
}
</script>
<style scoped>
.reading { padding: clamp(10px, 3vw, 26px); background: var(--paper); overflow-wrap: anywhere; color: var(--el-text-color-primary); }
.reading header, .reading h3 { color: var(--seal); font-size: 15px; margin-bottom: 18px; }
.reading h3 { border-top: 1px dashed var(--edge); padding-top: 22px; }
.reading p { white-space: pre-wrap; margin-bottom: 20px; font: 18px/2 'Songti SC', SimSun, serif; }
</style>
