#!/usr/bin/env python3
"""出片前的硬门槛：不达标就拒绝往下跑（make 会停在这一步）。
  lint.py <项目目录>              检查 storyboard.json（配音之前跑，便宜）
  lint.py <项目目录> --timeline   检查对时后的 timeline.json（节奏、事件密度）

这些门槛来自对标成片的实测和我们踩过的坑（纯文字卡片 + 无配乐 = 像 PPT）。
真有理由要破例，在 storyboard 里写明原因，例如：
  "waive": {"media": "这期讲纯数学，没有可用的真实画面"}
原因会打印出来，留在日志里。可破例的规则名见每条报错末尾的 [规则名]。
"""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from events import kind_of_shot, scene_at_words, scene_events

# ---- 门槛（改之前先读 pipeline/审美框架.md 第 7 节） ----
MAX_REUSE = 2           # 同一张图当主画面最多出现 2 次（end / grid / hero 的回顾不算）
MIN_DISTINCT = 0.6      # 有图镜头里，不同的图至少占 60%
MIN_MEDIA = 0.40        # 至少 40% 的镜头有真实照片 / 视频
MAX_TEXT = 0.25         # 纯文字镜头（没图、没图表、没模糊底）最多 25%
MAX_TITLE = 0.20        # 章节卡最多 20%
MAX_SEC_PER_CHANGE = 3.0  # 平均每 3 秒内必须有一次画面变化（镜头切换或关键词事件）
MAX_STILL = 5.0         # 任何时候连续 5 秒没有画面变化 = 不合格

# 中文数字：TTS 读得对，但画面、对时、字幕都要用阿拉伯数字（"11月18日""24帧""720P"）
CN_NUM = re.compile(r'[零一二三四五六七八九十两]*[十百千][零一二三四五六七八九十百千万亿]*'
                    r'(?=[年月日号点帧个张块天岁倍米秒分%P]|万|亿|$)|[一二三四五六七八九十]+月[一二三四五六七八九十]+[日号]')
CN_OK = {'十分', '百分', '千万别', '几十', '几百', '几千', '成百上千', '上千', '上百', '数十', '数百', '数千', '百分百'}

errs, warns = [], []


def err(rule, msg, waive):
    if rule in waive:
        warns.append(f'{msg}（已破例：{waive[rule]}）')
    else:
        errs.append(f'{msg} [{rule}]')


def shots_of(sb):
    """按 storyboard 列出镜头：(拍号, 场景, 台词)"""
    out = []
    for i, b in enumerate(sb['beats']):
        if 'scene' in b:
            out.append([i, b['scene'], b['say']])
        elif out:
            out[-1][2] += b['say']
        for c in b.get('cuts', []) or []:
            out.append([i, c['scene'], b['say']])
    return out


def check_storyboard(P, sb):
    waive = sb.get('waive', {})
    beats = sb.get('beats', [])
    if not beats:
        sys.exit('storyboard.json 没有 beats')
    shots = shots_of(sb)
    n = len(shots)
    assets = sb.get('assets', {}) or {}

    # 1. 素材：有没有、引用对不对
    if not assets:
        err('media', '没有任何素材（assets 为空）。科普片必须有真实照片/视频，见 SKILL.md「素材」', waive)
    used = set()
    def refs(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k in ('img', 'video', 'blur') and isinstance(v, str):
                    used.add(v)
                elif k == 'wall' and isinstance(v, list):
                    used.update(x for x in v if isinstance(x, str))
                else:
                    refs(v)
        elif isinstance(o, list):
            for v in o:
                refs(v)
    for _, s, _ in shots:
        refs(s)
    missing = sorted(used - set(assets))
    if missing:
        errs.append(f'镜头引用了 assets 里没有的素材：{missing}')

    # 2. 镜头构成
    kinds = [kind_of_shot(s) for _, s, _ in shots]
    media = kinds.count('media') / n
    text = kinds.count('text') / n
    titles = sum(1 for _, s, _ in shots if s.get('type') == 'title') / n
    print(f'镜头 {n} 个：真实画面 {kinds.count("media")}、图表 {kinds.count("graphic")}、'
          f'模糊底文字 {kinds.count("backdrop")}、纯文字 {kinds.count("text")}')
    if media < MIN_MEDIA:
        err('media', f'真实照片/视频镜头只占 {media:.0%}（至少 {MIN_MEDIA:.0%}）。给 photo/number/grid/hero 配图，'
                     f'找不到图见 SKILL.md「找不到图怎么办」', waive)
    if text > MAX_TEXT:
        err('text', f'纯文字镜头占 {text:.0%}（最多 {MAX_TEXT:.0%}）。给它们加 blur 模糊实拍底，或换成有图的场景', waive)
    if titles > MAX_TITLE:
        err('title', f'章节卡占 {titles:.0%}（最多 {MAX_TITLE:.0%}）。章节卡只用于提问和转折，别拿它讲内容', waive)
    for k in range(1, n):
        if kinds[k] == 'text' and kinds[k - 1] == 'text':
            err('text', f'第 {shots[k - 1][0] + 1}–{shots[k][0] + 1} 拍连着两个纯文字镜头', waive)
    for k in range(2, n):
        t = [shots[j][1].get('type') for j in (k - 2, k - 1, k)]
        if len(set(t)) == 1:
            err('repeat', f'第 {shots[k - 2][0] + 1}–{shots[k][0] + 1} 拍连着三个 {t[0]}', waive)

    # 2b. 素材多样性：同一张图当主画面反复出现，观众会觉得"一直是这几张"
    main = [(i, s.get('img') or s.get('video')) for i, s, _ in shots
            if s.get('type') not in ('end', 'grid', 'hero') and (s.get('img') or s.get('video'))]
    cnt = {}
    for i, k in main:
        cnt.setdefault(k, []).append(i + 1)
    for k, where in cnt.items():
        if len(where) > MAX_REUSE:
            err('reuse', f'素材 {k} 在第 {where} 拍当主画面用了 {len(where)} 次（最多 {MAX_REUSE} 次）。'
                         f'换别的图。别把同一张图改个 key 再用；确实要前后呼应，写 waive.reuse 说明理由', waive)
    if main and len(cnt) < MIN_DISTINCT * len(main):
        err('reuse', f'有图的镜头 {len(main)} 个，只用了 {len(cnt)} 种不同的图（至少 {MIN_DISTINCT:.0%}）。'
                     f'画面会显得来回就这几张；补素材，凑不够就按 SKILL.md 向用户要', waive)
    for i, s, _ in shots:
        if s.get('type') == 'hero':
            wall = [x for x in (s.get('wall') or []) if isinstance(x, str)]
            if len(wall) >= 4 and len(set(wall)) < 4:
                err('hero', f'第 {i + 1} 拍 hero：wall 里只有 {len(set(wall))} 种不同的图（至少 4 种），重复的图会被看出来', waive)

    # 2c. 会动的真实画面：全是截图 / 照片时，镜头再多也像幻灯片
    est = sum(len(b.get('say', '')) for b in beats) / 4.5
    nvid = sum(1 for _, s, _ in shots if s.get('video'))
    need = 0 if est < 40 else 1 if est < 80 else 2
    if nvid < need:
        err('video', f'全片约 {est:.0f} 秒，只有 {nvid} 个视频镜头（至少 {need} 个）。用 clip 截 CC 授权视频、或向用户要官方演示视频'
                     f'（file 写法），写在 photo 的 video 字段。真找不到再写 waive.video 说明', waive)

    # 3. 每个场景的必填项（缺了画面会空）
    for i, s, _ in shots:
        t = s.get('type'); where = f'第 {i + 1} 拍 {t}'
        if t == 'hero' and len(s.get('wall', []) or []) < 4:
            err('hero', f'{where}：hero 的 wall 至少要 4 张图，不然开场是空的', waive)
        if t in ('photo', 'split') and not (s.get('img') or s.get('video')):
            errs.append(f'{where}：缺 img')
        if t == 'grid' and any(not it.get('img') for it in s.get('items', [])):
            errs.append(f'{where}：grid 的每一项都要有 img')
        if t == 'sheet' and len(s.get('rows', [])) < 3 and not s.get('total'):
            err('sparse', f'{where}：清单只有 {len(s.get("rows", []))} 行，太空。至少 3 行，或加 total 合计，或换场景', waive)
        if t not in ('title',) and scene_at_words(s) == 0:
            err('events', f'{where}：没有任何 at 关键词事件，画面会和口播脱节', waive)

    # 3b. 文字长度：超了会挤压换行、出框（按 1080p 版式估的，中文 1 个字 = 1，英文数字 ≈ 0.55）
    def width(t):
        t = re.sub(r'[{}]', '', str(t))
        return sum(0.55 if ord(c) < 128 else 1 for c in t)
    def lim(where, label, text, mx):
        for line in str(text).split('\n'):
            if width(line) > mx:
                err('length', f'{where}：{label}「{line}」太长（约 {width(line):.0f} 字宽，最多 {mx}），会挤压换行或出框。拆短或换场景', waive)
    for i, s, _ in shots:
        t = s.get('type'); where = f'第 {i + 1} 拍 {t}'
        if t == 'title' and s.get('title'):
            lim(where, '标题', s['title'], round(1650 / s.get('size', 170)))
        if t == 'hero' and s.get('title'):
            lim(where, '标题', s['title'], round(1500 / s.get('size', 230)))
        for r in s.get('rows', []) or []:
            lim(where, '清单项', r.get('k', ''), 7); lim(where, '清单值', r.get('v', ''), 7)
        if s.get('total'):
            lim(where, '合计', s['total'].get('v', ''), 6)
        for it in s.get('items', []) or []:
            if isinstance(it, dict):
                lim(where, '条目', it.get('text') or it.get('label') or '', 16 if t == 'end' else 8)
        for m in s.get('marks', []) or []:
            if m.get('text'):  # 印章 / 红叉是大字，标签胶囊可以长一点
                lim(where, '标注', m['text'], 13 if m.get('type') == 'label' else 8)
        for k, mx in (('caption', 22), ('kicker', 26), ('note', 22), ('sub', 26)):
            if isinstance(s.get(k), str):
                lim(where, k, s[k], mx)
        if t in ('photo', 'compare', 'grid', 'split', 'days') and isinstance(s.get('title'), str):
            lim(where, '标题', s['title'], 15)

    # 4. 口播里的中文数字
    for i, b in enumerate(beats):
        bad = []
        for m in CN_NUM.finditer(b['say']):
            w = m.group(0)
            ctx = b['say'][max(0, m.start() - 1):m.end() + 2]
            if len(w) < 2 and '月' not in w or any(ok in ctx for ok in CN_OK):
                continue
            bad.append(w)
        if bad:
            err('digits', f'第 {i + 1} 拍「{"、".join(bad)}」：数字请写阿拉伯数字（如 11月18日、24帧、720P），画面和对时都靠它', waive)

    # 4b. 还是示例内容（从 new.py 拷来没改完）
    ex = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'examples', 'gpu-ai-studio', 'storyboard.json')
    if os.path.exists(ex) and os.path.abspath(ex) != os.path.abspath(os.path.join(P, 'storyboard.json')):
        exd = json.load(open(ex, encoding='utf8'))
        ex_say = {b['say'] for b in exd['beats']}
        same = 0 if sb.get('title') == exd.get('title') else sum(1 for b in beats if b['say'] in ex_say)  # 同一选题的其他风格版本不算
        if same:
            errs.append(f'有 {same} 拍口播和示例《游戏显卡为什么能跑 AI》一模一样——new.py 拷来的示例内容要全部换成你的选题')

    # 5. 配乐
    if not sb.get('bgm'):
        err('bgm', '没配 BGM。写 "bgm": {"lib": "auto"} 用仓库自带曲库（见 library/music/README.md）', waive)

    # 6. 研究
    if not os.path.exists(os.path.join(P, 'research.md')):
        err('research', '没有 research.md（事实来源）', waive)


def check_timeline(P, sb):
    waive = sb.get('waive', {})
    tl = json.load(open(os.path.join(P, 'build', 'public', 'timeline.json'), encoding='utf8'))
    fps = tl['fps']; total = tl['durationInFrames'] / fps
    changes = set()
    for k, s in enumerate(tl['shots']):
        changes.add(s['from'])
        ev = scene_events(s['scene'])
        for f, _ in ev:
            if 0 <= f < s['dur']:
                changes.add(s['from'] + int(f))
        sc = s['scene']
        if sc.get('video') or sc.get('type') in ('days', 'twin'):  # 视频片段、进度条、滚动的数字矩阵本身一直在动
            changes.update(range(s['from'], s['from'] + s['dur'], fps))
        d = s['dur'] / fps
        if d > 3.5 and not ev and not sc.get('video'):
            err('events', f"镜头 #{k + 1}（{s['scene'].get('type')}）{d:.1f}s 没有任何事件", waive)
    ch = sorted(changes)
    # 合并 6 帧以内的连续事件（算同一次变化）
    merged = [ch[0]]
    for f in ch[1:]:
        if f - merged[-1] > 6:
            merged.append(f)
    per = total / len(merged)
    gaps = [(b - a) / fps for a, b in zip(merged, merged[1:] + [tl['durationInFrames']])]
    worst = max(gaps); wi = gaps.index(worst)
    print(f'节奏：{len(tl["shots"])} 个镜头，{len(merged)} 次画面变化，平均 {per:.1f}s 一次，'
          f'最长静止 {worst:.1f}s（{merged[wi] / fps:.1f}s 起）')
    if per > MAX_SEC_PER_CHANGE:
        err('pace', f'平均 {per:.1f}s 才有一次画面变化（要 ≤ {MAX_SEC_PER_CHANGE}s）。多写 at 事件，长句用 cuts 切镜头', waive)
    if worst > MAX_STILL:
        err('pace', f'{merged[wi] / fps:.1f}s 起连续 {worst:.1f}s 没有画面变化（要 ≤ {MAX_STILL}s）', waive)


def main():
    P = sys.argv[1]
    sb = json.load(open(os.path.join(P, 'storyboard.json'), encoding='utf8'))
    if '--timeline' in sys.argv:
        check_timeline(P, sb)
    else:
        check_storyboard(P, sb)
    for w in warns:
        print('  ! ' + w)
    if sb.get('waive'):
        print('  本片破例（交付时要告诉用户）：' + '；'.join(f'{k}={v}' for k, v in sb['waive'].items()))
    if errs:
        print(f'\n✗ 没过出片门槛（{len(errs)} 项）：')
        for e in errs:
            print('  ✗ ' + e)
        doc = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'pipeline', '审美框架.md')
        print(f'\n修好 storyboard.json 再跑。门槛说明见 {doc} 第 12 节，找图办法见 SKILL.md「找不到图怎么办」。')
        sys.exit(1)
    print('✓ 门槛通过')


if __name__ == '__main__':
    main()
