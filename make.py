#!/usr/bin/env python3
"""一键出片（Windows / macOS / Linux 通用）：
  python make.py <项目目录> [--style studio|archive|theater]
  python make.py <项目目录> --stills 2 6 10      只出几张单帧审版式（秒）

步骤：门槛检查 → 素材 → 配乐 → 配音(逐词时间) → 时间轴(关键词对时 + 自动音效) → 节奏检查 → 渲染 → 响度 → 自检
任何一步失败就停下并说明原因。门槛（scripts/lint.py）不能跳过；真要破例，在 storyboard.json 里写 "waive" 和理由。
"""
import json, os, shutil, subprocess, sys

R = os.path.dirname(os.path.abspath(__file__))
E = os.path.join(R, 'engine')
PY = sys.executable
FF = os.environ.get('FFMPEG', 'ffmpeg')
ENV = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONIOENCODING': 'utf-8'}  # Windows 默认 GBK，统一 UTF-8


def step(title):
    print(f'\n━━ {title}', flush=True)


def run(args, cwd=None):
    r = subprocess.run(args, cwd=cwd, env=ENV)
    if r.returncode:
        sys.exit(f'\n✗ 这一步失败了（退出码 {r.returncode}）：{" ".join(map(str, args))}')


def tool(name):
    """Windows 上 npx/node 是 .cmd，要找全名"""
    p = shutil.which(name) or shutil.which(name + '.cmd')
    if not p:
        sys.exit(f'✗ 找不到 {name}，先装 Node 18+')
    return p


def preflight():
    if not shutil.which(FF):
        sys.exit('✗ 找不到 ffmpeg（或设置环境变量 FFMPEG 指向它）')
    fonts = os.path.join(E, 'public', 'fonts')
    need = ['NotoSansSC-Bold.otf', 'PangMenZhengDao.ttf', 'KNum.ttf', 'JetBrainsMono-500.woff2']
    miss = [f for f in need if not os.path.exists(os.path.join(fonts, f))]
    if miss or not os.path.isdir(os.path.join(fonts, 'smiley')):
        sys.exit(f'✗ 字体不全：{miss or ["smiley/"]}。先运行 python scripts/setup_assets.py')
    if not os.path.isdir(os.path.join(E, 'node_modules', 'remotion')):
        sys.exit('✗ 引擎依赖没装：cd engine && npm install')


def sync_public(P):
    pub = os.path.join(P, 'build', 'public')
    dst = os.path.join(pub, 'fonts')
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(os.path.join(E, 'public', 'fonts'), dst)
    return pub


def bundle(P):
    pub = sync_public(P)
    out = os.path.join(P, 'build', 'bundle')
    run([tool('npx'), 'remotion', 'bundle', 'src/index.ts', '--out-dir', out, '--public-dir', pub, '--log=error'], cwd=E)
    bp = os.path.join(out, 'public')
    shutil.rmtree(bp, ignore_errors=True)
    shutil.copytree(pub, bp)
    return out


def main():
    a = sys.argv[1:]
    if not a or a[0].startswith('-'):
        sys.exit(__doc__)
    P = os.path.abspath(a[0])
    style = a[a.index('--style') + 1] if '--style' in a else None
    stills = [x for x in a[a.index('--stills') + 1:] if not x.startswith('-')] if '--stills' in a else None
    S = lambda name: os.path.join(R, 'scripts', name)

    preflight()
    step('1/8 门槛检查（分镜）');                 run([PY, S('lint.py'), P])
    step('2/8 素材（真实图库 + 授权 / AI 生图）'); run([PY, S('assets.py'), 'fetch', P])
    step('3/8 配乐');                           run([PY, S('bgm.py'), P])
    step('4/8 配音 + 逐词时间');                 run([PY, S('voice.py'), P])
    step('5/8 时间轴（关键词对时 + 自动音效）');  run([PY, S('timeline.py'), P] + (['--style', style] if style else []))
    step('6/8 门槛检查（节奏）');                 run([PY, S('lint.py'), P, '--timeline'])
    if '--prepare-only' in a:
        print('准备完成：素材、配乐、配音、时间轴及两道门槛已通过；未启动渲染。')
        return
    if stills is not None:
        step('7/8 抽帧')
        b = bundle(P)
        out = os.path.join(P, 'build', 'stills'); shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
        run([tool('node'), 'stills.mjs', b, out] + stills, cwd=E)
        print('单帧 →', out)
        return
    step('7/8 渲染')
    b = bundle(P)
    conc = os.environ.get('CONC') or str(max(1, (os.cpu_count() or 2) - 1))
    raw = os.path.join(P, 'build', 'out.mp4')
    run([tool('npx'), 'remotion', 'render', b, 'Explainer', raw, f'--concurrency={conc}', *(['--browser-executable=' + os.environ['CHROME_PATH']] if os.environ.get('CHROME_PATH') else []), '--crf=18', '--log=error'], cwd=E)
    sty = json.load(open(os.path.join(P, 'build', 'public', 'timeline.json'), encoding='utf8'))['style']
    final = os.path.join(P, f'成片_{sty}.mp4')
    run([FF, '-v', 'error', '-y', '-i', raw, '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', final])
    print('成片 →', final)
    step('8/8 自检');                           run([PY, S('qa.py'), final, P])


if __name__ == '__main__':
    main()
