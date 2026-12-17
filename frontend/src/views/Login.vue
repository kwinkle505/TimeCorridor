<template>
  <div class="login-page">
    <img class="login-coast" :src="$store.state.settings.darkMode ? '/images/post/moonlit.webp' : '/images/post/coast.webp'" alt="" />
    <div class="login-wrapper">
      <div class="login-card">
        <router-link to="/" class="brand-logo" aria-label="时空回廊首页">
          <img src="/post.svg" width="40" height="36" alt="" /> 时空回廊
        </router-link>
        <div class="login-header">
          <h1>{{ activeTab === 'login' ? '欢迎回来' : '初次见面' }}</h1>
          <p>{{ activeTab === 'login' ? '登录后，接着写你的信。' : '注册账号，留住今天的故事。' }}</p>
        </div>
        <div class="login-tabs">
          <button type="button" class="tab-item" :aria-pressed="activeTab === 'login'" @click="activeTab = 'login'">登录</button>
          <button type="button" class="tab-item" :aria-pressed="activeTab === 'register'" @click="activeTab = 'register'">注册</button>
        </div>
        <!-- 登录表单 -->
        <el-form
          v-show="activeTab === 'login'"
          ref="loginForm"
          :model="loginForm"
          :rules="loginRules"
          label-position="top"
          class="auth-form"
          @submit.prevent="handleLogin"
        >
          <el-form-item label="用户名" prop="username">
            <el-input
              v-model="loginForm.username" autocomplete="username"
              placeholder="请输入用户名"
              prefix-icon="el-icon-user"
              clearable
            />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="loginForm.password" autocomplete="current-password"
              type="password"
              placeholder="请输入密码"
              prefix-icon="el-icon-lock"
              show-password
            />
          </el-form-item>
          <el-form-item>
            <el-button
              type="primary"
              :loading="loading"
              class="submit-btn"
              native-type="submit"
            >
              <AppIcon name="el-icon-right" /> 登录
            </el-button>
          </el-form-item>
        </el-form>

        <!-- 注册表单 -->
        <el-form
          v-show="activeTab === 'register'"
          ref="registerForm"
          :model="registerForm"
          :rules="registerRules"
          label-position="top"
          class="auth-form"
          @submit.prevent="handleRegister"
        >
          <el-form-item label="用户名" prop="username">
            <el-input
              v-model="registerForm.username"
              placeholder="请输入用户名"
              prefix-icon="el-icon-user"
              clearable
            />
          </el-form-item>
          <el-form-item label="昵称" prop="nickname">
            <el-input
              v-model="registerForm.nickname"
              placeholder="请输入昵称"
              prefix-icon="el-icon-s-custom"
              clearable
            />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="registerForm.password" autocomplete="new-password"
              type="password"
              placeholder="请输入密码"
              prefix-icon="el-icon-lock"
              show-password
            />
          </el-form-item>
          <el-form-item label="确认密码" prop="confirmPassword">
            <el-input
              v-model="registerForm.confirmPassword" autocomplete="new-password"
              type="password"
              placeholder="请再次输入密码"
              prefix-icon="el-icon-lock"
              show-password
            />
          </el-form-item>
          <el-form-item label="性别">
            <el-radio-group v-model="registerForm.gender">
              <el-radio value="male">男</el-radio>
              <el-radio value="female">女</el-radio>
              <el-radio value="secret">保密</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item>
            <el-button
              type="primary"
              :loading="loading"
              class="submit-btn"
              native-type="submit"
            >
              <AppIcon name="el-icon-right" /> 注册
            </el-button>
          </el-form-item>
        </el-form>

        <!-- 底部 -->
        <div class="login-footer">
          <router-link to="/">返回首页</router-link> · <router-link to="/stories">浏览故事墙</router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { mapActions } from 'vuex'

export default {
  name: 'LoginPage',
  data() {
    const validateConfirmPassword = (rule, value, callback) => {
      if (value !== this.registerForm.password) {
        callback(new Error('两次输入的密码不一致'))
      } else {
        callback()
      }
    }

    return {
      activeTab: 'login',
      loginForm: {
        username: '',
        password: ''
      },
      registerForm: {
        username: '',
        nickname: '',
        password: '',
        confirmPassword: '',
        gender: 'secret'
      },
      loginRules: {
        username: [
          { required: true, message: '请输入用户名', trigger: 'blur' },
          { min: 2, max: 20, message: '用户名长度在 2 到 20 个字符', trigger: 'blur' }
        ],
        password: [
          { required: true, message: '请输入密码', trigger: 'blur' },
          { min: 4, max: 30, message: '密码长度在 4 到 30 个字符', trigger: 'blur' }
        ]
      },
      registerRules: {
        username: [
          { required: true, message: '请输入用户名', trigger: 'blur' },
          { min: 2, max: 20, message: '用户名长度在 2 到 20 个字符', trigger: 'blur' }
        ],
        nickname: [
          { required: true, message: '请输入昵称', trigger: 'blur' },
          { min: 1, max: 20, message: '昵称长度在 1 到 20 个字符', trigger: 'blur' }
        ],
        password: [
          { required: true, message: '请输入密码', trigger: 'blur' },
          { min: 4, max: 30, message: '密码长度在 4 到 30 个字符', trigger: 'blur' }
        ],
        confirmPassword: [
          { required: true, message: '请再次输入密码', trigger: 'blur' },
          { validator: validateConfirmPassword, trigger: 'blur' }
        ]
      }
    }
  },
  mounted() {
    if (this.$route.query.changed === '1') {
      this.$message.success('密码已更新，请用新密码登录')
      this.$router.replace('/login')
    }
    if (this.$store.getters['auth/isLoggedIn']) {
      this.$router.replace('/')
      return
    }
  },
  computed: {
    loading() {
      return this.$store.state.auth.loading
    }
  },
  methods: {
    ...mapActions('auth', ['login', 'register']),
    async handleLogin() {
      this.$refs.loginForm.validate(async valid => {
        if (!valid) return
        const result = await this.login({
          username: this.loginForm.username,
          password: this.loginForm.password
        })
        if (result.success) {
          this.$message.success(result.message || '登录成功，欢迎回来！')
          const redirect = this.$route.query.redirect
          this.$router.push(redirect || '/')
        } else {
          // 判断是否是用户不存在的情况
          this.$confirm(result.message || '登录失败', '提示', {
            confirmButtonText: '去注册',
            cancelButtonText: '重新输入',
            type: 'warning'
          }).then(() => {
            this.activeTab = 'register'
            this.registerForm.username = this.loginForm.username
          }).catch(() => {})
        }
      })
    },
    async handleRegister() {
      this.$refs.registerForm.validate(async valid => {
        if (!valid) return
        const result = await this.register({
          username: this.registerForm.username,
          password: this.registerForm.password,
          nickname: this.registerForm.nickname,
          gender: this.registerForm.gender
        })
        if (result.success) {
          this.$message.success(result.message || '注册成功，请登录')
          this.activeTab = 'login'
          this.loginForm.username = this.registerForm.username
          this.loginForm.password = ''
          this.$refs.registerForm.resetFields()
        } else {
          this.$message.error(result.message || '注册失败')
        }
      })
    }
  }
}
</script>

<style scoped lang="less">
.login-page {
  display: grid; align-items: center; min-height: 100vh; min-height: 100dvh;
  position: relative; isolation: isolate; background: #f9f0dd;
}
.dark-mode .login-page { background: #0b2432; }
.login-coast {
  position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%;
  object-fit: cover; object-position: 86% center;
}
.login-wrapper { width: min(100%,1160px); margin: auto; padding: 42px 36px; }
.login-card {
  padding: clamp(24px, 3.4vw, 50px); width: min(100%,438px); background: var(--tc-paper);
  border-radius: 12px; border: 1px solid #cfb99566; box-shadow: 0 12px 64px #16353324;
}
.brand-logo { display: inline-flex; align-items: center; gap: 8px; font: 700 20px var(--tc-serif); letter-spacing: .06em; color: var(--tc-ink); }
.dark-mode .brand-logo img { background: #fff8ea; border-radius: 50%; padding: 3px; }
.login-header { margin: 28px 0 22px; }
.login-header h1 { font: 650 32px/1.5 var(--tc-serif); color: var(--tc-ink); }
.login-header p { color: var(--tc-muted); margin-top: 4px; font-size: 15px; }
.login-tabs { display: flex; border-bottom: 1px solid var(--tc-edge); margin-bottom: 24px; }
.tab-item { font: inherit; font-size: 16px; background: none; border: 0; flex: 1; color: var(--tc-muted); min-height: 44px; border-bottom: 2px solid transparent; cursor: pointer; }
.tab-item[aria-pressed=true] { border-color: var(--tc-teal); color: var(--tc-teal); font-weight: 600; }
.auth-form :deep(.el-input__wrapper) { min-height: 46px; padding-inline: 14px; }
.auth-form :deep(.el-form-item) { display: block; margin-bottom: 21px; }
.auth-form :deep(.el-form-item:last-child) { margin: 28px 0 0; }
.submit-btn { width: 100%; height: 46px; font-size: 16px; }
.submit-btn .app-icon { margin-right: 6px; }
.login-footer { font-size: 13px; text-align: center; padding-top: 20px; color: var(--tc-muted); }
.login-footer a { color: var(--tc-teal); display: inline-block; padding: 4px 8px; }
@media (max-width: 800px) {
  .login-page { align-items: end; }
  .login-wrapper { padding: min(26vh,200px) 16px 28px; }
  .login-card { margin: 0 auto; }
  .login-coast { height: min(62vh,475px); object-position: 89% 32%; }
  .login-coast { mask-image: linear-gradient(black 78%, transparent); }
  .login-header { margin: 14px 0; }
  .login-header h1 { font-size: 28px; }
}
@media (max-height:750px) {
  .login-wrapper { padding-block: 24px; }
  .login-coast { height: 100%; }
  .login-header { margin: 12px 0; }
  .login-card { padding-block: 24px; }
}
</style>
