<template>
  <header class="app-header" :class="{ 'header-dark': isDarkMode }" @keydown.esc="closeMobileMenu(true)" @focusout="onHeaderBlur">
    <div class="header-inner">
      <router-link to="/" class="logo-link">
        <img src="/post.svg" width="44" height="40" alt="" class="logo-icon" />
        <span class="logo-text">时空回廊</span>
      </router-link>

      <nav class="desktop-nav" aria-label="主导航">
        <router-link v-for="item in mainItems" :key="item.path" :to="item.path" class="nav-item" active-class="active">
          {{ item.label }}<span v-if="item.path === '/inbox' && unreadDeliveries" class="delivery-indicator">{{ unreadDeliveries }}</span>
        </router-link>
        <el-dropdown v-for="group in groups" :key="group.label" trigger="click" placement="bottom" @command="go">
          <button type="button" class="nav-item menu-trigger" :class="{ active: group.items.some(item => item.path === $route.path) }">
            {{ group.label }} <AppIcon name="el-icon-arrow-down" />
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item v-for="item in group.items" :key="item.path" :command="item.path">{{ item.label }}</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </nav>

      <div class="header-actions" @click="closeMobileMenu()">
        <router-link v-if="currentUser" to="/inbox" class="icon-button mobile-inbox" aria-label="我的信箱">
          <AppIcon name="el-icon-message" />
          <span v-if="unreadDeliveries" class="delivery-indicator mobile-delivery">{{ unreadDeliveries }}</span>
        </router-link>
        <slot />
        <button type="button" class="icon-button" aria-label="深色模式" :aria-pressed="String(isDarkMode)" @click="toggleTheme">
          <AppIcon :name="isDarkMode ? 'el-icon-moon' : 'el-icon-sunny'" />
        </button>

        <router-link v-if="!currentUser" to="/login" class="login-link">登录</router-link>
        <el-dropdown v-else class="desktop-account" trigger="click" placement="bottom-end" @command="handleAccount">
          <button type="button" class="account-button" :aria-label="unreadDeliveries ? '账号菜单，' + unreadDeliveries + ' 封定时信待查看' : '账号菜单'">
            <span class="avatar" aria-hidden="true">{{ userName.slice(0, 1).toUpperCase() }}</span>
            <span class="account-name">{{ userName }}</span>
            <span v-if="unreadDeliveries" class="delivery-indicator" aria-hidden="true">{{ unreadDeliveries }}</span>
            <AppIcon name="el-icon-arrow-down" />
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="/inbox">我的信箱<span v-if="unreadDeliveries"> · {{ unreadDeliveries }} 封待查看</span></el-dropdown-item>
              <el-dropdown-item command="/profile">我的足迹</el-dropdown-item>
              <el-dropdown-item v-if="currentUser.role === 'admin'" command="/admin">后台管理</el-dropdown-item>
              <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <button ref="menuButton" type="button" class="icon-button mobile-trigger"
          :aria-label="mobileMenuOpen ? '关闭菜单' : (unreadDeliveries ? '打开菜单，' + unreadDeliveries + ' 封定时信待查看' : '打开菜单')" :aria-expanded="String(mobileMenuOpen)"
          aria-controls="mobile-navigation" @click.stop="mobileMenuOpen = !mobileMenuOpen">
          <AppIcon :name="mobileMenuOpen ? 'el-icon-close' : 'el-icon-menu'" />
        </button>
      </div>
    </div>

    <transition name="nav-fade">
      <div v-if="mobileMenuOpen" class="nav-scrim" aria-hidden="true" @click="closeMobileMenu(true)" />
    </transition>
    <transition name="nav-panel">
      <nav v-if="mobileMenuOpen" id="mobile-navigation" class="mobile-nav" aria-label="移动端主导航">
        <div class="mobile-grid">
          <router-link v-for="item in mainItems" :key="item.path" :to="item.path" class="mobile-item"
            active-class="active" @click="closeMobileMenu()">
            {{ item.label }}
          </router-link>
        </div>
        <div v-for="group in groups" :key="group.label" class="mobile-account">
          <p class="mobile-username">{{ group.label }}</p>
          <div class="mobile-grid">
            <router-link v-for="item in group.items" :key="item.path" :to="item.path" class="mobile-item"
              active-class="active" @click="closeMobileMenu()">{{ item.label }}</router-link>
          </div>
        </div>
        <div v-if="currentUser" class="mobile-account">
          <p class="mobile-username">{{ userName }}</p>
          <div class="mobile-grid">
            <router-link to="/profile" class="mobile-item" active-class="active" @click="closeMobileMenu()">我的足迹</router-link>
            <router-link v-if="currentUser.role === 'admin'" to="/admin" class="mobile-item" active-class="active" @click="closeMobileMenu()">后台管理</router-link>
            <button type="button" class="mobile-item logout-button" @click="handleAccount('logout')">退出登录</button>
          </div>
        </div>
      </nav>
    </transition>
  </header>
</template>

<script>
const mainItems = [
  { label: '首页', path: '/' },
  { label: '写信', path: '/write' },
  { label: '信箱', path: '/inbox' },
  { label: '时光长廊', path: '/timeline' }
]

const groups = [
  { label: '记录', items: [
    { label: '情绪日记', path: '/journal' },
    { label: '树洞', path: '/treehole' },
    { label: '时光胶囊', path: '/capsule' },
    { label: '年度回顾', path: '/review' }
  ] },
  { label: '探索', items: [
    { label: '故事墙', path: '/stories' },
    { label: '留言墙', path: '/wall' },
    { label: '胶囊陈列馆', path: '/gallery' },
    { label: '今日句签', path: '/quote' },
    { label: '每日挑战', path: '/challenge' },
    { label: '星光收集册', path: '/badges' }
  ] }
]

export default {
  name: 'AppHeader',
  data() {
    return { mobileMenuOpen: false, mainItems, groups }
  },
  computed: {
    isDarkMode() { return this.$store.state.settings.darkMode },
    currentUser() { return this.$store.state.auth.user },
    unreadDeliveries() { return this.currentUser ? this.$store.state.letter.unreadDeliveries : 0 },
    userName() { return this.currentUser?.nickname || this.currentUser?.username || '' },
  },
  watch: {
    '$route.fullPath'() { this.closeMobileMenu() },
    '$route.path': 'refreshDeliveries',
    currentUser: 'refreshDeliveries'
  },
  mounted() {
    window.addEventListener('resize', this.handleResize)
    window.addEventListener('focus', this.refreshDeliveries)
    this.refreshDeliveries()
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('focus', this.refreshDeliveries)
  },
  methods: {
    refreshDeliveries() {
      if (this.currentUser) this.$store.dispatch('letter/refreshDeliveries')
    },
    go(path) {
      if (this.$route.path !== path) this.$router.push(path)
    },
    closeMobileMenu(restoreFocus = false) {
      if (!this.mobileMenuOpen) return
      this.mobileMenuOpen = false
      if (restoreFocus) this.$refs.menuButton?.focus()
    },
    onHeaderBlur(event) {
      if (this.mobileMenuOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
        this.closeMobileMenu()
      }
    },
    handleResize() {
      if (this.mobileMenuOpen && this.$refs.menuButton?.offsetWidth === 0) this.closeMobileMenu()
    },
    toggleTheme() {
      this.$store.dispatch('settings/toggleTheme')
    },
    handleAccount(command) {
      if (command === 'logout') {
        try {
          const key = 'tc_letter_draft_' + this.currentUser.id
          if (sessionStorage.getItem(key) && !window.confirm('退出会删除当前标签页未寄出的草稿，确定退出吗？')) return
          sessionStorage.removeItem(key)
        } catch { /* 本页无法使用暂存空间 */ }
        this.$store.dispatch('auth/logout')
        window.location.replace('/')
        return
      }
      this.go(command)
    }
  }
}
</script>

<style lang="less" scoped>
.app-header {
  --nav-height: 74px;
  --nav-bg: #fffdf7;
  --nav-ink: var(--tc-ink);
  --nav-muted: #374c49;
  --nav-line: var(--tc-edge);
  --nav-accent: var(--tc-teal);
  --nav-hover: #e6efea;
  position: sticky;
  top: 0;
  z-index: @z-fixed;
  background: var(--nav-bg);
  color: var(--nav-ink);
  border-bottom: 1px solid var(--nav-line);
}

.header-dark {
  --nav-bg: #142731;
  --nav-muted: #d1dddb;
  --nav-hover: #243d46;
}
.header-dark .logo-icon { background: #f9f3e4; border-radius: 50%; padding: 3px; }

.header-inner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  min-height: var(--nav-height);
  max-width: 1200px;
  padding: 0 @spacing-24;
  margin: 0 auto;
}

.logo-link { display: inline-flex; align-items: center; gap: 9px; color: var(--nav-ink); white-space: nowrap; }
.logo-icon { object-fit: contain; }
.logo-text { font: 750 23px/1.5 var(--tc-serif); letter-spacing: .07em; }
.desktop-nav .nav-item { position: relative; font-size: 15px; padding: 0 clamp(11px, 1.25vw, 21px); }
.desktop-nav .nav-item.active { background: transparent; color: var(--nav-accent); }
.desktop-nav .active::after {
  content: ''; width: 19px; height: 2px; position: absolute; left: 50%; bottom: 0;
  transform: translateX(-50%); background: var(--seal); border-radius: 2px;
}
.nav-item .app-icon { font-size: 13px; }
@media (max-width: 1140px) {
  .desktop-nav .nav-item { padding-inline: 10px; }
  .account-button .account-name { max-width: 72px; }
}
.desktop-nav, .header-actions { display: flex; align-items: center; gap: 5px; }
.nav-item, .icon-button, .account-button, .login-link {
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 0 11px;
  background: transparent;
  border: 0;
  border-radius: 8px;
  color: var(--nav-muted);
  white-space: nowrap;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  transition: color 160ms ease, background-color 160ms ease;
}

.nav-item.active, .mobile-item.active { color: var(--nav-accent); background: var(--nav-hover); font-weight: 700; }
.nav-item:hover, .account-button:hover, .icon-button:hover, .login-link:hover, .mobile-item:hover { color: var(--nav-accent); background: var(--nav-hover); }
.icon-button { width: 44px; padding: 0; font-size: 19px; }
.login-link {
  margin-left: 9px; min-height: 38px; padding: 0 22px; border: 1px solid var(--nav-accent);
  font-weight: 500; color: var(--nav-accent);
}
.login-link:hover { color: var(--tc-on-teal); background: var(--nav-accent); }
.avatar { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--nav-hover); color: var(--nav-accent); font-weight: 700; }
.account-name { max-width: 120px; overflow: hidden; text-overflow: ellipsis; }
.delivery-indicator { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; margin-left: 4px; padding: 0 4px; border-radius: 999px; color: var(--nav-accent); background: var(--nav-hover); font-size: 11px; font-weight: 700; }
.mobile-trigger { position: relative; }
.mobile-delivery { position: absolute; top: 0; right: 0; }
.mobile-trigger, .mobile-nav, .nav-scrim { display: none; }

@media (max-width: @screen-md) {
  .app-header { --nav-height: 60px; }
  .header-inner { padding-inline: 14px; }
  .desktop-nav, .desktop-account { display: none; }
  .mobile-trigger { display: flex; }
  .nav-scrim {
    display: block;
    position: fixed;
    inset: var(--nav-height) 0 0;
    background: rgba(28, 23, 19, 0.33);
  }
  .mobile-nav {
    display: block;
    position: absolute;
    inset: 100% 0 auto;
    max-height: calc(100vh - var(--nav-height));
    max-height: calc(100dvh - var(--nav-height));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 14px 16px max(16px, env(safe-area-inset-bottom));
    background: var(--nav-bg);
    border-bottom: 1px solid var(--nav-line);
    box-shadow: @shadow-md;
  }
  .mobile-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 10px; }
  .mobile-item {
    display: flex;
    align-items: center;
    min-height: 44px;
    border: 0;
    border-radius: 8px;
    padding: 0 10px;
    color: var(--nav-ink);
    background: none;
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }
  .mobile-account { margin-top: 12px; border-top: 1px solid var(--nav-line); padding-top: 10px; }
  .mobile-username { padding: 0 10px 5px; font-size: 13px; color: var(--nav-muted); overflow-wrap: anywhere; }
  .logout-button { color: var(--nav-accent); }
}

.nav-panel-enter-active, .nav-panel-leave-active { transition: opacity 170ms ease, transform 170ms ease; }
.nav-fade-enter-active, .nav-fade-leave-active { transition: opacity 170ms ease; }
.nav-panel-enter-from, .nav-panel-leave-to { opacity: 0; transform: translateY(-6px); }
.nav-fade-enter-from, .nav-fade-leave-to { opacity: 0; }

.mobile-inbox { display: none; position: relative; }
@media (max-width: @screen-md) {
  .mobile-inbox { display: flex; }
  .header-actions { gap: 0; }
}
@media (max-width: 455px) {
  .header-inner { gap: 3px; padding-inline: 8px; }
  .logo-link { gap: 4px; }
  .logo-icon { width: 33px; height: 32px; }
  .logo-text { font-size: 18px; }
  .login-link { padding-inline: 10px; margin-left: 2px; min-height: 34px; }
}
@media (max-width: 355px) {
  .logo-icon { width: 29px; }
  .logo-text { font-size: 16px; }
  .icon-button { width: 38px; }
  .login-link { padding-inline: 6px; }
}
</style>
