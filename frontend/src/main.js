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
router.isReady().then(() => {
  app.mount('#app')
  router.onError(() => {
    app.config.globalProperties.$message.warning('页面未能打开，请检查网络后重试。当前内容仍在。')
  })
}).catch(error => {
  const opening = document.querySelector('.post-opening')
  if (opening) {
    opening.classList.add('failed')
    opening.querySelector('[role=status]').textContent = '页面未能打开，请检查网络后重试。'
  }
  console.error(error)
})
