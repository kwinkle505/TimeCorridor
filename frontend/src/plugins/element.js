import { h } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Box, Camera, ChatDotRound,
  CirclePlus, Close, CollectionTag, Calendar, Delete, DocumentCopy, Edit,
  EditPen, Key, Loading, Lock, Menu, Message as MessageIcon, Microphone,
  Moon, Notebook, Picture, Plus, Postcard, Reading, Refresh,
  Right, Avatar, Search, Share, Star, StarFilled, Sunny,
  Clock, Unlock, User, UserFilled, Warning
} from '@element-plus/icons-vue'
import 'element-plus/theme-chalk/dark/css-vars.css'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/message-box/style/css'

const icons = {
  'el-icon-arrow-down': ArrowDown,
  'el-icon-arrow-left': ArrowLeft,
  'el-icon-arrow-right': ArrowRight,
  'el-icon-arrow-up': ArrowUp,
  'el-icon-box': Box,
  'el-icon-camera': Camera,
  'el-icon-chat-dot-round': ChatDotRound,
  'el-icon-circle-plus': CirclePlus,
  'el-icon-close': Close,
  'el-icon-collection-tag': CollectionTag,
  'el-icon-date': Calendar,
  'el-icon-delete': Delete,
  'el-icon-document-copy': DocumentCopy,
  'el-icon-edit': Edit,
  'el-icon-edit-outline': EditPen,
  'el-icon-key': Key,
  'el-icon-loading': Loading,
  'el-icon-lock': Lock,
  'el-icon-menu': Menu,
  'el-icon-message': MessageIcon,
  'el-icon-microphone': Microphone,
  'el-icon-moon': Moon,
  'el-icon-notebook-2': Notebook,
  'el-icon-picture-outline': Picture,
  'el-icon-plus': Plus,
  'el-icon-postcard': Postcard,
  'el-icon-reading': Reading,
  'el-icon-refresh': Refresh,
  'el-icon-right': Right,
  'el-icon-s-custom': Avatar,
  'el-icon-search': Search,
  'el-icon-share': Share,
  'el-icon-star-off': Star,
  'el-icon-star-on': StarFilled,
  'el-icon-sunny': Sunny,
  'el-icon-time': Clock,
  'el-icon-unlock': Unlock,
  'el-icon-user': User,
  'el-icon-user-solid': UserFilled,
  'el-icon-warning-outline': Warning
}

export default {
  install(app) {
    app.use(ElMessage).use(ElMessageBox)

    for (const [name, component] of Object.entries(icons)) {
      app.component(name, component)
    }
    app.component('AppIcon', {
      props: { name: { type: String, required: true } },
      render() {
        const icon = icons[this.name]
        if (!icon) return null
        return h('i', {
          class: ['app-icon', { 'is-spinning': this.name === 'el-icon-loading' }],
          'aria-hidden': 'true'
        }, [h(icon)])
      }
    })
  }
}
