#!/usr/bin/env python3
"""背景音乐 → build/public/bgm.mp3
  bgm.py <项目目录>

storyboard 里的写法（三选一）：
  "bgm": {"lib": "auto"}                    仓库曲库按 mood 自动选（默认 tech），曲目见 library/music/tracks.json
  "bgm": {"lib": "auto", "mood": "calm"}    换情绪：tech 科技 / calm 舒缓 / upbeat 轻快
  "bgm": {"lib": "komiku-hope"}             指定曲目 id
  "bgm": {"file": "my/bgm.mp3"}             自己的曲子（相对项目目录）
  "bgm": {"mixkit": 167}                    Mixkit 曲库（可商用免署名，但仓库不能带，现下）
可选：volume（默认 0.14）、duck（人声时再压低的比例，默认 0.45）、offset（从曲子第几秒开始，默认用曲库推荐值）

曲库里的曲子安装时下载（python scripts/setup_assets.py music），全部 CC0，成片里不用署名。
"""
import json, os, shutil, subprocess, sys, urllib.request

FF = os.environ.get('FFMPEG', 'ffmpeg')
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(R, 'library', 'music')


def analyze(path):
    try:
        import numpy as np
    except ImportError:
        return
    raw = subprocess.run([FF, '-v', 'error', '-i', path, '-ac', '1', '-ar', '11025', '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32); sr = 11025
    seg = [20 * np.log10(np.sqrt(np.mean(x[int(i * sr):int((i + 10) * sr)] ** 2)) + 1e-9) for i in range(0, int(len(x) / sr) - 9, 10)]
    print(f'  时长 {len(x) / sr:.0f}s  每10秒响度(dB): ' + ' '.join(f'{v:.0f}' for v in seg))


def from_lib(b):
    tracks = json.load(open(os.path.join(LIB, 'tracks.json'), encoding='utf8'))['tracks']
    want = b['lib']
    if want == 'auto':
        mood = b.get('mood', 'tech')
        cand = [t for t in tracks if mood in t['mood']] or tracks
        t = cand[0]
    else:
        t = next((t for t in tracks if t['id'] == want), None)
        if not t:
            sys.exit(f"✗ 曲库里没有 {want}，可选：{[t['id'] for t in tracks]}")
    src = os.path.join(LIB, t['id'] + '.ogg')
    if not os.path.exists(src) or os.path.getsize(src) < 100_000:
        print(f"  曲库里还没下 {t['id']}，现在下载…")
        r = subprocess.run([sys.executable, os.path.join(R, 'scripts', 'setup_assets.py'), 'music'])
        if not os.path.exists(src):
            sys.exit(f"✗ 曲子 {t['id']} 下载失败（网络连不上 Wikimedia？）。\n"
                     f"  稍后重跑 python scripts/setup_assets.py music；或在分镜里改用 \"bgm\": {{\"file\": \"自己的曲子.mp3\"}}")
    print(f"BGM：{t['title']} — {t['artist']}（{t['license']}，{t['mood']}，约 {t['bpm']} BPM）")
    return src, b.get('offset', t.get('offset', 0))


def main():
    proj = sys.argv[1]; sb = json.load(open(os.path.join(proj, 'storyboard.json'), encoding='utf8'))
    b = sb.get('bgm')
    out = os.path.join(proj, 'build', 'public', 'bgm.mp3'); os.makedirs(os.path.dirname(out), exist_ok=True)
    if not b:
        print('分镜里没写 bgm（lint 会拦下；确实不要配乐请写 "waive": {"bgm": "理由"}）'); return
    if 'lib' in b:
        src, off = from_lib(b)
        subprocess.run([FF, '-v', 'error', '-y', '-ss', str(off), '-i', src, '-ac', '2', '-ar', '44100', '-b:a', '160k', out], check=True)
    elif 'file' in b:
        src = os.path.join(proj, b['file'])
        if not os.path.exists(src):
            sys.exit(f'✗ BGM 文件不存在：{src}')
        subprocess.run([FF, '-v', 'error', '-y', '-ss', str(b.get('offset', 0)), '-i', src, '-ac', '2', '-ar', '44100', '-b:a', '160k', out], check=True)
    elif 'mixkit' in b:
        url = f"https://assets.mixkit.co/music/{b['mixkit']}/{b['mixkit']}.mp3"
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=120) as r, open(out, 'wb') as f:
                f.write(r.read())
        except Exception as e:
            sys.exit(f'✗ Mixkit 下载失败：{e}。改用 "bgm": {{"lib": "auto"}}（仓库曲库）')
        print(f"BGM：Mixkit #{b['mixkit']}（Mixkit Free License，可商用免署名）")
    else:
        sys.exit(f'✗ 不认识的 bgm 写法：{b}')
    analyze(out)


if __name__ == '__main__':
    main()
