// Ramp with the audio clock so a background tab can finish a crossfade.
// Without Web Audio the same envelope drives the media element's volume.
function fader(context, destination, initial, fallback) {
  const node = context?.createGain()
  if (node) {
    node.gain.value = initial
    node.connect(destination)
  }
  let level = initial
  let timer
  return {
    node,
    to(target, seconds = 0) {
      if (node) {
        const gain = node.gain
        const now = context.currentTime
        const current = gain.value
        gain.cancelScheduledValues(now)
        gain.setValueAtTime(seconds ? current : target, now)
        if (seconds) gain.linearRampToValueAtTime(target, now + seconds)
        return
      }
      clearInterval(timer)
      const from = level
      const start = performance.now()
      const tick = () => {
        const ratio = seconds ? Math.min(1, (performance.now() - start) / (seconds * 1000)) : 1
        level = from + (target - from) * ratio
        fallback(level)
        if (ratio === 1) clearInterval(timer)
      }
      if (seconds) timer = setInterval(tick, 40)
      else tick()
    },
    close() {
      clearInterval(timer)
      node?.disconnect()
    }
  }
}

// Two short, uneven strokes of filtered noise. No extra sound file or request.
function foldedPaper(context) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * .46), context.sampleRate)
  const samples = buffer.getChannelData(0)
  let low = 0, high = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / context.sampleRate
    const noise = Math.random() * 2 - 1
    low += .065 * (noise - low)
    high += .42 * (noise - high)
    const stroke = Math.exp(-(((t - .105) / .052) ** 2)) + .66 * Math.exp(-(((t - .305) / .066) ** 2))
    samples[i] = (high - low) * stroke * (.17 + .045 * Math.sin(t * 173))
  }
  return buffer
}

const levels = { idle: 1, writing: .55, sending: .23, support: .35 }

export function createMusicMixer(initialVolume, initialScene) {
  let context
  try {
    const Context = window.AudioContext || window.webkitAudioContext
    if (Context) context = new Context()
  } catch { /* A restricted browser can still use native playback. */ }

  let volume = initialVolume
  let depth = levels[initialScene]
  const nativeVolumes = new Set()
  const update = () => nativeVolumes.forEach(apply => apply())
  const master = context?.createGain()
  if (master) {
    master.gain.value = volume
    master.connect(context.destination)
  }
  const bed = fader(context, master, depth, value => { depth = value; update() })
  let paper
  let sample
  function stopPaper() {
    if (!paper) return
    paper.onended = null
    paper.stop()
    paper.disconnect()
    paper = null
  }

  return {
    resume() {
      if (context && context.state !== 'running') return context.resume()
    },
    attach(audio) {
      const source = context?.createMediaElementSource(audio)
      let mix = 0
      const apply = () => { audio.volume = volume * depth * mix }
      if (!source) {
        nativeVolumes.add(apply)
        apply()
      }
      const channel = fader(context, bed.node, 0, value => { mix = value; apply() })
      source?.connect(channel.node)
      return {
        fade: channel.to,
        release() {
          nativeVolumes.delete(apply)
          source?.disconnect()
          channel.close()
        }
      }
    },
    setVolume(value) {
      volume = value
      if (!volume) stopPaper()
      if (master) master.gain.value = value
      else update()
    },
    setScene(scene, playing) {
      bed.to(levels[scene], scene === 'sending' ? .4 : scene === 'idle' ? 2 : 1.2)
      if (scene === 'support') stopPaper()
      if (scene !== 'sending' || !playing || !volume || context?.state !== 'running') return
      stopPaper()
      sample ??= foldedPaper(context)
      paper = context.createBufferSource()
      paper.buffer = sample
      paper.connect(master)
      paper.onended = () => {
        paper.disconnect()
        paper = null
      }
      paper.start()
    },
    stopPaper,
    close() {
      stopPaper()
      bed.close()
      master?.disconnect()
      context?.close().catch(() => {})
    }
  }
}
