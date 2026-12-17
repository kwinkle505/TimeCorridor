<template>
  <div class="account">
    <div class="row">
      <span class="label">昵称</span>
      <span class="name">{{ user.nickname || user.username }}</span>
      <el-button link type="primary" :disabled="busy || disabled" @click="open('name')">修改昵称</el-button>
    </div>
    <div class="row">
      <span class="label">性别</span>
      <el-radio-group :model-value="user.gender || 'secret'" :disabled="busy || disabled" aria-label="性别" @change="updateGender">
        <el-radio-button value="male">男</el-radio-button>
        <el-radio-button value="female">女</el-radio-button>
        <el-radio-button value="secret">保密</el-radio-button>
      </el-radio-group>
    </div>
    <div class="row password">
      <span class="label">登录</span>
      <span class="name">{{ user.username }}</span>
      <el-button link type="primary" :disabled="busy || disabled" @click="open('password')">修改密码</el-button>
    </div>
    <el-dialog v-model="visible" :title="rename ? '修改昵称' : '修改密码'" width="min(420px, 92vw)"
      append-to-body destroy-on-close :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy"
      @opened="focusFirst" @closed="reset">
      <form class="edit" @submit.prevent="save">
        <template v-if="rename">
          <label for="account-name">新昵称</label>
          <el-input id="account-name" ref="first" v-model="nickname" maxlength="30" show-word-limit autocomplete="nickname" />
          <p>这是公开信件旁显示的名字，登录用户名保持不变。</p>
        </template>
        <template v-else>
          <input class="sr-only" autocomplete="username" :value="user.username" tabindex="-1" aria-label="用户名" readonly />
          <label for="current-password">当前密码</label>
          <el-input id="current-password" ref="first" v-model="oldPassword" type="password" autocomplete="current-password" show-password />
          <label for="next-password">新密码</label>
          <el-input id="next-password" v-model="newPassword" type="password" autocomplete="new-password" show-password maxlength="30" />
          <label for="confirm-password">确认新密码</label>
          <el-input id="confirm-password" v-model="confirmPassword" type="password" autocomplete="new-password" show-password maxlength="30" />
          <p>请使用 6 到 30 个字符，首尾不留空格。保存后所有设备都需要重新登录。</p>
        </template>
        <p v-if="error" role="alert" class="error">{{ error }}</p>
        <div class="actions">
          <el-button :disabled="busy" @click="visible = false">取消</el-button>
          <el-button native-type="submit" type="primary" :loading="busy">{{ rename ? '保存昵称' : '确认改密' }}</el-button>
        </div>
      </form>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useStore } from 'vuex'
import { ElMessage } from 'element-plus'

const props = defineProps({ user: { type: Object, required: true }, disabled: Boolean })
const store = useStore()
const visible = ref(false)
const busy = ref(false)
const mode = ref('')
const rename = computed(() => mode.value === 'name')
const nickname = ref('')
const oldPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const error = ref('')
const first = ref(null)
const focusFirst = () => first.value?.focus()

function reset() {
  error.value = nickname.value = oldPassword.value = newPassword.value = confirmPassword.value = ''
}
function open(which) {
  reset()
  mode.value = which
  nickname.value = props.user.nickname || props.user.username
  visible.value = true
}
async function updateGender(gender) {
  busy.value = true
  try {
    const result = await store.dispatch('auth/updateProfile', { gender })
    if (result.success) ElMessage.success('性别已更新')
    else ElMessage.error(result.message)
  } finally { busy.value = false }
}
function validate() {
  if (rename.value) return nickname.value.trim() ? '' : '请填写昵称'
  if (!oldPassword.value) return '请填写当前密码'
  if (newPassword.value.trim() !== newPassword.value) return '新密码首尾不能有空格'
  if (newPassword.value.length < 6) return '新密码至少需要 6 个字符'
  if (newPassword.value === oldPassword.value) return '新密码不能与当前密码相同'
  if (newPassword.value !== confirmPassword.value) return '两次输入的新密码不一致'
  return ''
}
async function save() {
  if (busy.value || props.disabled) return
  error.value = validate()
  if (error.value) return
  const session = store.state.auth.token
  busy.value = true
  try {
    const result = rename.value
      ? await store.dispatch('auth/updateProfile', { nickname: nickname.value.trim() })
      : await store.dispatch('auth/changePassword', { oldPassword: oldPassword.value, newPassword: newPassword.value })
    if (store.state.auth.token !== session) return
    if (!result.success) {
      error.value = result.message
      return
    }
    visible.value = false
    if (rename.value) ElMessage.success('昵称已更新')
    else {
      reset()
      await store.dispatch('auth/logout')
      window.location.replace('/login?changed=1')
    }
  } finally { busy.value = false }
}
</script>

<style scoped>
.row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; padding-block: 8px; }
.label { color: var(--tc-muted); font-size: 14px; min-width: 38px; }
.name { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.password { margin-top: 10px; padding-top: 17px; border-top: 1px dashed var(--tc-edge); }
.edit { display: grid; gap: 9px; text-align: left; }
.edit label { margin-top: 5px; color: var(--tc-ink); }
.edit p { color: var(--tc-muted); line-height: 1.7; }
.edit .error { color: var(--el-color-danger); }
.actions { display: flex; justify-content: flex-end; margin-top: 12px; }
.sr-only { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
</style>
