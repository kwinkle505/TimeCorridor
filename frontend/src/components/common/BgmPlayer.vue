<template>
  <details ref="panel" class="music-controls" @keydown.esc="closePlayer(true)" @focusout="onFocusOut">
    <summary aria-label="音乐控制" :class="{ active: isPlaying }" title="背景音乐">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <path d="M9 17V6L20 3V14M9 9L20 6"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="17" cy="14.5" rx="3" ry="2.5"/>
      </svg>
    </summary>
    <div class="music-paper">
      <div class="bgm-song-name">{{ currentTrack.name }}</div>
      <div class="bgm-player">
        <!-- 上一首 -->
        <button
          class="bgm-btn bgm-btn-small"
          v-if="isPlaying"
          aria-label="上一首"
          title="上一首"
          @click="prevTrack"
        >
          <span class="note-icon">
            <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
              <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
            </svg>
          </span>
        </button>

        <!-- 播放/暂停主按钮 -->
        <button
          class="bgm-btn"
          :class="{ 'is-playing': isPlaying, 'is-fading': isFading }"
          :aria-label="isPlaying ? '暂停音乐' : '播放音乐'"
          @click="togglePlay"
          @contextmenu.prevent="nextTrack"
          :title="isPlaying ? '右键切换下一首' : '点击播放'"
        >
          <span class="note-icon">
            <svg v-if="isPlaying" viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
              <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/>
            </svg>
          </span>
        </button>

        <!-- 下一首 -->
        <button
          class="bgm-btn bgm-btn-small"
          v-if="isPlaying"
          aria-label="下一首"
          title="下一首"
          @click="nextTrack"
        >
          <span class="note-icon">
            <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
              <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
            </svg>
          </span>
        </button>

      </div>
    </div>
    <!-- 两个 audio 元素用于交叉淡入淡出 -->
    <audio ref="audioA" preload="none" @ended="handleEnded" />
    <audio ref="audioB" preload="none" @ended="handleEnded" />
  </details>
</template>

<script>
/**
 * BGM 播放器
 * - 用户点击播放按钮后才加载音频
 * - 支持多首歌曲列表，自动循环播放
 * - 切歌时交叉淡入淡出（1.5秒过渡），不会突兀
 * - 点击主按钮播放/暂停，左右小按钮切歌
 * - 播放状态保存在 localStorage，刷新页面后保持
 * - 后续加歌只需在 tracks 数组中新增一项 { name, src } 即可
 */

import storage from '@/utils/storage'

// 歌曲列表 —— 新增歌曲只需在这里加一项
const tracks = [
  { name: 'Merry Christmas Mr. Lawrence - 坂本龍一', src: '/bgm.mp3' },
  { name: 'Reach Me - Luv Letter(钢琴版)', src: '/bgm-2.mp3' }
  // 新歌示例: { name: '歌曲名 - 艺术家', src: '/bgm-3.mp3' }
]

const FADE_DURATION = 1500  // 淡入淡出时长（毫秒）
const FADE_STEP = 100       // 每步间隔
const FADE_AMOUNT = 1 / (FADE_DURATION / FADE_STEP)
const BGM_STATE_KEY = 'tc_bgm_state' // localStorage 存储 key

export default {
  name: 'BgmPlayer',

  data() {
    return {
      isPlaying: false,
      isFading: false,
      currentIndex: 0,
      activeAudio: 'A',  // 当前正在播放的是 A 还是 B
      fadeTimer: null
    }
  },

  computed: {
    currentTrack() {
      return tracks[this.currentIndex]
    },
    activeAudioEl() {
      return this.activeAudio === 'A' ? this.$refs.audioA : this.$refs.audioB
    },
    standbyAudioEl() {
      return this.activeAudio === 'A' ? this.$refs.audioB : this.$refs.audioA
    }
  },

  watch: {
    '$route.fullPath'() { this.closePlayer() }
  },

  mounted() {
    document.addEventListener('pointerdown', this.onOutside)
    if (this.$refs.audioA) this.$refs.audioA.volume = 0
    if (this.$refs.audioB) this.$refs.audioB.volume = 0

    // 读取上次播放进度和歌曲索引
    const savedState = storage.get(BGM_STATE_KEY, null)
    if (savedState && typeof savedState.currentIndex === 'number') {
      this.currentIndex = savedState.currentIndex % tracks.length
    }

  },

  beforeUnmount() {
    document.removeEventListener('pointerdown', this.onOutside)
    this.clearFadeTimer()
    if (this.$refs.audioA) this.$refs.audioA.pause()
    if (this.$refs.audioB) this.$refs.audioB.pause()
    // 保存状态
    this.saveState()
  },

  methods: {
    closePlayer(focus) {
      const panel = this.$refs.panel
      if (!panel?.open) return
      panel.open = false
      if (focus) panel.querySelector('summary').focus()
    },
    onOutside(e) {
      if (!this.$refs.panel?.contains(e.target)) this.closePlayer()
    },
    onFocusOut(e) {
      if (e.relatedTarget && !this.$refs.panel?.contains(e.relatedTarget)) this.closePlayer()
    },
    togglePlay() {
      if (this.isPlaying) {
        if (this.isFading) return
        this.pauseCurrent()
      } else {
        this.playCurrent()
      }
    },

    playCurrent() {
      const audio = this.activeAudioEl
      if (!audio) return
      audio.src = this.currentTrack.src
      audio.loop = false
      audio.volume = 0

      const playPromise = audio.play()
      if (playPromise !== undefined) {
        playPromise.then(() => {
          this.isPlaying = true
          this.fadeIn(audio)
          this.saveState()
        }).catch(() => {
          this.$message.info('背景音乐暂时无法播放')
        })
      }
    },

    pauseCurrent() {
      const audio = this.activeAudioEl
      if (!audio) return
      this.clearFadeTimer()
      // 快速淡出（0.5秒）
      this.fadeOut(audio, 500, () => {
        audio.pause()
        this.isPlaying = false
        this.saveState()
      })
    },

    // 上一首
    prevTrack() {
      if (this.isFading) return
      this.isFading = true

      const oldAudio = this.activeAudioEl
      const newAudio = this.standbyAudioEl

      // 切换到上一首
      this.currentIndex = (this.currentIndex - 1 + tracks.length) % tracks.length
      newAudio.src = this.currentTrack.src
      newAudio.loop = false
      newAudio.volume = 0

      const playPromise = newAudio.play()
      if (playPromise !== undefined) {
        playPromise.then(() => {
          this.fadeOut(oldAudio, FADE_DURATION)
          this.fadeIn(newAudio)

          setTimeout(() => {
            oldAudio.pause()
            oldAudio.volume = 0
            this.activeAudio = this.activeAudio === 'A' ? 'B' : 'A'
            this.isFading = false
            this.saveState()
          }, FADE_DURATION)
        }).catch(() => {
          this.isFading = false
        })
      } else {
        this.isFading = false
      }
    },

    // 下一首
    nextTrack() {
      if (this.isFading) return
      this.isFading = true

      const oldAudio = this.activeAudioEl
      const newAudio = this.standbyAudioEl

      // 切换到下一首
      this.currentIndex = (this.currentIndex + 1) % tracks.length
      newAudio.src = this.currentTrack.src
      newAudio.loop = false
      newAudio.volume = 0

      const playPromise = newAudio.play()
      if (playPromise !== undefined) {
        playPromise.then(() => {
          this.fadeOut(oldAudio, FADE_DURATION)
          this.fadeIn(newAudio)

          setTimeout(() => {
            oldAudio.pause()
            oldAudio.volume = 0
            this.activeAudio = this.activeAudio === 'A' ? 'B' : 'A'
            this.isFading = false
            this.saveState()
          }, FADE_DURATION)
        }).catch(() => {
          this.isFading = false
        })
      } else {
        this.isFading = false
      }
    },

    handleEnded() {
      if (!this.isFading) {
        this.nextTrack()
      }
    },

    fadeIn(audio) {
      this.clearFadeTimer()
      const step = () => {
        if (audio.volume < 0.6) {
          audio.volume = Math.min(0.6, audio.volume + FADE_AMOUNT * 0.6)
          this.fadeTimer = setTimeout(step, FADE_STEP)
        } else {
          audio.volume = 0.6
        }
      }
      step()
    },

    fadeOut(audio, duration, callback) {
      const steps = duration / FADE_STEP
      const amount = 0.6 / steps
      let current = audio.volume

      const tick = () => {
        current = Math.max(0, current - amount)
        audio.volume = current
        if (current > 0) {
          setTimeout(tick, FADE_STEP)
        } else {
          audio.volume = 0
          if (callback) callback()
        }
      }
      tick()
    },

    clearFadeTimer() {
      if (this.fadeTimer) {
        clearTimeout(this.fadeTimer)
        this.fadeTimer = null
      }
    },

    // 保存播放状态到 localStorage
    saveState() {
      storage.set(BGM_STATE_KEY, {
        currentIndex: this.currentIndex,
        isPlaying: this.isPlaying
      })
    }
  }
}
</script>

<style scoped>
.music-controls { position: relative; }
summary { display: grid; place-items: center; list-style: none; width: 44px; height: 44px; cursor: pointer; color: var(--nav-muted); border-radius: 8px; }
summary::-webkit-details-marker { display: none; }
summary svg { width: 20px; height: 20px; }
summary.active, summary:hover, details[open] summary { background: var(--nav-hover); color: var(--nav-accent); }
.music-paper { position: absolute; z-index: 2; right: 0; top: calc(100% + 8px); padding: 16px 12px 12px; border: 1px solid var(--nav-line); background: var(--nav-bg); border-radius: 12px; width: min(260px, 90vw); box-shadow: 0 12px 26px #25130320; }
.bgm-song-name { color: var(--nav-muted); text-align: center; font-size: .85rem; }
.bgm-player { display: flex; justify-content: center; align-items: center; gap: 14px; margin-top: 10px; }
.bgm-btn { display: grid; place-items: center; padding: 0; width: 44px; height: 44px; border-radius: 50%; cursor: pointer; border: 0; background: var(--nav-accent); color: var(--tc-on-teal); }
.bgm-btn-small { color: var(--nav-accent); background: var(--nav-hover); }
.note-icon { display: flex; }
@media(max-width: 600px) { .music-paper { right: -78px; width: min(250px, 80vw); } }
</style>
