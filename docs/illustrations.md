# 时空回廊的海岸插画

首页和登录页共用一处海岸。红邮筒、白灯塔和海风里的野花，在浅色主题下迎着日光，在深色主题下等着月亮。标题、日期和按钮都由网页排版，插画中没有嵌入文字。

## 项目中的图像

以下五个文件用内置图像生成工具（ImageGen）制作，转换成 WebP 随站点一起发布，不需要访问外部图床。月夜图以日景图作为参考，三张小图从一张透明底原稿中分别裁出。

| 文件 | 尺寸 | 使用位置 |
| --- | --- | --- |
| [日光海岸](../frontend/public/images/post/coast.webp) | 2172 × 724 | 浅色首页与登录页 |
| [月夜海岸](../frontend/public/images/post/moonlit.webp) | 2172 × 724 | 深色首页与登录页 |
| [雏菊日记本](../frontend/public/images/post/diary.webp) | 396 × 396 | 首页、情绪日记、年度回顾 |
| [树洞](../frontend/public/images/post/tree.webp) | 396 × 396 | 首页、情绪树洞 |
| [漂流瓶](../frontend/public/images/post/bottle.webp) | 396 × 396 | 首页、时光胶囊、胶囊陈列馆与迷路页 |

## 信纸上的风景

[收信人邮票](../frontend/src/components/letter/RecipientStamp.vue)、[年份邮戳](../frontend/src/components/letter/LetterStamp.vue)、[纸船](../frontend/src/components/common/PaperBoat.vue)和[句签海岸](../frontend/src/components/community/CoastPrint.vue)使用 SVG 绘制。

写给父母、朋友、爱人或自己时，信纸上分别出现屋舍、双帆、花枝或灯塔。把父母的称呼改成妈妈或爸爸，小屋也会保留。其他称呼使用山水邮票。回信会保留同一处风景，换成月夜。邮戳只显示信中已有的年份，旧信没有可识别的落款时保留星号。

## 生成时使用的提示词

### 日光海岸

```text
Create one breathtaking panoramic horizontal website background painting, 3:1 ultra-wide landscape composition. A nostalgic, lyrical hand-painted summertime coastal postal scene, traditional Japanese miniature gouache and watercolor on slightly grainy warm ivory paper, like a beautifully printed vintage travel postcard with luminous cinematic light, detailed delicate brushwork and a clean composition. Far RIGHT in the foreground a very recognizable beautiful large vermilion-red vintage cylindrical Japanese pillar post box with a domed round cap, black horizontal mail slot, tiny ivory plaque with no words, among windswept grasses, white daisies and little yellow wildflowers on a headland overlooking a shimmering turquoise sea. The postbox is the focal point at x 80%, cap at 27% height and base at 86%. A rustic short wooden fence along the path, a few dark pine branches entering from the far right top frame. Farther out beyond it is a small cream lighthouse on a distant cliff with blue mountains. Sparkles of sunlight on sea, a tiny white sailboat, a few elegant white gulls. Airy seafoam and powder blue summer sky with billowing sunlit white cumulus clouds. Dreamy yet crisp; sun coming from upper left. CRUCIAL composition: on the LEFT 42% of canvas leave spacious very pale warm creamy ivory EMPTY luminous haze for future text overlay, the watercolor horizon washes softly away to paper on the left. No details behind future text. Transition from hazy ivory to richly colored teal and sky blues at center and right is seamless organic cloud and paper wash. Seascape stretches right to the canvas edge and bottom edge. A few delicate flower tips may enter lower left corner. Balanced, visually sophisticated literary illustration. NO typography, no graphic design, no UI, no text, no words, no numbers, no borders, NO people.
```

### 月夜海岸

```text
Create a beautiful NIGHT version of this exact panoramic watercolor illustration. Same 3:1 framing, same horizon, same postbox size and position and pine tree and wildflowers, preserve the blank gradient on left 42 percent but make it very dark deep navy teal blank paper for typography to be overlaid later. Dark midnight blue starlit sky with a luminous creamy crescent moon in the upper sky above the boat and wispy clouds. A warm golden glow in the little lighthouse and some tiny golden lights along the distant coast reflect on the shimmering dark cobalt sea. Fireflies like a few little dots of gold in the grasses. Red postbox in moonlight, readable warm scarlet in the blue night. Quietly magical. Retain the hand painted Japanese gouache and watercolor texture. NO typography, no words, no graphics, no people, no borders.
```

### 日记本、树洞和漂流瓶

```text
One single wide horizontal transparent PNG sprite strip with THREE completely separate, evenly spaced watercolor spot illustrations in one horizontal row, each centered at x 16.67%, 50% and 83.33% respectively, separated by generous transparent gutters. All three beautifully detailed and equal in scale, each fitting in its own square with padding, each shown in full, isolated on transparent alpha, no frames, no words or marks or symbols around them. Premium illustrated stationery set for a nostalgic coastal postal service, warm Japanese storybook gouache with tactile brush marks, fine pencil edges, restrained muted sage and teal, faded terracotta, honey gold and cream. Left spot: a beautiful CLOSED worn honey leather diary, the cream page edges visible, thin red ribbon bookmark hanging out, a white daisy sprig tucked into its brown band, a slender dark fountain pen laid diagonally across the notebook. Middle spot: a small luscious leafy green storytelling tree, full rounded leafy crown in varied sage greens, very thick short old trunk with inviting deep oval hollow opening, moss and wildflowers at the foot, no face. Right spot: a beautiful translucent aqua glass bottle with cork stopper containing a rolled parchment letter tied with vermilion string and tiny glints of golden starlight, small twine bow around the neck and a single seashell at base. Each appears to sit on a very subtle soft little watercolor contact shadow, nothing else. NO background, no landscape, no text, no labels, not emoji, not 3D. Generous empty space between the isolated illustrations for cutting apart, wide format.
```
