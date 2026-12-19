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
            <path id="fir" d="M0 0l-5 12h2l-5 10h4l-8 12h11v7h2v-7h11L4 22h4L3 12h2Z" />
          </defs>
          <circle v-for="n in 48" :key="n" :cx="(n * 173) % 790" :cy="(n * n * 7) % 97 + 5" :r="n % 4 ? .8 : 1.3" fill="#ffebbd" opacity=".68" />
          <circle cx="675" cy="53" r="83" fill="url(#moonlight)" />
          <path fill="#ffe7ad" d="M684 30a24 24 0 1 0 14 34 24 24 0 0 1-14-34Z" />
          <path d="M0 138Q170 105 276 126T462 110Q506 95 539 101T610 109L669 127H0Z" fill="#406266" />
          <path d="M0 129Q151 96 273 134T460 122L528 114 590 136H0Z" fill="#24464e" />
          <path d="M369 136L580 123 800 113V154H372Z" fill="#356169" />
          <g fill="none" stroke="#f8dfb3" stroke-linecap="round" opacity=".75">
            <path d="M665 119h17m-23 4h14m7 0h5m-20 4h20m-33 4h13m7 0h22m-30 5h17m-27 5h34m-18 5h6" />
            <path opacity=".55" d="M579 128h13m53-4h5m-17 14h12m-75-2h23m103-12h8m-1 5h21m-32 9h16" />
          </g>
          <g fill="#0e3038">
            <path d="M0 128q155 25 301 12t182-15l50 4 55 18 49 9H0ZM708 154q15-22 50-32l42-32v64Z"/>
            <use v-for="n in 16" :key="n" href="#fir" :transform="'translate(' + (290+n*16) + ' ' + (107-(n*13)%18) + ') scale(' + (.8+n%3*.16) + ')'" />
            <use v-for="n in 6" :key="n" href="#fir" :transform="'translate(' + (817-n*16) + ' ' + (39+n*17-(n*13)%14) + ') scale(' + (1.8-n*.15) + ')'" />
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
        <p class="privacy" role="status">{{ contextNote }} 求助提示来自本站。</p>
        <div ref="chat" class="chat" :class="{ 'support-open': supportOpen }" role="log" aria-label="树洞消息" tabindex="0">
          <p v-if="loading" class="empty">正在找回你的记录…</p>
          <p v-else-if="failed" class="empty">暂时无法加载历史。<button type="button" @click="load">重试</button></p>
          <div v-else-if="!messages.length && !sending" class="empty">
            <img src="/images/post/tree.webp" alt="" width="100" height="100" />
            <strong>此刻，你想从哪里说起？</strong>
            <button type="button" @click="pickHint">给我一个开头 <AppIcon name="el-icon-right" /></button>
          </div>
          <template v-for="(msg, index) in messages" :key="msg.id">
            <div v-if="continuous && index === topicStart" class="divider">本次对话</div>
            <article v-if="!(supportOpen && support && index === messages.length - 1 && msg.source === 'support')" class="line" :class="msg.type">
              <div class="bubble">
                <small v-if="msg.type === 'ai'">{{ msg.source === 'support' ? '即时帮助 · 本站提示' : msg.source === 'template' ? '备用模板' : msg.source === 'ai' ? '树洞 · AI' : msg.source === 'restored' ? '备份中的回复' : '树洞' }}</small>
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
            <p v-if="!support" class="waiting" role="status">正在等树洞回应…</p>
          </template>
        </div>
        <SupportCard v-if="supportOpen" :key="support" :level="support" @close="closeHelp" />
        <form class="composer" @submit.prevent="send">
          <div class="moods" aria-label="心情，可选">
            <button v-for="item in moods" :key="item" type="button" :aria-pressed="emotion === item" :disabled="busy"
              @click="emotion = emotion === item ? '' : item">{{ item }}</button>
          </div>
          <textarea ref="editor" v-model="content" :readonly="busy" maxlength="2000" rows="3" aria-label="想说的话"
            :placeholder="placeholder" @keydown="shortcut" />
          <div class="actions">
            <button type="button" :disabled="busy" @click="pickHint"><AppIcon name="el-icon-refresh" /> 换个开头</button>
            <small>{{ content.length }} / 2000</small>
            <button class="send" type="submit" :disabled="busy || failed || !content.trim()">
              {{ sending ? '发送中…' : '发送' }}
              <svg v-if="!sending" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 10 22 2l-8 20-3-9zm9 3L22 2" /></svg>
            </button>
          </div>
        </form>
        <p class="foot">树洞由 AI 回应，不能替代专业帮助。<button type="button" @click="openHelp()">即时帮助</button><span>Ctrl / ⌘ + Enter 发送</span></p>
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
import SupportCard from '@/components/common/SupportCard.vue'
import { supportLevel } from '../../../shared/support.mjs'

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
const supportOpen = ref(false)
const support = ref('')
const followingSupport = ref(false)
function openHelp(level = '') {
  support.value = level
  supportOpen.value = true
}
function closeHelp() {
  supportOpen.value = false
  bottom()
  editor.value?.focus()
}
const sending = ref(false)
const clearing = ref(false)
const failed = ref(false)
const busy = computed(() => loading.value || sending.value || clearing.value)
const contextNote = computed(() => continuous.value
  ? '仅自己可见。AI 最多参考本话题最近 4 轮，跳过求助记录。离开后重置。'
  : '记录仅自己可见。每条消息单独回应，不带上文。')
let hint = 0
function pickHint() {
  placeholder.value = hints[hint++ % hints.length]
  editor.value?.focus()
}
function newTopic() {
  followingSupport.value = false
  supportOpen.value = false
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
  if (busy.value || !content.value.trim()) return
  const level = supportLevel(content.value, followingSupport.value)
  if (level) openHelp(level)
  else supportOpen.value = false
  if (failed.value || !sameAccount()) return
  sending.value = true
  bottom()
  try {
    const { id, level: provided } = await store.dispatch('treehole/saveMessage', {
      followingSupport: followingSupport.value,
      content: content.value.trim(), emotion: emotion.value, turnIds: continuous.value ? turnIds.value : []
    })
    followingSupport.value = !!provided && provided !== 'fallback'
    if (provided && !level) openHelp(provided)
    if (continuous.value) turnIds.value = [...turnIds.value, id].slice(-4)
    content.value = ''
    emotion.value = ''
    placeholder.value = '接下来，想说点什么？'
  } catch (err) {
    if (err.response?.status === 409 && sameAccount()) await load()
    if (level) followingSupport.value = true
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
  --grove-wash: color-mix(in srgb, var(--tc-teal) 6%, var(--tc-paper));
  padding: clamp(18px, 3vw, 36px) 16px 60px;
  color: var(--tc-ink);
}
.room {
  max-width: 840px;
  margin: auto;
  border-radius: 14px;
  overflow: hidden;
  background: var(--tc-paper);
  box-shadow: 0 0 0 1px var(--tc-edge), 0 14px 35px #0a202212;
}
.sky {
  position: relative;
  isolation: isolate;
  background: #173a46;
  color: #f7efdd;
  padding: 27px 34px 42px;
}
.sky svg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
.sky h1 { font: 600 31px/1.35 var(--tc-serif); color: inherit; letter-spacing: .12em; }
.sky p { font-size: 14px; margin-top: 6px; text-shadow: 0 1px 4px #142b37; }
.panel { padding: 0 28px 16px; }
button, textarea { font: inherit; color: inherit; }
button { cursor: pointer; border: 0; padding: 4px; background: none; min-height: 40px; font-size: 14px; }
button:hover:not(:disabled, .send), button:focus-visible { text-decoration: underline; text-underline-offset: 4px; }
button:disabled { opacity: .55; cursor: default; }
.controls, .actions, .switch, .moods, .foot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.controls { padding-top: 8px; }
.clear { margin-left: auto; color: var(--tc-muted); }
.switch span { display: inline-flex; width: 32px; padding: 3px; border-radius: 18px; background: var(--tc-muted); }
.switch span::before { content: ''; border-radius: 50%; width: 12px; height: 12px; background: var(--tc-paper); }
.switch[aria-pressed=true] span { background: var(--tc-teal); justify-content: flex-end; }
.privacy, .foot, .waiting, .divider { font-size: 13px; color: var(--tc-muted); }
.privacy { padding: 2px 4px 13px; border-bottom: 1px dashed var(--tc-edge); }
.chat { height: clamp(214px, calc(100dvh - 600px), 435px); overflow-y: auto; padding: 8px 4px; }
.chat.support-open { height: auto; max-height: clamp(84px, 18dvh, 180px); }
.foot button { color: var(--tc-teal); text-decoration: underline; text-underline-offset: 3px; }
.empty { min-height: 100%; display: grid; align-content: center; justify-items: center; gap: 6px; text-align: center; }
.empty img { width: clamp(76px, 11dvh, 118px); height: auto; }
.empty strong { font: 600 20px/1.55 var(--tc-serif); letter-spacing: .04em; }
.empty button { display: inline-flex; align-items: center; gap: 5px; color: var(--seal); }
.divider { display: flex; gap: 15px; align-items: center; margin: 12px auto; }
.divider::before, .divider::after { content: ''; flex: 1; height: 1px; background: var(--tc-edge); }
.line { display: flex; margin: 12px 0; }
.line.user { justify-content: flex-end; }
.bubble { background: var(--grove-wash); border-radius: 14px 14px 14px 3px; max-width: 85%; padding: 12px 18px; font-size: 15px; line-height: 1.85; overflow-wrap: anywhere; }
.bubble p { white-space: pre-wrap; }
.bubble small { display: block; color: var(--tc-teal); margin-bottom: 2px; letter-spacing: .05em; }
.user .bubble { background: #265854; color: #fffdf4; border-radius: 14px 14px 3px 14px; }
.user small { color: #fee0b7; }
.song { margin-top: 8px; color: var(--tc-muted); font-size: 13px; border-top: 1px dashed var(--tc-edge); padding-top: 8px; }
.song summary { cursor: pointer; color: var(--tc-teal); }
.song p { margin-top: 5px; }
.composer { border-radius: 12px; border: 1px solid var(--tc-edge); padding: 12px 16px; }
.composer:focus-within { border-color: var(--tc-teal); }
.moods { gap: 7px; }
.moods button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 5px 13px;
  font-size: 13px;
  border-radius: 20px;
  min-height: 34px;
  border: 1px solid var(--tc-edge);
}
.moods button[aria-pressed=true] { background: var(--tc-teal); color: var(--tc-on-teal); border-color: var(--tc-teal); }
.moods button::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--dot); }
.moods button:nth-child(1) { --dot: #dfa84e; }
.moods button:nth-child(2) { --dot: #749db7; }
.moods button:nth-child(3) { --dot: #d87463; }
.moods button:nth-child(4) { --dot: #9a81ae; }
.moods button:nth-child(5) { --dot: #6aa692; }
.moods button:nth-child(6) { --dot: #a09788; }
textarea { display: block; width: 100%; margin: 12px 0 4px; background: none; border: 0; resize: vertical; min-height: 72px; font-size: 16px; line-height: 1.6; }
textarea:focus { outline: none; }
textarea::placeholder, .actions small { color: var(--tc-muted); }
.actions button:first-child { color: var(--tc-teal); }
.actions small { margin-left: auto; font-size: 12px; font-variant-numeric: tabular-nums; }
.send { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border-radius: 22px; padding: 7px 22px; background: var(--tc-teal); color: var(--tc-on-teal); font-weight: 600; }
.send svg { width: 16px; height: 16px; }
.send:hover:enabled { filter: brightness(1.1); }
.foot { justify-content: space-between; padding: 10px 3px 0; }
@media (max-height: 800px) and (min-width: 601px) {
  .grove { padding-top: 16px; }
  .sky { padding-block: 23px 34px; }
  .chat { height: 205px; }
  .empty img { width: 78px; }
}
@media (max-width: 600px) {
  .grove { padding: 0 0 40px; }
  .room { border-radius: 0; box-shadow: none; }
  .panel { padding-inline: 12px; }
  .sky { padding: 18px 20px 34px; }
  .sky h1 { font-size: 26px; }
  .sky p { font-size: 13px; }
  .controls { gap: 2px; }
  .controls button { font-size: 13px; }
  .switch { gap: 4px; }
  .foot span { display: none; }
  .composer { padding: 9px; }
  .moods { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 3px; }
  .moods button { padding-inline: 0; }
  .moods button::before { display: none; }
  .bubble { max-width: 92%; padding: 9px 12px; }
  .chat { height: clamp(182px, calc(100dvh - 540px), 365px); }
  .empty img { width: clamp(68px, calc(100dvh - 660px), 100px); }
  .empty strong { font-size: 18px; }
}
@media (max-width: 375px) {
  .actions { gap: 5px; }
  .actions button { font-size: 13px; }
  .send { padding-inline: 12px; }
}
</style>
