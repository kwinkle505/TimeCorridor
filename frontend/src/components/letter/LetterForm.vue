<template>
  <div class="letter-form" :class="{ focused }" @keydown.esc="setFocus(false)">
    <div v-if="hasDraft || draftFailed" class="draft-status">
      <span role="status">{{ draftFailed ? '暂存失败，离开前请先复制正文' : restored ? '已恢复本页草稿，公开、回忆和表达习惯已重置' : '已暂存于当前标签页，关闭前请寄出' }}</span>
      <el-button link @click="discardDraft">丢弃草稿</el-button>
    </div>
    <el-steps :active="currentStep" finish-status="success" class="form-steps" align-center>
      <el-step title="收件人" />
      <el-step title="信件类型" />
      <el-step title="写信" />
      <el-step title="确认" />
    </el-steps>

    <!-- 步骤1：选择收信对象 -->
    <div v-show="currentStep === 0" class="step-content">
      <h3 class="step-title" tabindex="-1">你想给谁写信？</h3>
      <div class="recipient-cards">
        <button v-for="item in recipients" :key="item.value" type="button"
          class="recipient-card" :class="{ active: form.recipient === item.value }"
          :aria-pressed="String(form.recipient === item.value)"
          @click="chooseRecipient(item)">
          <span aria-hidden="true" class="recipient-icon">{{ item.icon }}</span>
          <span class="recipient-label">{{ item.label }}</span>
        </button>
      </div>
    </div>

    <!-- 步骤2：选择信件类型 -->
    <div v-show="currentStep === 1" class="step-content">
      <h3 class="step-title" tabindex="-1">这封信是为了什么？（可多选，至少选1个）</h3>
      <div class="type-tags">
        <button v-for="t in letterTypes" :key="t.value" type="button"
          class="custom-tag" :class="{ checked: form.types.includes(t.value) }"
          :aria-pressed="String(form.types.includes(t.value))"
          @click="toggleType(t.value)">
          {{ t.label }}
        </button>
      </div>
    </div>

    <!-- 步骤3：写信 -->
    <div v-show="currentStep === 2" class="step-content">
      <h3 class="step-title" tabindex="-1">写给{{ form.recipient }}</h3>
      <el-form label-position="top" class="write-form" @submit.prevent>
        <section class="stationery" aria-label="信纸">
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
              :placeholder="prompts[promptIndex]" maxlength="500" show-word-limit />
          </el-form-item>
          <button v-if="!form.content" type="button" class="pick-toggle" @click="promptIndex = (promptIndex + 1) % prompts.length">换个开头</button>
          <p v-if="focused" class="focus-note">{{ draftFailed ? '暂存失败，请先复制正文' : hasDraft ? '已暂存于当前标签页' : '写下正文后自动暂存' }}</p>
        </section>
        <div v-show="!focused">
          <el-form-item label="情绪标签（可多选）">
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
            <p v-if="form.deliveryMode === 'scheduled'" class="delivery-hint">仅保存原信，到期投递到你的站内信箱。</p>
            <p v-else class="delivery-hint">正文将发送给 AI 服务生成回信，请避免填写敏感信息。</p>
          </el-form-item>
          <el-form-item v-if="form.deliveryMode === 'immediate'" label="想听怎样的回信？">
            <div class="mood-tags">
              <button v-for="(label, key) in tones" :key="key" type="button" class="custom-tag"
                :class="{ checked: tone === key }" :aria-pressed="tone === key" @click="tone = key">{{ label }}</button>
            </div>
          </el-form-item>
          <el-form-item v-if="form.deliveryMode === 'scheduled'" label="投递日期">
            <el-date-picker v-model="form.deliverOn" type="date" value-format="YYYY-MM-DD"
              aria-label="投递日期" placeholder="选择未来日期" :disabled-date="isDeliveryDateDisabled" />
          </el-form-item>
          <el-form-item v-else>
            <el-switch v-model="form.isPublic" active-text="公开原信和回信" inactive-text="仅自己可见" />
          </el-form-item>
          <section v-if="canUseStyle" class="memory">
            <button type="button" class="pick-toggle" :aria-expanded="styleOpen" @click="toggleStyle">
              像我说话 · {{ chosenStyle.length ? '已选 ' + chosenStyle.length + ' 项' : styleOpen ? '收起' : '看看我的表达习惯' }}
            </button>
            <p class="delivery-hint">点击后在本地分析最近 20 封写给自己的即时信。只把本次选中的习惯发给 AI，不附旧信原文。</p>
            <p v-if="styleBusy" role="status">正在读旧信…</p>
            <template v-if="styleOpen && styleReport">
              <p class="delivery-hint">{{ styleReport.estimated ? '从 ' + styleReport.count + ' 封信中找到这些特点' : '还看不出明显习惯，可以自己挑' }} · 最多选三项</p>
              <div class="mood-tags">
                <button v-for="item in styleReport.options" :key="item.key" type="button" class="custom-tag"
                  :aria-pressed="styleKeys.includes(item.key)" :class="{ checked: styleKeys.includes(item.key) }"
                  :disabled="styleKeys.length >= 3 && !styleKeys.includes(item.key)" @click="selectStyle(item.key)">{{ item.label }}</button>
              </div>
              <el-button v-if="styleKeys.length" link @click="styleKeys = []">清空选择</el-button>
            </template>
          </section>
          <section v-if="form.deliveryMode === 'immediate' && !form.isPublic" class="memory">
            <button type="button" class="pick-toggle" :aria-expanded="noteOpen" @click="toggleNote">
              私人便笺 · {{ attachNote ? '本次附上' : noteOpen ? '收起' : '让回信更懂我' }}
            </button>
            <template v-if="noteOpen && noteLoaded">
              <p class="delivery-hint">写下说话习惯或一直惦记的事。保存到账号后可反复使用，每封信单独勾选才会发给 AI，回信可能提到这些细节。</p>
              <el-input v-model="note" type="textarea" :disabled="noteBusy" :rows="3" maxlength="300" show-word-limit
                aria-label="私人便笺" placeholder="比如，我习惯把练琴叫作给楼下开演唱会。难过的时候，我不太爱听大道理。" @input="attachNote = false" />
              <div>
                <el-button link :disabled="noteBusy || !note.trim() || note.trim() === savedNote" @click="syncNote(note.trim())">保存到账号</el-button>
                <el-button v-if="savedNote" link type="danger" :disabled="noteBusy" @click="deleteNote">删除已存便笺</el-button>
              </div>
              <el-checkbox v-model="attachNote" :disabled="!note.trim() || noteBusy">本次附上这段文字</el-checkbox>
            </template>
            <p v-else-if="noteBusy" class="delivery-hint">正在读取便笺…</p>
          </section>
          <section v-if="form.deliveryMode === 'immediate' && !form.isPublic" class="memory">
            <button type="button" class="pick-toggle" :aria-expanded="picking" @click="picking = !picking">
              {{ picking ? '收起列表' : memory ? '换一段回忆' : '为这封回信选一段回忆（可选）' }}
            </button>
            <p v-if="picking || memory !== null" class="delivery-hint">只把选中的摘录随本次正文发给 AI，回信可能提到其中的细节。</p>
            <TimelineFeed v-if="picking" mode="memory" @pick="pickMemory" />
            <template v-if="memory !== null">
              <el-input v-model="memory" type="textarea" :rows="4" aria-label="编辑回忆摘录" maxlength="400" show-word-limit />
              <p class="delivery-hint">可删改摘录，不会改动原记录。</p>
              <el-button link @click="clearMemory">移除回忆</el-button>
            </template>
          </section>
        </div>
      </el-form>
    </div>

    <!-- 步骤4：确认 -->
    <div v-show="currentStep === 3" class="step-content">
      <h3 class="step-title" tabindex="-1">寄出前，再读一遍</h3>
      <article class="confirm-card">
        <header class="paper-head">
          <strong>致{{ form.recipient }}</strong>
          <span class="postmark">{{ season }} · {{ form.writeDate }}</span>
        </header>
        <p v-if="form.salutation">{{ form.salutation }}</p>
        <p class="paper-body">{{ form.content }}</p>
        <footer>{{ [...typeLabels, ...form.moods].join(' · ') }}</footer>
      </article>
      <aside v-if="chosenStyle.length" class="memory">本次参考的表达习惯<p class="excerpt">{{ chosenStyle.map(item => item.label).join(' · ') }}</p></aside>
      <aside v-if="includedNote" class="memory">本次发送给 AI 的私人便笺<p class="excerpt">{{ includedNote }}</p></aside>
      <aside v-if="memory" class="memory">仅本次发送给 AI 的旧记录<p class="excerpt">{{ memory }}</p></aside>
      <p v-if="form.deliveryMode === 'scheduled'" class="dispatch">{{ form.deliverOn }} 送达站内信箱 · 仅自己可见 · 不生成回信</p>
      <p v-else class="dispatch" :class="{ publishing: form.isPublic }">
        即时回信 · {{ tones[tone] }} · {{ form.isPublic ? '原信和回信将在故事墙公开，访客可读' : '仅自己可见' }}
      </p>
    </div>

    <!-- 操作按钮 -->
    <div v-show="!focused" class="form-actions">
      <el-button v-if="currentStep > 0" @click="currentStep--">上一步</el-button>
      <el-button v-if="currentStep < 3" type="primary" :disabled="!canNext" @click="currentStep++">下一步</el-button>
      <el-button v-if="currentStep === 3" type="primary" size="large" @click="handleSubmit">
        {{ form.deliveryMode === 'scheduled' ? '保存定时信' : '保存并生成回信' }}
      </el-button>
    </div>
  </div>
</template>

<script>
import { userApi, tokenStorage } from '@/api'
import TimelineFeed from '@/components/TimelineFeed.vue'
import { formatDate } from '@/utils/helpers'

function getTodayDate() {
  var d = new Date()
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'
}
function createForm() {
  return {
    recipient: '十年后的自己',
    types: [],
    salutation: '亲爱的我',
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
  components: { TimelineFeed },
  emits: ['submit'],
  data() {
    return {
      currentStep: 0,
      focused: false,
      promptIndex: 0,
      prompts: ['今天有一件小事，我怕以后会忘记。', '如果十年后还能听见今天的声音……', '有个问题，我一直想问你。', '刚才经过一个熟悉的地方，忽然想起……'],
      memory: null, picking: false,
      styleOpen: false, styleBusy: false, styleReport: null, styleKeys: [],
      noteOpen: false, noteLoaded: false, noteBusy: false,
      savedNote: '', note: '', attachNote: false,
      tone: 'natural',
      tones: { natural: '自然随信', quiet: '静静陪我', playful: '轻松一点', direct: '直说就好' },
      hasDraft: false, draftFailed: false, restored: false,
      draftKey: 'tc_letter_draft_' + this.$store.state.auth.user.id,
      form: createForm(),
      recipients: [
        { value: '十年后的自己', label: '自己', greeting: '亲爱的我', icon: '🙋' },
        { value: '十年后的父母', label: '父母', greeting: '亲爱的爸爸妈妈', icon: '👨‍👩‍👧' },
        { value: '十年后的朋友', label: '朋友', greeting: '老朋友', icon: '👫' },
        { value: '十年后的爱人', label: '爱人', greeting: '亲爱的', icon: '💑' }
      ],
      letterTypes: [
        { value: 'comfort', label: '💔 需要安慰', display: '需要安慰' },
        { value: 'direction', label: '🎯 需要方向', display: '需要方向' },
        { value: 'joy', label: '🎉 分享喜悦', display: '分享喜悦' },
        { value: 'gratitude', label: '🙏 表达感谢', display: '表达感谢' },
        { value: 'vent', label: '😤 宣泄情绪', display: '宣泄情绪' },
        { value: 'explore', label: '🤔 自我探索', display: '自我探索' }
      ],
      moodOptions: ['迷茫', '期待', '遗憾', '感恩', '焦虑', '幸福', '思念', '勇敢']
    }
  },
  mounted() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(this.draftKey))
      if (draft?.content && typeof draft.content === 'string' && Array.isArray(draft.types) && Array.isArray(draft.moods)) {
        this.form = { ...createForm(), ...draft, isPublic: false, writeDate: getTodayDate() }
        if (draft.deliverOn && draft.deliverOn <= formatDate(new Date(), 'YYYY-MM-DD')) this.form.deliverOn = null
        this.currentStep = draft.types.length ? 2 : 1
        this.hasDraft = this.restored = true
      }
    } catch {
      this.draftFailed = true
    }
    window.addEventListener('beforeunload', this.warnBeforeClose)
  },
  beforeUnmount() {
    window.removeEventListener('beforeunload', this.warnBeforeClose)
  },
  watch: {
    'form.isPublic'(value) {
      if (value) this.resetContext()
    },
    form: {
      deep: true,
      handler(form) {
        if (!form.content.trim()) return this.removeDraft()
        try {
          sessionStorage.setItem(this.draftKey, JSON.stringify({ ...form, isPublic: false }))
          this.hasDraft = true
          this.draftFailed = false
        } catch {
          this.draftFailed = true
        }
      }
    },
    currentStep() {
      this.$nextTick(() => {
        const title = this.$el.querySelectorAll('.step-title')[this.currentStep]
        title?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
      })
    }
  },
  computed: {
    canUseStyle() {
      return this.form.recipient === '十年后的自己' && !this.form.isPublic && this.form.deliveryMode === 'immediate'
    },
    chosenStyle() {
      if (!this.canUseStyle || !this.styleReport) return []
      return this.styleReport.options.filter(item => this.styleKeys.includes(item.key))
    },
    includedNote() {
      return this.attachNote && !this.form.isPublic && this.form.deliveryMode === 'immediate' ? this.note.trim() : ''
    },
    season() {
      return ['冬', '春', '夏', '秋'][Math.floor(((new Date().getMonth() + 1) % 12) / 3)]
    },
    canNext() {
      if (this.currentStep === 0) return !!this.form.recipient
      if (this.currentStep === 1) return this.form.types.length > 0
      if (this.currentStep === 2) {
        return !this.noteBusy && !!this.form.content.trim() && (this.form.deliveryMode !== 'scheduled' || !!this.form.deliverOn)
      }
      return true
    },
    typeLabels() {
      var self = this
      return this.form.types.map(function(v) {
        var found = self.letterTypes.find(function(t) { return t.value === v })
        return found ? found.display : v
      })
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
    async toggleStyle() {
      if (this.styleBusy) return
      this.styleOpen = !this.styleOpen
      if (!this.styleOpen || this.styleReport) return
      const session = this.$store.state.auth.token
      this.styleBusy = true
      try {
        if (!session || session !== tokenStorage.getToken()) throw new Error()
        const report = await userApi.writingStyle()
        if (session === tokenStorage.getToken() && this.styleOpen) this.styleReport = report
      } catch {
        this.styleOpen = false
        this.$message.error('暂时无法分析表达习惯，请稍后重试')
      } finally {
        this.styleBusy = false
      }
    },
    selectStyle(key) {
      if (this.styleKeys.includes(key)) {
        this.styleKeys = this.styleKeys.filter(item => item !== key)
        return
      }
      if (key === 'short' || key === 'flowing') {
        this.styleKeys = this.styleKeys.filter(item => item !== 'short' && item !== 'flowing')
      }
      if (this.styleKeys.length < 3) this.styleKeys.push(key)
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
        if (session !== tokenStorage.getToken()) return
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
    pickMemory(entry) {
      this.memory = entry.day + (entry.kind === 'journal' ? ' 的日记' : ' 的信') + '\n' + entry.excerpt
      this.picking = false
    },
    clearMemory() {
      this.memory = null
      this.picking = false
    },
    resetContext() {
      this.styleKeys = []
      this.styleOpen = false
      this.styleReport = null
      this.attachNote = this.noteOpen = false
      this.note = this.savedNote
      this.clearMemory()
    },
    warnBeforeClose(event) {
      if (!this.$store.state.auth.user || (!this.hasDraft && !this.draftFailed)) return
      event.preventDefault()
      event.returnValue = true
    },
    clearDraft() {
      this.resetContext()
      this.removeDraft()
    },
    removeDraft() {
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
    chooseRecipient(item) {
      if (this.form.recipient !== item.value) this.resetContext()
      const previous = this.recipients.find(r => r.value === this.form.recipient)
      if (this.form.salutation === previous?.greeting) this.form.salutation = item.greeting
      this.form.recipient = item.value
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
    toggleType(v) {
      var i = this.form.types.indexOf(v)
      if (i > -1) this.form.types.splice(i, 1)
      else this.form.types.push(v)
    },
    toggleMood(m) {
      var i = this.form.moods.indexOf(m)
      if (i > -1) this.form.moods.splice(i, 1)
      else this.form.moods.push(m)
    },
    handleSubmit() {
      this.$emit('submit', { ...this.form }, this.form.isPublic || this.form.deliverOn ? '' : this.memory?.trim(), this.tone, this.includedNote, this.chosenStyle.map(item => item.key))
    },
    resetForm() {
      this.tone = 'natural'
      this.focused = false
      this.clearDraft()
      this.currentStep = 0
      this.form = createForm()
    }
  }
}
</script>

<style lang="less" scoped>
.letter-form { max-width: 720px; margin: 0 auto; padding: 32px; background: @card-bg; --el-color-primary: #984a34; --el-color-success: #49705b; border-radius: @border-radius-lg; box-shadow: @shadow-card; }
.form-steps { margin-bottom: 32px; }
.memory, .draft-status { font-size: 14px; background: var(--paper); border: 1px solid var(--el-border-color); border-radius: 12px; padding: 12px; margin: 14px 0; }
.draft-status { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 0; }
.pick-toggle { background: transparent; border: none; font: inherit; color: var(--seal); cursor: pointer; min-height: 36px; }
.excerpt { white-space: pre-wrap; overflow-wrap: anywhere; margin: 8px 0; }
.memory .delivery-hint { margin-bottom: 10px; }
.step-content { min-height: 300px; }
.step-title { font-size: 20px; font-weight: 500; color: @primary-color; text-align: center; margin-bottom: 24px; }
.recipient-cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; max-width: 400px; margin: 0 auto; }
.recipient-card { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 32px 16px; border: 2px solid @border-color; border-radius: @border-radius-md; cursor: pointer; transition: all 0.3s; background: @bg-color; user-select: none; }
.recipient-card .recipient-icon { font-size: 36px; }
.recipient-card .recipient-label { font-size: 16px; color: @text-color; }
.recipient-card:hover { border-color: @secondary-color; transform: translateY(-4px); box-shadow: @shadow-hover; }
.recipient-card.active { border-color: @accent-color; background: rgba(232, 141, 94, 0.08); }
.recipient-card.active .recipient-label { color: #984a34; font-weight: 600; }
.type-tags { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; max-width: 500px; margin: 0 auto; }
.mood-tags { display: flex; flex-wrap: wrap; gap: 10px; }
.custom-tag { display: inline-block; padding: 8px 18px; border-radius: 20px; font-size: 14px; cursor: pointer; border: 1px solid @border-color; color: @text-color; transition: all 0.25s; user-select: none; }
.custom-tag:hover { border-color: @accent-color; color: @accent-color; }
.write-form { max-width: 620px; margin: 0 auto; }
.stationery {
  --rule: #e6daca;
  background: #fffaf1;
  color: #463124;
  border: 1px solid var(--rule);
  border-radius: 5px;
  padding: 12px clamp(12px, 4vw, 28px);
  margin-bottom: 24px;
  scroll-margin-top: 82px;
}
.dark-mode .stationery { background: #232932; color: #f0e9de; --rule: #414953; }
.desk-tools { display: flex; align-items: center; justify-content: space-between; color: var(--seal); font-size: 14px; margin-bottom: 10px; }
.stationery :deep(.el-form-item__label) { font-size: 13px; color: var(--seal); margin-bottom: 0; }
.stationery :deep(.el-input__wrapper), .stationery :deep(.el-textarea__inner) {
  padding: 0; box-shadow: none; border-radius: 0; background: transparent;
}
.stationery :deep(.el-input__inner), .stationery :deep(.el-textarea__inner) {
  color: inherit; background: transparent; font: 17px/34px 'Songti SC', SimSun, serif;
}
.stationery :deep(.el-input), .stationery :deep(.el-textarea) { color: inherit; }
.stationery :deep(.el-textarea__inner) {
  background-image: repeating-linear-gradient(transparent 0 33px, var(--rule) 33px 34px);
  background-attachment: local; padding-bottom: 34px; resize: vertical;
}
.stationery :deep(.el-input__count-inner), .stationery :deep(.el-input__count) { background: transparent; color: var(--seal); }
.stationery :deep(.el-textarea__inner::placeholder) { color: #786858; }
.dark-mode .stationery :deep(.el-textarea__inner::placeholder) { color: #b9b0a6; }
.stationery :deep(.el-form-item:focus-within .el-form-item__label) { text-decoration: underline; text-underline-offset: 4px; }
.stationery .salutation, .stationery .manuscript { margin-bottom: 6px; }
.focus-note { color: var(--seal); font-size: 13px; }
.letter-form.focused { max-width: 820px; box-shadow: none; padding: 0; background: transparent; }
.focused .form-steps, .focused .draft-status, .focused .step-title { display: none; }
.focused .write-form { max-width: none; }
.focused .stationery { padding: clamp(14px, 4vw, 38px); box-shadow: @shadow-card; }
.focused :deep(.el-textarea__inner) { height: clamp(250px, 55dvh, 700px); }
.confirm-card {
  padding: clamp(16px, 4vw, 32px);
  color: #412e25;
  background: #fffaf0;
  border: 1px solid #e5d3be;
  border-radius: 5px;
  font: 17px/2 'Songti SC', SimSun, serif;
}
.paper-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
.postmark { border: 3px double currentColor; border-radius: 50%; color: #984a34; padding: 4px 14px; transform: rotate(-6deg); font: 13px/2 Georgia, serif; }
.paper-body { white-space: pre-wrap; background: repeating-linear-gradient(transparent 0 calc(2em - 1px), #ebdecb calc(2em - 1px) 2em); }
.confirm-card footer { font: 13px/1.7 @font-family-cn; margin-top: 20px; color: #775b4d; }
.dispatch { margin-top: 18px; text-align: center; font-size: 14px; }
.publishing { font-weight: bold; color: #963c28; }
.form-actions { display: flex; justify-content: center; gap: 16px; margin-top: 32px; padding-top: 24px; border-top: 1px solid @border-color; }
.recipient-card, .custom-tag { font-family: inherit; }
.custom-tag { min-height: 40px; background: transparent; }
.custom-tag.checked, .form-actions .el-button--primary:not(.is-disabled) { background: #984a34; border-color: #984a34; color: white; }
.dark-mode .letter-form {
  --el-color-primary: #ecab89;
  --el-color-success: #a6cfb2;
  background: @dark-card-bg;
  .recipient-card, .custom-tag { background: @dark-card-bg-elevated; border-color: @dark-border-color-light; }
  .recipient-label, .step-title, .custom-tag, .delivery-hint { color: @dark-text-color; }
  .recipient-card.active, .custom-tag.checked { border-color: @accent-light; background: #52352b; }
  .recipient-card.active .recipient-label, .publishing { color: @accent-light; }
  .form-actions { border-color: @dark-border-color-light; }
  .confirm-card { background: #272a31; border-color: #514944; color: #f3e9db; }
  .postmark, .confirm-card footer { color: #ecab89; }
  .paper-body { background: none; }
}
.confirm-card { overflow-wrap: anywhere; }
.form-actions .el-button { margin-left: 0; white-space: normal; min-height: 44px; }
@media (max-width: @screen-sm) {
  .letter-form { padding: 16px; }
  .step-content { min-height: 0; }
  .form-steps { margin-bottom: 22px; }
  .form-steps :deep(.el-step__title) { font-size: 12px; line-height: 1.4; padding: 5px 2px; }
  .recipient-card { padding: 18px 8px; }
  .form-actions { margin-top: 20px; padding-top: 16px; gap: 8px; }
  .form-actions .el-button { flex: 1 1 auto; padding-inline: 10px; }
  .write-form :deep(.el-date-editor) { width: 100%; max-width: 320px; }
}
.delivery-hint { color: @text-secondary; line-height: 1.6; }
</style>
