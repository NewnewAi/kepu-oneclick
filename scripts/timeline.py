#!/usr/bin/env python3
"""storyboard.json + voice.json + credits.json → build/public/timeline.json（引擎唯一的输入）。

  timeline.py <项目目录> [--style archive|theater]   （--style 覆盖 storyboard 里的风格，同一份分镜出不同版本）

做三件事：
1. 排时间：每拍语音首尾相接，拍间留 gap（默认 0.22s，可在 beat 里写 "gap"），句号/换镜多留一点呼吸。
2. 分镜：写了 "scene" 的拍开新镜头，没写的拍沿用上一个镜头（一个画面讲两三句很正常）。
   镜头比它的第一句话早 0.25s 进场，画面先到、声音后到，观众不会觉得字追着画跑。
3. 对时：scene 里任何 "at": "关键词" 都会换算成该镜头内的帧号 atF —— 说到这个词的那一刻，事件发生。
   找不到关键词会直接报错，免得动效和口播对不上还看不出来。
"""
import json, os, re, sys

LEAD = 0.25          # 画面比声音早到
# 音效：事件种类 → (文件, 音量)。文件在 library/sfx/，Kenney CC0 + 本仓库合成（见 library/sfx/README.md）
SFX = {'whoosh': ('whoosh.wav', 0.26), 'impact': ('impact.wav', 0.32), 'stamp': ('thud.wav', 0.38),
       'cross': ('cross.ogg', 0.20), 'hit': ('hit.ogg', 0.22), 'check': ('check.ogg', 0.24), 'click': ('click.ogg', 0.30),
       'pop': ('pop.ogg', 0.17), 'tick': ('tick.ogg', 0.15), 'count': ('count.ogg', 0.12), 'slice': ('whoosh.wav', 0.32)}
# 音量按实测定：人声响的部分约 -19dB（50ms RMS），音效比它低 4–8dB；低频的 impact/thud 听感偏小，可以略高
# 同一时刻只留优先级最高的一个，避免叮叮当当
PRIO = ['impact', 'stamp', 'cross', 'hit', 'slice', 'whoosh', 'check', 'click', 'pop', 'tick', 'count']
SFX_GAP = 5          # 两个音效至少隔 5 帧
HEAD = 0.35          # 片头静默
CUT = re.compile(r'[，。！？；：,!?;:]')


def place_sfx(shots, fps, conf):
    """按镜头切换和关键词事件自动配音效 → [{src, from, vol}]"""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from events import scene_events
    if conf is False:
        return []
    master = (conf or {}).get('volume', 1.0) if isinstance(conf, dict) else 1.0
    ev = []
    for k, s in enumerate(shots):
        if k:
            ev.append((s['from'] - 7, 'whoosh'))  # 嗖声的峰值落在切换点上
        for f, kind in scene_events(s['scene']):
            if 0 <= f < s['dur']:
                ev.append((s['from'] + int(f), kind))
                if kind == 'count':  # 数字滚动：几下渐弱的计数声
                    ev += [(s['from'] + int(f) + 4 * j, 'count') for j in range(1, 5)]
    out = []
    for f, kind in sorted(ev, key=lambda e: (e[0], PRIO.index(e[1]))):
        if out and f - out[-1]['from'] < SFX_GAP and kind != 'count':
            if PRIO.index(kind) < PRIO.index(out[-1]['kind']):
                out[-1] = {'from': f, 'kind': kind}
            continue
        out.append({'from': max(0, f), 'kind': kind})
    return [{'src': 'sfx/' + SFX[e['kind']][0], 'from': e['from'], 'kind': e['kind'],
             'vol': round(SFX[e['kind']][1] * master, 3)} for e in out]


def fail(msg):
    sys.exit('✗ ' + msg)


def main():
    proj = sys.argv[1]; b_ = os.path.join(proj, 'build')
    sb = json.load(open(os.path.join(proj, 'storyboard.json'), encoding='utf8'))
    voice = json.load(open(os.path.join(b_, 'voice.json'), encoding='utf8'))
    credits = json.load(open(os.path.join(b_, 'credits.json'), encoding='utf8')) if os.path.exists(os.path.join(b_, 'credits.json')) else []
    fps = sb.get('fps', 30); W, H = sb.get('size', [1920, 1080])

    # 1) 排时间
    t = HEAD; beats = []
    for i, b in enumerate(sb['beats']):
        v = voice.get(f'b{i + 1:02d}') or fail(f'第 {i + 1} 拍没有配音，先跑 voice.py')
        if v['text'] != b['say']:
            fail(f'第 {i + 1} 拍文本改过了，重跑 voice.py')
        if i:
            gap = b.get('gap', 0.22 + (0.18 if 'scene' in b else 0) + (0.12 if sb['beats'][i - 1]['say'][-1] in '。！？' else 0))
            t += gap
        beats.append({'i': i, 'start': t, 'dur': v['dur'], 'text': b['say'], 'words': v['words'], 'b': b})
        t += v['dur']
    end = t + sb.get('tail', 2.0)
    F = lambda s: int(round(s * fps))

    # 2) 分镜：写了 scene 的拍从这一拍开新镜头；拍里的 cuts 在说到某个关键词时再切一个新镜头（一句话里切镜头）
    def kw_in_beat(bt, kw):
        ci = bt['text'].find(kw)
        if ci < 0:
            return None
        prev = [w for w in bt['words'] if w[3] <= ci]
        return bt['start'] + (prev[-1][0] if prev else 0)

    starts = []  # (时间, 场景, 拍号, cut 序号)
    for bt in beats:
        b = bt['b']
        if 'scene' in b or not starts:
            starts.append((0 if not starts else max(0, bt['start'] - LEAD), b.get('scene', {'type': 'title', 'title': ''}), bt['i'], None, b.get('cam')))
        for j, c in enumerate(b.get('cuts', [])):
            tk = kw_in_beat(bt, c['at'])
            if tk is None:
                fail(f"第 {bt['i'] + 1} 拍的 cuts[{j}]：口播里找不到关键词「{c['at']}」")
            starts.append((max(0, tk - 0.12), c['scene'], bt['i'], j, c.get('cam')))
    starts.sort(key=lambda x: x[0])
    shots = []
    for k, (t0, scene, bi, cj, cam) in enumerate(starts):
        t1 = starts[k + 1][0] if k + 1 < len(starts) else end
        if t1 - t0 < 0.4:
            fail(f"第 {bi + 1} 拍附近两个镜头间隔只有 {t1 - t0:.2f}s，太碎了")
        bs = [bt for bt in beats if bt['start'] < t1 and bt['start'] + bt['dur'] > t0]
        shots.append({'scene': json.loads(json.dumps(scene)), 'cam': cam, 'beats': bs or [beats[bi]], 't0': t0, 't1': t1, 'bi': bi, 'cut': cj})

    # 3) 关键词对时
    def kw_time(s, kw, path):
        for bt in s['beats']:
            ci = bt['text'].find(kw)
            if ci < 0:
                continue
            for off, d, w, pos in bt['words']:
                if pos <= ci < pos + max(1, len(w)):
                    return bt['start'] + off
            prev = [w for w in bt['words'] if w[3] <= ci]
            return bt['start'] + (prev[-1][0] if prev else 0)
        fail(f"镜头 {path}：口播里找不到关键词「{kw}」——at 必须是这个镜头台词里的原文")

    def walk(o, s, path):
        if isinstance(o, dict):
            if isinstance(o.get('at'), str):
                o['atF'] = F(kw_time(s, o['at'], path) - s['t0'])
            for k, v in o.items():
                walk(v, s, path)
        elif isinstance(o, list):
            for v in o:
                walk(v, s, path)

    out_shots = []
    for k, s in enumerate(shots):
        walk(s['scene'], s, f"#{k + 1}({s['scene'].get('type')})")
        out_shots.append({'from': F(s['t0']), 'dur': F(s['t1']) - F(s['t0']), 'scene': s['scene'], 'cam': s['cam'],
                          'talk': [max(0, F(bt['start'] - s['t0'])) for bt in s['beats']], 'beat': s['bi'], 'cut': s['cut'],
                          'text': ''.join(bt['text'] for bt in s['beats'])})

    # 字幕：按标点切成短句，一屏一句，去掉句末标点
    caps = []
    for bt in beats:
        hl = bt['b'].get('hl', [])
        parts = []; cur = ''; start_ci = 0
        for ci, ch in enumerate(bt['text']):
            if CUT.match(ch):
                if cur.strip():
                    parts.append((start_ci, cur.strip()))
                cur = ''; start_ci = ci + 1
            else:
                cur += ch
        if cur.strip():
            parts.append((start_ci, cur.strip()))

        def t_at(ci):
            best = None
            for off, d, w, pos in bt['words']:
                if pos <= ci:
                    best = off
                else:
                    break
            return bt['start'] + (best or 0)
        for j, (ci, txt) in enumerate(parts):
            a = t_at(ci); z = t_at(parts[j + 1][0]) if j + 1 < len(parts) else bt['start'] + bt['dur']
            caps.append({'from': F(a), 'to': F(z) + 2, 'text': txt, 'hl': [h for h in hl if h in txt]})

    style = sys.argv[sys.argv.index('--style') + 1] if '--style' in sys.argv else sb.get('style', 'archive')
    tl = {'fps': fps, 'width': W, 'height': H, 'durationInFrames': F(end), 'style': style,
          'title': sb.get('title', ''), 'shots': out_shots, 'captions': caps,
          'voice': [{'src': f'voice/b{bt["i"] + 1:02d}.mp3', 'from': F(bt['start']), 'dur': F(bt['dur'])} for bt in beats],
          'bgm': sb.get('bgm') and {'src': 'bgm.mp3', 'volume': sb['bgm'].get('volume', 0.14),
                                    'duck': sb['bgm'].get('duck', 0.45)},
          'credits': [{'key': c['key'], 'text': f"{c.get('author') or '佚名'} · {c.get('license')} · {c.get('src')}"}
                      for c in credits],
          'sources': sb.get('sources', []), 'tabs': sb.get('tabs'), 'brand': sb.get('brand')}
    # 自动垫底：纯文字镜头（没图、没视频、没写 blur）垫上最近一张真实图片的模糊版，避免"白板 PPT"
    if style == 'studio' and sb.get('autoBlur', True) and sb.get('assets'):
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from events import kind_of_shot
        keys = list(sb['assets'])
        def media_key(sc):
            for k in ('video', 'img'):
                if isinstance(sc.get(k), str): return sc[k]
            if sc.get('wall'): return sc['wall'][0]
            for it in sc.get('items', []) or []:
                if isinstance(it, dict) and it.get('img'): return it['img']
        last = None
        for s_ in out_shots:
            sc = s_['scene']
            mk = media_key(sc)
            if mk: last = mk
            if kind_of_shot(sc) == 'text' and sc.get('type') in ('title', 'number', 'hero', 'twin'):  # 浅色场景（sheet/end）按对标保持干净白底
                sc['blur'] = last or keys[0]
    tl['sfx'] = place_sfx(out_shots, fps, sb.get('sfx', True))
    if tl['sfx']:  # 音效文件随仓库分发，拷进 build/public/sfx
        import shutil
        lib = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'library', 'sfx')
        dst = os.path.join(b_, 'public', 'sfx'); os.makedirs(dst, exist_ok=True)
        for fn in set(x['src'][4:] for x in tl['sfx']):
            shutil.copy(os.path.join(lib, fn), os.path.join(dst, fn))
    json.dump(tl, open(os.path.join(b_, 'public', 'timeline.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(f'时间轴：{len(out_shots)} 个镜头 / {len(caps)} 条字幕 / {len(tl["sfx"])} 个音效 / 总长 {end:.1f}s')
    for k, s in enumerate(out_shots):
        print(f"  #{k + 1:<2} {s['from'] / fps:6.2f}s  {s['dur'] / fps:5.2f}s  {s['scene'].get('type'):<8} "
              f"{shots[k]['beats'][0]['text'][:24]}")


if __name__ == '__main__':
    main()
