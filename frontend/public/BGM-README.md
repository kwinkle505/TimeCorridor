# 回廊唱片

首页初次访问保持安静。点唱片或「放一首歌，慢慢写。」才加载第一首。点唱片暂停或继续，点小箭头打开控制面板。曲目、进度、音量和提示状态只存在本机浏览器。刷新后保持安静，上次正在播放时可点「继续聆听」。

## 准备曲目

本机 MP3 由 `.gitignore` 和源码打包脚本排除。请在构建前把自己有权使用的曲目放进 `frontend/public/`，部署时核对 `frontend/dist/` 里也有这些文件。静态目录里的音频能被访客直接访问。

| 文件名 | 当前显示曲名 | 演奏者 |
| --- | --- | --- |
| `bgm.mp3` | Merry Christmas Mr. Lawrence | 坂本龍一 |
| `bgm-2.mp3` | Luv Letter（钢琴版） | Reach Me |
| `bgm-3.mp3` | saman | Ólafur Arnalds |

第一首保留《THREE》的录音，缩略图选用同样收录该曲的[《Pure Best》肖像封面](https://classical.music.apple.com/jp/album/926643351)，方便在小屏幕上辨认。第二、三首沿用《Luv Letter》和《re:member》的封面。文件依次为 `record-1.jpg` 到 `record-3.jpg`。

更换曲目时，同步更新 `frontend/src/utils/useSoundtrack.js` 里的 `tracks` 和封面。增加曲目可接着用 `/bgm-4.mp3`。自带服务支持这些文件的分段读取，方便拖动进度和续播。音频缺失时可以手动切歌或重试，写信和读信仍可正常使用。

## 声音变化

- 首次播放从静音渐入约 3 秒，默认音量 22%。切歌用约 1.5 秒交叉淡入淡出。
- 正文非空时，音乐降到所选音量的 55%。寄信时降至 23%，显示回信、投递回执或离开写信页后约 2 秒恢复。清空正文也会恢复原音量。
- 浏览器支持 Web Audio 时，音乐播放中寄信会合成一次轻微的折纸声。静音、暂停、展示即时帮助或从帮助页确认安全继续寄信时都没有折纸声。
- 播放器只接收写信阶段。它不读取正文、收信人或附加资料，也不向服务器发送播放进度。

在项目根目录执行 `npm --prefix frontend run build` 后，可用 `npm --prefix backend run test:music` 运行本机隔离回归。
