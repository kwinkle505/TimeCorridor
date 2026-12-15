<template>
  <div class="container community stories">
    <h1 class="page-title">故事墙</h1>
    <p class="page-subtitle">读一封公开信。共鸣只显示次数，收藏仅自己可见。</p>
    <div class="tools">
      <div class="order" role="group" aria-label="排序与收藏">
        <button v-for="(label, key) in sorts" :key="key" class="choice" :aria-pressed="filters.sort === key" @click="filters.sort = key">{{ label }}</button>
        <button v-if="user" class="choice saved" :aria-pressed="filters.saved" @click="filters.saved = !filters.saved"><AppIcon :name="filters.saved ? 'el-icon-star-on' : 'el-icon-star-off'" />我的收藏</button>
      </div>
      <el-input v-model="search" clearable maxlength="100" aria-label="搜索原信或回信" placeholder="搜索原信或回信" prefix-icon="el-icon-search" @keyup.enter="apply" @clear="apply" />
      <router-link to="/write"><AppIcon name="el-icon-edit-outline" />写一封信</router-link>
    </div>
    <div class="filters" role="group" aria-label="筛选情绪">
      <button v-for="mood in moods" :key="mood" class="choice" :aria-pressed="filters.mood === mood" @click="filters.mood = mood">{{ mood || '全部心情' }}</button>
    </div>
    <p v-if="loading" class="status" role="status">正在翻阅公开信…</p>
    <div v-else-if="failed" class="status">加载失败 <el-button @click="load()">重试</el-button></div>
    <div v-else-if="!total" class="status" role="status">
      <template v-if="filters.q || filters.mood || filters.saved">
        {{ filters.saved ? '没有符合条件的收藏' : '没有找到符合条件的信' }}
        <el-button @click="reset">查看全部</el-button>
      </template>
      <div v-else class="first-story">
        <PaperBoat />
        <h2>还没有公开来信</h2>
        <p>只有写信人愿意公开的信，才会出现在这里。</p>
      </div>
    </div>
    <template v-else>
      <p class="results" role="status">{{ total }} 封信 <span>·</span> {{ likes }} 次共鸣</p>
      <div class="grid">
        <StoryCard v-for="post in posts" :key="post.id" :letter="post" :busy="pending.has(post.id)" @view="view" @react="react" />
      </div>
      <el-pagination v-if="total > size" class="paging" layout="prev,pager,next" :pager-count="5" :current-page="page" :page-size="size" :total="total" @current-change="changePage" />
    </template>
    <el-dialog :model-value="!!route.query.letter" title="故事墙" class="letter-dialog" width="min(96vw, 768px)" destroy-on-close @close="close">
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="!letter" role="status">正在拆信…</p>
      <article v-else :key="letter.id">
        <LetterReply :letter="letter" story />
        <div class="letter-actions">
          <PostActions :post="letter" :busy="pending.has(letter.id)" @react="react" />
          <router-link v-if="user && user.id === letter.user_id" :to="{ name: 'Inbox', query: { letter: String(letter.id) } }">在信箱中管理 →</router-link>
          <router-link v-else-if="user?.role === 'admin'" :to="{ path: '/admin', query: { letter: String(letter.id) } }">前往后台审核 →</router-link>
        </div>
      </article>
    </el-dialog>
  </div>
</template>
<script setup>
import { reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LetterReply from '@/components/letter/LetterReply.vue'
import '@/assets/styles/letter-reading.less'
import { letterApi } from '@/api'
import { useCommunity } from '@/utils/useCommunity'
import StoryCard from '@/components/letter/StoryCard.vue'
import PaperBoat from '@/components/common/PaperBoat.vue'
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
</script>

<style scoped>
.first-story { text-align: center; text-wrap: balance; }
.first-story h2 { margin-bottom: 8px; font-size: 21px; }
.first-story p { font-size: 14px; }
</style>
