<template>
  <div class="grove">
    <div class="room">
      <header class="sky">
        <svg viewBox="0 0 800 154" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
          <defs>
            <radialGradient id="moonlight">
              <stop stop-color="#ffeab2" stop-opacity=".24" />
              <stop offset="1" stop-color="#ffeab2" stop-opacity="0" />
            </radialGradient>
            <path id="fir" d="M0 0l-6 13h3l-7 10h5l-9 12h12v6h4v-6h12L5 23h5L3 13h3Z" />
          </defs>
          <circle cx="713" cy="50" r="83" fill="url(#moonlight)" />
          <path fill="#ffe7ad" d="M722 27a24 24 0 1 0 14 34 24 24 0 0 1-14-34Z"/>
          <circle v-for="n in 36" :key="n" :cx="(n * 173) % 790" :cy="(n * n * 7) % 98 + 5" :r="n % 3 ? .9 : 1.5" fill="#ffebbd" opacity=".7"/>
          <path d="M0 143Q130 94 249 131T490 108T701 110L800 66V160H0Z" fill="#365869" />
          <path d="M0 104Q180 170 389 130T629 129Q712 113 800 92V160H0Z" fill="#233f50" />
          <g fill="#132f3c">
            <use v-for="n in 43" :key="n" href="#fir" :transform="'translate(' + (810-n*19) + ' ' + (76+Math.min(n*4,56)-(n*11)%22) + ') scale(' + (1+n%3*.3) + ')'" />
            <path d="M0 140Q600 164 800 105V160H0Z"/>
          </g>
        </svg>
        <h1>情绪树洞</h1>
        <p>慢慢说，也可以只写一句。</p>
      </header>
      <section class="panel" aria-label="私人对话">
        <div class="controls">
          <button class="switch" type="button" :aria-pressed="continuous" :disabled="busy" @click="toggleContext">
            <span aria-hidden="true"></span>连续对话{{ continuous ? '已开' : '已关' }}
          </button>
          <button v-if="continuous" type="button" :disabled="busy || !turnIds.length" @click="newTopic">换个话题</button>
          <button v-if="messages.length" class="clear" type="button" :disabled="busy" @click="clearHistory">清空历史</button>
        </div>
        <p class="privacy" role="status">{{ contextNote }}</p>
        <div ref="chat" class="chat" role="log" aria-label="树洞消息" tabindex="0">
          <p v-if="loading" class="empty">正在找回你的记录…</p>
          <p v-else-if="failed" class="empty">暂时无法加载历史。<button type="button" @click="load">重试</button></p>
          <div v-else-if="!messages.length && !sending" class="empty">
            <strong>此刻，你想从哪里说起？</strong>
            <button type="button" @click="pickHint">给我一个开头</button>
          </div>
          <template v-for="(msg, index) in messages" :key="msg.id">
            <div v-if="continuous && index === topicStart" class="divider">本次对话</div>
            <article class="line" :class="msg.type">
              <div class="bubble">
                <small v-if="msg.type === 'ai'">{{ msg.source === 'template' ? '备用模板' : msg.source === 'ai' ? '树洞 · AI' : '树洞' }}</small>
                <small v-else-if="msg.emotion">{{ msg.emotion }}</small>
                <p>{{ msg.content }}</p>
                <details v-if="msg.song" class="song">
                  <summary>听首歌 · {{ msg.song.name }} {{ msg.song.artist }}</summary>
                  <p>{{ msg.song.reason }}</p>
                </details>
              </div>
            </article>
          </template>
          <template v-if="sending">
            <article class="line user"><div class="bubble"><p>{{ content.trim() }}</p></div></article>
            <p class="waiting" role="status">正在等树洞回应…</p>
          </template>
        </div>
        <form class="composer" @submit.prevent="send">
          <div class="moods" aria-label="心情，可选">
            <button v-for="item in moods" :key="item" type="button" :aria-pressed="emotion === item" :disabled="busy"
              @click="emotion = emotion === item ? '' : item">{{ item }}</button>
          </div>
          <textarea ref="editor" v-model="content" :readonly="busy" maxlength="2000" rows="3" aria-label="想说的话"
            :placeholder="placeholder" @keydown="shortcut" />
          <div class="actions">
            <button type="button" :disabled="busy" @click="pickHint">换个开头</button>
            <small>{{ content.length }} / 2000</small>
            <button class="send" type="submit" :disabled="busy || failed || !content.trim()">{{ sending ? '发送中…' : '发送' }}</button>
          </div>
        </form>
        <p class="foot">心情可选，选后附一首歌。记录仅自己可见。<span>Ctrl / ⌘ + Enter 发送</span></p>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useStore } from 'vuex'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { tokenStorage } from '@/api'

const store = useStore()
const messages = computed(() => store.state.treehole.messages)
const loading = computed(() => store.state.treehole.loading)
const moods = ['开心', '难过', '生气', '害怕', '平静', '迷茫']
const hints = ['今天有一瞬间，我很想找个人说说话。', '有件小事，想起来我还是会笑。', '我一直没想好怎么开口……', '如果有人问我最近过得怎么样……']
const chat = ref(null)
const editor = ref(null)
const content = ref('')
const emotion = ref('')
const placeholder = ref('说说发生了什么，或者只写下此刻的感受…')
const continuous = ref(false)
const turnIds = ref([])
const topicStart = ref(0)
const sending = ref(false)
const clearing = ref(false)
const failed = ref(false)
const busy = computed(() => loading.value || sending.value || clearing.value)
const contextNote = computed(() => continuous.value
  ? '发给 AI 的内容包括本条和本话题最近 ' + turnIds.value.length + ' 轮（最多 4 轮）。离开本页后重置。'
  : '仅将本条消息发给 AI。开启连续对话后，从下一条开始记住最近 4 轮。')
let hint = 0
function pickHint() {
  placeholder.value = hints[hint++ % hints.length]
  editor.value?.focus()
}
function newTopic() {
  turnIds.value = []
  topicStart.value = messages.value.length
  emotion.value = ''
}
function toggleContext() {
  continuous.value = !continuous.value
  newTopic()
}
async function bottom() {
  await nextTick()
  if (chat.value) chat.value.scrollTop = chat.value.scrollHeight
}
async function load() {
  failed.value = false
  try {
    await store.dispatch('treehole/initData')
    newTopic()
    bottom()
  } catch {
    failed.value = true
  }
}
function shortcut(event) {
  if (!event.isComposing && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    send()
  }
}
function sameAccount() {
  if (store.state.auth.token === tokenStorage.getToken() && store.state.auth.token) return true
  ElMessage.error('登录账号已变化，请刷新页面')
  return false
}
async function send() {
  if (busy.value || failed.value || !content.value.trim() || !sameAccount()) return
  sending.value = true
  bottom()
  try {
    const id = await store.dispatch('treehole/saveMessage', {
      content: content.value.trim(), emotion: emotion.value, turnIds: continuous.value ? turnIds.value : []
    })
    if (continuous.value) turnIds.value = [...turnIds.value, id].slice(-4)
    content.value = ''
    emotion.value = ''
    placeholder.value = '接下来，想说点什么？'
  } catch (err) {
    ElMessage.error(err.message || '发送失败，文字已保留')
  } finally {
    sending.value = false
    bottom()
  }
}
async function clearHistory() {
  if (busy.value) return
  try {
    await ElMessageBox.confirm('将永久删除全部树洞消息和回应，包括较早的记录。', '清空树洞历史？', {
      confirmButtonText: '全部删除', cancelButtonText: '取消', type: 'warning'
    })
  } catch { return }
  if (!sameAccount()) return
  clearing.value = true
  try {
    await store.dispatch('treehole/clearMessages')
    newTopic()
    ElMessage.success('树洞历史已清空')
  } catch (err) {
    ElMessage.error(err.message || '清空失败')
  } finally {
    clearing.value = false
  }
}
onMounted(load)
onBeforeRouteLeave(() => {
  if (sending.value || clearing.value) {
    ElMessage.info('请等当前操作完成')
    return false
  }
  return !content.value.trim() || window.confirm('还有文字没有发送，确定离开吗？')
})
</script>

<style lang="less" scoped>
.grove {
  --ink: #303f44; --soft: #536369; --panel: #fffdf8; --field: #f6f3ed; --line: #d9dfdc;
  --user: #315863; --accent: #855033;
  background: linear-gradient(#e4ece9, #f8f4ed 85%); color: var(--ink);
  padding: clamp(12px, 3vw, 36px) 16px 56px;
}
.dark-mode .grove {
  --ink: #f3ece0; --soft: #b5c6ce; --panel: #152430; --field: #203341; --line: #394f5e;
  --user: #375c6a; --accent: #f3be88;
  background: radial-gradient(ellipse at 70% 16%, #213b4c, #101b27 62%, #0e1722);
}
.room { max-width: 800px; margin: auto; border-radius: 22px; overflow: hidden; box-shadow: 0 14px 45px #0a20221a; }
.sky { position: relative; isolation: isolate; padding: 27px 32px 42px; background: linear-gradient(120deg,#102b3b,#27465f); color: #f3eadd; }
.sky svg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
.sky h1 { font: 600 31px/1.35 'Songti SC', SimSun, serif; color: inherit; letter-spacing: .1em; }
.sky p { font-size: 14px; margin-top: 6px; text-shadow: 0 1px 4px #142b37; }
.panel { background: var(--panel); padding: 0 26px 14px; }
button, textarea { font: inherit; color: inherit; }
button { cursor: pointer; border: 0; padding: 5px; background: none; min-height: 38px; font-size: 14px; }
button:hover:not(:disabled), button:focus-visible { text-decoration: underline; text-underline-offset: 4px; }
button:disabled { opacity: .55; cursor: default; }
.controls, .actions, .switch, .moods, .foot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.controls { padding-top: 8px; }
.clear { margin-left: auto; color: var(--soft); }
.switch span { display: inline-flex; width: 31px; padding: 3px; border-radius: 18px; background: var(--soft); }
.switch span::before { content: ''; border-radius: 50%; width: 12px; height: 12px; background: var(--panel); }
.switch[aria-pressed=true] span { background: var(--accent); justify-content: flex-end; }
.privacy, .foot, .waiting, .divider { font-size: 13px; color: var(--soft); }
.privacy { padding: 2px 5px 12px; border-bottom: 1px solid var(--line); }
.chat { height: clamp(230px, 35dvh, 440px); overflow-y: auto; padding: 10px 5px; }
.empty { height: 100%; display: grid; align-content: center; justify-items: center; gap: 12px; text-align: center; }
.empty strong { font: 20px/1.6 'Songti SC', SimSun, serif; }
.empty button, .actions button:first-child { color: var(--accent); }
.divider { margin: 10px auto; text-align: center; }
.line { display: flex; margin: 10px 0; }
.line.user { justify-content: flex-end; }
.bubble { background: var(--field); border-radius: 16px 16px 16px 3px; max-width: 86%; padding: 10px 16px; font-size: 15px; overflow-wrap: anywhere; }
.bubble p { white-space: pre-wrap; }
.bubble small { display: block; color: var(--accent); margin-bottom: 3px; }
.user .bubble { background: var(--user); color: white; border-radius: 16px 16px 3px 16px; }
.user small { color: #ffe8c9; }
.song { margin-top: 6px; color: var(--soft); font-size: 13px; border-top: 1px dashed var(--line); padding-top: 6px; }
.song summary { cursor: pointer; }
.composer { border-radius: 15px; border: 1px solid var(--line); padding: 10px 14px; }
.composer:focus-within { border-color: var(--accent); }
.moods { gap: 5px; }
.moods button { border: 1px solid var(--line); padding: 4px 13px; font-size: 13px; border-radius: 20px; min-height: 34px; }
.moods button[aria-pressed=true] { color: var(--panel); background: var(--accent); border-color: var(--accent); }
textarea { display: block; width: 100%; margin: 12px 0 4px; background: none; border: 0; resize: vertical; min-height: 72px; font-size: 16px; line-height: 1.55; }
textarea:focus { outline: none; }
textarea::placeholder, .actions small { color: var(--soft); }
.actions small { margin-left: auto; font-size: 12px; }
.send { border-radius: 22px; padding: 7px 26px; color: var(--panel); background: var(--accent); font-weight: 600; }
.foot { justify-content: space-between; padding: 10px 3px 0; }
@media (max-width: 600px) {
  .grove { padding: 0 0 50px; }
  .room { border-radius: 0; }
  .panel { padding-inline: 12px; }
  .sky { padding: 18px 20px 34px; }
  .sky h1 { font-size: 26px; }
  .sky p { font-size: 13px; }
  .controls { gap: 2px; }
  .controls button { font-size: 13px; }
  .foot span { display: none; }
  .composer { padding: 9px; }
  .moods { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 3px; }
  .moods button { padding-inline: 0; }
  .bubble { max-width: 92%; padding: 9px 12px; }
  .chat { height: clamp(185px, 32dvh, 320px); }
}
</style>
