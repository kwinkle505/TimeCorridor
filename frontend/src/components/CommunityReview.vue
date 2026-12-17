<template>
  <section class="review">
    <div class="toolbar">
      <el-button v-for="(label, name) in tabs" :key="name" :type="kind === name ? 'primary' : 'default'"
        :aria-pressed="kind === name" :disabled="loading" @click="switchTo(name)">{{ label }}</el-button>
      <el-button link :disabled="loading" @click="load(page)">刷新</el-button>
    </div>
    <p v-if="kind === 'history'">只显示仍有原件的下架记录。作者删除原件后，对应记录也会移除。</p>
    <p v-else>{{ kind === 'wall' ? '匿名留言只显示内容与发布时间。' : '未到开启日期的胶囊仅可审核名称。' }}</p>
    <div v-loading="loading" class="rows">
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="!loading && !data.total">这里暂无记录。</p>
      <article v-for="row in data.list" :key="kind + (row.kind || '') + (row.id || row.target_id)">
        <div v-if="kind === 'history'">
          <small>{{ titles[row.kind] }} #{{ row.target_id }} · 管理员 #{{ row.admin_id }} · {{ date(row.created_at) }}</small>
          <p>{{ row.reason }}</p>
        </div>
        <template v-else>
          <div>
            <small>#{{ row.id }} · {{ date(row.created_at) }}{{ row.open_date ? ' · ' + row.open_date.slice(0, 10) + ' 开启' : '' }}</small>
            <p>{{ row.content || row.name }}</p>
          </div>
          <el-button plain :disabled="loading" @click="inspect(row)">查看审核</el-button>
        </template>
      </article>
    </div>
    <el-pagination v-if="data.total > data.size" :disabled="loading" layout="prev, pager, next" :pager-count="5"
      :total="data.total" :current-page="page" :page-size="data.size" @current-change="load" />
    <el-dialog v-model="visible" :title="'审核' + titles[kind]" append-to-body width="min(94vw, 550px)"
      :show-close="!saving" :close-on-press-escape="!saving" :close-on-click-modal="false" @closed="selected = null">
      <div v-if="selected" class="preview">
        <h3>{{ selected.content || selected.name }}</h3>
        <template v-if="kind === 'capsule'">
          <p v-if="selected.items === null">尚未到开启日，封存的内容不可见。</p>
          <p v-else-if="!items.length">没有可显示的物品。</p>
          <div v-for="(item, index) in items" :key="index">
            <p>{{ typeof item === 'string' ? item : item?.content }}</p>
            <img v-if="localImage(item?.image)" :src="item.image" alt="胶囊照片" />
          </div>
        </template>
        <p>下架仅移除公开展示，原件留给作者。下架原因会展示给作者，请勿摘录隐私信息。</p>
        <el-input v-model="reason" type="textarea" maxlength="200" show-word-limit placeholder="填写下架原因" aria-label="下架原因" />
      </div>
      <template #footer>
        <el-button :disabled="saving" @click="visible = false">关闭</el-button>
        <el-button type="danger" :loading="saving" :disabled="!reason.trim()" @click="remove">下架公开展示</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { adminApi } from '@/api'

const emit = defineEmits(['changed'])
const tabs = { wall: '匿名留言', capsule: '公开胶囊', history: '下架记录' }
const titles = { ...tabs, story: '公开信件' }
const kind = ref('wall')
const page = ref(1)
const data = ref({})
const loading = ref(false)
const error = ref('')
const selected = ref(null)
const visible = ref(false)
const saving = ref(false)
const reason = ref('')
const date = value => value?.slice(0, 10)
const localImage = image => typeof image === 'string' && /^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,/.test(image)
const items = computed(() => {
  try {
    const list = JSON.parse(selected.value?.items || '[]')
    return Array.isArray(list) ? list : []
  } catch { return [] }
})
async function load(next) {
  loading.value = true
  error.value = ''
  try {
    const result = await adminApi.community(kind.value, next)
    data.value = result
    page.value = result.page
  } catch (err) {
    data.value = {}
    error.value = err.message || '加载失败，请刷新重试。'
  } finally { loading.value = false }
}
function switchTo(next) {
  kind.value = next
  data.value = {}
  load(1)
}
async function inspect(row) {
  loading.value = true
  try {
    selected.value = kind.value === 'wall' ? row : await adminApi.reviewCapsule(row.id)
    reason.value = ''
    visible.value = true
  } catch (err) { ElMessage.error(err.message) }
  finally { loading.value = false }
}
async function remove() {
  if (saving.value || !reason.value.trim() || !selected.value) return
  saving.value = true
  try {
    await adminApi.takeDown(kind.value, selected.value.id, reason.value.trim())
    visible.value = false
    ElMessage.success('已移除公开展示，作者仍保有原件')
    emit('changed')
    await load(data.value.list.length === 1 ? Math.max(1, page.value - 1) : page.value)
  } catch (err) { ElMessage.error(err.message) }
  finally { saving.value = false }
}
onMounted(() => load(1))
</script>

<style scoped>
.review, .preview { display: grid; gap: 14px; line-height: 1.7; min-width: 0; overflow-wrap: anywhere; color: var(--tc-muted); }
.toolbar, article { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.toolbar .el-button { margin: 0; }
.rows { min-height: 90px; }
article { border-top: 1px solid var(--tc-edge); padding: 16px 0; justify-content: space-between; }
article div { min-width: 0; flex: 1 1 230px; }
article p, .preview h3 { color: var(--tc-ink); white-space: pre-wrap; font: 500 17px/1.7 var(--tc-serif); }
.preview img { max-width: 100%; max-height: 340px; object-fit: contain; }
@media (max-width: 520px) {
  .toolbar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .toolbar .el-button { min-height: 38px; }
}
</style>
