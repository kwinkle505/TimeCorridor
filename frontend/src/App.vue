<template>
  <div id="app" :class="{ 'dark-mode': darkMode }">
    <a href="#main-content" class="skip-link">跳到主要内容</a>
    <Header v-if="!$route.meta.hideHeader" />
    <main id="main-content" class="main-content" tabindex="-1">
      <transition name="page">
        <router-view :key="$route.path" />
      </transition>
    </main>
    <Footer v-if="!$route.meta.hideHeader" />
    <BackToTop />
    <BgmPlayer />
  </div>
</template>

<script>
import Header from '@/components/common/Header.vue'
import Footer from '@/components/common/Footer.vue'
import BackToTop from '@/components/common/BackToTop.vue'
import BgmPlayer from '@/components/common/BgmPlayer.vue'
import { mapState } from 'vuex'
import { userApi } from '@/api'
import { formatDate } from '@/utils/helpers'

export default {
  name: 'App',
  components: { Header, Footer, BackToTop, BgmPlayer },
  data() {
    return { visitKey: '' }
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
  beforeDestroy() {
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
@import '~@/assets/styles/variables.less';
#app { 
  min-height: 100vh; 
  display: flex; 
  flex-direction: column; 
  background-color: @bg-color; 
  color: @text-color; 
  transition: background-color 0.4s ease, color 0.4s ease; 
}

#app.dark-mode { 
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
.page-enter { opacity: 0; }
</style>
