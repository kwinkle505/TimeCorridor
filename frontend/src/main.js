import Vue from 'vue'
import App from './App.vue'
import router from './router'
import store from './store'
import '@/plugins/element'
import '@/assets/styles/global.less'

Vue.config.productionTip = false

// 初始化认证状态
store.dispatch('auth/initAuth')
// 初始化主题和设置
store.dispatch('settings/initTheme')

new Vue({ router, store, render: h => h(App) }).$mount('#app')
