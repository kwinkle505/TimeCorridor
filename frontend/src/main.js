import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import store from './store'
import element from '@/plugins/element'
import '@/assets/styles/global.less'

// 初始化认证状态
store.dispatch('auth/initAuth')
// 初始化主题和设置
store.dispatch('settings/initTheme')

const app = createApp(App).use(store).use(element).use(router)
router.isReady().then(() => app.mount('#app'))
