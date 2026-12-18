import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import storage from '@/utils/storage'
import { createMusicMixer } from './musicMixer'

export const tracks = [
  { name: 'Merry Christmas Mr. Lawrence', artist: '坂本龍一', src: '/bgm.mp3', cover: '/record-1.jpg' },
  { name: 'Luv Letter（钢琴版）', artist: 'Reach Me', src: '/bgm-2.mp3', cover: '/record-2.jpg' },
  { name: 'saman', artist: 'Ólafur Arnalds', src: '/bgm-3.mp3', cover: '/record-3.jpg' }
]

const percent = value => Number.isInteger(value) && value >= 0 && value <= 100
const time = value => Number.isFinite(value) && value > 0 && value < 86400 ? value : 0

export function useSoundtrack() {
  // storage already prefixes keys with tc_. Read the older double prefix once.
  const saved = storage.get('bgm_state') || storage.get('tc_bgm_state') || {}
  const index = ref(Number.isInteger(saved.currentIndex) && tracks[saved.currentIndex] ? saved.currentIndex : 0)
  const track = computed(() => tracks[index.value])
  const volume = ref(percent(saved.volume) ? saved.volume : 22)
  let audible = volume.value || (percent(saved.audible) && saved.audible) || 22
  const position = ref(time(saved.position))
  const duration = ref(time(saved.duration))
  const continuing = ref(saved.isPlaying === true && volume.value > 0)
  const status = ref('idle')
  const active = computed(() => status.value === 'playing' || status.value === 'loading')
  let scene = 'idle'
  let mixer, current, outgoing, releaseTimer
  let revision = 0
  let lastSave = 0

  function persist() {
    lastSave = Date.now()
    storage.set('bgm_state', {
      currentIndex: index.value, isPlaying: status.value === 'playing',
      volume: volume.value, audible, position: position.value, duration: duration.value
    })
  }

  function setVolume(value) {
    if (!percent(value)) return
    volume.value = value
    if (value) audible = value
    mixer?.setVolume(value / 100)
    persist()
  }

  function setScene(next) {
    if (next === scene) return
    scene = next
    mixer?.setScene(scene, status.value === 'playing')
  }

  function stopOutgoing() {
    clearTimeout(releaseTimer)
    outgoing?.dispose()
    outgoing = null
  }

  function clearTrack() {
    ++revision
    stopOutgoing()
    current?.dispose()
    current = null
    mixer?.stopPaper()
  }

  function fail() {
    clearTrack()
    status.value = 'error'
    persist()
  }

  function loadTrack() {
    const audio = new Audio()
    const channel = mixer.attach(audio)
    audio.preload = 'none'
    audio.src = track.value.src
    if (position.value) audio.currentTime = position.value
    audio.onloadedmetadata = () => {
      duration.value = time(audio.duration)
      if (position.value >= duration.value) audio.currentTime = position.value = 0
    }
    audio.ontimeupdate = () => {
      if (audio.seeking || !audio.readyState) return
      position.value = time(audio.currentTime)
      if (status.value === 'playing' && Date.now() - lastSave >= 5000) persist()
    }
    audio.onended = () => { if (active.value) changeTrack(1) }
    audio.onerror = fail
    audio.onpause = () => {
      if (audio.paused && !audio.ended && status.value === 'playing') pause()
    }
    function detach() {
      audio.onloadedmetadata = audio.ontimeupdate = audio.onended = audio.onerror = audio.onpause = null
    }
    return {
      audio, detach, fade: channel.fade,
      dispose() {
        detach()
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
        channel.release()
      }
    }
  }

  async function play() {
    const attempt = ++revision
    continuing.value = false
    status.value = 'loading'
    try {
      mixer ??= createMusicMixer(volume.value / 100, scene)
      current ??= loadTrack()
      // Both calls must happen in the original user gesture, even on mobile.
      await Promise.all([mixer.resume(), current.audio.play()])
      if (attempt !== revision) return
      status.value = 'playing'
      current.fade(1, outgoing ? 1.5 : 3)
      if (outgoing) {
        outgoing.fade(0, 1.5)
        releaseTimer = setTimeout(stopOutgoing, 1550)
      }
      persist()
    } catch {
      if (attempt === revision) fail()
    }
  }

  function pause() {
    ++revision
    status.value = 'idle'
    stopOutgoing()
    mixer?.stopPaper()
    if (current) {
      current.fade(0)
      current.audio.pause()
      if (current.audio.readyState) position.value = time(current.audio.currentTime)
    }
    persist()
  }

  function changeTrack(delta) {
    const restart = active.value
    stopOutgoing()
    if (status.value === 'playing' && !current.audio.ended) {
      outgoing = current
      outgoing.detach()
    } else current?.dispose()
    current = null
    index.value = (index.value + delta + tracks.length) % tracks.length
    position.value = duration.value = 0
    continuing.value = false
    status.value = 'idle'
    persist()
    if (restart) play()
  }

  function seek(value) {
    if (!duration.value || !Number.isFinite(value)) return
    position.value = Math.max(0, Math.min(value, duration.value))
    if (current) current.audio.currentTime = position.value
    persist()
  }

  function saveIfPlaying() {
    if (status.value !== 'playing') return
    position.value = time(current.audio.currentTime)
    persist()
  }

  function leave() {
    saveIfPlaying()
    continuing.value = status.value === 'playing' && volume.value > 0
    clearTrack()
    status.value = 'idle'
    mixer?.close()
    mixer = null
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', saveIfPlaying)
    window.addEventListener('pagehide', leave)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', saveIfPlaying)
    window.removeEventListener('pagehide', leave)
    leave()
  })

  return {
    index, track, volume, status, active, position, duration, continuing,
    toggle: () => active.value ? pause() : play(),
    toggleMute: () => setVolume(volume.value ? 0 : audible),
    changeTrack, setVolume, seek, setScene
  }
}
