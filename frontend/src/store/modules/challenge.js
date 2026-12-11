import { challengeApi } from '@/api'

const state = { records: [], progress: null, loading: false }

const mutations = {
  SET_OVERVIEW(state, { records, progress }) {
    state.records = records
    state.progress = progress
  },
  ADD_CHECK_IN(state, { progress, ...record }) {
    state.records = [record, ...state.records.filter(item => item.id !== record.id)]
    state.progress = progress
  },
  SET_LOADING(state, loading) {
    state.loading = loading
  }
}

const actions = {
  async initData({ commit }) {
    commit('SET_LOADING', true)
    try {
      commit('SET_OVERVIEW', await challengeApi.getOverview())
    } finally {
      commit('SET_LOADING', false)
    }
  },
  async checkIn({ commit }, note) {
    const record = await challengeApi.checkIn({ note })
    commit('ADD_CHECK_IN', record)
    return record.progress
  }
}

export default { namespaced: true, state, mutations, actions }
