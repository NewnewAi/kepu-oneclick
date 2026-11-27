#!/usr/bin/env python3
"""素材：真实图库检索/下载（带授权信息）+ 可插拔 AI 生图。

  search  <关键词> [--src commons|openverse] [-n 8] [--sheet out.jpg]
          列候选（标题/尺寸/授权/作者），--sheet 拼一张缩略图联系表，给 AI 或人挑图
  fetch   <项目目录>
          读 storyboard.json 的 assets，下载/生成到 <项目>/build/public/assets/，写 credits.json

assets 写法（storyboard.json）：
  "gtx580": {"commons": "File:xxx.jpg"}             指定 Commons 文件
  "cpu":    {"search": "Intel Core i7 die", "src": "commons"}   自动取第一张可用图
  "lab":    {"gen": "英文提示词", "w": 1920, "h": 1080}        AI 生图（见 gen_image.py）
  "game":   {"clip": "视频 URL 或本地文件", "ss": 14, "t": 7, "credit": {"author": "…", "license": "CC BY 3.0"}}
                                                     视频片段：截 ss 秒起 t 秒，拷贝视频流不重编码（ffmpeg 要支持 https）
  "logo":   {"file": "my/logo.png"}                  本地文件
只收 CC0 / 公有领域 / CC BY / CC BY-SA；NC、ND 一律排除。署名自动进片尾与画面角标。
"""
import json, os, re, sys, subprocess, urllib.error, urllib.parse, urllib.request, html

UA = {'User-Agent': 'kepu-oneclick/0.1 (open-source explainer pipeline)'}
OK_LIC = re.compile(r'^(cc0|pd|public domain|cc[- ]by(-sa)?( \d\.\d)?|cc by(-sa)? \d\.\d)', re.I)
BAD_LIC = re.compile(r'nc|nd|fair use|copyrighted', re.I)
FF = os.environ.get('FFMPEG', 'ffmpeg')


def get_json(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return json.load(r)
        except urllib.error.URLError:
            if attempt == 2: raise
            __import__('time').sleep(2 * (attempt + 1))


def strip(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s or '')).strip()


def lic_ok(name):
    return bool(name) and OK_LIC.search(name.strip()) and not BAD_LIC.search(name)


def commons_info(titles=None, search=None, n=8):
    q = {'action': 'query', 'format': 'json', 'prop': 'imageinfo',
         'iiprop': 'url|size|extmetadata|mime', 'iiurlwidth': 1920}
    if titles:
        q['titles'] = titles
    else:
        q.update({'generator': 'search', 'gsrnamespace': 6, 'gsrsearch': search, 'gsrlimit': n})
    d = get_json('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(q))
    pages = sorted((d.get('query') or {}).get('pages', {}).values(), key=lambda p: p.get('index', 0))
    out = []
    for p in pages:
        if 'imageinfo' not in p:
            continue
        ii = p['imageinfo'][0]; m = ii.get('extmetadata', {})
        g = lambda k: strip((m.get(k) or {}).get('value'))
        out.append({'title': p['title'], 'url': ii.get('thumburl') or ii['url'], 'w': ii['width'], 'h': ii['height'],
                    'mime': ii.get('mime'), 'license': g('LicenseShortName'), 'author': g('Artist')[:80],
                    'page': ii.get('descriptionurl'), 'src': 'Wikimedia Commons'})
    return out


def openverse_info(search, n=8):
    d = get_json('https://api.openverse.org/v1/images/?' + urllib.parse.urlencode(
        {'q': search, 'page_size': n, 'license_type': 'commercial,modification'}))
    out = []
    for r in d.get('results', []):
        lic = ('CC0' if r['license'] == 'cc0' else 'Public domain' if r['license'] == 'pdm'
               else f"CC {r['license'].upper()} {r.get('license_version') or ''}".strip())
        out.append({'title': r.get('title') or r['id'], 'url': r['url'], 'thumb': r.get('thumbnail'), 'w': r.get('width') or 0, 'h': r.get('height') or 0,
                    'mime': 'image/' + (r.get('filetype') or 'jpeg'), 'license': lic,
                    'author': (r.get('creator') or '')[:80], 'page': r.get('foreign_landing_url'),
                    'src': r.get('source') or 'Openverse'})
    return out


def search(q, src='commons', n=8):
    res = commons_info(search=q, n=n) if src == 'commons' else openverse_info(q, n)
    return [r for r in res if lic_ok(r['license']) and (r['mime'] or '').startswith('image/')]


def download(url, path, tries=5):
    """Wikimedia 对频繁请求会回 429：退避重试，并且每次下载之间歇一下。"""
    import time
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=90) as r, open(path, 'wb') as f:
                f.write(r.read())
            time.sleep(0.8); return
        except urllib.error.HTTPError as e:
            if e.code != 429 or k == tries - 1:
                raise
            time.sleep(4 * (k + 1))


def to_jpg(src, dst, maxw=2400):
    """统一转 jpg（SVG 缩略图是 png），限制宽度，Remotion 读起来快。"""
    # 透明底（SVG/PNG 图表）先垫白再转 jpg，否则透明处会变黑
    flt = (f"[0:v]scale='min({maxw},iw)':-2,format=rgba,split[a][b];[a]drawbox=c=white:t=fill[w];"
           f"[w][b]overlay=format=auto,format=yuvj444p[o]")
    subprocess.run([FF, '-v', 'error', '-y', '-i', src, '-filter_complex', flt, '-map', '[o]', '-q:v', '3', dst], check=True)


FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'engine', 'public', 'fonts', 'NotoSansSC-Bold.otf')


def sheet(cands, out, tmp):
    """候选图拼成联系表（编号=search 列表里的序号），给 AI/人挑图用。"""
    os.makedirs(tmp, exist_ok=True); ins = []
    for i, c in enumerate(cands):
        p = os.path.join(tmp, f'c{i}')
        u = re.sub(r'/(\d+)px-', '/500px-', c['url']) if 'wikimedia.org' in c['url'] and '/thumb/' in c['url'] else c.get('thumb') or c['url']
        try:
            download(u, p); ins.append((i, p))
        except Exception as e:
            print('  缩略图失败', i, e)
    if not ins:
        return
    args = [FF, '-v', 'error', '-y']
    for _, p in ins:
        args += ['-i', p]
    font = os.path.abspath(FONT).replace(':', '\\:')
    flt = ''.join(f"[{j}:v]scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2,setsar=1[v{j}];"
                  for j, (i, _) in enumerate(ins))
    n = len(ins); cols = min(4, n); rows = (n + cols - 1) // cols
    for j in range(n, cols * rows):
        flt += f"color=black:s=480x270:d=1[v{j}];"
    lay = '|'.join(f'{(j % cols) * 480}_{(j // cols) * 270}' for j in range(cols * rows))
    flt += ''.join(f'[v{j}]' for j in range(cols * rows)) + (f'xstack=inputs={cols * rows}:layout={lay}[o]' if cols * rows > 1 else 'null[o]')
    subprocess.run(args + ['-filter_complex', flt, '-map', '[o]', '-frames:v', '1', out], check=True)
    print('联系表 →', out, '（从左到右、从上到下依次是', [i for i, _ in ins], '）')


def clip(proj, key, a):
    """视频片段：{"clip": "本地文件或 URL", "ss": 起点秒, "t": 时长, "credit": {...}} → build/public/clips/key.webm + 封面/模糊底图。
    只拷贝视频流不重新编码（webm/VP9 Remotion 能直接播），起点会落在最近的关键帧上。"""
    cdir = os.path.join(proj, 'build', 'public', 'clips'); os.makedirs(cdir, exist_ok=True)
    out = os.path.join(cdir, key + '.webm')
    src = a['clip'] if a['clip'].startswith('http') else os.path.join(proj, a['clip'])
    if not os.path.exists(out):
        net = ['-user_agent', UA['User-Agent']] if src.startswith('http') else []  # Wikimedia 要求带 User-Agent
        for k in range(4):  # Wikimedia 限流时等一会儿再试
            r = subprocess.run([FF, '-v', 'error', '-y', *net, '-ss', str(a.get('ss', 0)), '-i', src, '-t', str(a.get('t', 6)), '-an', '-c:v', 'copy', out])
            if r.returncode == 0 and os.path.exists(out) and os.path.getsize(out) > 1000:
                break
            if os.path.exists(out): os.remove(out)
            if k == 3 or not src.startswith('http'):
                raise RuntimeError(f'视频片段截取失败：{src}')
            __import__('time').sleep(20 * (k + 1))
    poster = os.path.join(proj, 'build', 'public', 'assets', key + '.jpg')
    if not os.path.exists(poster):
        subprocess.run([FF, '-v', 'error', '-y', '-ss', '1', '-i', out, '-frames:v', '1', '-q:v', '3', poster], check=True)
    return {**a.get('credit', {}), 'title': a.get('title', key), 'src': a.get('credit', {}).get('src', 'Wikimedia Commons')}


def get_one(proj, key, a, dst):
    """按一种写法拿一个素材，成功返回署名信息，失败抛异常"""
    if 'clip' in a:
        return clip(proj, key, a)
    if 'file' in a:
        fp = os.path.join(proj, a['file'])
        if not os.path.exists(fp):
            raise FileNotFoundError(f'文件不存在：{fp}')
        to_jpg(fp, dst)
        return a.get('credit') or {'title': key, 'license': '自备素材', 'author': '', 'src': '自备'}
    if 'gen' in a:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from gen_image import generate
        raw = dst + '.png'
        if not os.path.exists(dst):
            generate(a['gen'], raw, a.get('w', 1920), a.get('h', 1080), a.get('seed', 7)); to_jpg(raw, dst); os.remove(raw)
        return {'title': key, 'license': 'AI 生成', 'author': os.environ.get('KEPU_IMG_PROVIDER', 'pollinations'), 'src': 'AI'}
    if 'commons' in a:
        c = commons_info(titles=a['commons'])
    elif 'search' in a:
        c = search(a['search'], a.get('src', 'commons'), 10)
        c = [x for x in c if x['w'] >= a.get('minw', 900)] or c
    else:
        raise ValueError(f'不认识的素材写法：{a}')
    if not c:
        raise RuntimeError('没找到可用图')
    meta = c[a.get('pick', 0)] if 'commons' not in a else c[0]
    if not lic_ok(meta['license']):
        raise RuntimeError(f"授权不允许：{meta['license']} {meta['page']}")
    if not os.path.exists(dst):
        raw = dst + '.src'; download(meta['url'], raw); to_jpg(raw, dst); os.remove(raw)
    return meta


def local_sheet(items, out):
    """已下载素材拼一张总览（按 key 顺序，从左到右、从上到下），出片前看一眼图对不对"""
    if not items:
        return
    args = [FF, '-v', 'error', '-y']
    for _, p in items:
        args += ['-i', p]
    n = len(items); cols = min(5, n); rows = (n + cols - 1) // cols
    flt = ''.join(f"[{j}:v]scale=384:216:force_original_aspect_ratio=decrease,pad=384:216:(ow-iw)/2:(oh-ih)/2,setsar=1[v{j}];" for j in range(n))
    for j in range(n, cols * rows):
        flt += f"color=black:s=384x216:d=1[v{j}];"
    lay = '|'.join(f'{(j % cols) * 384}_{(j // cols) * 216}' for j in range(cols * rows))
    flt += ''.join(f'[v{j}]' for j in range(cols * rows)) + (f'xstack=inputs={cols * rows}:layout={lay}[o]' if cols * rows > 1 else 'null[o]')
    subprocess.run(args + ['-filter_complex', flt, '-map', '[o]', '-frames:v', '1', out], check=True)
    print(f'\n素材总览 → {out}')
    print('  顺序（从左到右、从上到下）：' + '、'.join(k for k, _ in items))
    print('  出片前用眼睛核对：图和口播说的是同一个东西吗？主体清楚吗？有没有水印、黑白、错型号？')


def fetch(proj):
    sb = json.load(open(os.path.join(proj, 'storyboard.json'), encoding='utf8'))
    adir = os.path.join(proj, 'build', 'public', 'assets'); os.makedirs(adir, exist_ok=True)
    credits = []
    cp = os.path.join(proj, 'build', 'credits.json')
    cached = {c['key']: c for c in json.load(open(cp, encoding='utf8'))} if os.path.exists(cp) else {}
    failed = []
    for key, a0 in sb.get('assets', {}).items():
        dst = os.path.join(adir, key + '.jpg')
        meta = None
        if key in cached and os.path.exists(dst):
            # 已经下过、署名也记过：直接复用，不再联网（云机常常连不上 Wikimedia）
            meta = cached[key]
        else:
            # 依次尝试：主写法 → alt 里的备选（比如 commons 失败就搜 openverse，再不行 AI 生图）
            tries = [a0] + list(a0.get('alt', []))
            errs = []
            for a in tries:
                try:
                    meta = get_one(proj, key, a, dst)
                    break
                except Exception as e:
                    errs.append(f"{list(k for k in a if k in ('commons', 'search', 'gen', 'file', 'clip'))}: {e}")
                    for f in (dst, os.path.join(proj, 'build', 'public', 'clips', key + '.webm')):
                        if os.path.exists(f) and os.path.getsize(f) == 0: os.remove(f)
            if meta is None:
                failed.append((key, errs)); print(f'  ✗ {key}  ' + ' | '.join(errs)); continue
        blur = os.path.join(adir, key + '_blur.jpg')
        if not os.path.exists(blur):  # 预先算好的模糊底图（深色场景垫底用），渲染时不用 CSS 模糊，省算力也不糊前景
            subprocess.run([FF, '-v', 'error', '-y', '-i', dst, '-vf', 'scale=640:-2,gblur=sigma=18,scale=1920:-2', '-q:v', '4', blur], check=True)
        meta = {**meta, 'key': key}; credits.append(meta)
        json.dump(credits, open(cp, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(f"  {key:<12} {meta.get('license', ''):<16} {meta.get('title', '')[:60]}")
    keys = [c['key'] for c in credits]
    local_sheet([(k, os.path.join(adir, k + '.jpg')) for k in keys if os.path.exists(os.path.join(adir, k + '.jpg'))],
                os.path.join(proj, 'build', '素材总览.jpg'))
    if failed:
        json.dump(credits, open(cp, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(f'\n✗ {len(failed)} 个素材没拿到：{[k for k, _ in failed]}')
        print('  常见原因：网络连不上 Wikimedia / 被限流（429，等几分钟重跑，已下好的不会重下）。')
        print('  办法：给这个素材加备选 "alt": [{"search": "…", "src": "openverse"}, {"gen": "英文提示词"}]，')
        print('        或自己提供文件 {"file": "my/xxx.jpg", "credit": {"author": "…", "license": "…"}}。')
        sys.exit(1)
    json.dump(credits, open(os.path.join(proj, 'build', 'credits.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    opt = lambda f, d: sys.argv[sys.argv.index(f) + 1] if f in sys.argv else d
    if cmd == 'search':
        cs = search(sys.argv[2], opt('--src', 'commons'), int(opt('-n', 8)))
        for i, c in enumerate(cs):
            print(f"[{i}] {c['w']}x{c['h']} {c['license']:<14} {c['title'][:70]}  — {c['author'][:30]}")
        if '--sheet' in sys.argv:
            sheet(cs, opt('--sheet', 'sheet.jpg'), opt('--sheet', 'sheet.jpg') + '.tmp')
    elif cmd == 'fetch':
        fetch(sys.argv[2])
    else:
        print(__doc__)
