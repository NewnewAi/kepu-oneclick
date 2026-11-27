#!/usr/bin/env python3
"""安装时下载不随仓库分发的东西（Windows / macOS / Linux 通用，可重复运行，已下好的跳过）：
  python scripts/setup_assets.py            字体 + 配乐曲库
  python scripts/setup_assets.py fonts      只下字体
  python scripts/setup_assets.py music      只下配乐曲库

字体（engine/public/fonts/）：思源黑体/宋体、JetBrains Mono、得意黑（OFL）；庞门正道标题体、站酷高端黑（免费商用，
  后者横向压窄成 KNum.ttf 只给数字用）。后两款授权不确定能否再分发，所以仓库不带、现下。
配乐（library/music/）：曲目清单在 library/music/tracks.json，全部 CC0 / CC BY，来自 Wikimedia Commons。
  下载失败（比如国内网络连不上 Wikimedia）不影响别的，分镜里改用 "bgm": {"file": "你自己的曲子.mp3"} 即可。
"""
import io, json, os, re, struct, sys, tarfile, time, urllib.request

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(R, 'engine', 'public', 'fonts')
MUSIC = os.path.join(R, 'library', 'music')
NPM = 'https://registry.npmmirror.com'
NOTO = 'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main'
UA = {'User-Agent': 'kepu-oneclick/0.2 (open-source explainer pipeline; setup)'}


def get(url, tries=5, timeout=600):
    """整文件下载，失败退避重试（Wikimedia 限流会回 429，要等一会儿）"""
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except Exception as e:
            wait = 20 * (k + 1) if '429' in str(e) else 3 * (k + 1)
            print(f'    重试 {k + 1}/{tries}（{e}），{wait}s 后', flush=True)
            time.sleep(wait)
    raise RuntimeError(f'下载失败：{url}')


def font_ok(path):
    """字体表目录里记录的长度必须都在文件里（半截文件 Chrome 会报 network error，画面全空）"""
    try:
        b = open(path, 'rb').read(); n = struct.unpack('>H', b[4:6])[0]
        need = max(o + l for _, _, o, l in (struct.unpack('>4sIII', b[12 + 16 * i:28 + 16 * i]) for i in range(n)))
        return need <= len(b)
    except Exception:
        return False


def npm_tar(pkg):
    meta = json.loads(get(f'{NPM}/{pkg}'))
    url = meta['versions'][meta['dist-tags']['latest']]['dist']['tarball']
    return tarfile.open(fileobj=io.BytesIO(get(url)), mode='r:gz')


def members(tf, pattern):
    return [m for m in tf.getmembers() if re.search(pattern, m.name)]


def fonts():
    os.makedirs(FONTS, exist_ok=True)
    os.chdir(FONTS)
    for f in ['Sans/SubsetOTF/SC/NotoSansSC-Regular.otf', 'Sans/SubsetOTF/SC/NotoSansSC-Medium.otf', 'Sans/SubsetOTF/SC/NotoSansSC-Bold.otf',
              'Serif/SubsetOTF/SC/NotoSerifSC-Bold.otf', 'Serif/SubsetOTF/SC/NotoSerifSC-Black.otf']:
        n = f.split('/')[-1]
        if os.path.exists(n) and font_ok(n):
            print('  ✓', n); continue
        for _ in range(3):
            open(n, 'wb').write(get(f'{NOTO}/{f}', timeout=3600))
            if font_ok(n):
                break
        print('  ✓' if font_ok(n) else '  ✗ 不完整', n)

    if not os.path.exists('PangMenZhengDao.ttf'):
        tf = npm_tar('@fontpkg/pang-men-zheng-dao-biao-ti-ti-mian-fei-ban')
        open('PangMenZhengDao.ttf', 'wb').write(tf.extractfile(members(tf, r'\.ttf$')[0]).read())
    print('  ✓ PangMenZhengDao.ttf')

    if not os.path.exists(os.path.join('smiley', 'ranges.json')):
        tf = npm_tar('@chinese-fonts/dyh')
        os.makedirs('smiley', exist_ok=True)
        for m in members(tf, r'dist/SmileySans-Oblique/[^/]+\.woff2$'):
            open(os.path.join('smiley', m.name.split('/')[-1]), 'wb').write(tf.extractfile(m).read())
        css = tf.extractfile(members(tf, r'dist/SmileySans-Oblique/result\.css$')[0]).read().decode('utf8')
        out = []
        for blk in re.findall(r'@font-face\s*{([^}]*)}', css):
            src = re.search(r'url\(["\']?\.?/?([^"\')]+\.woff2)', blk); ur = re.search(r'unicode-range:([^;}]+)', blk)
            if src and ur:
                out.append([src.group(1).split('/')[-1], ur.group(1).strip()])
        json.dump(out, open(os.path.join('smiley', 'ranges.json'), 'w', encoding='utf8'))
    print('  ✓ 得意黑 smiley/')

    need = [f'JetBrainsMono-{w}.woff2' for w in (400, 500, 700)]
    if not all(os.path.exists(n) for n in need):
        tf = npm_tar('@fontsource/jetbrains-mono')
        for w in (400, 500, 700):
            m = members(tf, rf'files/jetbrains-mono-latin-{w}-normal\.woff2$')[0]
            open(f'JetBrainsMono-{w}.woff2', 'wb').write(tf.extractfile(m).read())
    print('  ✓ JetBrains Mono')

    if not os.path.exists('KNum.ttf'):
        tf = npm_tar('@fontpkg/zcool-gdh')
        src = os.path.join(FONTS, '_zcool_gdh.ttf')
        open(src, 'wb').write(tf.extractfile(members(tf, r'\.ttf$')[0]).read())
        sys.path.insert(0, os.path.join(R, 'scripts'))
        import subprocess
        r = subprocess.run([sys.executable, os.path.join(R, 'scripts', 'condense_font.py'), src, 'KNum.ttf', '0.6'])
        os.remove(src)
        if r.returncode:
            sys.exit('✗ KNum.ttf 生成失败（需要 pip install fonttools）')
    print('  ✓ KNum.ttf（数字字形）')


def music():
    tracks = json.load(open(os.path.join(MUSIC, 'tracks.json'), encoding='utf8'))['tracks']
    bad = []
    for t in tracks:
        out = os.path.join(MUSIC, t['id'] + '.ogg')
        if os.path.exists(out) and os.path.getsize(out) > 100_000:
            print('  ✓', t['id']); continue
        try:
            data = get(t['url'], tries=6)
            open(out, 'wb').write(data)
            print('  ✓', t['id'], f'{len(data) // 1024}KB')
        except Exception as e:
            bad.append(t['id']); print('  ✗', t['id'], e)
        time.sleep(8)  # Wikimedia 对连续下载限流，慢一点
    if bad:
        print(f'  有 {len(bad)} 首没下成：{bad}。可以稍后重跑本脚本；或在分镜里用 "bgm": {{"file": "自己的曲子.mp3"}}')


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if what in ('all', 'fonts'):
        print('字体 → engine/public/fonts/'); fonts()
    if what in ('all', 'music'):
        print('配乐曲库 → library/music/'); music()
    print('完成')
