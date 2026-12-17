<template>
  <el-button plain :disabled="disabled || open" @click="start">从备份恢复</el-button>
  <el-dialog v-model="open" title="从账号备份恢复" width="min(94vw, 560px)" append-to-body
    :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @closed="reset">
    <div class="restore">
      <p>选取本账号导出的 JSON 文件。本站只核对和补回缺失的记录，不会把文件发给 AI。</p>
      <label class="file">
        <input ref="picker" type="file" accept="application/json,.json" aria-label="选择账号备份" :disabled="busy" @change="selectFile" />
        <span>单个文件小于 32 MB，最多 2 万条记录</span>
      </label>
      <section v-if="plan" aria-live="polite">
        <h3>{{ counts.added ? '可补回 ' + counts.added + ' 条记录' : '没有需要补回的记录' }}</h3>
        <ul v-if="additions.length">
          <li v-for="[name, value] in additions" :key="name">{{ labels[name] }} {{ value.added }} 条</li>
        </ul>
        <p>已存在 {{ counts.duplicate }} 条，冲突保留现有 {{ counts.conflict }} 条。未拆封或缺少正文 {{ counts.locked }} 条，格式异常 {{ counts.invalid }} 条，其他跳过 {{ counts.ignored }} 条。</p>
        <p v-if="counts.omittedReplies">有 {{ counts.omittedReplies }} 条回复未通过安全检查，已略过回复。</p>
      </section>
      <p>补回的信、胶囊和留言仅自己可见。留言可在「留言墙 → 我的存档」查看。备份中的回复不会标作已验证的 AI 回复。</p>
      <p>仅恢复仍可见的社区收藏。点赞、访问天数、徽章和账号设置不导入。</p>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
    </div>
    <template #footer>
      <el-button :disabled="busy" @click="open = false">取消</el-button>
      <el-button v-if="!plan" type="primary" :disabled="!file" :loading="busy" @click="preview">预览恢复内容</el-button>
      <el-button v-else type="primary" :disabled="!counts.added" :loading="busy" @click="apply">确认补回 {{ counts.added }} 条</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import { userApi, tokenStorage } from '@/api'

const props = defineProps({ disabled: Boolean, user: Object })
const emit = defineEmits(['busy', 'restored'])
const open = ref(false)
const busy = ref(false)
const picker = ref()
const file = shallowRef(null)
const plan = shallowRef(null)
const error = ref('')
let backup = null
let session
const labels = {
  reply_notes: '私人便笺', letters: '信件', capsules: '胶囊', wall_messages: '留言',
  treehole_messages: '树洞', journal_entries: '日记', challenge_records: '打卡', quote_favorites: '句签', bookmarks: '社区收藏'
}
const additions = computed(() => Object.entries(plan.value?.details || {}).filter(([, row]) => row.added))
const counts = computed(() => plan.value?.summary)
function start() {
  session = tokenStorage.getToken()
  open.value = true
  emit('busy', true)
}
function reset() {
  if (picker.value) picker.value.value = ''
  file.value = plan.value = backup = session = null
  error.value = ''
  emit('busy', false)
}
function selectFile(event) {
  file.value = event.target.files[0] || null
  error.value = ''
  plan.value = backup = null
  if (file.value?.size >= 32 * 1024 * 1024) {
    file.value = null
    error.value = '文件过大，请保留原件，联系站点管理员协助处理。'
  }
}
function checkOwner() {
  if (!session || session !== tokenStorage.getToken() || !props.user ||
      backup?.profile?.id !== props.user.id || backup.profile.username !== props.user.username) {
    throw new Error('请使用当前账号导出的备份。若已切换账号，请先刷新页面。')
  }
}
async function preview() {
  if (busy.value || !file.value) return
  busy.value = true
  error.value = ''
  try {
    backup = JSON.parse(await file.value.text())
    checkOwner()
    plan.value = await userApi.restoreData(backup)
  } catch (err) {
    backup = null
    error.value = err instanceof SyntaxError ? '无法读取这个 JSON 文件，请选择原始导出文件。' : err.message
  } finally { busy.value = false }
}
async function apply() {
  if (busy.value || !counts.value?.added) return
  busy.value = true
  try {
    checkOwner()
    const result = await userApi.restoreData(backup, plan.value.confirmation)
    open.value = false
    emit('restored')
    ElMessage.success('已补回 ' + result.summary.added + ' 条记录')
  } catch (err) {
    plan.value = null
    error.value = err.message || '请重新预览，核对记录后再试。'
  } finally { busy.value = false }
}
</script>

<style scoped>
.restore { display: grid; gap: 12px; line-height: 1.7; color: var(--tc-muted); }
.file { display: grid; gap: 8px; font-size: 13px; }
.file input { width: 100%; max-width: 100%; font: inherit; }
.file input::file-selector-button { border-radius: 6px; border: 1px solid var(--tc-edge); padding: 6px 12px; margin-right: 12px; background: transparent; color: var(--tc-ink); cursor: pointer; }
section { padding: 14px; border: 1px dashed var(--tc-edge); border-radius: 10px; }
h3 { color: var(--tc-ink); font: 600 20px/1.6 var(--tc-serif); }
ul { margin-block: 6px; display: flex; gap: 4px 14px; flex-wrap: wrap; list-style: none; padding: 0; color: var(--tc-ink); }
.error { color: var(--el-color-danger); }
</style>
