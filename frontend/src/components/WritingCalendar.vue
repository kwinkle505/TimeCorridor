<template>
  <section class="calendar card">
    <div class="heading">
      <h2>写信的日子</h2>
      <span>共 {{ Object.keys(review.writingDays).length }} 天 · {{ review.totals.letters }} 封</span>
    </div>
    <div class="legend"><span>每周从周一开始</span><span v-for="(label, n) in ['未写', '1 封', '2 封', '3 封以上']" :key="n"><i :class="'level-' + n" />{{ label }}</span></div>
    <div class="months">
      <div v-for="month in months" :key="month.label">
        <strong>{{ month.label }} 月</strong>
        <div class="cells">
          <span v-for="n in month.offset" :key="'gap' + n" />
          <template v-for="day in month.days" :key="day.date">
            <button v-if="day.count" type="button" :class="'level-' + Math.min(day.count, 3)"
              :aria-pressed="selected === day.date" :aria-label="day.date + ' 写了 ' + day.count + ' 封信'"
              @focus="selected = day.date" @click="selected = day.date" @mouseenter="selected = day.date" />
            <i v-else :class="day.date > review.end ? 'future' : 'level-0'" />
          </template>
        </div>
      </div>
    </div>
    <p role="status">{{ selected ? selected + ' · 写下 ' + review.writingDays[selected] + ' 封信' : '选择有颜色的日期，查看当天写了几封信。' }}</p>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
const props = defineProps({ review: { type: Object, required: true } })
const selected = ref('')
const months = computed(() => {
  const { year, writingDays } = props.review
  return Array.from({ length: 12 }, (_, m) => ({
    label: m + 1,
    offset: (new Date(Number(year), m, 1).getDay() + 6) % 7,
    days: Array.from({ length: new Date(Number(year), m + 1, 0).getDate() }, (_, n) => {
      const date = year + '-' + String(m + 1).padStart(2, '0') + '-' + String(n + 1).padStart(2, '0')
      return { date, count: writingDays[date] || 0 }
    })
  }))
})
</script>
<style scoped>
.calendar { margin: 16px 0; }
.heading, .legend, .legend span { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.heading { justify-content: space-between; }
.heading span, .legend, p { color: var(--annual-muted); font-size: 13px; }
h2 { font-size: 19px; }
.legend { gap: 12px; margin: 12px 0 18px; }
.legend i { width: 13px; height: 13px; }
.months { display: grid; grid-template-columns: repeat(6, 1fr); gap: 16px 22px; margin-bottom: 16px; font-size: 13px; }
.cells { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; margin-top: 5px; }
i, .cells button { border: 0; padding: 0; aspect-ratio: 1; border-radius: 3px; min-width: 0; }
.cells button { cursor: pointer; }
.cells button[aria-pressed=true] { outline: 2px solid var(--annual-muted); outline-offset: 1px; }
.future { border: 1px solid var(--annual-line); }
.level-0 { background: var(--annual-line); }
.level-1 { background: #e9ac78; }
.level-2 { background: #cb7145; }
.level-3 { background: #943e28; }
@media (max-width: 920px) { .months { grid-template-columns: repeat(4, 1fr); } }
@media (max-width: 690px) { .months { grid-template-columns: repeat(3, 1fr); gap: 10px; } .calendar { padding: 14px; } }
@media (max-width: 480px) { .months { grid-template-columns: repeat(2, 1fr); gap: 14px; } }
</style>
