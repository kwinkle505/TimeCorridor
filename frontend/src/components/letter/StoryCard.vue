<template>
  <article class="story">
    <button type="button" class="read" @click="$emit('view', letter.id)">
      <span class="heading"><strong>致{{ letter.recipient || '未来' }}</strong><time>{{ letter.write_date || letter.created_at?.slice(0, 10) }}</time></span>
      <span class="excerpt">{{ letter.content }}</span>
      <span v-if="letter.reply" class="answer">{{ letter.reply_source === 'ai' ? 'AI 回信 · ' : '回信 · ' }}{{ replyPreview }}</span>
      <span class="tail"><span>{{ moods.join(' · ') }}</span><span>{{ letter.reply ? '读原信与回信' : '读完整信件' }} →</span></span>
    </button>
    <PostActions :post="letter" :busy="busy" @react="(post, action) => $emit('react', post, action)" />
  </article>
</template>
<script setup>
import { computed } from 'vue'
import PostActions from '@/components/PostActions.vue'
const props = defineProps({ letter: { type: Object, required: true }, busy: Boolean })
defineEmits(['react', 'view'])
const replyPreview = computed(() => {
  const lines = props.letter.reply.trim().split(/\r?\n/).filter(line => line.trim())
  if (lines.length > 1 && lines[0].length <= 24 && /[：:]$/.test(lines[0])) lines.shift()
  return lines[0]
})
const moods = computed(() => {
  try {
    const tags = JSON.parse(props.letter.moods || '[]')
    return Array.isArray(tags) ? tags.slice(0, 3) : []
  } catch { return [] }
})
</script>
<style scoped>
.story { background: var(--paper); border: 1px solid var(--edge); border-radius: 5px 16px 5px 5px; padding: 20px 20px 6px; display: flex; flex-direction: column; }
.story:hover { border-color: var(--seal); }
.read { text-align: left; display: flex; flex: 1; flex-direction: column; width: 100%; font: inherit; background: none; border: none; color: inherit; cursor: pointer; overflow-wrap: anywhere; }
.heading, .tail { display: flex; justify-content: space-between; flex-wrap: wrap; width: 100%; gap: 6px; align-items: baseline; font-size: 13px; color: var(--seal); }
strong { font: bold 18px 'Songti SC', SimSun, serif; }
.excerpt { margin: 18px 0; font: 17px/1.9 'Songti SC', SimSun, serif; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.answer { width: 100%; text-align: left; font-size: 14px; border-left: 2px solid var(--seal); padding-left: 10px; margin: 0 0 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tail { margin-top: auto; padding-bottom: 12px; border-bottom: 1px dashed var(--edge); }
</style>
