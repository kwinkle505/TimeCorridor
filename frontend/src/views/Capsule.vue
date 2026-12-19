<template>
  <div class="container capsule-page">
    <header class="page-header">
      <img src="/images/post/bottle.webp" width="112" height="96" alt="" />
      <div>
        <h1 class="page-title">时光胶囊</h1>
        <p class="page-subtitle">封存一段记忆，约好未来相见的日子。</p>
      </div>
      <router-link to="/gallery" class="gallery-link">胶囊陈列馆 <AppIcon name="el-icon-right" /></router-link>
    </header>

    <div v-if="!currentUser" class="auth-tip">
      <AppIcon name="el-icon-lock" />
      <h2>需要登录</h2>
      <p>登录后可以封存属于自己的时光胶囊</p>
      <el-button type="primary" @click="$router.push('/login')">去登录</el-button>
    </div>

    <div v-else class="page-content">
      <button v-if="readyCapsules.length" type="button" class="ready-note" @click="locate(readyCapsules[0].id)">
        <AppIcon name="el-icon-unlock" />
        <span>{{ readyCapsules.length }} 个胶囊到了约定的日子</span>
        <span>去看看 →</span>
      </button>
      <!-- 创建胶囊表单 -->
      <div class="form-section">
        <div class="section-title">
          <h2>封存新胶囊</h2>
        </div>

        <el-form
          ref="capsuleForm"
          :model="form"
          :rules="rules"
          label-position="top"
          class="capsule-form"
        >
          <!-- 胶囊名称 -->
          <el-form-item label="胶囊名称" prop="name">
            <el-input
              v-model="form.name"
              placeholder="给这个胶囊起个名字..."
              maxlength="30"
              show-word-limit
            />
          </el-form-item>

          <!-- 物品多选 -->
          <el-form-item label="封存物品" prop="items">
            <div class="item-types">
              <el-checkbox-group v-model="form.items">
                <el-checkbox
                  v-for="(item, index) in itemTypes"
                  :key="index"
                  :value="item.key"
                  class="item-checkbox"
                >
                  <AppIcon :name="item.icon" />
                  {{ item.name }}
                </el-checkbox>
              </el-checkbox-group>
            </div>

            <!-- 对应输入区 -->
            <div class="item-inputs">
              <div v-if="form.items.includes('photo')" class="item-input-area">
                <label>照片记忆</label>
                <div class="photo-upload-area">
                  <div v-if="form.photoPreview" class="photo-preview">
                    <img :src="form.photoPreview" alt="照片预览" />
                    <button type="button" class="photo-remove" aria-label="移除照片" @click="form.photoPreview = ''; form.photoDesc = ''"><AppIcon name="el-icon-close" /></button>
                  </div>
                  <button v-else type="button" class="photo-placeholder" @click="$refs.photoInput.click()">
                    <AppIcon name="el-icon-plus" />
                    <span>点击上传照片</span>
                  </button>
                  <input ref="photoInput" type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp" style="display:none" @change="handlePhotoUpload" />
                </div>
                <el-input
                  v-model="form.photoDesc"
                  type="textarea"
                  :rows="2"
                  placeholder="描述这张照片记录了什么故事..."
                  resize="none"
                  style="margin-top:8px"
                />
              </div>

              <div v-if="form.items.includes('song')" class="item-input-area">
                <label>歌曲名</label>
                <el-input
                  v-model="form.songName"
                  placeholder="对你有特殊意义的歌曲名"
                />
                <el-input
                  v-model="form.songArtist"
                  placeholder="演唱者"
                  class="sub-input"
                />
              </div>

              <div v-if="form.items.includes('sentence')" class="item-input-area">
                <label>一句话</label>
                <el-input
                  v-model="form.sentence"
                  type="textarea"
                  :rows="2"
                  placeholder="写下此刻最想记住的一句话"
                  resize="none"
                />
              </div>

              <div v-if="form.items.includes('secret')" class="item-input-area">
                <label>秘密</label>
                <el-input
                  v-model="form.secret"
                  type="textarea"
                  :rows="3"
                  placeholder="把这个秘密藏进胶囊..."
                  resize="none"
                />
              </div>

              <div v-if="form.items.includes('wish')" class="item-input-area">
                <label>愿望</label>
                <el-input
                  v-model="form.wish"
                  type="textarea"
                  :rows="2"
                  placeholder="许下一个愿望..."
                  resize="none"
                />
              </div>
              <p v-if="itemLimitMessage" role="alert" class="public-note">{{ itemLimitMessage }}</p>
            </div>
          </el-form-item>

          <!-- 开启日期 -->
          <el-form-item label="开启日期" prop="openDate">
            <el-date-picker
              v-model="form.openDate"
              type="date"
              placeholder="选择未来开启胶囊的日期"
              :disabled-date="isOpenDateDisabled"
              style="width: 100%"
            />
          </el-form-item>

          <!-- 是否公开 -->
          <el-form-item label="公开设置">
            <el-switch
              v-model="form.isPublic"
              active-text="公开到陈列馆"
              inactive-text="私密（仅自己可见）"
            />
            <p v-if="form.isPublic" class="public-note">名称会立即公开，到期后访客可查看全部内容，包括照片和秘密，即使你还没亲自开启。</p>
          </el-form-item>

          <!-- 提交按钮 -->
          <el-form-item>
            <el-button
              type="primary"
              size="large"
              class="submit-btn"
              :loading="saving"
              :disabled="!!itemLimitMessage"
              @click="handleSubmit"
            >
              <AppIcon name="el-icon-time" /> 封存胶囊
            </el-button>
          </el-form-item>
        </el-form>
      </div>

      <!-- 胶囊封存凭证弹窗 -->
      <el-dialog
        v-model="certificateVisible"
        title="胶囊封存凭证"
        width="min(94vw, 450px)" @closed="stopCountdown"
        :show-close="false"
        :close-on-click-modal="false"
        class="certificate-dialog"
        center
      >
        <div class="certificate-content">
          <div class="certificate-icon">
            <AppIcon name="el-icon-time" />
          </div>
          <h3>「{{ submittedCapsule.name }}」</h3>
          <p class="certificate-desc">已封存于时空回廊</p>
          <div class="countdown-box">
            <p class="countdown-label">距离开启还有</p>
            <div class="countdown-time">
              <span class="time-unit">
                <span class="time-value">{{ countdown.days }}</span>
                <span class="time-label">天</span>
              </span>
              <span class="time-unit">
                <span class="time-value">{{ countdown.hours }}</span>
                <span class="time-label">时</span>
              </span>
              <span class="time-unit">
                <span class="time-value">{{ countdown.minutes }}</span>
                <span class="time-label">分</span>
              </span>
              <span class="time-unit">
                <span class="time-value">{{ countdown.seconds }}</span>
                <span class="time-label">秒</span>
              </span>
            </div>
          </div>
          <p class="open-date">{{ formatDate(submittedCapsule.openDate) }} 起可开启</p>
        </div>
        <template #footer>
          <el-button type="primary" @click="certificateVisible = false">确定</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="contentVisible" title="时光胶囊" width="min(92vw, 560px)" @closed="viewedCapsule = null">
        <article v-if="viewedCapsule" class="keepsake" :class="{ unsealing: firstLook }">
          <header>
            <span>{{ sealDay(viewedCapsule) }} 封存 · {{ formatDate(viewedCapsule.openDate) }} 起可读</span>
            <h2>{{ viewedCapsule.name }}</h2>
            <p>{{ viewedCapsule.isPublic ? '陈列馆已公开' : '仅自己可见' }}</p>
          </header>
          <section v-if="currentItem" :key="itemIndex" class="capsule-detail-item">
            <h3>{{ getItemName(currentItem.type) || '旧时光' }}</h3>
            <img v-if="capsuleImage(currentItem)" :src="capsuleImage(currentItem)" :alt="currentItem.content || '胶囊照片'" class="capsule-detail-photo" />
            <p>{{ currentItem.content || (typeof currentItem === 'string' ? currentItem : '') }}</p>
          </section>
          <p v-else>这个胶囊没有可显示的内容。</p>
          <nav v-if="viewedCapsule.items.length > 1" aria-label="翻看封存物品">
            <el-button :disabled="!itemIndex" @click="itemIndex--">上一件</el-button>
            <span aria-live="polite">{{ itemIndex + 1 }} / {{ viewedCapsule.items.length }}</span>
            <el-button :disabled="itemIndex >= viewedCapsule.items.length - 1" @click="itemIndex++">下一件</el-button>
          </nav>
        </article>
      </el-dialog>

      <!-- 我的胶囊列表 -->
      <div class="my-capsules">
        <div class="section-title">
          <h2>我的胶囊</h2>
          <span class="count">共 {{ capsules.length }} 个</span>
        </div>

        <div v-if="capsules.length > 0" class="capsules-list">
          <div
            v-for="capsule in capsules"
            :key="capsule.id"
            :id="'capsule-' + capsule.id" tabindex="-1"
            :class="['capsule-item', { opened: capsule.isOpened }]"
          >
            <div class="capsule-status">
              <span v-if="capsule.isOpened" class="status-badge opened">已开启</span>
              <span v-else-if="isOpenable(capsule)" class="status-badge openable">可开启</span>
              <span v-else class="status-badge sealed">封存中</span>
            </div>

            <div class="capsule-info">
              <h4>{{ capsule.name }}</h4>
              <p v-if="capsule.moderationReason" class="moderation">已从陈列馆下架 · {{ capsule.moderationReason }}</p>
              <p v-if="capsule.isOpened" class="capsule-items">
                <span v-for="(item, idx) in capsule.items" :key="idx" class="item-tag">
                  {{ getItemName(typeof item === 'object' ? item.type : item) }}
                </span>
              </p>
              <p class="capsule-date">
                <AppIcon name="el-icon-date" />
                {{ sealDay(capsule) }} 封存 · {{ formatDate(capsule.openDate) }} 起可读
              </p>
            </div>

            <div class="capsule-actions">
              <el-button
                v-if="isOpenable(capsule) && !capsule.isOpened"
                type="primary"
                size="small"
                class="open-btn"
                :loading="opening === capsule.id" :disabled="!!opening"
                @click="openCapsule(capsule)"
              >
                <AppIcon name="el-icon-unlock" /> 开启
              </el-button>
              <el-button
                v-else-if="capsule.isOpened" link
                size="small"
                @click="viewCapsule(capsule)"
              >
                查看内容
              </el-button>
              <span v-else class="countdown-text">
                还有 {{ getDaysLeft(capsule) }} 天
              </span>
            </div>
          </div>
        </div>

        <!-- 空状态 -->
        <div v-else class="empty-capsules">
          <svg viewBox="0 0 208 116" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="143" cy="48" r="23" fill="var(--seal)" opacity=".42" stroke="none" />
            <path d="M33 72h142M23 80h27m7 0h24m50 1h32m3 0h14M42 89h45m52 0h26M83 97h32M41 36q8-1 10 5 5-7 11-6M56 21q6-1 9 4 4-6 10-5" />
            <path d="M88 83V37L55 66h31m8 17V16q34 22 39 50H96m-44 7 18 11h63l14-11z" fill="var(--tc-paper)" />
            <path d="M94 16h15l-15 6z" fill="var(--seal)" stroke="var(--seal)" />
            <path d="M84 47 66 63m35-32q17 14 23 30m-5 15h14" opacity=".5" />
          </svg>
          <p>还没有封存任何胶囊</p>
          <p class="sub-text">可以从一张照片、一首歌开始。</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { mapState, mapActions, mapGetters } from 'vuex';
import { capsuleDate, capsuleImage } from '@/utils/capsules';
import { capsuleTextLimit } from '../../../shared/capsule.mjs';

// 物品类型配置
const itemTypes = [
  { key: 'photo', name: '照片记忆', icon: 'el-icon-camera' },
  { key: 'song', name: '一首歌', icon: 'el-icon-microphone' },
  { key: 'sentence', name: '一句话', icon: 'el-icon-chat-dot-round' },
  { key: 'secret', name: '秘密', icon: 'el-icon-lock' },
  { key: 'wish', name: '愿望', icon: 'el-icon-star-off' }
];

export default {
  name: 'CapsulePage',
  data() {
    return {
      // 物品类型
      itemTypes,
      // 表单数据
      form: {
        name: '',
        items: [],
        photoDesc: '',
        photoPreview: '',
        songName: '',
        songArtist: '',
        sentence: '',
        secret: '',
        wish: '',
        openDate: null,
        isPublic: false
      },
      // 表单校验规则
      rules: {
        name: [
          { required: true, message: '请输入胶囊名称', trigger: 'blur' },
          { min: 2, max: 30, message: '长度在 2 到 30 个字符', trigger: 'blur' }
        ],
        items: [
          { type: 'array', required: true, message: '请至少选择一种物品', trigger: 'change' }
        ],
        openDate: [
          { required: true, message: '请选择开启日期', trigger: 'change' }
        ]
      },
      // 凭证弹窗
      certificateVisible: false,
      contentVisible: false,
      viewedCapsule: null,
      opening: null,
      firstLook: false,
      itemIndex: 0,
      clock: Date.now(),
      dayTimer: null,
      saving: false,
      // 已提交的胶囊
      submittedCapsule: {},
      // 倒计时
      countdown: {
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0
      },
      // 倒计时定时器
      countdownTimer: null,
      };
  },
  async mounted() {
    this.refreshDay()
    window.addEventListener('focus', this.refreshDay)
    await this.$store.dispatch('capsule/initData')
    const id = this.$route.query.capsule
    if (id && this.capsules.some(item => String(item.id) === id)) {
      await this.$nextTick()
      this.locate(id)
    }
  },
  computed: {
    packedItems() {
      // 将表单输入转为 [{type, content}] 格式
      const items = [];
      if (this.form.items.includes('photo') && (this.form.photoDesc || this.form.photoPreview)) {
        items.push({ type: 'photo', content: this.form.photoDesc || '一张照片', image: this.form.photoPreview || '' });
      }
      if (this.form.items.includes('song') && this.form.songName) {
        items.push({ type: 'song', content: this.form.songName + ' - ' + (this.form.songArtist || '未知歌手') });
      }
      if (this.form.items.includes('sentence') && this.form.sentence) {
        items.push({ type: 'word', content: this.form.sentence });
      }
      if (this.form.items.includes('secret') && this.form.secret) {
        items.push({ type: 'secret', content: this.form.secret });
      }
      if (this.form.items.includes('wish') && this.form.wish) {
        items.push({ type: 'wish', content: this.form.wish });
      }
      return items;
    },
    itemLimitMessage() {
      const item = this.packedItems.find(entry => entry.content.length > capsuleTextLimit);
      if (!item) return '';
      const label = item.type === 'song' ? '歌名与演唱者合计' : this.getItemName(item.type);
      return label + '最多 ' + capsuleTextLimit + ' 个字符，已超出 ' + (item.content.length - capsuleTextLimit) + ' 个。请缩短后再封存。';
    },
     readyCapsules() { return this.capsules.filter(this.isOpenable) },
     currentItem() { return this.viewedCapsule?.items?.[this.itemIndex] },
     ...mapGetters('auth', ['isLoggedIn']),
     ...mapState('capsule', ['capsules']),
     currentUser() { return this.isLoggedIn ? this.$store.state.auth.user : null }
  },
  beforeUnmount() {
    window.removeEventListener('focus', this.refreshDay)
    clearTimeout(this.dayTimer)
    this.stopCountdown()
  },
  methods: {
    ...mapActions('capsule', { saveCapsuleStore: 'saveCapsule', openCapsuleStore: 'openCapsule' }),

    locate(id) {
      const card = document.getElementById('capsule-' + id)
      card?.focus({ preventScroll: true })
      card?.scrollIntoView({ block: 'center' })
    },
    refreshDay() {
      clearTimeout(this.dayTimer)
      this.clock = Date.now()
      const tomorrow = new Date(this.clock)
      tomorrow.setHours(24, 0, 0, 0)
      this.dayTimer = setTimeout(this.refreshDay, tomorrow.getTime() - this.clock + 100)
    },
    stopCountdown() {
      clearInterval(this.countdownTimer)
      this.countdownTimer = null
    },
    sealDay(capsule) {
      const raw = capsule.sealDate || ''
      const date = /^\d{4}-\d{2}-\d{2} /.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw
      return this.formatDate(date) || '过去'
    },
    isOpenDateDisabled(date) {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      return date < today
    },

    // 提交表单
    handleSubmit() {
      if (this.saving) return;
      this.$refs.capsuleForm.validate(valid => {
        if (!valid || this.saving) return;

        if (this.itemLimitMessage) return;
        const items = this.packedItems;

        if (!items.length) {
          this.$message.warning('请填写至少一项封存内容');
          return;
        }
        const capsule = {
          name: this.form.name,
          items: items,
          openDate: this.form.openDate,
          isPublic: this.form.isPublic
        };

        this.saving = true;
        this.saveCapsuleStore(capsule).then(saved => {
          this.$message.success('胶囊封存成功！');
          this.submittedCapsule = saved;
          this.certificateVisible = true;
          this.startCountdown(saved.openDate);
          this.resetForm();
        }).catch(err => {
          this.$message.error(err.message || '封存失败，请重试');
        }).finally(() => {
          this.saving = false;
        });
      });
    },

    // 重置表单
    resetForm() {
      this.$refs.capsuleForm.resetFields();
      this.form.photoDesc = '';
      this.form.photoPreview = '';
      this.form.songName = '';
      this.form.songArtist = '';
      this.form.sentence = '';
      this.form.secret = '';
      this.form.wish = '';
      this.form.isPublic = false;
    },

    // 开始倒计时
    startCountdown(openDate) {
      if (this.countdownTimer) clearInterval(this.countdownTimer);

      const updateCountdown = () => {
        const now = new Date().getTime();
        const target = capsuleDate(openDate).getTime();
        const diff = target - now;

        if (diff <= 0) {
          this.countdown = { days: 0, hours: 0, minutes: 0, seconds: 0 };
          clearInterval(this.countdownTimer);
          return;
        }

        this.countdown.days = Math.floor(diff / (1000 * 60 * 60 * 24));
        this.countdown.hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        this.countdown.minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        this.countdown.seconds = Math.floor((diff % (1000 * 60)) / 1000);
      };

      this.countdownTimer = setInterval(updateCountdown, 1000);
      updateCountdown();
    },

    // 判断是否可开启
    isOpenable(capsule) {
      return !capsule.isOpened && capsule.openDate && this.clock >= capsuleDate(capsule.openDate).getTime()
    },

    getDaysLeft(capsule) {
      const now = new Date(this.clock)
      const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
      return Math.max(0, Math.round((Date.parse(capsule.openDate) - day) / 86400000))
    },

    // 开启胶囊
    async openCapsule(capsule) {
      if (this.opening) return;
      this.opening = capsule.id;
      try {
        try {
          await this.$confirm(this.sealDay(capsule) + ' 封存的「' + capsule.name + '」已到期。现在打开吗？', '约定的日子到了', {
            confirmButtonText: '开启', cancelButtonText: '再等等'
          });
        } catch {
          return;
        }
        this.viewCapsule(await this.openCapsuleStore(capsule.id), true);
      } catch (err) {
        this.$message.error(err.message || '开启失败');
      } finally {
        this.opening = null;
      }
    },

    // 查看胶囊内容
    viewCapsule(capsule, firstLook = false) {
      if (!capsule.isOpened) return;
      this.itemIndex = 0
      this.firstLook = firstLook
      this.viewedCapsule = capsule;
      this.contentVisible = true;
    },

    capsuleImage,

    // 获取物品名称
    getItemName(key) {
      var item = itemTypes.find(function(i) { return i.key === (key === 'word' ? 'sentence' : key); });
      return item ? item.name : key;
    },

    // 处理照片上传
    handlePhotoUpload(e) {
      var file = e.target.files[0];
      if (!file) return;
      e.target.value = '';
      if (!/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.type)) {
        this.$message.warning('请选择 PNG、JPEG、GIF、WebP、AVIF 或 BMP 图片');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        this.$message.warning('图片不能超过 2MB');
        return;
      }
      var self = this;
      var reader = new FileReader();
      reader.onload = function(ev) {
        self.form.photoPreview = ev.target.result;
        self.form.photoDesc = file.name;
      };
      reader.onerror = () => this.$message.error('无法读取照片，请重新选择');
      reader.readAsDataURL(file);
    },

    // 格式化日期
    formatDate(date) {
      if (!date) return '';
      const d = capsuleDate(date);
      return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    }
  }
};
</script>

<style lang="less" scoped>
.capsule-page {
  max-width: 1120px;
  padding-block: clamp(26px, 4vw, 48px) 72px;
  color: var(--tc-ink);
}
.page-header { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 20px; margin-bottom: 28px; }
.page-header img { width: clamp(72px, 10vw, 112px); height: auto; object-fit: contain; }
.page-header > div { flex: 1 1 255px; }
.page-header .page-title, .page-header .page-subtitle { text-align: left; }
.page-header .page-subtitle { margin: 0; }
.gallery-link { display: inline-flex; gap: 6px; align-items: center; min-height: 44px; color: var(--tc-teal); font-size: 15px; }
.gallery-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.auth-tip { text-align: center; color: var(--tc-muted); margin: 64px auto; }
.auth-tip .app-icon { font-size: 42px; color: var(--seal); }
.auth-tip h2 { margin: 10px 0; }
.auth-tip p { margin-bottom: 20px; }
.page-content { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 24px clamp(28px, 4.2vw, 52px); align-items: start; }
.ready-note {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--seal);
  border: 1px solid var(--tc-edge);
  border-left: 3px solid currentColor;
  border-radius: 6px;
  background: var(--tc-paper);
  text-align: left;
  padding: 14px 20px;
  font: inherit;
  cursor: pointer;
}
.ready-note span:last-child { margin-left: auto; font-size: 14px; }
.ready-note:hover { border-color: var(--seal); }
.section-title { display: flex; align-items: center; gap: 8px; justify-content: space-between; padding-bottom: 16px; border-bottom: 1px solid var(--tc-edge); }
.section-title h2 { color: var(--tc-ink); font: 600 22px/1.45 var(--tc-serif); letter-spacing: .04em; }
.section-title .count { font-size: 14px; color: var(--tc-muted); }
.form-section {
  padding: clamp(24px, 3vw, 36px);
  background: var(--tc-paper);
  border: 1px solid var(--tc-edge);
  border-radius: 10px;
  box-shadow: 0 12px 28px #193d380c;
}
.form-section .section-title { margin-bottom: 20px; }
.capsule-form .el-form-item { margin-bottom: 22px; }
.capsule-form .el-form-item:last-child { margin: 0; }
.capsule-form :deep(.el-input__wrapper) { min-height: 42px; }
.capsule-form :deep(.el-textarea__inner) { padding: 10px 12px; line-height: 1.75; }
.capsule-form :deep(.el-form-item__label) { color: var(--tc-ink); }
.moderation { overflow-wrap: anywhere; font-size: 14px; color: var(--tc-muted); line-height: 1.6; }
.item-types, .item-inputs { width: 100%; }
.item-types .el-checkbox-group { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; }
.item-types .item-checkbox {
  position: relative;
  margin: 0;
  border: 1px solid var(--tc-edge);
  border-radius: 8px;
  height: auto;
  padding: 16px 2px 9px;
  justify-content: center;
  color: var(--tc-muted);
}
.item-checkbox:hover, .item-checkbox.is-checked {
  border-color: var(--tc-teal);
  background: color-mix(in srgb, var(--tc-teal) 6%, transparent);
  color: var(--tc-teal);
}
.item-checkbox:focus-within { outline: 2px solid var(--tc-teal); outline-offset: 2px; }
.item-checkbox :deep(.el-checkbox__input) { position: absolute; right: 4px; top: 4px; }
.item-checkbox:not(.is-checked) :deep(.el-checkbox__inner) { opacity: 0; }
.item-checkbox :deep(.el-checkbox__label) { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 0; font-size: 13px; white-space: normal; }
.item-checkbox .app-icon { font-size: 22px; color: var(--tc-teal); }
.item-input-area { margin-top: 16px; border-left: 2px solid var(--tc-edge); padding-left: 14px; }
.item-input-area label { display: block; font-size: 14px; color: var(--tc-ink); margin-bottom: 4px; }
.sub-input { margin-top: 8px; }
.photo-placeholder {
  width: 100%;
  min-height: 116px;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 8px;
  border: 1px dashed var(--tc-muted);
  border-radius: 8px;
  color: var(--tc-teal);
  background: var(--tc-page);
  cursor: pointer;
}
.photo-placeholder .app-icon { font-size: 23px; }
.photo-placeholder:hover { border-color: var(--tc-teal); }
.photo-preview { position: relative; width: fit-content; max-width: 100%; }
.photo-preview img { display: block; max-width: 100%; max-height: 200px; border-radius: 6px; }
.photo-remove {
  position: absolute; top: 6px; right: 6px;
  width: 36px; height: 36px; border: 0; border-radius: 50%;
  background: #0d201ec9; color: white;
  display: grid; place-items: center;
  cursor: pointer; font-size: 18px;
}
.public-note { color: var(--seal); line-height: 1.7; margin-top: 8px; }
.submit-btn { width: 100%; min-height: 46px; font-size: 16px; }
.submit-btn .app-icon, .open-btn .app-icon { margin-right: 6px; }
.my-capsules { padding-top: clamp(24px, 3vw, 36px); }
.capsule-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'status actions' 'info info';
  align-items: center;
  gap: 4px 12px;
  padding: 16px 0 20px;
  border-bottom: 1px solid var(--tc-edge);
  scroll-margin-top: 96px;
}
.capsule-item:focus { outline: 2px solid var(--seal); outline-offset: 4px; }
.capsule-status { grid-area: status; }
.status-badge { display: inline-flex; gap: 7px; align-items: center; color: var(--tc-muted); font-size: 13px; }
.status-badge::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.status-badge.openable { color: var(--seal); font-weight: 600; }
.status-badge.sealed { color: var(--tc-teal); }
.capsule-info { grid-area: info; overflow-wrap: anywhere; }
.capsule-info h4 { font: 600 20px/1.55 var(--tc-serif); color: var(--tc-ink); margin-bottom: 6px; }
.capsule-items { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
.item-tag { border: 1px solid var(--tc-edge); color: var(--tc-muted); font-size: 12px; padding: 1px 8px; border-radius: 4px; }
.capsule-date, .countdown-text { color: var(--tc-muted); font-size: 13px; }
.capsule-actions { grid-area: actions; text-align: right; }
.capsule-actions .el-button { min-height: 38px; font-size: 14px; }
.capsule-actions .is-link { color: var(--tc-teal); }
.empty-capsules { text-align: center; padding: clamp(32px, 6vw, 76px) 0; }
.empty-capsules svg { width: min(186px, 64%); color: var(--tc-teal); margin-bottom: 12px; }
.empty-capsules p { color: var(--tc-ink); font: 600 19px/1.5 var(--tc-serif); }
.empty-capsules .sub-text { color: var(--tc-muted); font: 14px/1.6 @font-family-cn; margin-top: 8px; }
.certificate-content { text-align: center; color: var(--tc-muted); overflow-wrap: anywhere; padding: 16px 0 6px; }
.certificate-icon { display: inline-flex; align-items: center; justify-content: center; color: var(--seal); font-size: 32px; border: 3px double currentColor; border-radius: 50%; width: 58px; height: 58px; }
.certificate-content h3 { font: 600 22px/1.5 var(--tc-serif); color: var(--tc-ink); margin: 12px auto 6px; }
.countdown-box { padding-block: 18px; margin: 20px auto; border-block: 1px dashed var(--tc-edge); }
.countdown-time { display: flex; justify-content: center; gap: clamp(12px, 5vw, 30px); margin-top: 14px; }
.time-unit { display: grid; gap: 6px; }
.time-value { font: 600 clamp(20px, 5vw, 28px)/1.15 Georgia, serif; color: var(--tc-teal); font-variant-numeric: tabular-nums; }
.time-label, .countdown-label { font-size: 13px; }
.keepsake { overflow-wrap: anywhere; padding: clamp(14px, 4vw, 26px); color: var(--tc-ink); background: var(--tc-paper); border: 1px solid var(--tc-edge); border-radius: 6px; }
.keepsake header { font-size: 13px; text-align: center; color: var(--tc-muted); border-bottom: 1px dashed var(--tc-edge); padding-bottom: 18px; }
.keepsake h2 { color: var(--tc-ink); font: 600 24px/1.5 var(--tc-serif); margin: 8px 0; }
.keepsake h3 { color: var(--seal); font-size: 14px; margin-bottom: 12px; }
.keepsake nav { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; }
.capsule-detail-item { margin: 20px 0; }
.capsule-detail-item p { white-space: pre-wrap; font: 18px/1.9 var(--tc-serif); }
.capsule-detail-photo { display: block; max-width: 100%; max-height: 360px; margin: 0 auto 12px; }
@media (prefers-reduced-motion: no-preference) {
  .unsealing { transform-origin: 50% 0; animation: unseal 600ms ease-out; }
  .capsule-detail-item { animation: turn-page 350ms ease-out both; }
}
@keyframes unseal { from { opacity: 0; transform: perspective(800px) rotateX(-30deg) translateY(18px); } }
@keyframes turn-page { from { opacity: 0; transform: translateY(12px); } }
@media (max-width: 880px) {
  .page-content { grid-template-columns: minmax(0, 1fr); }
  .my-capsules { padding-top: 8px; }
}
@media (max-width: @screen-sm) {
  .page-header { gap: 10px; margin-bottom: 18px; }
  .page-header > div { flex-basis: 190px; }
  .page-header .page-title { margin-bottom: 4px; }
  .gallery-link { margin-left: auto; font-size: 14px; }
  .form-section { padding: 20px 16px; }
  .section-title h2 { font-size: 20px; }
  .ready-note { padding: 12px; font-size: 14px; }
}
@media (max-width: 480px) {
  .item-types .el-checkbox-group { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .capsule-form :deep(.el-switch__label) { font-size: 12px; }
  .capsule-form :deep(.el-switch__label--left) { margin-right: 6px; }
  .capsule-form :deep(.el-switch__label--right) { margin-left: 6px; }
  .capsule-form :deep(.el-switch__label span) { font-size: inherit; }
}
.capsule-form :deep(.el-switch__label) { color: var(--tc-muted); font-weight: 400; }
.capsule-form :deep(.el-switch__label.is-active) { color: var(--tc-teal); font-weight: 700; }
.capsule-form :deep(.is-checked .el-switch__action) { background-color: var(--tc-on-teal); }
</style>
