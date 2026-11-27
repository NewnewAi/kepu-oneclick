"""从镜头（scene）里找出所有"事件"——说到某个关键词那一刻画面要发生的事。
lint.py 用它算节奏，timeline.py 用它自动配音效。

一个事件 = (相对镜头开头的帧, 种类)。种类决定配什么音效：
  impact  章节卡 / 开场大字砸出      count  数字开始滚动（落定时另有 hit）
  hit     结论落定（合计、数字停住）  pop    卡片 / 胶囊 / 标签弹出
  stamp   印章                       cross  红叉否定
  check   清单打勾                   tick   清单逐行 / 进度推进
  click   光标点击运行               slice  一张图劈开
"""

# 场景里哪些类型算"真实画面"（照片 / 视频）、哪些算"纯文字"
MEDIA_KEYS = ('img', 'video', 'wall')


def has_media(s):
    if any(s.get(k) for k in MEDIA_KEYS):
        return True
    return any(isinstance(it, dict) and it.get('img') for it in s.get('items', []) or [])


def kind_of_shot(s):
    """media = 有真实照片/视频；graphic = 图表/示意（柱子、核心、窗口、进度条）；
    backdrop = 纯文字但垫了模糊实拍；text = 纯文字卡（最容易显得空、像 PPT）"""
    if has_media(s):
        return 'media'
    if s.get('type') in ('compare', 'cores', 'twin', 'days', 'split'):
        return 'graphic'
    if s.get('blur'):
        return 'backdrop'
    return 'text'


def _at(o):
    return o.get('atF') if isinstance(o, dict) and isinstance(o.get('atF'), (int, float)) else None


def scene_events(s):
    """返回 [(帧, 种类)]，只收写了 at 关键词（已解析成 atF）的事件"""
    ev = []
    t = s.get('type')
    a = _at(s)
    if a is not None:
        ev.append((a, {'title': 'impact', 'hero': 'impact', 'number': 'count', 'split': 'slice',
                       'days': 'tick', 'grid': 'pop'}.get(t, 'pop')))
        if t == 'number' and 'value' in s:
            ev.append((a + 24, 'hit'))  # countUp 24 帧后落定
    for m in s.get('marks', []) or []:
        if _at(m) is not None:
            ev.append((_at(m), {'stamp': 'stamp', 'cross': 'cross', 'circle': 'pop', 'label': 'pop'}.get(m.get('type'), 'pop')))
    for it in s.get('items', []) or []:
        if _at(it) is not None:
            ev.append((_at(it), 'check' if t == 'end' else 'pop'))
    for r in s.get('rows', []) or []:
        if _at(r) is not None:
            ev.append((_at(r), 'tick'))
    for k, kind in (('total', 'hit'), ('delta', 'pop'), ('badge', 'pop'), ('stamp', 'stamp'), ('line', 'hit'),
                    ('done', 'hit'), ('subAt', 'pop'), ('guessAt', 'pop')):
        if _at(s.get(k)) is not None:
            ev.append((_at(s[k]), kind))
    for side in ('left', 'right'):
        o = s.get(side)
        if isinstance(o, dict):
            if _at(o) is not None:
                ev.append((_at(o), 'click' if (t == 'twin' and side == 'right' and o.get('run') is not False) else 'pop'))
            if _at(o.get('hint')) is not None:
                ev.append((_at(o['hint']), 'pop'))
    return sorted(ev)


def scene_at_words(s):
    """storyboard 里（还没对时）这个镜头写了多少个 at 关键词"""
    n = 0
    def walk(o):
        nonlocal n
        if isinstance(o, dict):
            if isinstance(o.get('at'), str):
                n += 1
            for k, v in o.items():
                if k != 'camera':
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(s)
    return n
