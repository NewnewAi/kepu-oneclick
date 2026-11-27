# 配乐曲库（安装时下载，不随仓库分发音频文件）

`tracks.json` 是曲目清单，`python scripts/setup_assets.py music` 按清单从 Wikimedia Commons 下载到本目录。全部 **CC0**，成片里不用署名。

| id | 曲名 | 作者 | mood | BPM | 说明 |
|---|---|---|---|---|---|
| lfm-one-cool-minute | One Cool Minute | Loyalty Freak Music | tech（默认） | 117 | 鼓点清楚、全曲音量最平稳、偏暖不刺耳 |
| lfm-coexistenz | Coexistenz | Loyalty Freak Music | tech | 99 | 平稳电子 |
| komiku-obscur-technology | Ambiant Obscur Technology | Komiku | calm / tech | — | 无鼓点科技氛围，适合讲原理、慢节奏 |
| komiku-hope | Ambiant Hope | Komiku | calm | — | 缓慢上扬，适合温情 / 人物 |
| lfm-high-technologic | High Technologic Beat Explosion | Loyalty Freak Music | upbeat | — | 逐渐推高，从第 25 秒开始用 |

分镜里：`"bgm": {"lib": "auto"}`（tech 第一首）、`{"lib": "auto", "mood": "calm"}`、`{"lib": "komiku-hope"}`，
或自己的曲子 `{"file": "my/bgm.mp3"}`。都可加 `volume`（默认 0.14）、`duck`（人声时压低比例，默认 0.45）、`offset`（起始秒）。

挑选方法（作者听不到声音，按数据筛的，欢迎用耳朵改进）：时长 ≥ 150 秒；每 5 秒响度的波动小（垫在人声下不忽大忽小）；
鼓点自相关强度 0.2–0.6（有节奏但不冲）；频谱重心 < 1.2kHz（不刺耳）；没有长段安静。
加曲子：往 `tracks.json` 加一项（只收 CC0 / 公有领域，CC BY 需要在成片里署名，目前没做）。
