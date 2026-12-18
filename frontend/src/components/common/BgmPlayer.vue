<template>
  <Teleport to="body" :disabled="!detached">
    <div v-show="!detached || used" ref="controls" class="music-controls"
      :class="{ detached, spinning: status === 'playing', open }"
      @keydown.esc="escape" @focusout="onFocusOut">
      <button ref="record" type="button" class="record-button" :aria-label="playLabel" :title="playLabel" @click="togglePlay">
        <span class="vinyl" aria-hidden="true"></span>
        <svg class="tonearm" viewBox="0 0 15 28" aria-hidden="true">
          <path d="M11 4v11l-5 7" fill="none" stroke="currentColor" stroke-width="1.7" />
          <path d="m7 21-3 4" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
          <circle cx="11" cy="4" r="3" fill="currentColor" />
        </svg>
        <span v-if="active && !volume" class="muted-mark" aria-hidden="true">×</span>
        <span v-else-if="active || hint" class="floating-note" aria-hidden="true">♪</span>
      </button>
      <button ref="opener" type="button" class="music-more" aria-label="音乐控制" title="音乐控制"
        :aria-expanded="open" aria-controls="music-paper" @click="togglePanel">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      <Transition name="music-fade">
        <button v-if="hint && !open" type="button" class="music-invitation" @click="playFromHint">
          <span aria-hidden="true">♪</span>{{ hint }}
        </button>
      </Transition>
      <Transition name="music-fade">
        <section v-show="open" id="music-paper" class="music-paper" aria-label="回廊唱片">
          <div class="paper-top">
            <span class="label">
              <svg viewBox="0 0 29 14" aria-hidden="true">
                <path v-for="n in 3" :key="n" :transform="'translate(0 ' + (n-1)*4 + ')'" d="M1 4Q5 0 10 3T19 3T28 3" />
              </svg>
              回廊唱片
            </span>
            <span class="edition">{{ number(index + 1) }} / {{ number(tracks.length) }}</span>
            <button type="button" class="close" aria-label="收起音乐控制" @click="close(true)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div class="now-playing">
            <div class="album" aria-hidden="true">
              <span class="vinyl"></span>
              <span class="sleeve" :class="{ night: index % 2 }"></span>
            </div>
            <div class="track" aria-live="polite" aria-atomic="true">
              <strong>{{ track.name }}</strong>
              <span>{{ track.artist }}</span>
            </div>
          </div>
          <div class="time-line">
            <time>{{ formatTime(position) }}</time>
            <input type="range" aria-label="播放进度" min="0" :max="duration || 1" step="0.1" :disabled="!duration"
              :aria-valuetext="formatTime(position)" :value="position" :style="fill(position, duration)"
              @input="seek($event.target.valueAsNumber)" />
            <time>{{ duration ? formatTime(duration) : '–:––' }}</time>
          </div>
          <div class="transport">
            <button type="button" aria-label="上一首" title="上一首" @click="changeTrack(-1)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h2v14H5zm3 7 10-7v14z" /></svg>
            </button>
            <button type="button" class="play" :aria-label="playLabel" :title="playLabel" @click="togglePlay">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path v-if="active" d="M6 4h4v16H6zm8 0h4v16h-4z" />
                <path v-else d="M7 4v16l13-8z" />
              </svg>
            </button>
            <button type="button" aria-label="下一首" title="下一首" @click="changeTrack(1)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2zm-1 7L6 5v14z" /></svg>
            </button>
          </div>
          <div class="volume">
            <button type="button" :aria-label="volume ? '静音' : '取消静音'" :title="volume ? '静音' : '取消静音'" @click="toggleMute">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 9v6h4l5 4V5L7 9z" />
                <path v-if="volume" d="M16 9q3 3 0 6M19 6q6 6 0 12" />
                <path v-else d="m16 10 5 5m0-5-5 5" />
              </svg>
            </button>
            <input type="range" aria-label="音乐音量" min="0" max="100" :value="volume" :aria-valuetext="volume + '%'"
              :style="fill(volume, 100)" @input="setVolume($event.target.valueAsNumber)" />
            <span>{{ volume }}%</span>
          </div>
          <p v-if="status === 'error'" role="status">这首暂时听不了，换一首或稍后再试。</p>
          <p v-else-if="status === 'loading'" role="status">正在加载唱片…</p>
        </section>
      </Transition>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import storage from '@/utils/storage'
import { tracks, useSoundtrack } from '@/utils/useSoundtrack'

const route = useRoute()
const { index, track, volume, status, active, position, duration, continuing,
  toggle, toggleMute, changeTrack, setVolume, seek, setScene } = useSoundtrack()
defineExpose({ setScene })

const controls = ref(null)
const record = ref(null)
const opener = ref(null)
const open = ref(false)
const hint = ref('')
const used = ref(false)
const detached = computed(() => !!route.meta.hideHeader)
const playLabel = computed(() => active.value ? '暂停音乐' : position.value || continuing.value ? '继续聆听' : '播放音乐')
const number = n => String(n).padStart(2, '0')
const formatTime = n => number(Math.floor(n / 60)) + ':' + number(Math.floor(n % 60))
const fill = (value, max) => ({ '--fill': (max ? Math.min(100, 100 * value / max) : 0) + '%' })
let hintTimer
let invited = false

function dismiss() {
  clearTimeout(hintTimer)
  hint.value = ''
}

function invite() {
  if (route.name !== 'Home' || document.hidden || invited || used.value || !volume.value) return
  invited = true
  if (continuing.value) hint.value = '继续聆听'
  else if (!storage.get('bgm_hint_seen') && !storage.get('bgm_state') && !storage.get('tc_bgm_state')) {
    hint.value = '放一首歌，慢慢写。'
    storage.set('bgm_hint_seen', true)
  }
  if (hint.value) hintTimer = setTimeout(dismiss, 8000)
}

function togglePlay() {
  used.value = true
  dismiss()
  if (!volume.value) open.value = true
  toggle()
}

function playFromHint() {
  record.value.focus({ preventScroll: true })
  togglePlay()
}

function togglePanel() {
  used.value = true
  dismiss()
  open.value = !open.value
}

function close(focus = false) {
  dismiss()
  open.value = false
  if (focus) opener.value.focus({ preventScroll: true })
}

function escape(event) {
  if (open.value) {
    event.stopPropagation()
    close(true)
  } else dismiss()
}

function onOutside(event) {
  if ((open.value || hint.value) && !controls.value.contains(event.target)) close()
}

function onFocusOut(event) {
  if (event.relatedTarget && !controls.value.contains(event.relatedTarget)) close()
}

watch(status, value => { if (value === 'error') open.value = true })
watch([() => route.name, () => route.fullPath], () => { close(); invite() })
onMounted(() => {
  invite()
  document.addEventListener('pointerdown', onOutside)
  document.addEventListener('visibilitychange', invite)
  window.addEventListener('scroll', dismiss, { passive: true })
})
onBeforeUnmount(() => {
  dismiss()
  document.removeEventListener('pointerdown', onOutside)
  document.removeEventListener('visibilitychange', invite)
  window.removeEventListener('scroll', dismiss)
})
</script>

<style lang="less" scoped>
.music-controls {
  position: relative; display: flex; align-items: center; flex: none;
  color: var(--tc-ink);
  button {
    border: 0; background: none; color: inherit; font: inherit; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    min-height: 44px; border-radius: 24px;
    &:hover { background: color-mix(in srgb, var(--tc-teal) 8%, transparent); color: var(--tc-teal); }
  }
  svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  &.detached {
    position: fixed; z-index: @z-fixed; right: 14px; top: max(12px, env(safe-area-inset-top));
    border-radius: 28px; padding-inline: 2px 6px; background: var(--tc-paper);
    box-shadow: @shadow-card;
  }
}
.record-button { position: relative; width: 44px; }
.vinyl {
  display: block; flex: none; width: 30px; aspect-ratio: 1; border-radius: 50%;
  background:
    repeating-radial-gradient(circle, #f5dcbc14 0 .7px, transparent .8px 2px),
    conic-gradient(from 42deg, #171d20, #516062 38deg, #161d20 71deg, #1d2426 175deg, #596665 216deg, #182024 252deg, #171d20);
  box-shadow: inset 0 0 0 1px #15191b, 0 0 0 1px #a698804d, 0 2px 3px #201f232b;
  animation: spin 7.5s linear infinite paused;
  &::after {
    content: ''; display: block; width: 35%; height: 35%; border-radius: 50%;
    position: relative; left: 32.5%; top: 32.5%;
    background: radial-gradient(circle, #fdf5d7 0 13%, transparent 15%),
      conic-gradient(#d1714c 0 37%, #e9a073 37% 55%, #b95338 55% 100%);
  }
}
.spinning .vinyl { animation-play-state: running; }
.record-button .tonearm {
  width: 13px; height: 24px; position: absolute; top: 9px; right: 3px;
  stroke: none; color: #ac793e; transform: rotate(-12deg); transform-origin: 74% 15%;
  transition: transform .65s ease; filter: drop-shadow(0 1px .5px #fff9df);
}
.spinning .tonearm { transform: rotate(11deg); }
.floating-note, .muted-mark {
  position: absolute; top: 1px; right: 0; font: bold 14px/1 system-ui;
  color: var(--seal); text-shadow: 0 0 3px var(--tc-paper); pointer-events: none;
}
.floating-note { animation: drift 2.9s ease-in-out infinite; }
.muted-mark { background: var(--tc-paper); border-radius: 50%; width: 16px; height: 16px; }
.music-more {
  width: 26px; color: var(--nav-muted, var(--tc-muted));
  svg { width: 16px; height: 16px; transition: transform .2s; }
  &[aria-expanded=true] svg { transform: rotate(180deg); }
}

.music-controls .music-invitation, .music-paper {
  position: absolute; top: calc(100% + 16px); right: -18px; z-index: 2;
  background: var(--tc-paper); border: 1px solid var(--tc-edge);
  box-shadow: 0 4px 10px #3f2c1610, 0 14px 35px #2537301c;
}
.music-controls .music-invitation {
  right: -23px; white-space: nowrap; border-radius: 7px;
  font: 550 14px/1.5 var(--tc-serif); padding: 0 12px; gap: 7px;
  color: var(--tc-teal); min-height: 40px;
  span { font: 18px/1 Georgia, serif; color: var(--seal); }
  &::before {
    content: ''; position: absolute; top: -5px; right: 65px; width: 8px; height: 8px;
    background: inherit; border: 1px solid var(--tc-edge); border-width: 1px 0 0 1px; transform: rotate(45deg);
  }
  &:hover { background: var(--tc-paper); color: var(--seal); }
}
.music-paper {
  width: min(326px, calc(100vw - 24px));
  max-height: calc(100vh - 98px); max-height: calc(100dvh - 98px); overflow: auto; overscroll-behavior: contain;
  padding: 2px 20px 5px; border-radius: 5px 5px 12px 12px;
  background-image: repeating-linear-gradient(125deg, var(--seal) 0 12px, transparent 12px 17px, var(--tc-teal) 17px 29px, transparent 29px 34px);
  background-size: 100% 3px; background-repeat: no-repeat;
  button { width: 44px; }
  p { text-align: center; font-size: 13px; color: var(--tc-muted); margin-bottom: 10px; }
}
.detached .music-paper { right: 0; }
.paper-top, .label, .now-playing, .transport, .time-line, .volume { display: flex; align-items: center; }
.paper-top {
  padding: 4px 0 2px; border-bottom: 1px dashed var(--tc-edge); color: var(--tc-muted);
  .label {
    gap: 8px; color: var(--tc-teal); font: 650 15px/1.4 var(--tc-serif); letter-spacing: .1em;
    svg { width: 27px; height: 14px; stroke-width: 1.15; }
  }
  .edition { font: 12px/1.4 ui-monospace, monospace; margin-left: auto; }
  .close { margin: 0 -12px 0 4px; }
}
.now-playing { gap: 17px; padding: 16px 0 6px; }
.album {
  width: 82px; height: 64px; position: relative; flex: none;
  .vinyl { position: absolute; right: 0; top: 2px; width: 60px; }
  .sleeve {
    position: absolute; inset: 0 auto 0 0; aspect-ratio: 1; border-radius: 2px;
    background: #d69d63 url('/images/post/coast.webp') 81% center / cover;
    border: 3px solid #fffaf0; box-shadow: 0 1px 5px #36160236;
    &.night { background-image: url('/images/post/moonlit.webp'); background-position: 88% center; }
  }
}
.track {
  min-width: 0;
  strong { display: block; font: 650 17px/1.28 var(--tc-serif); overflow-wrap: anywhere; text-wrap: balance; }
  span { display: block; font-size: 13px; color: var(--tc-muted); margin-top: 4px; }
}
.time-line, .volume {
  gap: 12px; font-size: 12px; color: var(--tc-muted); font-variant-numeric: tabular-nums;
  input {
    flex: 1; min-width: 0; appearance: none; cursor: pointer; height: 36px;
    background: linear-gradient(90deg, var(--tc-teal) var(--fill), var(--tc-edge) var(--fill)) no-repeat center / 100% 3px;
    &:disabled { cursor: default; opacity: .58; }
    &::-webkit-slider-thumb {
      appearance: none; width: 12px; height: 12px; border-radius: 50%;
      border: 1.5px solid var(--tc-paper); background: var(--tc-teal); box-shadow: 0 0 0 1px var(--tc-teal);
    }
    &::-moz-range-thumb { background: var(--tc-teal); border-color: var(--tc-paper); }
  }
}
.transport {
  justify-content: center; gap: 18px; margin: 2px 0 12px; color: var(--tc-teal);
  svg { width: 23px; height: 23px; fill: currentColor; stroke: none; }
  .play {
    width: 48px; height: 48px; color: var(--tc-on-teal); background: var(--tc-teal);
    &:hover { color: var(--tc-on-teal); background: var(--tc-teal); box-shadow: 0 0 0 4px color-mix(in srgb, var(--tc-teal) 16%, transparent); }
  }
}
.volume {
  border-top: 1px dashed var(--tc-edge); padding-top: 3px;
  button { margin-left: -10px; }
  span { min-width: 35px; text-align: right; }
}
.music-fade-enter-active, .music-fade-leave-active { transition: opacity .21s ease, transform .21s ease; }
.music-fade-enter-from, .music-fade-leave-to { opacity: 0; transform: translateY(-5px); pointer-events: none; }
@keyframes spin { to { transform: rotate(1turn); } }
@keyframes drift { 50% { transform: translate(2px,-3px) rotate(8deg); } }
@media (max-width: @screen-md) {
  .music-controls .music-invitation, .music-paper { top: calc(100% + 11px); }
}
@media (max-width: 700px) {
  .music-controls .music-invitation {
    top: calc(100% + 1px); min-height: 31px; font-size: 13px;
    box-shadow: 0 2px 6px #3f2c160d;
  }
}
@media (max-width: 540px) {
  .music-controls .music-paper { position: fixed; top: calc(68px + env(safe-area-inset-top)); right: 12px; }
}
@media (max-width: 370px) {
  .record-button { width: 40px; }
  .music-more { width: 24px; }
  .music-paper { padding-inline: 16px; }
  .now-playing { gap: 13px; }
  .track strong { font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .music-controls .vinyl, .floating-note { animation: none; }
  .music-controls .tonearm, .music-more svg, .music-fade-enter-active, .music-fade-leave-active { transition: none; }
}
</style>
