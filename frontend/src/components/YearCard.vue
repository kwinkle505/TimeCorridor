<template>
  <div>
    <el-button class="year-trigger" @click="preview">制作年度纪念卡</el-button>
    <el-dialog v-model="open" title="年度纪念卡" width="min(94vw, 470px)" top="4vh">
      <img class="postcard" :src="image" :alt="review.year + ' 年度纪念卡预览'" />
      <p class="note">图片只含年份和统计数字。保存到设备后，由你决定是否分享。</p>
      <template #footer>
        <el-button @click="open = false">关闭</el-button>
        <a class="el-button el-button--primary" :href="image" :download="'时空回廊-' + review.year + '.png'">保存 PNG</a>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
const props = defineProps({ review: { type: Object, required: true } })
const open = ref(false)
const image = ref('')

function preview() {
  try {
    const { year, activeDays, totals, longestStreak } = props.review
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1440
    const ctx = canvas.getContext('2d')
    const ink = '#343f3c'
    const seal = '#963f2d'
    const text = (value, x, y, font, color = ink) => {
      ctx.fillStyle = color
      ctx.font = font + ' Georgia, "Songti SC", SimSun, serif'
      ctx.fillText(value, x, y)
    }
    ctx.fillStyle = '#fcf5e6'
    ctx.fillRect(0, 0, 1080, 1440)
    ctx.strokeStyle = '#bda888'
    ctx.lineWidth = 2
    ctx.strokeRect(42, 42, 996, 1356)
    text('时 空 回 廊    /    年 度 纪 念', 100, 145, '36px', seal)
    text(year, 95, 374, 'bold 218px')
    ctx.save()
    ctx.translate(856, 239)
    ctx.rotate(-0.18)
    ctx.strokeStyle = seal
    ctx.lineWidth = 4
    for (const r of [108, 96]) {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, 2 * Math.PI)
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    text('时 光', 0, -12, 'bold 42px', seal)
    text('留 念', 0, 48, 'bold 42px', seal)
    ctx.restore()
    text('这一年，有 ' + activeDays + ' 天留下了足迹。', 100, 498, 'bold 54px')
    // Three overlapping ridgelines and a setting sun, drawn locally.
    ctx.fillStyle = '#d99160'
    ctx.beginPath()
    ctx.arc(743, 691, 107, 0, Math.PI * 2)
    ctx.fill()
    for (const [color, curve] of [
      ['#d7c9a6', [210, 555, 500, 880, 955, 638]],
      ['#9bac97', [300, 990, 660, 545, 955, 790]],
      ['#486961', [470, 750, 612, 1000, 955, 838]]
    ]) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(96, curve[5] + 45)
      ctx.bezierCurveTo(...curve)
      ctx.lineTo(955, 956)
      ctx.lineTo(96, 956)
      ctx.fill()
    }
    ctx.textAlign = 'center'
    const numbers = [[totals.letters, '写信 · 封'], [totals.journal, '日记 · 天'], [totals.capsules, '胶囊 · 个'], [longestStreak, '连续打卡 · 天']]
    numbers.forEach(([n, label], i) => {
      text(n, 204 + 222 * i, 1108, 'bold 68px', seal)
      text(label, 204 + 222 * i, 1172, '30px')
    })
    text('寄 给 未 来 的 自 己', 540, 1310, '36px')
    image.value = canvas.toDataURL('image/png')
    open.value = true
  } catch {
    ElMessage.error('纪念卡生成失败，请重试')
  }
}
</script>
<style scoped>
.year-trigger { background: #fff6de; border: 0; color: #163b42; min-height: 44px; }
.year-trigger:hover { background: #ffedc1; }
.postcard { display: block; max-width: 100%; max-height: 60dvh; margin: auto; }
.note { font-size: 13px; margin: 12px auto 0; }
</style>
