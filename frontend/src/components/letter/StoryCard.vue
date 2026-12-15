<template>
  <article class="story">
    <button type="button" class="read" @click="$emit('view', letter.id)">
      <span class="heading">
        <span class="addressee">
          <strong>致{{ letter.recipient || '未来' }}</strong>
          <span class="date">{{ letter.write_date || letter.created_at?.slice(0, 10) }}</span>
        </span>
        <svg viewBox="0 0 63 54" width="63" height="54" aria-hidden="true">
          <g fill="none" stroke="currentColor" transform="rotate(-12 36 28)">
            <circle cx="39" cy="28" r="21" stroke-width="1.5" />
            <circle cx="39" cy="28" r="18"/>
            <path d="M1 18q4-3 9 0t11 0M1 23q4-3 9 0t9 0M1 28q4-3 9 0t8 0" />
            <path d="m29 29 20-8-7 16-4-6-9-2Zm9 2 11-10M37 31l-2 5 4-3" stroke-linejoin="round" stroke-width="1.4" />
          </g>
        </svg>
      </span>
      <span class="excerpt">{{ letter.content }}</span>
      <span v-if="letter.reply" class="answer"><span>{{ letter.reply_source === 'ai' ? 'AI 回信' : '回信' }}</span> {{ replyPreview }}</span>
      <span class="tail">
        <span>{{ moods.join(' · ') }}</span>
        <span>{{ letter.reply ? '读原信与回信' : '读完整信件' }} <AppIcon name="el-icon-right" /></span>
      </span>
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
.story {
  display: flex; flex-direction: column;
  padding: 20px 22px 6px;
  border: 1px solid var(--tc-edge);
  border-radius: 6px;
  background: var(--tc-paper);
  box-shadow: 0 3px 8px #20403805;
  transition: border-color .2s, box-shadow .2s;
}
.story:is(:hover, :focus-within) {
  border-color: color-mix(in srgb, var(--tc-teal) 48%, var(--tc-edge));
  box-shadow: 0 6px 16px #20403810;
}
.read {
  display: flex; flex: 1; flex-direction: column; align-items: stretch; width: 100%;
  font: inherit; text-align: left; color: var(--tc-ink); background: none;
  border: none; cursor: pointer; overflow-wrap: anywhere;
}
.heading, .tail { display: flex; justify-content: space-between; gap: 6px; }
.heading { align-items: center; }
.addressee { display: flex; flex-direction: column; gap: 3px; }
strong {
  font: 600 20px/1.5 var(--tc-serif);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.date { color: var(--tc-muted); font: 14px/1.5 Georgia, var(--tc-serif); }
.heading svg { color: var(--seal); opacity: .75; flex: none; }
.excerpt {
  margin: 16px 0; font: 17px/1.9 var(--tc-serif);
  white-space: pre-line;
  display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden;
}
.answer {
  width: 100%; margin-bottom: 15px; padding-left: 10px;
  border-left: 2px solid var(--tc-teal);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  font-size: 14px; color: var(--tc-muted);
}
.answer span { font-weight: 600; color: var(--tc-teal); margin-right: 6px; }
.tail {
  color: var(--tc-muted); font-size: 13px; align-items: center;
  flex-wrap: wrap; margin-top: auto; padding-bottom: 12px;
  border-bottom: 1px dashed var(--tc-edge);
}
.tail span:last-child { color: var(--tc-teal); margin-left: auto; }
.story .post-actions { margin-top: 4px; }
</style>
