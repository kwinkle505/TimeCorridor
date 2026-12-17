<template>
  <div class="archive-link">
    <el-button link type="primary" @click="show">我的存档</el-button>
    <el-dialog v-model="visible" title="我的存档" width="min(94vw, 540px)" append-to-body @closed="state = null">
      <div class="archive-list" v-loading="loading">
        <p>从备份补回或已下架的留言保存在这里，只有你能看到。</p>
        <el-button v-if="error" @click="load(page)">加载失败，点此重试</el-button>
        <p v-else-if="!loading && !state?.total">暂时没有存档。</p>
        <article v-for="row in state?.list" :key="row.id">
          <small>{{ row.created_at?.slice(0, 10) }} · {{ row.reason ? '已下架' : '备份恢复' }}</small>
          <p>{{ row.content }}</p>
          <small v-if="row.reason">下架原因 · {{ row.reason }}</small>
        </article>
        <el-pagination v-if="state?.total > state?.size" :disabled="loading" layout="prev, pager, next"
          :pager-count="5" :current-page="state.page" :page-size="state.size" :total="state.total" @current-change="load" />
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { wallApi } from '@/api'
const visible = ref(false)
const loading = ref(false)
const error = ref(false)
const state = ref()
const page = ref(1)
function show() {
  visible.value = true
  load(1)
}
async function load(next) {
  if (loading.value) return
  page.value = next
  loading.value = true
  error.value = false
  try { state.value = await wallApi.getArchive(next) }
  catch { error.value = true }
  finally { loading.value = false }
}
</script>

<style scoped>
.archive-link { display: flex; justify-content: flex-end; margin: -8px 0 12px; }
.archive-list { display: grid; gap: 14px; color: var(--tc-muted); min-height: 76px; line-height: 1.75; }
.archive-list article { border-top: 1px dashed var(--tc-edge); padding-top: 12px; overflow-wrap: anywhere; }
.archive-list article p { color: var(--tc-ink); font: 17px/1.8 var(--tc-serif); white-space: pre-wrap; }
</style>
