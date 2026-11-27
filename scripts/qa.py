#!/usr/bin/env python3
"""出片自检：qa.py <成片.mp4> [项目目录]
  1. 黑场 / 闪白 / 长时间冻结（画面卡死）
  2. 响度（目标 -16 LUFS，真峰值 < -1 dBTP）
  3. 每 3 秒一帧的联系表 → <成片>_sheet.jpg（看节奏和构图）
  4. 抽 6 张 1080p 全分辨率单帧 → <成片>_full/（缩略图看不出小毛病，必须看原尺寸）
  5. 有项目目录时，核对 timeline 里每个镜头都有画面变化（防"一个镜头静止 8 秒"）
不通过的项会打 ✗，交付前要么修掉，要么在交付说明里写清楚。
"""
import json, os, re, subprocess, sys
def checked_run(*args, **kwargs):
    kwargs.setdefault('encoding', 'utf-8')
    kwargs.setdefault('errors', 'replace')
    result = subprocess.run(*args, **kwargs)
    if result.returncode:
        print(result.stderr or 'External command failed', file=sys.stderr)
        sys.exit(result.returncode)
    return result

FF = os.environ.get('FFMPEG', 'ffmpeg'); FP = os.environ.get('FFPROBE', 'ffprobe')
v = sys.argv[1]; proj = sys.argv[2] if len(sys.argv) > 2 else None
dur = float(checked_run([FP, '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', v], capture_output=True, text=True).stdout)
ok = True
def bad(msg):
    global ok; ok = False; print('  ✗', msg)
print(f'时长 {dur:.1f}s')
log = checked_run([FF, '-hide_banner', '-i', v, '-vf', 'blackdetect=d=0.25:pix_th=0.06,freezedetect=n=0.002:d=4', '-an', '-f', 'null', '-'],
                     capture_output=True, text=True).stderr
blacks = re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', log)
freezes = re.findall(r'freeze_start: ([\d.]+)', log)
print(f'黑场 {len(blacks)} 处', blacks[:5] if blacks else '✓'); [bad(f'黑场 {a}-{b}s') for a, b in blacks]
print(f'冻结≥4s {len(freezes)} 处', freezes[:5] if freezes else '✓'); [bad(f'画面冻结 {a}s 起') for a in freezes]
first = checked_run([FF, '-v', 'error', '-i', v, '-vf', 'select=eq(n\\,0),signalstats,metadata=print', '-frames:v', '1', '-f', 'null', '-'], capture_output=True, text=True).stderr
ebu = checked_run([FF, '-hide_banner', '-i', v, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
I = re.findall(r'I:\s+(-?[\d.]+) LUFS', ebu); TP = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', ebu)
if I:
    i = float(I[-1]); tp = float(TP[-1]) if TP else 0
    print(f'响度 {i:.1f} LUFS  真峰值 {tp:.1f} dBTP')
    if abs(i + 16) > 1.5: bad('响度偏离 -16 LUFS 太多')
    if tp > -0.5: bad('真峰值过高，可能爆音')
if not I or not TP:
    bad('Missing audio measurements')
base = os.path.splitext(v)[0]
n = int(dur // 3) + 1; cols = 6; rows = (n + cols - 1) // cols
checked_run([FF, '-v', 'error', '-y', '-i', v, '-vf', f'fps=1/3,scale=480:270,tile={cols}x{rows}', '-frames:v', '1', base + '_sheet.jpg'])
print('联系表 →', base + '_sheet.jpg')
os.makedirs(base + '_full', exist_ok=True)
for k in range(6):
    t = dur * (k + 0.5) / 6
    checked_run([FF, '-v', 'error', '-y', '-ss', f'{t:.2f}', '-i', v, '-frames:v', '1', f'{base}_full/{t:05.1f}s.jpg'])
print('全尺寸抽帧 →', base + '_full/')
if proj:
    tl = json.load(open(os.path.join(proj, 'build', 'public', 'timeline.json'), encoding='utf8'))
    for k, s in enumerate(tl['shots']):
        d = s['dur'] / tl['fps']
        if d > 9 and len(s['talk']) < 2:
            bad(f"镜头 #{k + 1}（{s['scene']['type']}）{d:.1f}s 只有一句台词，考虑拆镜或加事件")
    # 配乐真的听得到吗：取人声之间的空隙，测成片在那里的音量
    waive = json.load(open(os.path.join(proj, 'storyboard.json'), encoding='utf8')).get('waive', {})
    try:
        import numpy as np
        sr = 8000
        x = np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', v, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                                         capture_output=True).stdout, np.float32)
        fps = tl['fps']; vs = sorted((a['from'] / fps, (a['from'] + a.get('dur', 0)) / fps) for a in tl['voice'])
        gaps = [(a1 + 0.08, b0 - 0.08) for (_, a1), (b0, _) in zip(vs, vs[1:]) if b0 - a1 > 0.3]
        lv = [20 * np.log10(np.sqrt(np.mean(x[int(g0 * sr):int(g1 * sr)] ** 2)) + 1e-9) for g0, g1 in gaps]
        if lv:
            med = float(np.median(lv))
            print(f'人声空隙里的音量（配乐 + 音效）中位数 {med:.0f} dB')
            if med < -45 and 'bgm' not in waive:
                bad('人声停顿时几乎没声音：没有配乐或配乐太小')
    except ImportError:
        pass
    print(f"音效 {len(tl.get('sfx') or [])} 个")
    if not tl.get('sfx') and 'sfx' not in waive:
        bad('没有音效（storyboard 里 sfx 被关了？）')
    # 画面变化频率：ffmpeg 场景检测（和对标片同一把尺子）
    sc = checked_run([FF, '-hide_banner', '-i', v, '-vf', "scale=320:-2,select='gt(scene,0.05)',metadata=print", '-an', '-f', 'null', '-'],
                     capture_output=True, text=True).stderr
    nchg = len(re.findall(r'lavfi.scene_score', sc))
    per = dur / max(1, nchg)
    print(f'画面明显变化 {nchg} 次，平均 {per:.1f}s 一次（对标片 2.0–3.4s）')
    if per > 3.5 and 'pace' not in waive:
        bad(f'画面变化太少：平均 {per:.1f}s 一次')
    if waive:
        print('本片破例（交付说明里必须写明）：' + '；'.join(f'{k}={v}' for k, v in waive.items()))
print('自检通过 ✓' if ok else '自检有问题，见上面 ✗')

sys.exit(0 if ok else 1)
