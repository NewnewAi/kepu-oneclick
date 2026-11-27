# 音效库（随仓库分发，全部 CC0）

`scripts/timeline.py` 按镜头切换和 `at` 事件自动放这些音效，对照表和音量见 `pipeline/审美框架.md` 第 10 节。

| 文件 | 用途 | 来源 |
|---|---|---|
| whoosh.wav | 转场、图片劈开 | 本仓库合成（`make_sfx.py`） |
| impact.wav | 章节卡 / 开场大字砸出 | 本仓库合成 |
| thud.wav | 印章 | 本仓库合成 |
| pop.ogg | 卡片、胶囊、标签弹出 | Kenney Interface Sounds · drop_003 |
| pop2.ogg | 备用弹出声 | Kenney · pluck_002 |
| tick.ogg | 清单逐行、进度 | Kenney · tick_004 |
| count.ogg | 数字滚动 | Kenney · tick_002 |
| check.ogg | 回顾打勾 | Kenney · select_006 |
| click.ogg | 光标点击 | Kenney · click_002 |
| cross.ogg | 红叉否定 | Kenney · error_006 |
| hit.ogg | 结论落定 | Kenney · confirmation_001 |

Kenney Interface Sounds 1.0 © Kenney (www.kenney.nl)，CC0，见 `LICENSE_Kenney.txt`。合成音效由 `make_sfx.py` 生成，CC0。
换音效：同名替换文件即可；加新种类：改 `scripts/events.py`（事件）和 `scripts/timeline.py` 的 `SFX` 表。
