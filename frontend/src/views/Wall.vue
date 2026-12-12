<template>
  <div class="container community">
    <h1 class="page-title">留言墙</h1>
    <p class="page-subtitle">留言会公开，不显示账号。点赞只显示次数，收藏仅自己可见。</p>
    <div class="desk">
      <section class="sheet surprise">
        <h2>随机遇见</h2>
        <p v-if="drawing" role="status">正在抽取留言…</p>
        <p v-else-if="drawError">暂时无法加载留言</p>
        <template v-else-if="note">
          <p class="writing">{{ note.content }}</p>
          <small>{{ labels[note.type] || '留言' }}</small>
          <PostActions wall :post="note" :busy="pending.has(note.id)" @react="respond" />
        </template>
        <p v-else>这里还没有留言，写下第一句吧。</p>
        <button class="draw" :disabled="drawing" @click="draw(true)">{{ drawError ? '重试' : '换一条' }} ↻</button>
      </section>
      <section class="sheet">
        <h2>给陌生人的一张便笺</h2>
        <el-input v-model="content" type="textarea" :rows="3" maxlength="30" show-word-limit aria-label="留言正文" placeholder="写一句想让陌生人读到的话…" />
        <div class="filters" aria-label="发布类型">
          <button v-for="(label, key) in labels" :key="key" class="choice" :aria-pressed="kind === key" @click="kind = key">{{ label }}</button>
        </div>
        <div class="publish">
          <small>{{ remaining === null ? '每天最多 3 条' : '今天还可发布 ' + remaining + ' 条' }}</small>
          <el-button type="primary" :loading="sending" :disabled="!content.trim() || remaining === 0" @click="publish">发布留言</el-button>
        </div>
      </section>
    </div>
    <div class="tools">
      <h2>墙上的留言</h2>
      <div class="tools">
        <button class="choice" :aria-pressed="filters.sort === 'hot'" @click="filters.sort = 'hot'">最热</button>
        <button class="choice" :aria-pressed="filters.sort === 'newest'" @click="filters.sort = 'newest'">最新</button>
        <button class="choice" :aria-pressed="filters.saved" @click="filters.saved = !filters.saved">我的收藏</button>
      </div>
    </div>
    <div class="filters" aria-label="筛选留言">
      <button v-for="(label, key) in { '': '全部', ...labels }" :key="key" class="choice" :aria-pressed="filters.type === key" @click="filters.type = key">{{ label }}</button>
    </div>
    <p v-if="loading" class="status">正在加载留言…</p>
    <div v-else-if="failed" class="status">加载失败 <el-button @click="load()">重试</el-button></div>
    <p v-else-if="!total" class="status">{{ filters.saved ? '这里还没有收藏的留言' : '还没有这类留言' }}</p>
    <template v-else>
      <div class="grid">
        <article v-for="post in posts" :key="post.id" class="sheet">
          <small>{{ labels[post.type] || '留言' }} · {{ post.created_at?.slice(0,10) }}</small>
          <p class="writing">{{ post.content }}</p>
          <PostActions wall :post="post" :busy="pending.has(post.id)" @react="respond" />
        </article>
      </div>
      <el-pagination v-if="total > size" class="paging" layout="prev,pager,next" :pager-count="5" :current-page="page" :total="total" :page-size="size" @current-change="load" />
    </template>
  </div>
</template>
<script setup>
import { onMounted, onBeforeUnmount, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { wallApi, tokenStorage } from '@/api'
import { useStore } from 'vuex'
import { useCommunity } from '@/utils/useCommunity'
import PostActions from '@/components/PostActions.vue'
import '@/assets/styles/community.less'

const labels = { encourage: '鼓励', remind: '提醒', share: '分享', question: '提问', reflect: '感悟', thanks: '感恩', memory: '回忆' }
const filters = reactive({ saved: false, sort: 'hot', type: '' })
const size = 12
const store = useStore()
const { posts, total, page, loading, failed, pending, load, react } = useCommunity('wall', filters, size)
const content = ref('')
const kind = ref('encourage')
const sending = ref(false)
const remaining = ref(null)
const drawing = ref(false)
const drawError = ref(false)
const note = ref(null)
let timer
let quotaRequest = 0
async function quota() {
  const key = ++quotaRequest
  try {
    const result = await wallApi.getMyQuota()
    if (key === quotaRequest) remaining.value = result.remaining
  } catch { if (key === quotaRequest) remaining.value = null }
}
function refresh() {
  quota()
  clearTimeout(timer)
  const now = new Date()
  timer = setTimeout(refresh, new Date(now).setHours(24,0,0,100) - now.getTime())
}
onMounted(() => {
  draw()
  refresh()
  window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('focus', refresh)
})
async function draw(skip = false) {
  if (drawing.value) return
  drawing.value = true
  drawError.value = false
  try {
    const data = await wallApi.getMessages({ sort: 'random', size: 1, skip: skip ? note.value?.id : undefined })
    if (!data.list.length && skip && note.value) ElMessage.info('暂时只有这一条留言')
    else note.value = data.list[0] || null
  } catch { drawError.value = true }
  finally { drawing.value = false }
}
async function respond(post, action) {
  const patch = await react(post, action)
  if (patch && note.value?.id === post.id) Object.assign(note.value, patch)
}
async function publish() {
  if (!content.value.trim() || sending.value || remaining.value === 0) return
  if (tokenStorage.getToken() !== store.state.auth.token) return ElMessage.error('账号已变化，请刷新页面')
  sending.value = true
  const text = content.value
  try {
    const result = await wallApi.postMessage({ content: text.trim(), type: kind.value })
    quotaRequest++
    remaining.value = result.remaining
    if (content.value === text) content.value = ''
    if (filters.sort === 'newest' && !filters.saved && !filters.type) load()
    else Object.assign(filters, { sort: 'newest', saved: false, type: '' })
    if (!note.value) draw()
    ElMessage.success('留言已发布')
  } catch (err) {
    ElMessage.error(err.message || '发布失败')
    quota()
  } finally { sending.value = false }
}
</script>
<style scoped>
.desk { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-bottom: 36px; }
.sheet { background: var(--paper); border: 1px solid var(--edge); padding: 20px; border-radius: 5px 5px 22px 5px; display: flex; flex-direction: column; overflow-wrap: anywhere; }
h2 { color: inherit; font: bold 21px/1.5 'Songti SC', SimSun, serif; }
.sheet h2 { margin-bottom: 18px; }
.surprise { align-items: center; justify-content: center; text-align: center; background: linear-gradient(130deg, #d3a2631a, transparent), var(--paper); }
.writing { font: 18px/1.85 'Songti SC', SimSun, serif; white-space: pre-wrap; margin: 16px 0; }
.grid .writing { flex: 1; }
.surprise .writing { font-size: 22px; }
small, .draw { color: var(--seal); }
.draw { cursor: pointer; min-height: 42px; background: transparent; border: none; font-size: 15px; }
.publish { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: space-between; margin-top: auto; }
@media (max-width: 720px) { .desk { grid-template-columns: minmax(0, 1fr); } }
</style>
