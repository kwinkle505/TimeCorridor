<template>
  <div class="letter-form">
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
      <h3 class="step-title" tabindex="-1">写下你的心声</h3>
      <el-form label-position="top" class="write-form">
        <el-form-item label="称呼">
          <el-input v-model="form.salutation" placeholder="写下你习惯的称呼" maxlength="20" show-word-limit />
        </el-form-item>
        <el-form-item label="正文">
          <el-input v-model="form.content" type="textarea" :rows="8"
            placeholder="写下你此刻的心事、遗憾、愿望或任何想说的话..." maxlength="500" show-word-limit />
        </el-form-item>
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
        <el-form-item v-if="form.deliveryMode === 'scheduled'" label="投递日期">
          <el-date-picker v-model="form.deliverOn" type="date" value-format="YYYY-MM-DD"
            aria-label="投递日期" placeholder="选择未来日期" :disabled-date="isDeliveryDateDisabled" />
        </el-form-item>
        <el-form-item v-else>
          <el-switch v-model="form.isPublic" active-text="公开原信和回信" inactive-text="仅自己可见" />
        </el-form-item>
        <p class="delivery-hint">写于 {{ form.writeDate }}</p>
      </el-form>
    </div>

    <!-- 步骤4：确认 -->
    <div v-show="currentStep === 3" class="step-content">
      <h3 class="step-title" tabindex="-1">寄出前，再读一遍</h3>
      <article class="confirm-card">
        <header class="paper-head">
          <strong>致{{ form.recipient }}</strong>
          <span class="postmark">{{ form.writeDate }}</span>
        </header>
        <p v-if="form.salutation">{{ form.salutation }}</p>
        <p class="paper-body">{{ form.content }}</p>
        <footer>{{ [...typeLabels, ...form.moods].join(' · ') }}</footer>
      </article>
      <p v-if="form.deliveryMode === 'scheduled'" class="dispatch">{{ form.deliverOn }} 送达站内信箱 · 仅自己可见 · 不生成回信</p>
      <p v-else class="dispatch" :class="{ publishing: form.isPublic }">
        立即生成 AI 回信 · {{ form.isPublic ? '原信和回信将在故事墙公开，访客可读' : '仅自己可见' }}
      </p>
    </div>

    <!-- 操作按钮 -->
    <div class="form-actions">
      <el-button v-if="currentStep > 0" @click="currentStep--">上一步</el-button>
      <el-button v-if="currentStep < 3" type="primary" :disabled="!canNext" @click="currentStep++">下一步</el-button>
      <el-button v-if="currentStep === 3" type="primary" size="large" @click="handleSubmit">
        {{ form.deliveryMode === 'scheduled' ? '保存定时信' : '保存并生成回信' }}
      </el-button>
    </div>
  </div>
</template>

<script>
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
  data() {
    return {
      currentStep: 0,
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
  watch: {
    currentStep() {
      this.$nextTick(() => {
        const title = this.$el.querySelectorAll('.step-title')[this.currentStep]
        title?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
      })
    }
  },
  computed: {
    canNext() {
      if (this.currentStep === 0) return !!this.form.recipient
      if (this.currentStep === 1) return this.form.types.length > 0
      if (this.currentStep === 2) {
        return !!this.form.content.trim() && (this.form.deliveryMode !== 'scheduled' || !!this.form.deliverOn)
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
    chooseRecipient(item) {
      const previous = this.recipients.find(r => r.value === this.form.recipient)
      if (this.form.salutation === previous?.greeting) this.form.salutation = item.greeting
      this.form.recipient = item.value
    },
    isDeliveryDateDisabled(date) {
      return formatDate(date, 'YYYY-MM-DD') <= formatDate(new Date(), 'YYYY-MM-DD')
    },
    changeDeliveryMode(mode) {
      if (mode === 'scheduled') this.form.isPublic = false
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
      this.$emit('submit', { ...this.form })
    },
    resetForm() {
      this.currentStep = 0
      this.form = createForm()
    }
  }
}
</script>

<style lang="less" scoped>
.letter-form { max-width: 720px; margin: 0 auto; padding: 32px; background: @card-bg; --el-color-primary: #984a34; --el-color-success: #49705b; border-radius: @border-radius-lg; box-shadow: @shadow-card; }
.form-steps { margin-bottom: 32px; }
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
.write-form { max-width: 560px; margin: 0 auto; }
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
.custom-tag.checked, .form-actions .el-button--primary { background: #984a34; border-color: #984a34; color: white; }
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
