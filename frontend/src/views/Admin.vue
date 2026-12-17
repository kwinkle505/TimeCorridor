<template>
  <div class="admin-page">
    <div class="container">
      <h1 class="page-title">后台管理</h1>
      <p class="page-subtitle">系统管理与数据概览</p>

      <!-- 无权访问 -->
      <div v-if="!isAdmin" class="card no-permission">
        <div class="permission-icon">
          <AppIcon name="el-icon-warning-outline" />
        </div>
        <h2>无权访问</h2>
        <p>您不是管理员，无法访问此页面。</p>
        <el-button type="primary" @click="$router.push('/')">返回首页</el-button>
      </div>

      <!-- 管理内容 -->
      <template v-else>
        <el-tabs v-model="activeTab" type="border-card" class="admin-tabs">
          <!-- 统计数据 -->
          <el-tab-pane label="统计" name="stats">
            <div class="stats-grid" v-if="stats">
              <div class="stat-card card" v-for="s in statCards" :key="s.label">
                <div class="stat-icon"><AppIcon :name="s.icon" /></div>
                <div class="stat-value">{{ s.value }}</div>
                <div class="stat-label">{{ s.label }}</div>
              </div>
            </div>
            <div v-else class="loading-placeholder">
              <AppIcon name="el-icon-loading" /> 加载中...
            </div>
          </el-tab-pane>

          <!-- 用户管理 -->
          <el-tab-pane label="用户" name="users">
            <div class="tab-header">
              <el-input
                v-model="userKeyword"
                placeholder="搜索用户名/昵称"
                prefix-icon="el-icon-search"
                clearable
                style="width: 260px;"
                @clear="loadUsers"
                @keyup.enter="loadUsers"
              />
              <el-button type="primary" icon="el-icon-refresh" @click="loadUsers">刷新</el-button>
            </div>
            <el-table :data="userList" v-loading="userLoading" stripe style="width: 100%">
              <el-table-column prop="id" label="ID" width="60" />
              <el-table-column prop="username" label="用户名" width="140" />
              <el-table-column prop="nickname" label="昵称" width="140" />
              <el-table-column prop="role" label="角色" width="120">
                <template #default="{ row }">
                  <el-tag :type="row.role === 'admin' ? 'danger' : 'info'" size="small">
                    {{ row.role === 'admin' ? '管理员' : '普通用户' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="created_at" label="注册时间" width="180">
                <template #default="{ row }">
                  {{ formatDate(row.created_at) }}
                </template>
              </el-table-column>
              <el-table-column label="操作" min-width="180">
                <template #default="{ row }">
                  <el-button link
                    size="small"
                    @click="toggleRole(row)"
                  >
                    {{ row.role === 'admin' ? '设为普通用户' : '设为管理员' }}
                  </el-button>
                  <el-button link
                    size="small"
                    style="color: #e07070;"
                    @click="deleteUser(row)"
                  >
                    删除
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
            <div class="pagination-wrap" v-if="userTotal > userPageSize">
              <el-pagination
                background
                layout="prev, pager, next"
                :total="userTotal"
                :page-size="userPageSize"
                v-model:current-page="userPage"
                @current-change="loadUsers"
              />
            </div>
          </el-tab-pane>

          <!-- 信件管理 -->
          <el-tab-pane label="公开信件" name="letters">
            <div class="tab-header">
              <el-button type="primary" icon="el-icon-refresh" @click="loadLetters">刷新</el-button>
            </div>
            <el-table :data="letterList" v-loading="letterLoading" stripe style="width: 100%">
              <el-table-column prop="id" label="ID" width="60" />
              <el-table-column prop="username" label="作者" width="120" />
              <el-table-column prop="nickname" label="昵称" width="120" />
              <el-table-column prop="recipient" label="收信人" min-width="120" show-overflow-tooltip />
              <el-table-column prop="is_public" label="公开" width="80">
                <template #default="{ row }">
                  <el-tag :type="row.is_public ? 'success' : 'info'" size="small">
                    {{ row.is_public ? '是' : '否' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="created_at" label="创建时间" width="180">
                <template #default="{ row }">
                  {{ formatDate(row.created_at) }}
                </template>
              </el-table-column>
              <el-table-column label="操作" width="100">
                <template #default="{ row }">
                  <el-button link type="primary" @click="preview = row; reason = ''">查看审核</el-button>
                </template>
              </el-table-column>
            </el-table>
            <div class="pagination-wrap" v-if="letterTotal > letterPageSize">
              <el-pagination
                background
                layout="prev, pager, next"
                :total="letterTotal"
                :page-size="letterPageSize"
                v-model:current-page="letterPage"
                @current-change="loadLetters"
              />
            </div>
          </el-tab-pane>
          <el-tab-pane label="留言与胶囊" name="community">
            <CommunityReview v-if="activeTab === 'community'" @changed="loadStats" />
          </el-tab-pane>
        </el-tabs>
        <el-dialog :model-value="!!preview" title="审核公开信件" class="letter-dialog" width="min(96vw, 740px)" @close="preview = null">
          <template v-if="preview">
            <LetterReply class="review-text" :letter="preview" preview />
            <p>下架后，作者仍能在信箱阅读原信与回信，但不能再次公开这封信。下架原因会向作者展示。</p>
            <el-input v-model="reason" type="textarea" maxlength="200" show-word-limit placeholder="填写下架原因" aria-label="下架原因" />
          </template>
          <template #footer>
            <el-button @click="preview = null">关闭</el-button>
            <el-button type="danger" :loading="moderating" :disabled="!reason.trim()" @click="takeDown">下架公开展示</el-button>
          </template>
        </el-dialog>
      </template>
    </div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { adminApi, letterApi } from '@/api'
import CommunityReview from '@/components/CommunityReview.vue'
import LetterReply from '@/components/letter/LetterReply.vue'
import '@/assets/styles/letter-reading.less'

export default {
  name: 'AdminPage',
  components: { LetterReply, CommunityReview },
  data() {
    return {
      activeTab: 'stats',
      // 统计
      stats: null,
      // 用户管理
      userList: [],
      userLoading: false,
      userKeyword: '',
      userPage: 1,
      userPageSize: 20,
      userTotal: 0,
      // 信件管理
      preview: null, reason: '', moderating: false,
      letterList: [],
      letterLoading: false,
      letterPage: 1,
      letterPageSize: 20,
      letterTotal: 0
    }
  },
  computed: {
    ...mapGetters('auth', ['isAdmin']),
    statCards() {
      if (!this.stats) return []
      return [
        { icon: 'el-icon-user', label: '用户总数', value: this.stats.userCount },
        { icon: 'el-icon-message', label: '信件总数', value: this.stats.letterCount },
        { icon: 'el-icon-reading', label: '公开信件', value: this.stats.publicLetterCount },
        { icon: 'el-icon-chat-dot-round', label: '树洞消息', value: this.stats.treeholeCount },
        { icon: 'el-icon-box', label: '时光胶囊', value: this.stats.capsuleCount },
        { icon: 'el-icon-postcard', label: '留言墙', value: this.stats.wallCount },
        { icon: 'el-icon-date', label: '打卡记录', value: this.stats.challengeCount }
      ]
    }
  },
  mounted() {
    if (this.isAdmin) {
      this.loadStats()
      const id = this.$route.query.letter
      if (typeof id === 'string' && /^[1-9]\d*$/.test(id)) this.reviewStory(id)
    }
  },
  methods: {
    async reviewStory(id) {
      this.activeTab = 'letters'
      this.$router.replace({ path: '/admin' })
      try {
        const post = await letterApi.getLetter(id)
        if (!post.is_public) throw new Error()
        if (this.activeTab === 'letters' && !this.preview) this.preview = post
      } catch {
        this.$message.info('这封信目前无法公开查看')
      }
    },
    formatDate(str) {
      if (!str) return ''
      return str.replace('T', ' ').substring(0, 19)
    },

    // 加载统计数据
    async loadStats() {
      try {
        this.stats = await adminApi.getStats()
      } catch (err) {
        this.$message.error('获取统计数据失败: ' + (err.message || '未知错误'))
      }
    },

    // 加载用户列表
    async loadUsers() {
      this.userLoading = true
      try {
        const data = await adminApi.getUsers({
          page: this.userPage,
          size: this.userPageSize,
          keyword: this.userKeyword
        })
        this.userList = data.list || []
        this.userTotal = data.total || 0
      } catch (err) {
        this.$message.error('获取用户列表失败: ' + (err.message || '未知错误'))
      } finally {
        this.userLoading = false
      }
    },

    // 切换用户角色
    toggleRole(row) {
      const newRole = row.role === 'admin' ? 'user' : 'admin'
      const action = newRole === 'admin' ? '设为管理员' : '设为普通用户'
      this.$confirm(`确定将用户 "${row.username}" ${action}吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(async () => {
        try {
          await adminApi.changeUserRole(row.id, { role: newRole })
          this.$message.success('修改成功')
          this.loadUsers()
        } catch (err) {
          this.$message.error('修改失败: ' + (err.message || '未知错误'))
        }
      }).catch(() => {})
    },

    // 删除用户
    deleteUser(row) {
      this.$confirm(`确定删除用户 "${row.username}" 吗？此操作不可恢复。`, '警告', {
        confirmButtonText: '确定删除',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(async () => {
        try {
          await adminApi.deleteUser(row.id)
          this.$message.success('删除成功')
          this.loadUsers()
        } catch (err) {
          this.$message.error('删除失败: ' + (err.message || '未知错误'))
        }
      }).catch(() => {})
    },

    // 加载信件列表
    async loadLetters() {
      this.letterLoading = true
      try {
        const data = await adminApi.getAllLetters({
          page: this.letterPage,
          size: this.letterPageSize
        })
        this.letterList = data.list || []
        this.letterTotal = data.total || 0
      } catch (err) {
        this.$message.error('获取信件列表失败: ' + (err.message || '未知错误'))
      } finally {
        this.letterLoading = false
      }
    },

    async takeDown() {
      if (!this.preview || this.moderating || !this.reason.trim()) return
      this.moderating = true
      try {
        await adminApi.takeDownLetter(this.preview.id, this.reason.trim())
        this.preview = null
        this.$message.success('已下架，作者的信件已保留')
        if (this.letterList.length === 1 && this.letterPage > 1) this.letterPage--
        await Promise.all([this.loadLetters(), this.loadStats()])
      } catch (err) {
        this.$message.error(err.message || '下架失败')
      } finally {
        this.moderating = false
      }
    }
  },
  watch: {
    activeTab(val) {
      if (val === 'users' && this.userList.length === 0) {
        this.loadUsers()
      }
      if (val === 'letters' && this.letterList.length === 0) {
        this.loadLetters()
      }
      if (val === 'stats') {
        this.loadStats()
      }
    }
  }
}
</script>

<style lang="less" scoped>
.review-text { white-space: pre-wrap; overflow-wrap: anywhere; margin: 10px 0 18px; }

.admin-page {
  padding-block: 38px @spacing-48;
}

// 无权访问
.no-permission {
  text-align: center;
  padding: @spacing-48 @spacing-24;

  .permission-icon {
    font-size: 64px;
    color: @warning-color;
    margin-bottom: @spacing-24;
  }

  h2 {
    font-size: 22px;
    color: @text-color-deep;
    margin-bottom: @spacing-12;
  }

  p {
    font-size: 15px;
    color: var(--tc-muted);
    margin-bottom: @spacing-24;
  }
}

// 管理标签页
.admin-tabs {
  border-radius: @radius-md;
  overflow: hidden;

  :deep(.el-tabs__header) {
    background: #1b4e50;

    .el-tabs__item {
      color: rgba(255, 255, 255, 0.8);
      font-weight: 500;
      border-color: transparent;

      &.is-active {
        color: #fff;
        background: rgba(255, 255, 255, 0.15);
        border-radius: @radius-sm @radius-sm 0 0;
      }

      &:hover {
        color: #fff;
      }
    }
  }
}

// 统计卡片
.stats-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: @spacing-16;
  padding: @spacing-24 0;
}

.stat-card {
  text-align: center;
  overflow-wrap: anywhere;
  padding: @spacing-24 @spacing-12;

  .stat-icon {
    font-size: 24px;
    color: var(--tc-teal);
    margin-bottom: @spacing-12;
  }

  .stat-value {
    font-size: 28px;
    font-weight: 700;
    color: var(--tc-ink);
    margin-bottom: @spacing-6;
  }

  .stat-label {
    font-size: 13px;
    color: var(--tc-muted);
  }
}

// Tab 内头部
.tab-header {
  display: flex;
  align-items: center;
  gap: @spacing-12;
  flex-wrap: wrap;
  margin-bottom: @spacing-16;
}

// 表格
.el-table {
  border-radius: @radius-sm;
}

// 分页
.pagination-wrap {
  display: flex;
  justify-content: center;
  padding: @spacing-20 0;
}

// 加载占位
.loading-placeholder {
  text-align: center;
  padding: @spacing-48;
  font-size: 15px;
  color: @text-muted;

  i {
    margin-right: @spacing-8;
  }
}
@media (max-width: 1024px) {
  .stats-grid { grid-template-columns: repeat(4,minmax(0,1fr)); }
}
@media (max-width: 600px) {
  .admin-tabs :deep(.el-tabs__header .el-tabs__item) { padding-inline: clamp(6px, 2vw, 10px); font-size: 13px; }
  .stats-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
  .stat-card { padding: 15px 6px; }
  .pagination-wrap { justify-content: flex-start; overflow-x: auto; }
}
</style>
