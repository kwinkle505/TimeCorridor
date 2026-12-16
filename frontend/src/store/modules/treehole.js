/**
 * 树洞模块 (treehole)
 * 管理用户在树洞的倾诉记录，通过后端 API 操作
 */

import { treeholeApi } from '@/api'
import { getSong } from '@/utils/treeholeReplies'

function readSong(song) {
  if (!song) return null
  try {
    const parsed = JSON.parse(song)
    if (typeof parsed?.name === 'string') return parsed
  } catch {
    // 旧记录可能只存了歌曲名称。
  }
  return { name: song }
}

function chatMessages(record) {
  const messages = [{
    id: 'user-' + record.id,
    type: 'user',
    content: record.content,
    emotion: record.emotion,
    createTime: record.created_at
  }]
  if (record.reply) {
    messages.push({
      id: 'reply-' + record.id,
      type: 'ai',
      source: record.reply_source,
      content: record.reply,
      song: readSong(record.song),
      createTime: record.created_at
    })
  }
  return messages
}

const state = {
  messages: [],
  loading: false
}

const getters = {
  allMessages: state => {
    return [...state.messages].sort((a, b) =>
      new Date(b.created_at || b.createTime) - new Date(a.created_at || a.createTime)
    )
  },
  messageCount: state => state.messages.filter(message => message.type === 'user').length
}

const mutations = {
  SET_MESSAGES(state, messages) {
    state.messages = messages
  },
  ADD_MESSAGES(state, messages) {
    state.messages.push(...messages)
  },
  CLEAR_MESSAGES(state) {
    state.messages = []
  },
  SET_LOADING(state, loading) {
    state.loading = loading
  }
}

const actions = {
  /**
   * 从后端获取我的树洞消息
   */
  async initData({ commit }) {
    commit('SET_LOADING', true)
    try {
      const { list } = await treeholeApi.getMyMessages()
      commit('SET_MESSAGES', list.slice().reverse().flatMap(chatMessages))
    } catch (err) {
      commit('SET_MESSAGES', [])
      throw err
    } finally {
      commit('SET_LOADING', false)
    }
  },

  async saveMessage({ commit }, { content, emotion, turnIds, followingSupport }) {
    const emotionText = emotion.replace(/^[^\u4e00-\u9fa5]+/, '')
    const song = emotionText ? JSON.stringify(getSong(emotionText)) : ''
    const record = await treeholeApi.submitMessage({ content, emotion, song, turnIds, followingSupport })
    commit('ADD_MESSAGES', chatMessages(record))
    return { id: record.id, level: record.level }
  },

  async clearMessages({ commit }) {
    await treeholeApi.clearMyMessages()
    commit('CLEAR_MESSAGES')
  }
}

export default {
  namespaced: true,
  state,
  getters,
  mutations,
  actions
}
