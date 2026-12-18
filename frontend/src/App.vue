<template>
  <el-config-provider :locale="locale">
    <div class="app-shell" :class="{ 'dark-mode': darkMode }">
      <a href="#main-content" class="skip-link">跳到主要内容</a>
      <AppHeader v-show="!$route.meta.hideHeader"><BgmPlayer ref="music" /></AppHeader>
      <main id="main-content" class="main-content" tabindex="-1">
        <router-view v-slot="{ Component, route }">
          <transition name="page">
            <component :is="Component" :key="route.path" />
          </transition>
        </router-view>
      </main>
      <AppFooter v-if="!$route.meta.hideHeader" />
      <BackToTop v-if="$route.name !== 'Write'" />
    </div>
  </el-config-provider>
</template>

<script>
import AppHeader from '@/components/common/Header.vue'
import AppFooter from '@/components/common/Footer.vue'
import BackToTop from '@/components/common/BackToTop.vue'
import BgmPlayer from '@/components/common/BgmPlayer.vue'
import { mapState } from 'vuex'
import locale from 'element-plus/es/locale/lang/zh-cn'
import { userApi } from '@/api'
import { formatDate } from '@/utils/helpers'

export default {
  name: 'App',
  components: { AppHeader, AppFooter, BackToTop, BgmPlayer },
  provide() {
    return { setLetterScene: scene => this.$refs.music?.setScene(scene) }
  },
  data() {
    return { locale, visitKey: '' }
  },
  computed: {
    ...mapState('settings', ['darkMode']),
    userId() { return this.$store.state.auth.user?.id }
  },
  watch: {
    userId: 'trackVisit',
    '$route.path': 'trackVisit'
  },
  created() {
    // 不需要登录的模块直接初始化
    this.$store.dispatch('stats/initStats')
  },
  mounted() {
    this.trackVisit()
    document.addEventListener('visibilitychange', this.trackVisit)
  },
  beforeUnmount() {
    document.removeEventListener('visibilitychange', this.trackVisit)
  },
  methods: {
    async trackVisit() {
      if (!this.userId || document.hidden) return
      const key = this.userId + ':' + formatDate(new Date(), 'YYYY-MM-DD')
      if (key === this.visitKey) return
      this.visitKey = key
      try {
        await userApi.recordVisit()
      } catch {
        if (this.visitKey === key) this.visitKey = ''
      }
    }
  }
}
</script>

<style lang="less">
.app-shell {
  min-height: 100vh; 
  display: flex; 
  flex-direction: column; 
  background-color: @bg-color; 
  color: @text-color; 
  transition: background-color 0.4s ease, color 0.4s ease; 
}

.app-shell.dark-mode {
  background-color: @dark-bg-color; 
  color: @dark-text-color; 
}

.main-content { flex: 1; min-width: 0; scroll-margin-top: 72px; }
.main-content:focus { outline: none; }
.skip-link {
  position: fixed;
  top: 8px;
  left: 8px;
  z-index: @z-popover;
  padding: 8px 15px;
  border-radius: 8px;
  color: #fff;
  background: #513624;
  transform: translateY(calc(-100% - 12px));
}
.skip-link:focus { transform: translateY(0); }
.page-enter-active { transition: opacity 160ms ease-out; }
.page-enter-from { opacity: 0; }
</style>
