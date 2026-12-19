<template>
  <div class="letter-form" :class="{ focused }" @keydown.esc="setFocus(false)">
    <div v-if="hasDraft || draftFailed" class="draft-status">
      <span role="status">{{ draftFailed ? '暂存失败，离开前请先复制正文' : restored ? '已恢复本页草稿，公开和回忆选项已重置' : '草稿仅存于此标签页' }}</span>
      <el-button link @click="discardDraft">丢弃草稿</el-button>
    </div>

    <section v-if="choosing" class="recipient-picker">
      <h2 class="step-title">这封信，你想写给谁？</h2>
      <div class="choices">
        <button v-for="item in recipients" :key="item.value" type="button"
          :aria-pressed="form.recipient === item.value" @click="chooseRecipient(item.value)">
          <span class="stamp-frame"><RecipientStamp :scene="item.scene" /></span>
          {{ item.value.slice(4) }}
        </button>
      </div>
      <form class="custom-address" @submit.prevent="chooseCustom">
        <label for="custom-address">或写下你平时对这个人的称呼</label>
        <div>
          <el-input id="custom-address" v-model="customName" maxlength="20" placeholder="比如妈妈、外婆、哥哥、林老师" />
          <el-button native-type="submit" :disabled="!customName.trim()">写给这个人</el-button>
        </div>
      </form>
      <button v-if="form.recipient" class="pick-toggle" type="button" @click="choosing = false">继续写给{{ form.recipient }}</button>
    </section>
    <div v-show="!choosing && !reviewing" class="step-content">

      <el-form label-position="top" class="write-form" @submit.prevent>
        <section class="stationery" aria-label="信纸">
          <div class="address-line">
            <button type="button" class="pick-toggle change-recipient" @click="choosing = true">
              写给{{ form.recipient }} <small>更换</small>
            </button>
            <LetterStamp v-if="!focused" :recipient="form.recipient" :year="form.writeDate.match(/\d{4}/)?.[0]" />
          </div>
          <header class="desk-tools">
            <time>{{ form.writeDate }}</time>
            <button type="button" class="pick-toggle" :aria-pressed="focused" @click="setFocus(!focused)">
              {{ focused ? '退出专注' : '专注写作' }}
            </button>
          </header>
          <el-form-item class="salutation" label="称呼">
            <el-input v-model="form.salutation" placeholder="写下你习惯的称呼" maxlength="20" show-word-limit />
          </el-form-item>
          <el-form-item class="manuscript" label="正文">
            <el-input ref="bodyInput" v-model="form.content" type="textarea" :rows="focused ? 13 : 7"
              :placeholder="prompts[promptIndex] || '从这里写起…'" :maxlength="bodyLimit" show-word-limit />
            <span v-if="form.content.length > bodyLimit" role="alert">即时回信支持 5000 字。请精简正文，或改回定时投递，已写的内容会保留。</span>
          </el-form-item>
          <button v-if="!form.content" type="button" class="pick-toggle" @click="promptIndex = (promptIndex + 1) % prompts.length">{{ promptIndex < 0 ? '找点灵感' : '换个开头' }}</button>
          <p v-if="focused" class="focus-note">{{ draftFailed ? '暂存失败，请先复制正文' : hasDraft ? '已暂存于当前标签页' : '写下正文后自动暂存' }}</p>
        </section>
        <div v-show="!focused">
          <p class="delivery-hint" role="status">{{ deliveryHint }}</p>
          <details ref="extras" class="extras">
            <summary>投递设置与附件<span v-if="includedNote || includedMemory"> · 已附私人内容</span></summary>
            <el-form-item label="心情标记（仅用于整理信件）">
              <div class="mood-tags">
                <button v-for="mood in moodOptions" :key="mood" type="button"
                  class="custom-tag" :class="{ checked: form.moods.includes(mood) }"
                  :aria-pressed="String(form.moods.includes(mood))"
                  @click="toggleMood(mood)">
                  {{ mood }}
                </button>
              </div>
            </el-form-item>
            <el-form-item label="投递方式">
              <el-radio-group v-model="form.deliveryMode" @change="changeDeliveryMode">
                <el-radio value="immediate">立即回信</el-radio>
                <el-radio value="scheduled">定时投递</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item v-if="form.deliveryMode === 'scheduled'" label="投递日期">
              <el-date-picker v-model="form.deliverOn" type="date" value-format="YYYY-MM-DD"
                aria-label="投递日期" placeholder="选择未来日期" :disabled-date="isDeliveryDateDisabled" />
            </el-form-item>
            <el-form-item v-else>
              <el-switch v-model="form.isPublic" active-text="公开原信和回信" inactive-text="仅自己可见" />
            </el-form-item>
            <section v-if="acceptsExtras" class="memory">
              <button type="button" class="pick-toggle" :aria-expanded="noteOpen" @click="toggleNote">
                私人便笺 · {{ attachNote ? '本次附上' : noteOpen ? '收起' : '展开' }}
              </button>
              <template v-if="noteOpen && noteLoaded">
                <p class="delivery-hint">写下一直惦记的事。保存到账号后可反复使用，每封信单独勾选才会发给 AI，回信可能提到这些细节。</p>
                <el-input v-model="note" type="textarea" :disabled="noteBusy" :rows="3" maxlength="300" show-word-limit
                  aria-label="私人便笺" placeholder="比如，我习惯把练琴叫作给楼下开演唱会。" @input="attachNote = false" />
                <div>
                  <el-button link :disabled="noteBusy || !note.trim() || note.trim() === savedNote" @click="syncNote(note.trim())">保存到账号</el-button>
                  <el-button v-if="savedNote" link type="danger" :disabled="noteBusy" @click="deleteNote">删除已存便笺</el-button>
                </div>
                <el-checkbox v-model="attachNote" :disabled="!note.trim() || noteBusy">本次附上这段文字</el-checkbox>
              </template>
              <p v-else-if="noteBusy" class="delivery-hint">正在读取便笺…</p>
            </section>
            <section v-if="acceptsExtras" class="memory">
              <button type="button" class="pick-toggle" :aria-expanded="picking" @click="picking = !picking">
                {{ picking ? '回忆摘录 · 收起' : memoryEntry ? '换一段回忆' : '附上一段回忆' }}
              </button>
              <MemoryPicker v-if="picking" :recipient="form.recipient" :salutation="form.salutation"
                :content="form.content" @pick="pickMemory" />
              <template v-if="memoryEntry">
                <p class="delivery-hint">{{ memoryLabel }}</p>
                <el-input ref="memoryInput" v-model="memory" type="textarea" :rows="4" aria-label="编辑回忆摘录" maxlength="400" show-word-limit />
                <p class="delivery-hint">{{ includedMemory ? '仅本次附上框内的文字。删改不影响原记录。' : '摘录已清空，本次不会附上。' }}</p>
                <el-button link @click="clearMemory">移除回忆</el-button>
              </template>
            </section>
          </details>
        </div>
      </el-form>
    </div>

    <div v-show="reviewing" class="step-content">
      <h3 class="step-title" tabindex="-1">寄出前，再读一遍</h3>
      <LetterPaper v-if="reviewing" :letter="form" />
      <p v-if="form.moods.length" class="dispatch">心情标记 · {{ form.moods.join(' · ') }}</p>
      <aside v-if="includedNote" class="memory">本次发送给 AI 的私人便笺<p class="excerpt">{{ includedNote }}</p></aside>
      <aside v-if="includedMemory" class="memory">
        <div>{{ memoryLabel }}</div>
        <div class="delivery-hint">仅本次发送给 AI 的摘录</div>
        <p class="excerpt">{{ includedMemory }}</p>
      </aside>
      <p v-if="includedNote || includedMemory" class="delivery-hint">回信可能提到其中的细节。以后分享到故事墙时，只会公开原信。</p>
      <p v-if="form.deliveryMode === 'scheduled'" class="dispatch">{{ form.deliverOn }} 送达站内信箱 · 仅自己可见 · 不生成回信</p>
      <p v-else class="dispatch" :class="{ publishing: form.isPublic }">
        即时回信 · {{ form.isPublic ? '寄出后，访客可看到昵称、心情标记、原信和自动生成的回信。想先读回信，可以返回修改并取消公开。' : '仅自己可见' }}
      </p>
    </div>

    <!-- 操作按钮 -->
    <div v-show="!choosing && !focused" class="form-actions">
      <el-button v-if="reviewing" @click="reviewing = false">返回修改</el-button>

      <el-button v-if="!reviewing && needsReview" type="primary" :disabled="!canSend" @click="reviewing = true">寄出前确认</el-button>
      <el-button v-else type="primary" size="large" :disabled="!canSend" @click="handleSubmit">
        {{ form.deliveryMode === 'scheduled' ? '保存定时信' : form.isPublic ? '公开并寄出' : '寄出这封信' }}
      </el-button>
    </div>
  </div>
</template>

<script>
import { userApi, tokenStorage } from '@/api'
import LetterPaper from './LetterPaper.vue'
import LetterStamp from './LetterStamp.vue'
import RecipientStamp from './RecipientStamp.vue'
import { recipients } from './recipients'
import MemoryPicker from './MemoryPicker.vue'
import { formatDate } from '@/utils/helpers'

function getTodayDate() {
  var d = new Date()
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'
}
function newRequestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
}

function createForm() {
  return {
    requestId: newRequestId(),
    recipient: '',
    types: [],
    salutation: '',
    content: '',
    moods: [],
    isPublic: false,
    deliveryMode: 'immediate',
    deliverOn: null,
    writeDate: getTodayDate()
  }
}

export default {
  name: 'LetterForm',
  components: { MemoryPicker, LetterPaper, LetterStamp, RecipientStamp },
  emits: ['submit', 'reset', 'writing', 'recover'],
  data() {
    return {
      choosing: true, customName: '',
      reviewing: false,
      focused: false,
      promptIndex: -1,
      prompts: ['今天有一件小事，我怕以后会忘记。', '如果十年后还能听见今天的声音……', '有个问题，我一直想问你。', '刚才经过一个熟悉的地方，忽然想起……'],
      memory: '', memoryEntry: null, picking: false,
      noteOpen: false, noteLoaded: false, noteBusy: false,
      savedNote: '', note: '', attachNote: false,
      hasDraft: false, draftFailed: false, restored: false,
      pendingRequestId: '',
      draftKey: 'tc_letter_draft_' + this.$store.state.auth.user.id,
      form: createForm(),
      recipients,
      moodOptions: ['迷茫', '期待', '遗憾', '感恩', '焦虑', '幸福', '思念', '勇敢']
    }
  },
  mounted() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(this.draftKey))
      if (draft?.content && typeof draft.content === 'string' && Array.isArray(draft.types) && Array.isArray(draft.moods)) {
        const form = createForm()
        // 草稿只恢复信纸内容，附件、选中的记录和公开状态不能从存储带入。
        for (const key of ['recipient', 'salutation', 'content', 'writeDate']) {
          if (typeof draft[key] === 'string') form[key] = draft[key]
        }
        form.moods = draft.moods.filter(mood => this.moodOptions.includes(mood))
        if (typeof draft.requestId === 'string' && /^[a-f0-9]{32}$/.test(draft.requestId)) form.requestId = draft.requestId
        if (draft.deliveryMode === 'scheduled') {
          form.deliveryMode = 'scheduled'
          if (typeof draft.deliverOn === 'string' && draft.deliverOn > formatDate(new Date(), 'YYYY-MM-DD')) form.deliverOn = draft.deliverOn
        }
        this.form = form

        this.choosing = !this.form.recipient
        this.$refs.extras.open = draft.deliveryMode === 'scheduled'
        this.restoringDraft = true
        this.hasDraft = this.restored = true
        if (typeof draft.pendingRequestId === 'string' && /^[a-f0-9]{32}$/.test(draft.pendingRequestId)) {
          this.pendingRequestId = draft.pendingRequestId
          this.$emit('recover', this.pendingRequestId)
        }
      }
    } catch {
      this.draftFailed = true
    }
    window.addEventListener('storage', this.checkSession)
    window.addEventListener('beforeunload', this.warnBeforeClose)
  },
  beforeUnmount() {
    window.removeEventListener('storage', this.checkSession)
    window.removeEventListener('beforeunload', this.warnBeforeClose)
  },
  watch: {
    hasText(value) { this.$emit('writing', value) },
    'form.salutation'() {
      this.resetContext()
    },
    'form.isPublic'(value) {
      if (value) this.resetContext()
    },
    submission: {
      deep: true,
      handler() {
        if (this.sent) return
        const form = this.form
        if (!form.content.trim()) return this.removeDraft()
        if (!this.restoringDraft) form.requestId = newRequestId()
        this.restoringDraft = false
        this.saveDraft()
      }
    },
    reviewing(value) {
      if (!value) this.$emit('reset')
      if (this.sent) return
      this.$nextTick(() => {
        const title = value ? this.$el.querySelector('.step-title') : this.$refs.bodyInput
        title?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
      })
    }
  },
  computed: {
    hasText() { return !!this.form.content.trim() },
    submission() {
      const { content, recipient, salutation, moods, deliveryMode, deliverOn, isPublic } = this.form
      return { content, recipient, salutation, moods, deliveryMode, deliverOn, isPublic,
        memory: this.includedMemory, memoryRef: this.includedMemory ? this.memoryEntry.ref : null, note: this.includedNote }
    },
    acceptsExtras() {
      return !this.form.isPublic && this.form.deliveryMode === 'immediate'
    },
    includedNote() {
      return this.acceptsExtras && this.attachNote ? this.note.trim() : ''
    },
    includedMemory() {
      return this.acceptsExtras && this.memoryEntry ? this.memory.trim() : ''
    },
    memoryLabel() {
      if (!this.memoryEntry) return ''
      const { day, label, ref } = this.memoryEntry
      const kind = ref.kind === 'journal' ? '日记' : '旧信'
      return day + ' · ' + kind + (label && label !== kind ? ' · ' + label : '')
    },
    needsReview() {
      return this.form.deliveryMode === 'scheduled' || this.form.isPublic || !!this.includedNote || !!this.includedMemory
    },
    deliveryHint() {
      if (this.form.deliveryMode === 'scheduled') return '定时投递 · 仅保存原信，到期在信箱拆开'
      if (this.form.isPublic) return '称呼和正文将交给 AI，昵称、原信和回信将在故事墙公开'
      return '仅自己可见 · ' + (this.needsReview ? '称呼、正文和所附内容将在确认后发给 AI' : '寄出后，AI 会根据收信人、称呼和正文回信')
    },
    bodyLimit() { return this.form.deliveryMode === 'scheduled' ? 10000 : 5000 },
    canSend() {
      return this.form.content.length <= this.bodyLimit && !this.choosing && !!this.form.recipient && !this.noteBusy && !!this.form.content.trim() && (this.form.deliveryMode !== 'scheduled' || !!this.form.deliverOn)
    }
  },
  methods: {
    setFocus(value) {
      if (value === this.focused) return
      this.focused = value
      this.$nextTick(() => {
        this.$refs.bodyInput?.focus({ preventScroll: true })
        this.$el.querySelector('.stationery')?.scrollIntoView({ block: 'start' })
      })
    },
    checkSession() {
      if (this.$store.state.auth.token === tokenStorage.getToken() && this.$store.state.auth.token) return
      this.noteLoaded = this.reviewing = false
      this.savedNote = ''
      this.resetContext()
    },
    async toggleNote() {
      if (this.noteBusy) return
      this.noteOpen = !this.noteOpen
      if (this.noteOpen && !this.noteLoaded) await this.syncNote()
    },
    async deleteNote() {
      try {
        await this.$confirm('从账号删除便笺并清空当前编辑内容？已生成的回信会保留。', '删除私人便笺')
      } catch { return }
      await this.syncNote('')
    },
    async syncNote(value) {
      const session = this.$store.state.auth.token
      if (!session || session !== tokenStorage.getToken()) {
        this.noteOpen = false
        return this.$message.error('账号已变化，请刷新页面')
      }
      this.noteBusy = true
      try {
        const reading = value === undefined
        const { note } = await (reading ? userApi.replyNote() : userApi.saveReplyNote(value))
        if (session !== tokenStorage.getToken() || session !== this.$store.state.auth.token) return
        this.savedNote = this.note = note
        this.noteLoaded = true
        if (!note) this.attachNote = false
        if (!reading) this.$message.success(note ? '便笺已保存' : '便笺已删除')
      } catch {
        if (!this.noteLoaded) this.noteOpen = false
        this.$message.error('便笺同步失败，请重试')
      } finally {
        this.noteBusy = false
      }
    },
    pickMemory({ kind, id, version, day, label, excerpt }) {
      if (!this.acceptsExtras) return
      this.memoryEntry = { ref: { kind, id, version }, day, label }
      this.memory = excerpt
      this.picking = false
      this.$nextTick(() => {
        this.$refs.memoryInput?.focus({ preventScroll: true })
        this.$refs.memoryInput?.$el.scrollIntoView({ block: 'nearest' })
      })
    },
    clearMemory() {
      this.memoryEntry = null
      this.memory = ''
      this.picking = false
    },
    resetContext() {
      this.attachNote = this.noteOpen = false
      this.note = this.savedNote
      this.clearMemory()
    },
    warnBeforeClose(event) {
      if (!this.$store.state.auth.user || (!this.hasDraft && !this.draftFailed)) return
      event.preventDefault()
      event.returnValue = true
    },
    trackDelivery(requestId) {
      this.pendingRequestId = requestId
      this.saveDraft()
    },
    saveDraft() {
      const form = this.form
      try {
        // pendingRequestId 仅供查询。刷新后不恢复公开授权、附件或带附件的重寄编号。
        sessionStorage.setItem(this.draftKey, JSON.stringify({
          ...form, isPublic: false,
          requestId: form.isPublic || this.includedNote || this.includedMemory ? null : form.requestId,
          pendingRequestId: this.pendingRequestId || undefined
        }))
        this.hasDraft = true
        this.draftFailed = false
      } catch {
        this.draftFailed = true
      }
    },
    clearDraft() {
      this.sent = true
      this.reviewing = false
      this.resetContext()
      this.removeDraft()
    },
    removeDraft() {
      this.pendingRequestId = ''
      this.hasDraft = this.restored = false
      try {
        sessionStorage.removeItem(this.draftKey)
        this.draftFailed = false
      } catch {
        this.draftFailed = true
      }
    },
    async discardDraft() {
      try {
        await this.$confirm('删除当前未寄出的草稿？', '丢弃草稿', { confirmButtonText: '丢弃', cancelButtonText: '继续写' })
        this.resetForm()
      } catch { /* 保留草稿 */ }
    },
    chooseCustom() {
      const name = this.customName.trim().replace(/^十年后的/, '').trim()
      if (name) this.chooseRecipient('十年后的' + name)
    },
    chooseRecipient(value) {
      const greeting = recipient => this.recipients.find(r => r.value === recipient)?.greeting || recipient.slice(4)
      if (this.form.recipient !== value || !this.form.salutation) {
        this.resetContext()
        this.form.salutation = greeting(value)
      }
      this.form.recipient = value
      this.customName = ''
      this.choosing = false
      this.$nextTick(() => this.$refs.bodyInput?.focus({ preventScroll: true }))
    },
    isDeliveryDateDisabled(date) {
      return formatDate(date, 'YYYY-MM-DD') <= formatDate(new Date(), 'YYYY-MM-DD')
    },
    changeDeliveryMode(mode) {
      if (mode === 'scheduled') {
        this.resetContext()
        this.form.isPublic = false
      }
      else this.form.deliverOn = null
    },
    toggleMood(m) {
      var i = this.form.moods.indexOf(m)
      if (i > -1) this.form.moods.splice(i, 1)
      else this.form.moods.push(m)
    },
    resumeWriting() {
      this.reviewing = false
      this.$nextTick(() => this.$refs.bodyInput?.focus())
    },
    handleSubmit(checkedRequest) {
      if (!this.canSend) return
      if (this.needsReview && !this.reviewing) {
        this.reviewing = true
        return
      }
      this.$emit('submit', { ...this.form,
        ...(checkedRequest && checkedRequest === this.form.requestId ? { confirmedSafe: true } : {}), ...(this.includedNote ? { note: this.includedNote } : {}),
        ...(this.includedMemory ? { memory: this.includedMemory, memoryRef: this.memoryEntry.ref } : {}) })
    },
    resetForm() {
      this.$emit('reset')
      this.$refs.extras.open = false
      this.focused = false
      this.clearDraft()
      this.sent = false
      this.choosing = true
      this.customName = ''
      this.reviewing = false
      this.promptIndex = -1
      this.form = createForm()
    }
  }
}
</script>

<style lang="less" scoped>
.letter-form { max-width: 760px; margin: 0 auto; color: var(--tc-ink); --el-color-primary: var(--tc-teal); }

.memory, .draft-status { font-size: 14px; background: var(--paper); border: 1px solid var(--el-border-color); border-radius: 12px; padding: 12px; margin: 14px 0; }
.draft-status { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 0; }
.pick-toggle { background: transparent; border: none; font: inherit; color: var(--tc-teal); cursor: pointer; min-height: 40px; }
.pick-toggle:hover { text-decoration: underline; text-underline-offset: 4px; }
.excerpt { white-space: pre-wrap; overflow-wrap: anywhere; margin: 8px 0; }
.memory { overflow-wrap: anywhere; }
.memory .delivery-hint { margin: 6px 0 10px; }
.step-content { min-height: 300px; }
.step-title { font: 600 clamp(19px, 3.5vw, 23px)/1.5 var(--tc-serif); color: var(--tc-ink); text-align: center; margin-bottom: 23px; }
.recipient-picker, .stationery {
  background: var(--tc-paper);
  border: 1px solid var(--tc-edge);
  box-shadow: 0 12px 32px #21352e0b, 0 2px 5px #31433908;
  border-radius: 8px;
}
.recipient-picker { text-align: center; padding: clamp(24px, 4vw, 44px) clamp(18px, 5vw, 56px); }
.choices { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.choices button {
  display: grid;
  justify-items: center;
  gap: 13px;
  color: var(--tc-ink);
  background: transparent;
  border: 0;
  padding: 6px 4px;
  font: 600 18px/1.6 var(--tc-serif);
  cursor: pointer;
}
.stamp-frame {
  display: block;
  width: min(100%, 135px);
  filter: drop-shadow(0 1px 2px #46280642);
}
.recipient-stamp {
  display: block;
  width: 100%;
  padding: 8px;
  background: #fffaf0;
  mask:
    radial-gradient(circle at top, transparent 2px, #000 2.6px) top / 8px 100% repeat-x,
    radial-gradient(circle at bottom, transparent 2px, #000 2.6px) bottom / 8px 100% repeat-x,
    radial-gradient(circle at left, transparent 2px, #000 2.6px) left / 100% 8px repeat-y,
    radial-gradient(circle at right, transparent 2px, #000 2.6px) right / 100% 8px repeat-y;
  mask-composite: intersect;
}
.dark-mode .recipient-stamp { background: #e5dcc8; }
.choices button:is(:hover, :focus-visible, [aria-pressed=true]) { color: var(--seal); text-decoration: underline; text-underline-offset: 6px; }
@media (prefers-reduced-motion: no-preference) {
  .stamp-frame { transition: transform 230ms ease; }
  .choices button:is(:hover, :focus-visible) .stamp-frame { transform: translateY(-4px) rotate(-3deg); }
}
.custom-address { max-width: 510px; margin: 32px auto 0; font-size: 14px; }
.custom-address label { display: flex; align-items: center; justify-content: center; gap: 14px; color: var(--tc-muted); }
.custom-address label::before, .custom-address label::after { content: ''; flex: 1; border-top: 1px solid var(--tc-edge); }
.custom-address > div { display: flex; gap: 10px; margin-top: 16px; }
.custom-address .el-input { min-width: 0; }
.custom-address :deep(.el-input__inner) { font-size: 16px; }
.custom-address .el-button { height: 44px; }
.custom-address .el-button:not(.is-disabled), .custom-tag.checked { background: var(--tc-teal); color: var(--tc-on-teal); border-color: var(--tc-teal); }
.recipient-picker > .pick-toggle { margin-top: 16px; overflow-wrap: anywhere; }
.address-line { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.address-line .letter-stamp { width: min(28%, 119px); flex: none; }
.change-recipient { font: 600 20px/1.6 var(--tc-serif); color: var(--tc-ink); overflow-wrap: anywhere; text-align: left; }
.change-recipient small { font: 13px sans-serif; white-space: nowrap; color: var(--tc-teal); text-decoration: underline; text-underline-offset: 4px; }

.extras { margin-top: 12px; }
.extras summary { color: var(--tc-teal); cursor: pointer; font-size: 14px; padding: 8px 0; }
.extras[open] summary { margin-bottom: 12px; }
.mood-tags { display: flex; flex-wrap: wrap; gap: 10px; }
.custom-tag { min-height: 40px; padding: 8px 18px; border-radius: 20px; background: transparent; font: inherit; font-size: 14px; cursor: pointer; border: 1px solid var(--tc-edge); color: var(--tc-ink); user-select: none; }
.custom-tag:hover { border-color: var(--tc-teal); }
.write-form { margin: 0 auto; }
.stationery {
  --rule: #d4dfda;
  color: var(--tc-ink);
  padding: 20px clamp(16px, 4vw, 42px);
  margin-bottom: 20px;
  scroll-margin-top: 82px;
}
.dark-mode .stationery { --rule: #405351; }
.desk-tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; color: var(--tc-muted); font-size: 14px; margin-bottom: 16px; border-bottom: 1px solid var(--rule); }
.stationery :deep(.el-form-item__label) { font-size: 13px; color: var(--tc-muted); margin-bottom: 0; }
.stationery :deep(.el-input__wrapper), .stationery :deep(.el-textarea__inner) {
  padding: 0; box-shadow: none; border-radius: 0; background: transparent;
}
.stationery :deep(.el-input__inner), .stationery :deep(.el-textarea__inner) {
  color: var(--tc-ink); background: transparent; font: 18px/36px var(--tc-serif); letter-spacing: .02em;
}
.stationery :deep(.el-input), .stationery :deep(.el-textarea) { color: inherit; }
.stationery :deep(.el-textarea__inner) {
  background-image: repeating-linear-gradient(transparent 0 35px, var(--rule) 35px 36px);
  background-attachment: local; padding-bottom: 36px; resize: vertical;
}
.stationery :deep(.el-input__count-inner), .stationery :deep(.el-input__count) { background: transparent; color: var(--tc-muted); }
.stationery :deep(.el-textarea__inner::placeholder) { color: var(--tc-muted); }
.stationery :deep(.el-form-item:focus-within .el-form-item__label) { text-decoration: underline; text-underline-offset: 4px; }
.stationery .salutation, .stationery .manuscript { margin-bottom: 6px; }
.focus-note { color: var(--tc-muted); font-size: 13px; }
.letter-form.focused { max-width: 820px; box-shadow: none; padding: 0; background: transparent; }
.focused .draft-status, .focused .step-title { display: none; }
.focused .write-form { max-width: none; }
.focused .stationery { padding: clamp(14px, 4vw, 38px); box-shadow: @shadow-card; }
.focused :deep(.el-textarea__inner) { height: clamp(250px, 55dvh, 700px); }
.dispatch { margin-top: 18px; text-align: center; font-size: 14px; }
.publishing { font-weight: bold; color: var(--seal); }
.form-actions { display: flex; justify-content: center; gap: 16px; margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--tc-edge); }
.form-actions .el-button { margin-left: 0; white-space: normal; min-height: 46px; padding-inline: 30px; }
@media (max-width: @screen-sm) {
  .step-content { min-height: 0; }

  .form-actions { margin-top: 20px; padding-top: 16px; gap: 8px; }
  .form-actions .el-button { flex: 1 1 auto; padding-inline: 10px; }
  .write-form :deep(.el-date-editor) { width: 100%; max-width: 320px; }
}
@media (max-width: 560px) {
  .choices { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .choices button { padding: 2px; gap: 6px; font-size: 17px; }
  .stamp-frame { width: min(100%, 110px); }
  .custom-address { margin-top: 20px; }
  .custom-address > div { flex-direction: column; }
  .custom-address .el-input { height: 44px; }
  .change-recipient { font-size: 18px; }
}
.delivery-hint { color: var(--tc-muted); line-height: 1.6; font-size: 14px; }
</style>
