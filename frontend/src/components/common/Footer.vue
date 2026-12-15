<template>
  <footer class="app-footer">
    <div class="footer-inner">


      <!-- 主要内容区 -->
      <div class="footer-main">
        <!-- 品牌区 -->
        <div class="footer-brand">
          <div class="brand-logo">
            <img src="/post.svg" width="42" height="38" alt="" />
            <span class="logo-text">时空回廊</span>
          </div>
          <p class="brand-desc">写给想念的人，也写给自己。<br>有些话，隔着十年说给你听。</p>
          <div class="social-icons">
            <button type="button" class="social-item" title="支持一下" @click="showWechat = true">
              <div class="social-icon">
                <AppIcon name="el-icon-chat-dot-round" />
              </div>
              <span class="social-name">支持</span>
            </button>

          </div>
        </div>

        <!-- 链接区 -->
        <div class="footer-links">
          <div class="links-group">
            <h4>探索</h4>
            <router-link v-for="link in exploreLinks" :key="link.name" :to="link.path">
              {{ link.name }}
            </router-link>
          </div>
          <div class="links-group">
            <h4>关于</h4>
            <router-link v-for="link in aboutLinks" :key="link.name" :to="link.path">
              {{ link.name }}
            </router-link>
          </div>
        </div>
      </div>

      <!-- 底部版权 -->
      <div class="footer-bottom">

        <p>© 2026 时空回廊 · 用时间治愈时间</p>
      </div>
    </div>

    <!-- 微信二维码弹窗 -->
    <el-dialog v-model="showWechat" title="支持一下" width="min(380px, 94vw)" center>
      <div class="qrcode-box">
        <img src="/wechat-qrcode.jpg" alt="支持一下" class="qrcode-img" />
        <p class="qrcode-tip">长按或扫描二维码，感谢你的支持与鼓励</p>
      </div>
    </el-dialog>
  </footer>
</template>

<script>
export default {
  name: 'AppFooter',

  data() {
    return {
      exploreLinks: [
        { name: '给未来写信', path: '/write' },
        { name: '情绪树洞', path: '/treehole' },
        { name: '时光胶囊', path: '/capsule' },
        { name: '故事墙', path: '/stories' },
        { name: '留言墙', path: '/wall' },
        { name: '每日挑战', path: '/challenge' }
      ],
      aboutLinks: [
        { name: '关于与反馈', path: '/about' },
        { name: '星光收集册', path: '/badges' },
        { name: '个人足迹', path: '/profile' }
      ],
      showWechat: false
    }
  }
}
</script>

<style lang="less" scoped>
.app-footer { background: #e9eee7; border-top: 1px solid var(--tc-edge); color: var(--tc-ink); }
.dark-mode .app-footer { background: #101e26; }
.footer-inner { max-width: 1200px; margin: 0 auto; padding: 44px 24px 20px; }
.footer-main { display: grid; grid-template-columns: 1fr 1.3fr; gap: 32px; }
.brand-logo { display: flex; gap: 10px; align-items: center; font: 700 21px/1.4 var(--tc-serif); letter-spacing: .06em; }
.dark-mode .brand-logo img { background: #fff8eb; border-radius: 50%; padding: 3px; }
.brand-desc { color: var(--tc-muted); font-size: 14px; line-height: 1.9; margin: 13px 0 4px; }
.social-item { display: inline-flex; align-items: center; gap: 7px; padding: 8px 0; border: none; background: none; font: inherit; font-size: 14px; color: var(--tc-teal); cursor: pointer; }
.footer-links { display: grid; grid-template-columns: 1.6fr 1fr; gap: 22px; }
.links-group { display: grid; grid-auto-flow: column; grid-template-rows: auto repeat(3,1fr); grid-auto-columns: 1fr; align-items: center; }
.links-group:first-child { grid-template-columns: 1fr 1fr; }
.links-group:last-child { grid-template-columns: 1fr; }
.links-group h4 { grid-column: 1 / -1; font: 650 17px/1.6 var(--tc-serif); padding-bottom: 9px; }
.links-group a { color: var(--tc-muted); font-size: 14px; padding: 6px 0; }
.links-group a:hover, .social-item:hover { color: var(--seal); text-decoration: underline; text-underline-offset: 4px; }
.footer-bottom { border-top: 1px solid var(--tc-edge); padding-top: 18px; margin-top: 28px; font-size: 13px; text-align: center; color: var(--tc-muted); }
.qrcode-box { text-align: center; }
.qrcode-img { width: min(230px,100%); margin: auto; }
.qrcode-tip { margin-top: 12px; font-size: 14px; }
@media (max-width: 780px) {
  .footer-inner { padding: 28px 16px 20px; }
  .footer-main { grid-template-columns: auto; gap: 18px; }
  .footer-links { grid-template-columns: 2fr 1fr; gap: 0; }
  .links-group a { font-size: 13px; padding-block: 9px; }
}
</style>
