# 一键科普 kepu-oneclick

给一个选题，出一条带配音、字幕、配乐、真实图片和授权署名的 1080p 科普视频。

```
选题 ──► 查资料+核实 ──► 写口播稿 ──► 分镜 storyboard.json ──► make.py ──► 成片.mp4
        └──────── AI 编导按 SKILL.md 做 ──────────────┘   └─ 脚本全自动：素材/配乐/配音/对时/渲染/自检 ─┘
```

示例：「游戏显卡为什么能跑 AI」，98 秒。`examples/gpu-ai-studio` 是科技卡片风格（主推），`examples/gpu-ai` 是同一份口播的档案馆 / 对称剧场版本。

## 它和"AI 剪辑"不一样的地方

1. **不点按钮，直接写代码出画面。** 画面是 Remotion（React）组件，AI 改的是代码，不是在剪辑软件里拖时间线。
2. **事实先过一遍。** 每个上屏的数字都要在 `research.md` 里有来源，存疑的不进稿。
3. **画面跟着话走。** 配音拿到逐词时间，分镜里写 `"at": "499"`，说到 499 的那一帧数字砸出来。对不上直接报错。
4. **风格是镜头语法，不是配色。** 换 `style` 就换掉构图、照片的摆法、转场和字幕。

## 风格包

| id | 名字 | 借的影像语法 |
|---|---|---|
| `studio`（默认推荐） | 科技卡片 | 头部 AI 科普账号的信息设计：深色模糊实拍底 / 纯白底交替，白色大圆角卡片，方块粗标题字砸数字，得意黑字幕，章节胶囊导航，紫色强调 |
| `archive` | 档案馆 | 纪录片的档案语法：照片当证物摆上桌、红笔圈重点、印章落定结论、新一页纸压上来 |
| `theater` | 对称剧场 | 作者电影的对称构图：主体永远居中、糖果色平涂、画框套画框、章节卡分幕、机位横移 |

加风格：`engine/src/styles/index.ts` 复制一份改，见文件头注释。

## 安装

需要 Node 18+、Python 3.10+、ffmpeg（要带 xstack / drawbox / loudnorm / ebur128 滤镜，一般发行版的完整版都有）。Windows / macOS / Linux 都行。

```bash
cd engine && npm install && cd ..
pip install -r requirements.txt          # edge-tts / numpy / fonttools
python scripts/setup_assets.py           # 下载字体（约 50MB）和配乐曲库（约 30MB），不随仓库分发；可重复运行，下好的跳过
```

国内网络连不上 Wikimedia 时，曲库可能下不全，不影响别的：分镜里用 `"bgm": {"file": "自己的曲子.mp3"}` 即可。

## 用法

**交给 AI 编导（推荐）**：Claude Code、Codex、豆包（Trae / MarsCode）等能读写文件、跑命令的 AI 都行。
- Claude Code：把本仓库放到 `~/.claude/skills/kepu-oneclick`，然后说"用 kepu 做一期：为什么飞机不走直线"。
- 豆包等支持拉取技能的 AI：直接拉取本仓库作为技能，入口是根目录的 `SKILL.md`；第一次用它会按 SKILL.md「第一次用」装依赖、字体和曲库，项目建在你的工作目录（`./kepu-projects/`）。
- Codex 等在仓库目录里工作的 AI：说"先读 AGENTS.md，然后做一期：为什么飞机不走直线"。（Codex 会自动读 AGENTS.md。）

它会先跑体检 `scripts/doctor.py`，再按 `SKILL.md` 查资料、写 `research.md` 和 `storyboard.json`、过门槛、抽帧自审、出片。

**自己写分镜**：照着 `examples/gpu-ai-studio/storyboard.json` 改，然后

```bash
python make.py examples/你的项目                    # storyboard 里写的风格
python make.py examples/你的项目 --style theater    # 换风格
python make.py examples/你的项目 --stills 3 10 20   # 只出几张单帧审版式（秒）
```

`make.py` 依次做：**门槛检查** → 素材 → 配乐 → 配音（逐词时间）→ 时间轴（关键词对时 + 自动音效）→ **节奏检查** → 渲染 → 响度标准化 → 自检。
两道门槛（`scripts/lint.py`）不达标会直接停下并告诉你改哪里：真实画面太少、纯文字卡片太多、没配乐、数字写成中文、节奏太慢……规则见 `SKILL.md`「硬门槛」。

找图：`python scripts/assets.py search "GeForce GTX 580" -n 12 --sheet sheet.jpg`，看联系表挑。

## 声音

- **配音**：默认微软 Edge TTS（免费），逐词时间戳用来对齐画面。想要更自然的声音可以换 ElevenLabs（付费，逐字时间戳）：
  设环境变量 `ELEVENLABS_API_KEY`，分镜写 `"voice": {"engine": "elevenlabs", "name": "<voice_id>"}`。key 只放环境变量，别写进分镜。
- **配乐**：`"bgm": {"lib": "auto"}` 从仓库曲库自动选（`library/music/tracks.json`，全部 CC0，成片不用署名），人声出现时自动压低。
- **音效**：自动配，不用写。镜头切换配"嗖"，卡片弹出、数字滚动、印章、红叉、打勾、光标点击、章节卡各有对应音效（`library/sfx/`，Kenney CC0 + 本仓库合成）。

## 工作台（可视化平台）

```bash
node platform/server.mjs        # 打开 http://localhost:7788（只监听本机）
```

- **组件库**：所有组件 × 三种风格实时预览（就是引擎本身在跑，所见即成片），点开改参数，复制 JSON 贴进分镜。
- **项目**：整片播放、按场景类型着色的镜头条，点镜头直接改它的参数并即时预览；「保存到分镜」写回 storyboard.json（留 .bak），
  「重排时间轴」只重配改过的句子，「渲染成片」后台跑 make.py 并显示日志。
- 加 `--watch` 改引擎或平台代码会自动重新打包。

## 虚拟摄像机

`engine/src/camera.ts`：镜头大部分时间锁住只极慢推，说到关键词时 0.4 秒快速推近 / 摇到事件位置再停住（数字砸出时推近、两张卡之间来回摇、
清单跟着行往下走、章节卡从 3D 倾角落定）。每种场景有默认运镜，也可以在分镜里手写：

```json
"camera": [{"at": "15.3%", "z": 1.12, "x": 0.62, "y": 0.5}, {"at": "领先", "z": 1.0, "rx": 4}]
```
`z` 缩放、`x/y` 关注点（0–1 屏幕坐标）、`rx/ry` 3D 倾角（度）、`d` 运镜时长（帧，默认 12）。

## 本机与可选云机渲染

可以直接在本机渲染，无需云 GPU。渲染主要依赖 CPU 和内存；云机是可选方案（Ubuntu 22.04）：

```bash
bash scripts/cloud_setup.sh     # 只用国内能访问的源（阿里云 pip、npmmirror），装 ffmpeg/Node 依赖/浏览器/字体
python3 make.py examples/gpu-ai-studio
```
实测 16 核云机整片 98 秒约 3 分钟（4 核本机约 16 分钟）。国内云机一般连不上 Wikimedia，**找图和截视频在本机做**（`assets.py fetch`），把 `build/` 传上去再渲染。

## 目录

```
AGENTS.md             任何 AI 的入口：十步流程
SKILL.md              编导手册：硬门槛、研究、写稿、分镜、找素材、自审
pipeline/场景库.md     每种场景的字段（studio 专有场景、cuts、素材写法）
pipeline/审美框架.md   studio 画风的设计规范：颜色/字体字号/卡片/动效/运镜/节奏/自审清单
make.py               一键出片（Windows / macOS / Linux）
scripts/              lint（出片门槛）/ assets / bgm / voice / timeline / qa / setup_assets / gen_image
library/sfx/          自动音效（CC0，随仓库）
library/music/        配乐曲库清单（CC0，安装时下载）
engine/               Remotion 引擎：一个合成读 timeline.json；components/ 场景，styles/ 风格包，camera.ts 运镜
platform/             本地可视化工作台（组件库 / 项目编辑 / 一键渲染）
gpu/imagegen_server.py  自己的显卡上起生图服务（FLUX.1-schnell 等）
examples/gpu-ai-studio/  示例（studio，主推）：research.md + storyboard.json
examples/gpu-ai/      同一选题的 archive / theater 版
```

## 素材和授权

- 图片：只用 CC0 / 公有领域 / CC BY / CC BY-SA，署名自动出现在画面角落。用了 CC BY-SA 的图，成片里那张图的改编也要按 BY-SA 署名。
- 配音：默认微软 Edge 在线 TTS，免费但文本会发到微软服务器，商用请换有授权的 TTS 或真人。
- 配乐：仓库曲库全部 CC0（Komiku、Loyalty Freak Music，来自 Wikimedia Commons），安装时下载；也支持 Mixkit（可商用免署名，但不能再分发音乐文件）。
- 音效：Kenney Interface Sounds（CC0）+ `library/sfx/make_sfx.py` 合成（CC0）。
- 字体（都不随仓库分发，`python scripts/setup_assets.py` 从公开源下载）：
  思源黑体 / 思源宋体（SIL OFL 1.1）、JetBrains Mono（OFL）、得意黑（OFL）、
  庞门正道标题体（免费商用）、站酷高端黑（免费商用；脚本会横向压窄生成 `KNum.ttf` 只用于数字）。
  商用前请自行确认这两款中文字体的最新授权说明。
- 代码：MIT。

## 已知限制（v0.2.0）

- 只做了 16:9 横屏；竖屏版式还没做。
- studio 场景 12 种（hero/grid/photo/number/sheet/compare/cores/twin/split/days/title/end），够讲"一个故事 + 一个机制"；地图、时间线、人物关系图还没有。
- 配乐不会按画面情绪剪辑，只做整体压低和首尾淡入淡出。
- 配音支持 Edge TTS 和 ElevenLabs；自建声音克隆（CosyVoice 等）还没接。
- AI 生图的 http provider（自建 GPU 服务 `gpu/imagegen_server.py`）代码写好了但还没在 GPU 上实测过。
- 本地 CPU 渲染：4 核 / 7GB 内存的机器，98 秒 1080p 约 16 分钟；多核机器可以设环境变量 `CONC=14` 再跑 `make.py`。

欢迎 PR，路线图见 `CHANGELOG.md`。

## 浏览器与准备模式

已安装 Chrome 时，可设置环境变量 `CHROME_PATH` 指向浏览器可执行文件，避免重复下载。
`python make.py <项目目录> --prepare-only` 完成素材、配音和时间轴检查后停止，不渲染。
本项目代码使用 MIT；第三方依赖、服务和素材适用各自许可。
