<template>
  <div class="post-actions">
    <button type="button" :disabled="busy" :aria-pressed="!!post.liked" @click="$emit('react', post, 'like')">
      <span aria-hidden="true">{{ post.liked ? '♥' : '♡' }}</span>{{ wall ? '点赞' : '共鸣' }} {{ post.likes || 0 }}
    </button>
    <button type="button" :disabled="busy" :aria-pressed="!!post.saved" @click="$emit('react', post, 'save')">
      <AppIcon :name="post.saved ? 'el-icon-star-on' : 'el-icon-star-off'" />{{ post.saved ? '已收藏' : '收藏' }}
    </button>
  </div>
</template>

<script setup>
defineProps({ post: { type: Object, required: true }, busy: Boolean, wall: Boolean })
defineEmits(['react'])
</script>

<style scoped>
.post-actions { display: flex; gap: 8px 24px; flex-wrap: wrap; }
button {
  display: inline-flex; align-items: center; gap: 6px; min-height: 44px;
  font: inherit; font-size: 14px; background: none; border: 0;
  color: var(--tc-muted); cursor: pointer; transition: color .18s;
}
button[aria-pressed=true], button:hover { color: var(--seal); }
button:disabled { opacity: .65; cursor: wait; }
span { font: 22px/1 Georgia, serif; }
.app-icon { font-size: 18px; }
</style>
