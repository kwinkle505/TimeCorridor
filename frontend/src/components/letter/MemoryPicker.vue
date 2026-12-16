<template>
  <div class="memory-picker">
    <p class="hint">可附上同一称呼的旧信，写给自己时也可附日记。标为「仅翻阅」的片段只供你看，不发给 AI。</p>
    <div class="memory-actions">
      <button type="button" class="find" :aria-pressed="showing" :disabled="showing" @click="suggest">
        {{ showing ? '相关回忆' : '找相关回忆' }}
      </button>
      <button type="button" :aria-pressed="mode === 'manual'" :disabled="mode === 'manual'" @click="manual">翻看旧信和日记</button>
    </div>
    <TimelineFeed v-if="mode === 'manual'" mode="memory" :recipient="recipient" :salutation="salutation" @pick="choose" />
    <div v-else-if="mode" role="status" class="hint" :class="{ 'sr-only': entries.length }">
      <span v-if="mode === 'pending'">正在翻找…</span>
      <span v-else-if="mode === 'changed'">正文已改动，可以重新查找。</span>
      <span v-else-if="mode === 'failed'">暂时无法查找，请稍后重试。</span>
      <span v-else-if="!entries.length">没找到合适的片段，可以自己翻一翻，也可以直接寄信。</span>
      <span v-else>找到 {{ entries.length }} 段，选中的摘录可在寄出前编辑。</span>
    </div>
    <button v-for="entry in entries" :key="entry.kind + entry.id" class="suggestion" :disabled="!entry.canAttach" type="button" @click="choose(entry)">
      <span class="meta">
        <span><time>{{ entry.day }}</time> · {{ entry.kind === 'journal' ? '日记' : '旧信' }} · {{ entry.label }}</span>
        <strong>{{ entry.canAttach ? '选这段' : '仅翻阅' }}</strong>
      </span>
      <span class="excerpt"><template v-for="(part, i) in parts(entry)" :key="i">
        <mark v-if="i === 1">{{ part }}</mark><template v-else>{{ part }}</template>
      </template></span>
      <span v-if="!entry.term" class="hint">最近写给这一称呼的信</span>
    </button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useStore } from 'vuex'
import { ElMessage } from 'element-plus'
import { userApi, tokenStorage } from '@/api'
import TimelineFeed from '@/components/TimelineFeed.vue'

const props = defineProps({
  recipient: { type: String, required: true },
  salutation: { type: String, required: true },
  content: { type: String, required: true }
})
const emit = defineEmits(['pick'])
const store = useStore()
const session = store.state.auth.token
const entries = ref([])
const mode = ref('')
const showing = computed(() => ['pending', 'results'].includes(mode.value))
let lookup

function close() {
  lookup?.abort()
  mode.value = ''
  entries.value = []
}
function active() {
  if (session && session === store.state.auth.token && session === tokenStorage.getToken()) return true
  close()
  ElMessage.error('账号已变化，请刷新页面')
  return false
}
function manual() {
  close()
  if (active()) mode.value = 'manual'
}
function parts({ excerpt, term }) {
  const index = term ? excerpt.indexOf(term) : -1
  if (index < 0) return [excerpt]
  return [excerpt.slice(0, index), term, excerpt.slice(index + term.length)]
}
function choose(entry) {
  if (!active() || !entry.canAttach) return
  close()
  emit('pick', entry)
}
async function suggest() {
  if (!active()) return
  close()
  mode.value = 'pending'
  lookup = new AbortController()
  const { signal } = lookup
  const { recipient, salutation, content } = props
  try {
    const data = await userApi.suggestMemories({ recipient, salutation, content }, signal)
    if (signal.aborted || !active()) return
    entries.value = data.list
    mode.value = 'results'
  } catch {
    if (!signal.aborted) mode.value = 'failed'
  }
}
// 只有点击才查询。修改正文取消旧请求，输入时不重新发送正文。
watch(() => props.content, () => {
  if (!showing.value && mode.value !== 'failed') return
  close()
  mode.value = 'changed'
})
onBeforeUnmount(close)
</script>

<style scoped>
.memory-picker { margin: 6px 0; line-height: 1.65; }
.hint { color: var(--tc-muted); margin: 6px 0; }
.suggestion:disabled { cursor: default; color: inherit; opacity: 1; }
.suggestion:disabled strong { color: var(--el-text-color-regular); }
.memory-actions { display: flex; gap: 4px 14px; flex-wrap: wrap; align-items: center; }
button { border: 0; background: none; color: var(--tc-teal); font: inherit; cursor: pointer; min-height: 40px; }
.memory-actions button { padding: 2px 0; border-bottom: 2px solid transparent; }
.memory-actions button:disabled { cursor: default; color: var(--seal); font-weight: 600; border-color: currentColor; }
.memory-actions button:not(:disabled):hover { text-decoration: underline; }
.sr-only { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
.suggestion { display: grid; text-align: left; width: 100%; gap: 6px; border-top: 1px solid var(--el-border-color); padding: 14px 0 10px; overflow-wrap: anywhere; }
.suggestion:hover strong, .suggestion:focus-visible strong { text-decoration: underline; }
.meta { display: flex; gap: 10px; justify-content: space-between; font-size: 13px; }
.meta strong { white-space: nowrap; font-weight: 500; }
mark { color: inherit; background: linear-gradient(transparent 57%, var(--highlight) 57%); }
.memory-picker { --highlight: #f9debf; }
.dark-mode .memory-picker { --highlight: #885238; }
.excerpt { color: var(--tc-ink); font: 16px/1.8 var(--tc-serif); white-space: pre-wrap; }
</style>
