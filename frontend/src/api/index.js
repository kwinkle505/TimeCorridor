import axios from 'axios'
import storage from '@/utils/storage'

const TOKEN_KEY = 'tc_token'

// 创建 axios 实例
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || import.meta.env.VUE_APP_API_URL || '',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' }
})

// 请求拦截器：添加 JWT token
api.interceptors.request.use(config => {
  const token = storage.get(TOKEN_KEY, null)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
}, error => Promise.reject(error))

// 响应拦截器：统一处理响应数据
api.interceptors.response.use(response => {
  // 后端返回格式：{ code, message, data }
  const res = response.data
  if (res.code === 200) {
    return res.data
  } else {
    console.error('[API Error]', res.message)
    return Promise.reject(res)
  }
}, error => {
  if (error.response?.data?.message) error.message = error.response.data.message
  // 401 未授权，清除 token 跳转到登录
  if (error.response && error.response.status === 401) {
    // 改密后，上次登录的延迟响应不能清除已经建立的新会话。
    const active = storage.get(TOKEN_KEY, null)
    if (active && error.config?.headers?.Authorization !== `Bearer ${active}`) return Promise.reject(error)
    storage.remove(TOKEN_KEY)
    storage.remove('current_user')
    if (window.location.pathname !== '/login') {
      window.location.href = '/login'
    }
  }
  return Promise.reject(error)
})

// 认证相关 API
export const authApi = {
  // 用户注册
  register: (data) => api.post('/api/auth/register', data),
  // 用户登录
  login: (data) => api.post('/api/auth/login', data)
}

// 用户相关 API
export const userApi = {
  replyNote: () => api.get('/api/user/reply-note'),
  saveReplyNote: note => api.put('/api/user/reply-note', { note }),
  // 获取用户信息和统计数据
  getProfile: () => api.get('/api/user/profile'),
  recordVisit: () => api.post('/api/user/visit'),
  syncBadges: () => api.post('/api/user/badges/sync'),
  suggestMemories: (letter, signal) => api.post('/api/user/memories/suggest', letter, { signal }),
  searchMemories: (keyword, page, recipient, salutation) => api.post('/api/user/memories/search', { keyword, recipient, salutation }, { params: { page } }),
  getTimeline: (mode, page) => api.get('/api/user/timeline', { params: { mode, page } }),
  getFavorites: (kind, page) => api.get('/api/user/favorites', { params: { kind, page } }),
  getAnnualReview: (year) => api.get('/api/user/annual-review', { params: { year } }),
  exportData: () => api.get('/api/user/data'),
  restoreData: (backup, confirmation) => api.post('/api/user/data/restore', { backup, confirmation }, { timeout: 60000 }),
  clearData: (password) => api.delete('/api/user/data', { data: { password } }),
  // 更新用户信息
  updateProfile: (data) => api.put('/api/user/profile', data),
  // 修改密码
  changePassword: (data) => api.put('/api/user/password', data)
}

// 信件相关 API
export const letterApi = {
  // 创建信件
  sendLetter: data => api.post('/api/letters/send', data, { timeout: 50000 }),
  getReceipt: requestId => api.get(`/api/letters/receipts/${requestId}`, { timeout: 8000 }),
  createLetter: (data) => api.post('/api/letters', data),
  // 获取我的信件列表
  getMyLetters: (params) => api.get('/api/letters/my', { params }),
  getMyLetter: (id) => api.get(`/api/letters/my/${id}`),
  getDeliveries: () => api.get('/api/letters/deliveries'),
  markDeliveredRead: (id) => api.post(`/api/letters/${id}/read`),
  // 获取公开信件（故事墙）
  bookmark: (id, saved) => api.put('/api/letters/' + id + '/bookmark', { saved }),
  getPublicLetters: (params) => api.get('/api/letters/public', { params }),
  // 获取单封信件详情
  getLetter: (id) => api.get(`/api/letters/${id}`),
  // 删除信件
  deleteLetter: (id) => api.delete(`/api/letters/${id}`),
  // 更新信件公开状态
  updatePublic: (id, isPublic = true) => api.put(`/api/letters/${id}/public`, { isPublic }),
  // 共鸣 / 取消共鸣
  toggleLike: (id) => api.post(`/api/letters/${id}/like`),
  // 批量获取共鸣状态
  getLikedBatch: (ids) => api.get('/api/letters/likes/batch', { params: { ids: ids.join(',') } })
}

// 树洞相关 API
export const treeholeApi = {
  // 发送树洞消息
  submitMessage: (data) => api.post('/api/treehole', data, { timeout: 45000 }),
  // 获取我的树洞消息
  getMyMessages: () => api.get('/api/treehole/my'),
  // 清空我的树洞
  clearMyMessages: () => api.delete('/api/treehole/my')
}

// 时间胶囊 API
export const capsuleApi = {
  // 创建胶囊
  createCapsule: (data) => api.post('/api/capsules', data),
  // 获取我的胶囊
  getMyCapsules: () => api.get('/api/capsules/my'),
  // 获取公开胶囊（陈列馆）
  getPublicCapsules: (params) => api.get('/api/capsules/public', { params }),
  // 开启胶囊
  openCapsule: (id) => api.post(`/api/capsules/${id}/open`),
  // 删除胶囊
  deleteCapsule: (id) => api.delete(`/api/capsules/${id}`),
  // 点赞 / 取消点赞
  toggleLike: (id) => api.post(`/api/capsules/${id}/like`)
}

// 留言墙 API
export const wallApi = {
  bookmark: (id, saved) => api.put('/api/wall/' + id + '/bookmark', { saved }),
  getMyQuota: () => api.get('/api/wall/my/quota'),
  getArchive: (page) => api.get('/api/wall/my/archive', { params: { page } }),
  // 发布留言
  postMessage: (data) => api.post('/api/wall', data),
  // 获取留言列表
  getMessages: (params) => api.get('/api/wall', { params }),
  // 点赞留言
  likeMessage: (id) => api.post(`/api/wall/${id}/like`)
}

// 句签收藏 API
export const quoteApi = {
  // 收藏句签
  addFavorite: (data) => api.post('/api/quotes/favorite', data),
  // 获取我的收藏
  getFavorites: () => api.get('/api/quotes/favorites'),
  // 取消收藏
  removeFavorite: (id) => api.delete(`/api/quotes/favorites/${id}`)
}

// 挑战打卡 API
export const journalApi = {
  getMonth: (month) => api.get('/api/journal', { params: { month } }),
  createEntry: (entry) => api.post('/api/journal', entry),
  updateEntry: (id, entry) => api.put(`/api/journal/${id}`, entry),
  deleteEntry: (id) => api.delete(`/api/journal/${id}`)
}

export const challengeApi = {
  getOverview: () => api.get('/api/challenges/overview'),
  // 打卡
  checkIn: (data) => api.post('/api/challenges', data),
  // 获取我的打卡记录
  getMyRecords: (month) => api.get('/api/challenges/my', { params: { month } })
}

// 管理员 API
export const adminApi = {
  // 获取用户列表
  getUsers: (params) => api.get('/api/admin/users', { params }),
  // 修改用户角色
  changeUserRole: (id, data) => api.put(`/api/admin/users/${id}/role`, data),
  // 删除用户
  deleteUser: (id) => api.delete(`/api/admin/users/${id}`),
  // 获取统计数据
  getStats: () => api.get('/api/admin/stats'),
  // 获取所有信件
  getAllLetters: (params) => api.get('/api/admin/letters', { params }),
  takeDownLetter: (id, reason) => api.put(`/api/admin/letters/${id}/takedown`, { reason }),
  community: (kind, page) => api.get(`/api/admin/community/${kind}`, { params: { page } }),
  reviewCapsule: id => api.get(`/api/admin/community/capsule/${id}`),
  takeDown: (kind, id, reason) => api.put(`/api/admin/community/${kind}/${id}/takedown`, { reason })
}

// 数据迁移 API
export const migrateApi = {
  importData: (data) => api.post('/api/migrate/import', data)
}

// 公开统计 API
export const statsApi = {
  // 获取全站公开统计数据
  getPublicStats: () => api.get('/api/stats')
}

// AI 回复 API
export const aiApi = {
  // 生成信件 AI 回信
  generateReply: (data) => api.post('/api/ai/reply', data, { timeout: 45000 }),
  // 生成树洞 AI 回复
  generateTreeholeReply: (data) => api.post('/api/ai/treehole', data, { timeout: 45000 })
}

// 导出 token 存取方法供其他模块使用
export const tokenStorage = {
  getToken: () => storage.get(TOKEN_KEY, null),
  setToken: (token) => storage.set(TOKEN_KEY, token),
  removeToken: () => storage.remove(TOKEN_KEY)
}

export default api
