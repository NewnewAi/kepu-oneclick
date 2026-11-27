#!/usr/bin/env python3
"""体检：这台机器能不能出片、哪些在线服务连得上、连不上时走哪条备选路。
  python scripts/doctor.py
开工前先跑一次（任何 AI / 人都一样）。国内网络常见情况：Wikimedia 连不上 → 图片改用 Openverse / AI 生图 / 用户提供。
"""
import json, os, shutil, subprocess, sys, time, urllib.request

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = {'User-Agent': 'kepu-oneclick/0.2 (doctor)'}
ok_all = True


def line(ok, name, msg=''):
    global ok_all
    print(f"  {'✓' if ok else '✗'} {name:<26} {msg}")
    if ok is False:
        ok_all = False


def reach(url, timeout=12):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
            r.read(2048)
        return True, f'{(time.time() - t) * 1000:.0f}ms'
    except Exception as e:
        return False, str(e)[:70]


print('本机环境')
v = sys.version_info
line(v >= (3, 10), 'Python ≥ 3.10', f'{v.major}.{v.minor}')
ff = os.environ.get('FFMPEG', 'ffmpeg')
if shutil.which(ff):
    flt = subprocess.run([ff, '-hide_banner', '-filters'], capture_output=True, text=True, encoding='utf8', errors='replace').stdout
    need = [f for f in ('xstack', 'loudnorm', 'ebur128', 'gblur', 'blackdetect', 'freezedetect') if f' {f} ' not in flt]
    line(not need, 'ffmpeg', '缺滤镜：' + ','.join(need) if need else '滤镜齐全')
else:
    line(False, 'ffmpeg', '找不到（装 ffmpeg 或设 FFMPEG 环境变量）')
node = shutil.which('node') or shutil.which('node.exe')
line(bool(node), 'Node', subprocess.run([node, '-v'], capture_output=True, text=True).stdout.strip() if node else '找不到，装 Node 18+')
eng = os.path.isdir(os.path.join(R, 'engine', 'node_modules', 'remotion'))
line(eng, '引擎依赖', '' if eng else 'cd engine && npm install')
for mod in ('edge_tts', 'numpy', 'fontTools'):
    try:
        __import__(mod); line(True, f'Python 包 {mod}')
    except ImportError:
        line(False, f'Python 包 {mod}', 'pip install -r requirements.txt')
fonts = os.path.join(R, 'engine', 'public', 'fonts')
miss = [f for f in ('NotoSansSC-Bold.otf', 'PangMenZhengDao.ttf', 'KNum.ttf', 'JetBrainsMono-500.woff2', 'smiley/ranges.json')
        if not os.path.exists(os.path.join(fonts, f))]
line(not miss, '字体', '缺 ' + ','.join(miss) + ' → python scripts/setup_assets.py fonts' if miss else '齐全')
try:
    tracks = json.load(open(os.path.join(R, 'library', 'music', 'tracks.json'), encoding='utf8'))['tracks']
    have = [t['id'] for t in tracks if os.path.exists(os.path.join(R, 'library', 'music', t['id'] + '.ogg'))]
    line(None if not have else True, '配乐曲库', f'{len(have)}/{len(tracks)} 首' + ('' if have else '（没有：python scripts/setup_assets.py music，或分镜用 bgm.file）'))
except Exception as e:
    line(False, '配乐曲库', str(e))
line(os.path.exists(os.path.join(R, 'library', 'sfx', 'whoosh.wav')), '音效库')

print('\n在线服务')
svc = [
    ('wiki', 'Wikimedia API（找图）', 'https://commons.wikimedia.org/w/api.php?action=query&format=json&meta=siteinfo'),
    ('upload', 'Wikimedia 图片下载', 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Example.jpg/500px-Example.jpg'),
    ('openverse', 'Openverse（找图备选）', 'https://api.openverse.org/v1/images/?q=computer&page_size=1'),
    ('gen', 'Pollinations（AI 生图）', 'https://image.pollinations.ai/prompt/test?width=64&height=64&nologo=true'),
    ('npm', 'npmmirror（字体）', 'https://registry.npmmirror.com/@fontsource%2fjetbrains-mono'),
    ('jsd', 'jsDelivr（思源字体）', 'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/README.md'),
    ('mixkit', 'Mixkit（可选配乐）', 'https://mixkit.co/'),
]
res = {}
for k, name, url in svc:
    ok, msg = reach(url, 20 if k == 'gen' else 12)
    res[k] = ok
    line(ok if k not in ('mixkit', 'jsd') else (True if ok else None), name, msg)
try:
    import asyncio, edge_tts
    async def tts():
        got = False
        async for c in edge_tts.Communicate('测试', 'zh-CN-YunxiNeural').stream():
            got = got or c['type'] == 'audio'
        return got
    res['tts'] = bool(asyncio.run(asyncio.wait_for(tts(), 20)))
    line(res['tts'], 'Edge TTS（配音）')
except Exception as e:
    res['tts'] = False; line(False, 'Edge TTS（配音）', str(e)[:70] + '（需要代理时设 HTTPS_PROXY）')

if os.environ.get('ELEVENLABS_API_KEY'):
    try:
        rq = urllib.request.Request('https://api.elevenlabs.io/v1/user/subscription', headers={**UA, 'xi-api-key': os.environ['ELEVENLABS_API_KEY']})
        with urllib.request.urlopen(rq, timeout=15) as r:
            sub = json.load(r)
        left = sub.get('character_limit', 0) - sub.get('character_count', 0)
        line(True, 'ElevenLabs（可选配音）', f"{sub.get('tier', '?')}，本月剩 {left} 字符")
    except Exception as e:
        line(None, 'ElevenLabs（可选配音）', '连不上或 key 无效：' + str(e)[:60])
else:
    line(None, 'ElevenLabs（可选配音）', '未设 ELEVENLABS_API_KEY，用 Edge 配音')

print('\n结论')
img = []
if res.get('wiki') and res.get('upload'):
    img.append('Wikimedia（首选）')
if res.get('openverse'):
    img.append('Openverse（素材写 "src": "openverse"）')
if res.get('gen'):
    img.append('AI 生图（{"gen": …}，只做示意）')
img.append('用户提供文件（{"file": …}）')
print('  找图可用：' + ' → '.join(img))
if not (res.get('wiki') and res.get('upload')):
    print('  ! 连不上 Wikimedia：真实照片主要靠 Openverse 和用户提供。凑不够 40% 真实画面时，按 SKILL.md 停下来向用户要素材。')
if not res.get('tts'):
    print('  ! 配音不通：出不了片。检查网络 / 代理（HTTPS_PROXY）。')
print('  ✓ 可以开工' if ok_all else '  ✗ 先修好上面的 ✗ 再开工')
sys.exit(0 if ok_all else 1)
