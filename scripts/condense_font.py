#!/usr/bin/env python3
"""把字体横向压窄（大数字用的"窄方块"字形）：condense_font.py 输入.ttf 输出.ttf [比例=0.6] [新字体名]
需要 fontTools（pip install fonttools）。只改字形宽度，不改高度，等于一个真正的窄体字体（比 CSS scaleX 排版更准）。"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

src, dst = sys.argv[1], sys.argv[2]
k = float(sys.argv[3]) if len(sys.argv) > 3 else 0.6
name = sys.argv[4] if len(sys.argv) > 4 else 'KNum Condensed'
f = TTFont(src)
gs = f.getGlyphSet(); glyf = f['glyf']; hmtx = f['hmtx']
new = {}
for g in f.getGlyphOrder():
    pen = TTGlyphPen(gs)
    gs[g].draw(TransformPen(pen, (k, 0, 0, 1, 0, 0)))  # 组合字形会被展开成普通轮廓
    new[g] = pen.glyph()
for g, gl in new.items():
    glyf[g] = gl
    adv, lsb = hmtx[g]
    gl.recalcBounds(glyf)
    hmtx[g] = (int(round(adv * k)), getattr(gl, 'xMin', 0) if gl.numberOfContours else 0)
for rec in f['name'].names:
    if rec.nameID in (1, 4, 16):
        rec.string = name
    elif rec.nameID == 6:
        rec.string = name.replace(' ', '')
# 句点、逗号用居中圆点的字体不适合小数（14.9），从这里删掉映射，回落到下一个字体
for t in f['cmap'].tables:
    for cp in (0x2E, 0x2C):
        t.cmap.pop(cp, None)
f.save(dst)
print('→', dst, f'宽度 ×{k}')
