import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { useStore } from 'vuex'
import { ElMessage } from 'element-plus'
import { letterApi, wallApi, tokenStorage } from '@/api'

export function useCommunity(kind, filters, size) {
  const store = useStore()
  const user = computed(() => store.state.auth.user)
  const story = kind === 'story'
  const api = story ? letterApi : wallApi
  const posts = ref([])
  const page = ref(1)
  const total = ref(0)
  const likes = ref(0)
  const loading = ref(true)
  const failed = ref(false)
  const pending = ref(new Set())
  let request = 0
  async function load(number = 1, quiet = false) {
    const key = ++request
    loading.value = !quiet || !posts.value.length
    failed.value = false
    try {
      const params = { ...filters, saved: filters.saved ? 1 : 0, page: number, size }
      const data = await (story ? api.getPublicLetters(params) : api.getMessages(params))
      if (key !== request) return
      if (!data.list.length && number > 1) return load(Math.max(1, Math.ceil(data.total / size)))
      posts.value = data.list
      total.value = data.total
      likes.value = data.totalLikes
      page.value = number
    } catch {
      if (key === request) failed.value = true
    } finally {
      if (key === request) loading.value = false
    }
  }
  async function react(post, action) {
    if (!user.value) return ElMessage.info('登录后可以共鸣和收藏')
    if (tokenStorage.getToken() !== store.state.auth.token) return ElMessage.error('账号已变化，请刷新页面')
    if (pending.value.has(post.id)) return
    const start = request
    pending.value.add(post.id)
    try {
      const result = action === 'save'
        ? await api.bookmark(post.id, !post.saved)
        : await (story ? api.toggleLike(post.id) : api.likeMessage(post.id))
      const patch = action === 'save' ? { saved: result.saved }
        : { liked: result.liked, likes: result.likes }
      Object.assign(post, patch)
      const row = posts.value.find(item => item.id === post.id)
      if (row) Object.assign(row, patch)
      if (action === 'save') ElMessage.success(result.saved ? '已加入私人收藏' : '已移出收藏')
      if (start === request && (filters.saved || action === 'like')) await load(page.value, true)
      return patch
    } catch (err) {
      ElMessage.error(err.message || '操作失败，请重试')
      if (err.response?.status === 404 || err.response?.status === 403) await load(page.value)
    } finally {
      pending.value.delete(post.id)
    }
  }
  watch(filters, () => load())
  const refresh = () => load(page.value, true)
  onMounted(() => {
    load()
    window.addEventListener('focus', refresh)
  })
  onBeforeUnmount(() => window.removeEventListener('focus', refresh))
  return { user, posts, page, total, likes, loading, failed, pending, load, react }
}
