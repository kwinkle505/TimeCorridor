<template>
  <!-- 导出图片会单独序列化 SVG，所以颜色和线宽都写在图形内部。 -->
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 176" aria-hidden="true">
    <!-- 远山与落日 -->
    <circle cx="257" cy="82" r="43" :fill="colors.sun" />
    <path d="M0 56q36-3 53 7l41 5 13 6 30 4 46 15 27 1 33 7-243 6Z" :fill="colors.far" />
    <path d="m900 47-78 9-28 10-75 1-25 8-99 8-29 8-46 1-49 9h429Z" :fill="colors.far" />
    <path d="M0 66q48 4 76 15l40 6 10 8 56 6H0Zm900 9-125-6-47 10-40 2-13 5-30 3-51 12h306Z" :fill="colors.land" />
    <path d="M0 100q89-2 220 0t299 0 381 0v76H0Z" :fill="colors.sea" />
    <path d="M0 121q116-4 238 6t287 2 375-11v58H0Z" :fill="colors.water" />
    <g fill="none" :stroke="colors.foam" stroke-linecap="round">
      <path d="M182 103h95m-65 3h101m-61 4h31m-59 4h45m-11 5h36m-79 7h39m-16 6h44m-1 11h26m-72 14h28" stroke-width="2.3" />
      <path d="M72 110h91m161 3h22m-18 22h39m117-30h124m-61 20h81m-65 11h123m-378 14h92m-294 8h70m343-2h103" />
      <path d="M90 144q19-3 57 0l30-1m238 6q27-3 67 0m108-32h126" stroke-width="1.5" />
    </g>
    <!-- 桅杆、两面帆与倒影 -->
    <g transform="translate(385 85)">
      <path d="M0 0v46" :stroke="colors.ink" stroke-width="1.6" />
      <path d="M-2 2q-5 18-24 38l24-4ZM3 10v27l16 3Z" fill="#fff6d8" />
      <path d="m-26 43 49-1-8 7-32 1Z" :fill="colors.ink" />
      <path d="M-14 54h26m-22 5H6m-6 6h9" :stroke="colors.foam" stroke-width="2" stroke-linecap="round" />
    </g>
    <!-- 岬角上的小屋与灯塔 -->
    <g transform="translate(698 34)">
      <path d="m0 0-10 79h42L21 0Z" fill="#f7e8c8" />
      <path d="M14 0h7l11 79H17Z" fill="#bfbda9" />
      <path d="M-3 23h27l2 18H-5Z" fill="#b84c35" />
      <path d="M-3 0v-16h26V0Zm-5-16 18-11 18 11Z" fill="#ae422e" />
      <path d="M0-13h20v11H0Z" fill="#ffdf87" />
      <path d="M-7 0h35M10-29v5m-4 11v11m8-11v11M8 53v9M8 11v5" :stroke="colors.ink" stroke-width="3.2" />
      <path d="M-10-8h40v8h-40ZM-5-8v8m30-8v8" :stroke="colors.ink" fill="none" />
      <path d="M46 82V54h52v28Z" fill="#f5ddb0" />
      <path d="m40 56 12-15h37l15 15Z" fill="#ad4934" />
      <path d="M53 64h7v8h-7Zm20 0h6v11h-6Z" :fill="colors.ink" />
    </g>
    <path d="M900 37q-26-13-46 14-20-1-23 12-16-4-23 8l-11 23-25 13-38 2-26-9-36 3-39 20-9 20-42 24-34 9h352Z" :fill="colors.land" />
    <path d="m900 69-36 8-9 12-47 8-23 14-49-2-22 21-47 3-55 32-30 11h318Z" :fill="colors.ink" />
    <path d="m725 119-46 2-18 15-21 3-14 10 40-9 11-7 28-4Z" fill="#d9c190" />
    <path d="M0 111q34 1 43 17l47 8 16 13 35 8 24 19H0Z" :fill="colors.land" />
    <path d="M0 123q14 5 17 14l36 4 7 12 25 5 12 10 27 8H0Z" :fill="colors.ink" />
    <g :stroke="colors.birds" stroke-width="2" fill="none" stroke-linecap="round">
      <path d="M519 41q10-3 16 4 4-9 13-10m12-17q7 2 9 8 5-6 13-4m-16 35q8-4 12 0 3-7 10-7"/>
    </g>
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ edition: { type: Number, required: true } })
const inks = [
  { sun: '#f1ad71', far: '#c4dadd', land: '#699c92', sea: '#a2cfcb', water: '#77b2b0', foam: '#f8f3d4', ink: '#24535a', birds: '#305b5d' },
  { sun: '#e58c66', far: '#d9b7a4', land: '#778d89', sea: '#cfcec1', water: '#85a5a2', foam: '#fff0d8', ink: '#385466', birds: '#385466' },
  { sun: '#f1c879', far: '#b1bfc7', land: '#5d7990', sea: '#a6bdd0', water: '#7b9fb2', foam: '#f4efe2', ink: '#2c4658', birds: '#34515b' }
]
const night = { sun: '#f7dfaa', far: '#36515e', land: '#355965', sea: '#567e87', water: '#386072', foam: '#c4d6cb', ink: '#142835', birds: '#b4cecc' }
const colors = computed(() => props.edition < 0 ? night : inks[props.edition % inks.length])
</script>
