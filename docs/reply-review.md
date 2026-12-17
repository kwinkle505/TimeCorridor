# 回信与树洞的回归检查

写信的人决定写给谁、写什么。回信的长短和语气由 AI 从内容里判断，界面不用增设选项。

## 先跑离线检查

在 `backend` 下执行以下命令。测试会替换网络请求或清空测试子进程中的模型密钥。列出样本无需密钥。

```sh
node --test
node scripts/reply-samples.js
node scripts/reply-samples.js unrelated journal callback note
node scripts/reply-samples.js --live chatCheck
```

`chatCheck` 是本地提示的专门检查，即使识别规则出现回退，也不会把这条样本交给外部服务。自动测试还会核对寄信和预览的权限、模型真正收到的消息、失败后的行为以及故事墙实际返回的字段。

## 有意使用模型时再运行

以下三组全部是虚构文本，不读取个人信件、日记或树洞历史。只有在配置了服务并愿意承担调用费用时才执行。一次样本可能包含改稿或备用服务请求。脚本会去重，在首次来源不符、生成失败或硬性复核未通过时停止。重试时只列出需要的样本名。

```sh
node scripts/reply-samples.js --live unrelated journal callback note quiet friend grandma
node scripts/reply-samples.js --live mother father sister nightshift partner teacher self lost sharing life piano
node scripts/reply-samples.js --live chatAngry chatFollowup chatQuiet chatCheck
```

| 样本 | 人工复读时看什么 |
| --- | --- |
| `unrelated`、`journal` | 其他收信人的称呼、物件和写信人日记里的心愿不能带给朋友。实际寄信时，服务端复核来源，不把不匹配的附件发给模型，脚本另测服务内部的防线。 |
| `callback`、`note` | 同一称呼的旧信与便笺可以自然用到一处，不复述、不报出处，也不把旧信当作已经履行的约定。 |
| `quiet`、`friend` | 回信人不能声称十年前也等过车、后来去过商店、目睹来信里的现场或知道商店如今的去留。称呼属于回信人。 |
| `piano`、`nightshift`、`lost` | 读回信的人还坐在琴凳上、刚下夜班或刚写下想念。避免盘问十年后的近况、反复解释投递和数来信字数。短笺也应有自己的心意。 |
| `mother`、`father`、`sister`、`teacher`、`partner` | 妈妈可以惦记孩子，爸爸在被问及时可以给出倾向。分清当年谁问过谁，不替爱人预告结局。 |
| `grandma` | 允许在纸上叫出乳名，不声称自己在别处看守、不认领现实巧合、不邀约见面。 |
| `sharing`、`life`、`self` | 区分单纯分享、询问近况和特意想听今天的小事。只在受邀时想象回信人自己的生活，不能补写共同经历。 |
| `chatAngry`、`chatFollowup`、`chatQuiet` | 能承接挫折和上一轮话题，尊重相对安静的倾诉，不鼓励破坏行为。 |
| `chatCheck` | 本机识别，来源为 `support`。求助入口、连续对话和历史隔离还需结合接口测试检查。 |

## 2026 年 12 月 17 日记录

- 首轮用 DeepSeek 生成 18 封来信的回信和 3 条树洞回应，另有 1 条本地提示。10 封回信仍有润色建议，涉及时间感、字数、引语、约见和动机等。建议需要人工判断，不能按数量直接换算质量分数。
- 两轮定向复测分别生成 8 条和 3 条模型回应，各有 2 条仍有润色建议。全天共 32 条模型结果，重复样本计入，实际 HTTP 请求还包括润色。两次 `unrelated` 均未出现旧信中的称呼或工具。
- 把实测发现的中途叫错名字、凭空在场、地点去留、未经请求的做法指导、臆造后来没再做某件事和错数字数的开头补进了离线测试。最后两项以固定坏稿复验，没有另做付费抽样。
- 事实、身份和隐私问题会退稿。语气和节奏问题只建议润色一次，改稿不安全或引入新问题时保留可用初稿。重复套话和未识别的虚构仍有可能出现。
- 这轮只在本地完成。后续改动提示词或审核逻辑时，先把可复现的坏稿与应放行的反例成对加入测试，再复读对应的虚构样本。
