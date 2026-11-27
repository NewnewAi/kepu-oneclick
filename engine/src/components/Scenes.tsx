import React, {useContext} from 'react';
import {Img, interpolate, random} from 'remotion';
import {appear, asset, atOr, countUp, ease, fmtNum, H, lerp, pop, SAFE_BOTTOM, SceneProps, useStyle, W} from '../lib';
import {CreditsCtx, Photo} from './Photo';

/* ---------------------------------------------------------------------------------------------
 * 场景库。每个场景只认 storyboard 里的语义字段（标题、数值、关键词 at），
 * 长什么样交给风格包决定：layout=free 允许不对称，layout=center 一律居中对称。
 * 新增场景：写一个组件，在 SCENES 里注册一个 type 名字，然后在 pipeline/场景库.md 里写清字段。
 * ------------------------------------------------------------------------------------------- */

const Kicker: React.FC<{text?: string; p: number; center?: boolean}> = ({text, p, center}) => {
  const st = useStyle();
  if (!text) return null;
  return (
    <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 30, letterSpacing: 6, color: st.accent, opacity: p,
      transform: `translateY(${(1 - p) * 10}px)`, textAlign: center ? 'center' : 'left'}}>
      {center ? `— ${text} —` : text}
    </div>
  );
};

/** 逐字打出的标题（打字机 / 铅字落版） */
const TypeOn: React.FC<{text: string; f: number; at: number; cps?: number; style?: React.CSSProperties}> = ({text, f, at, cps = 1.6, style}) => {
  const chars = Array.from(text);
  return (
    <span style={style}>
      {chars.map((c, i) => {
        const p = appear(f, at + i * cps, 6);
        return (
          <span key={i} style={{opacity: p, display: 'inline-block', transform: `translateY(${(1 - p) * 18}px)`, whiteSpace: 'pre'}}>
            {c}
          </span>
        );
      })}
    </span>
  );
};

/** 手绘下划线 */
const Underline: React.FC<{w: number; p: number; color: string}> = ({w, p, color}) => (
  <svg width={w} height={26} style={{display: 'block', overflow: 'visible'}}>
    <path d={`M4 16 C ${w * 0.3} 6, ${w * 0.6} 24, ${w - 4} 10`} stroke={color} strokeWidth={9} fill="none" strokeLinecap="round"
      strokeDasharray={w * 1.1} strokeDashoffset={w * 1.1 * (1 - p)} />
  </svg>
);

// ---------------------------------------------------------------- title：章节卡 / 片头
export const TitleScene: React.FC<SceneProps> = ({s, f, fps, chapter}) => {
  const st = useStyle();
  const at = atOr(s, 4);
  if (st.layout === 'center') {
    const p = appear(f, at, 16);
    return (
      <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingBottom: 120}}>
        <div style={{position: 'absolute', left: 200, right: 200, top: 170, bottom: 310, border: `3px solid ${st.ink}`, opacity: p}} />
        <div style={{position: 'absolute', left: 216, right: 216, top: 186, bottom: 326, border: `1px solid ${st.ink}`, opacity: p}} />
        <Kicker text={s.kicker ?? `第 ${chapter} 幕`} p={p} center />
        <div style={{fontFamily: st.fontTitle, fontSize: s.size ?? 150, color: st.ink, marginTop: 24, letterSpacing: 10,
          transform: `scale(${lerp(1.08, 1, p)})`, opacity: p, textAlign: 'center', lineHeight: 1.15}}>
          {s.title}
        </div>
        {s.sub && (
          <div style={{fontFamily: 'KSerif', fontWeight: 600, fontSize: 40, color: st.mute, marginTop: 30, opacity: appear(f, at + 10, 14)}}>
            {s.sub}
          </div>
        )}
      </div>
    );
  }
  const len = Array.from(s.title || '').length;
  return (
    <div style={{position: 'absolute', left: 170, top: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>
      <Kicker text={s.kicker} p={appear(f, at, 12)} />
      <div style={{fontFamily: st.fontTitle, fontWeight: st.titleWeight, fontSize: s.size ?? 150, color: st.ink, lineHeight: 1.12, marginTop: 18}}>
        <TypeOn text={s.title} f={f} at={at + 4} />
      </div>
      <Underline w={Math.min(1500, len * (s.size ?? 150) * 0.98)} p={appear(f, at + 6 + len * 1.6, 14)} color={st.accent} />
      {s.sub && (
        <div style={{fontFamily: 'KSans', fontWeight: 500, fontSize: 40, color: st.mute, marginTop: 26, opacity: appear(f, at + 12 + len * 1.6, 14)}}>
          {s.sub}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- photo：真实照片 + 标注
export const PhotoScene: React.FC<SceneProps> = ({s, f, dur, fps}) => {
  const st = useStyle();
  const hasText = !!(s.title || s.note);
  const tp = appear(f, atOr(s, 8), 14);
  if (st.layout === 'center') {
    const w = hasText ? 1100 : 1240, h = Math.round(w * (s.ratio ?? 9 / 16));
    return (
      <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: hasText ? 40 : 60}}>
        {hasText && (
          <div style={{textAlign: 'center', opacity: tp, marginBottom: 26}}>
            <div style={{fontFamily: st.fontTitle, fontSize: 64, color: st.ink, letterSpacing: 6}}>{s.title}</div>
            {s.note && <div style={{fontFamily: 'KSerif', fontWeight: 600, fontSize: 30, color: st.mute, marginTop: 6}}>{s.note}</div>}
          </div>
        )}
        <Photo k={s.img} w={w} h={Math.min(h, hasText ? 560 : 680)} f={f} dur={dur} fps={fps} caption={s.caption} focus={s.focus}
          fit={s.fit} marks={s.marks} zoom={s.zoom} />
      </div>
    );
  }
  if (!hasText) {
    return (
      <div style={{position: 'absolute', left: 0, right: 0, top: 60, display: 'flex', justifyContent: 'center'}}>
        <Photo k={s.img} w={1320} h={Math.min(700, Math.round(1320 * (s.ratio ?? 9 / 16)))} f={f} dur={dur} fps={fps}
          caption={s.caption} focus={s.focus} fit={s.fit} marks={s.marks} rot={s.rot ?? -1} zoom={s.zoom} />
      </div>
    );
  }
  return (
    <>
      <div style={{position: 'absolute', left: 110, top: 96}}>
        <Photo k={s.img} w={1040} h={Math.round(1040 * (s.ratio ?? 0.6))} f={f} dur={dur} fps={fps} caption={s.caption}
          focus={s.focus} fit={s.fit} marks={s.marks} rot={s.rot ?? -1.8} zoom={s.zoom} />
      </div>
      <div style={{position: 'absolute', left: 1290, right: 90, top: 200, opacity: tp, transform: `translateX(${(1 - tp) * 30}px)`}}>
        <div style={{fontFamily: st.fontTitle, fontWeight: st.titleWeight, fontSize: s.titleSize ?? 72, color: st.ink, lineHeight: 1.18}}>{s.title}</div>
        <div style={{width: 90, height: 8, background: st.accent, margin: '28px 0'}} />
        {s.note && <div style={{fontFamily: 'KSans', fontWeight: 500, fontSize: 34, color: st.mute, lineHeight: 1.55, whiteSpace: 'pre-line'}}>{s.note}</div>}
      </div>
    </>
  );
};

// ---------------------------------------------------------------- number：一个大数字
export const NumberScene: React.FC<SceneProps> = ({s, f, dur, fps}) => {
  const st = useStyle();
  const at = atOr(s, 8);
  const v = countUp(f, at, s.value ?? 0, s.count ?? 26, s.from ?? 0);
  const pp = pop(f, at, fps, 12);
  const big = s.text ?? `${s.prefix ?? ''}${s.sep === false ? v.toFixed(s.decimals ?? 0) : fmtNum(v, s.decimals ?? 0)}`;
  const num = (
    <div style={{fontFamily: st.fontNum, fontWeight: 900, fontSize: s.size ?? 230, color: st.accent, lineHeight: 1, whiteSpace: 'nowrap',
      transform: `scale(${lerp(0.7, 1, pp)})`, opacity: f >= at ? Math.min(1, pp * 2) : 0, fontVariantNumeric: 'tabular-nums'}}>
      {big}
      {s.suffix && <span style={{fontSize: (s.size ?? 230) * 0.36, marginLeft: 12, color: st.ink}}>{s.suffix}</span>}
    </div>
  );
  const label = <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 48, color: st.ink, opacity: appear(f, 4, 12)}}>{s.label}</div>;
  const sub = s.sub && (
    <div style={{fontFamily: 'KSans', fontWeight: 500, fontSize: 34, color: st.mute, marginTop: 18, opacity: appear(f, atOr(s.subAt, 8), 12)}}>
      {s.sub}
    </div>
  );
  if (st.layout === 'center') {
    return (
      <div style={{position: 'absolute', inset: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center'}}>
        {s.img && <div style={{marginBottom: 46}}><Photo k={s.img} w={600} h={338} f={f} dur={dur} fps={fps} fit={s.fit} /></div>}
        <div style={{display: 'flex', alignItems: 'center', gap: 26}}>
          <div style={{width: 120, height: 2, background: st.ink}} />{label}<div style={{width: 120, height: 2, background: st.ink}} />
        </div>
        <div style={{marginTop: 10}}>{num}</div>
        {sub}
      </div>
    );
  }
  return (
    <>
      {s.img && (
        <div style={{position: 'absolute', left: 120, top: 150}}>
          <Photo k={s.img} w={820} h={530} f={f} dur={dur} fps={fps} rot={-2.4} fit={s.fit} caption={s.caption} />
        </div>
      )}
      <div style={{position: 'absolute', left: s.img ? 1060 : 0, right: s.img ? 80 : 0, top: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: s.img ? 'flex-start' : 'center'}}>
        {label}
        <div style={{marginTop: 8}}>{num}</div>
        {sub}
      </div>
    </>
  );
};

// ---------------------------------------------------------------- compare：两到四根柱子比大小
export const CompareScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const st = useStyle();
  const items: any[] = s.items ?? [];
  const max = s.max ?? Math.max(...items.map((i) => i.value));
  const colW = 300, gap = 150, base = 770, maxH = st.layout === 'center' ? 330 : 430;
  const total = items.length * colW + (items.length - 1) * gap;
  const x0 = st.layout === 'center' ? (W - total) / 2 : 640;
  const tp = appear(f, 2, 14);
  return (
    <>
      <div style={{position: 'absolute', top: 92, left: st.layout === 'center' ? 0 : 170, right: st.layout === 'center' ? 0 : undefined,
        textAlign: st.layout === 'center' ? 'center' : 'left', opacity: tp, width: st.layout === 'center' ? undefined : 440}}>
        <Kicker text={s.kicker} p={tp} center={st.layout === 'center'} />
        <div style={{fontFamily: st.fontTitle, fontWeight: st.titleWeight, fontSize: st.layout === 'center' ? 64 : 68, color: st.ink, marginTop: 14, lineHeight: 1.22, whiteSpace: 'pre-line'}}>{st.layout === 'center' ? String(s.title).replace(/\n/g, ' ') : s.title}</div>
        {s.note && st.layout !== 'center' && <div style={{fontFamily: 'KSans', fontSize: 34, color: st.mute, marginTop: 24, lineHeight: 1.6}}>{s.note}</div>}
      </div>
      <div style={{position: 'absolute', left: x0 - 40, width: total + 80, top: base, height: 4, background: st.ink, opacity: tp}} />
      {items.map((it, i) => {
        const at = atOr(it, 10 + i * 20);
        const g = appear(f, at, 22);
        const hgt = (it.value / max) * maxH * g;
        const x = x0 + i * (colW + gap);
        const col = it.win ? st.accent : st.layout === 'center' ? st.accent2 : st.mute;
        const pp = pop(f, at + 18, fps);
        return (
          <React.Fragment key={i}>
            <div style={{position: 'absolute', left: x, width: colW, top: base - hgt, height: hgt, background: col,
              borderRadius: st.layout === 'center' ? '150px 150px 0 0' : 0,
              backgroundImage: st.texture === 'paper' ? 'repeating-linear-gradient(-45deg, rgba(255,255,255,.12) 0 6px, transparent 6px 14px)' : undefined}} />
            <div style={{position: 'absolute', left: x - 60, width: colW + 120, top: base - hgt - 120, textAlign: 'center', opacity: g,
              fontFamily: st.fontNum, fontWeight: 900, fontSize: 96, color: it.win ? st.accent : st.ink, fontVariantNumeric: 'tabular-nums'}}>
              {fmtNum(countUp(f, at, it.value, 22), it.decimals ?? 1)}<span style={{fontSize: 44}}>{it.suffix ?? ''}</span>
            </div>
            <div style={{position: 'absolute', left: x - 40, width: colW + 80, top: base + 22, textAlign: 'center', opacity: appear(f, 4 + i * 3, 10),
              fontFamily: 'KSans', fontWeight: 700, fontSize: 38, color: st.ink}}>{it.label}</div>
            {it.win && it.badge && (
              <div style={{position: 'absolute', left: x + colW / 2, top: base - hgt - 190, transform: `translate(-50%,0) rotate(-6deg) scale(${lerp(1.8, 1, pp)})`,
                opacity: f > at + 18 ? Math.min(1, pp * 2) : 0, border: `5px solid ${st.accent}`, color: st.accent, padding: '4px 20px',
                fontFamily: 'KSerif', fontWeight: 900, fontSize: 40, letterSpacing: 6, borderRadius: st.photo === 'frame' ? 999 : 4, whiteSpace: 'nowrap'}}>
                {it.badge}
              </div>
            )}
          </React.Fragment>
        );
      })}
      {s.delta && (() => {
        const at = atOr(s.delta, 60);
        const p = appear(f, at, 14);
        return (
          <div style={{position: 'absolute', left: x0 + colW + 10, width: gap - 20, top: base - maxH * 0.55, textAlign: 'center', opacity: p,
            transform: `scale(${lerp(0.6, 1, pop(f, at, fps))})`}}>
            <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 30, color: st.bg2, background: st.ink, padding: '10px 8px', borderRadius: 6, lineHeight: 1.3, whiteSpace: 'pre-line'}}>
              {s.delta.text}
            </div>
          </div>
        );
      })()}
    </>
  );
};

// ---------------------------------------------------------------- cores：少数大核 vs 成百上千小核
export const CoresScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const st = useStyle();
  const panels = [s.left, s.right];
  return (
    <>
      {panels.map((pn: any, k: number) => {
        const at = atOr(pn, 8 + k * 40);
        const p0 = appear(f, 2, 12);
        const p = Math.max(appear(f, at, 14), 0);
        const vis = lerp(0.3 * p0, 1, p);
        const x = k === 0 ? 130 : 990, w = 800, y = 90, h = 720;
        const n = pn.count;
        const cols = n <= 8 ? Math.ceil(Math.sqrt(n * 1.5)) : 32;
        const rows = Math.ceil(n / cols);
        const cell = n <= 8 ? 150 : 19, gap = n <= 8 ? 24 : 4;
        const gw = cols * cell + (cols - 1) * gap;
        const col = k === 0 ? st.accent2 : st.accent;
        return (
          <div key={k} style={{position: 'absolute', left: x, top: y, width: w, height: h, opacity: vis, transform: `translateY(${(1 - p) * 12}px)`,
            background: st.bg2, border: st.photo === 'frame' ? `6px solid ${st.ink}` : undefined,
            boxShadow: st.photo === 'print' ? '0 16px 34px rgba(40,28,10,.18)' : undefined}}>
            <div style={{textAlign: 'center', marginTop: 34, fontFamily: st.fontTitle, fontWeight: st.titleWeight, fontSize: 54, color: st.ink}}>{pn.label}</div>
            <div style={{position: 'absolute', top: 140, left: (w - gw) / 2, width: gw, height: rows * cell + (rows - 1) * gap}}>
              {Array.from({length: n}, (_, i) => {
                const r = Math.floor(i / cols), c = i % cols;
                // 大核一个一个亮（串行感）；小核按波前一起亮（并行感）
                const t0 = n <= 8 ? at + 8 + i * 5 : at + 8 + (r + c) * 0.35;
                const on = appear(f, t0, n <= 8 ? 8 : 5);
                const flick = n > 8 && f > t0 + 6 ? 0.75 + 0.25 * Math.sin((f + i * 7) * 0.5) : 1;
                return (
                  <div key={i} style={{position: 'absolute', left: c * (cell + gap), top: r * (cell + gap), width: cell, height: cell,
                    background: on > 0.01 ? col : 'transparent', opacity: lerp(0.15, 1, on) * flick, border: `2px solid ${col}`,
                    borderRadius: n <= 8 ? 10 : 2, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontFamily: 'KSans', fontWeight: 700, fontSize: 40, color: st.bg2}}>
                    {n <= 8 ? '核' : ''}
                  </div>
                );
              })}
            </div>
            <div style={{position: 'absolute', bottom: 40, left: 0, right: 0, textAlign: 'center'}}>
              <div style={{fontFamily: st.fontNum, fontWeight: 900, fontSize: 108, color: col, lineHeight: 1}}>
                {Math.round(countUp(f, at + 8, n, n <= 8 ? 30 : 16))}<span style={{fontSize: 44, color: st.ink, marginLeft: 8}}>{pn.unit ?? '个核心'}</span>
              </div>
              <div style={{fontFamily: 'KSans', fontWeight: 500, fontSize: 30, color: st.mute, marginTop: 14}}>{pn.sub}</div>
            </div>
          </div>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- twin：左右两件事，揭示是同一种活
const sky = (u: number, v: number) => {
  // 程序画的一帧"游戏画面"：天空渐变 + 太阳 + 两层山 + 地面
  const sun = Math.hypot(u - 0.72, v - 0.3) < 0.11;
  const m1 = v > 0.55 + 0.12 * Math.sin(u * 7.0);
  const m2 = v > 0.68 + 0.06 * Math.sin(u * 13 + 1);
  if (v > 0.86) return `hsl(${95 + u * 20}, 38%, ${34 + 6 * Math.sin(u * 40)}%)`;
  if (m2) return `hsl(150, 26%, ${30 + v * 10}%)`;
  if (m1) return `hsl(210, 22%, ${44 + v * 8}%)`;
  if (sun) return 'hsl(40, 95%, 66%)';
  const k = Math.min(1, v / 0.62);  // 0=天顶 1=地平线
  return `hsl(${210 - k * 180}, ${55 + k * 25}%, ${66 + k * 14}%)`;
};
export const TwinScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const st = useStyle();
  const L = s.left, R = s.right;
  const atL = atOr(L, 8), atR = atOr(R, 60);
  const cols = 34, rows = 20, cell = 20;
  const pw = cols * cell, ph = rows * cell;
  const panel = (k: number, at: number, label: string, eq: string, body: React.ReactNode) => {
    const p = appear(f, at, 14);
    const vis = lerp(0.3 * appear(f, 2, 12), 1, p);
    const x = k === 0 ? 120 : 1000;
    return (
      <div style={{position: 'absolute', left: x, top: 70, width: 800, opacity: vis, transform: `translateY(${(1 - p) * 12}px)`}}>
        <div style={{fontFamily: st.fontTitle, fontWeight: st.titleWeight, fontSize: 52, color: st.ink, textAlign: 'center', marginBottom: 24}}>{label}</div>
        <div style={{width: pw + 40, margin: '0 auto', padding: 20, background: st.photo === 'print' ? '#FBF8F1' : st.bg2,
          border: st.photo === 'frame' ? `6px solid ${st.ink}` : undefined, boxShadow: st.photo === 'print' ? '0 16px 34px rgba(40,28,10,.2)' : undefined}}>
          <div style={{position: 'relative', width: pw, height: ph, background: f >= at ? '#1d1d1d' : 'transparent',
            border: f >= at ? undefined : `3px dashed ${st.mute}`, boxSizing: 'border-box'}}>{f >= at ? body : null}</div>
        </div>
        <div style={{marginTop: 28, textAlign: 'center', fontFamily: 'KSerif', fontWeight: 800, fontSize: 44, color: st.ink, opacity: appear(f, at + 20, 12)}}>
          {eq.split(/([×+])/).map((t, i) => (t === '×' || t === '+' ? (
            <span key={i} style={{color: st.accent, fontSize: 56, margin: '0 10px', display: 'inline-block',
              transform: `scale(${lerp(1.6, 1, pop(f, at + 20, fps))})`}}>{t}</span>
          ) : <span key={i}>{t}</span>))}
        </div>
      </div>
    );
  };
  const pixels = Array.from({length: cols * rows}, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const on = appear(f, atL + 6 + (r + c) * 0.22, 4);
    return <div key={i} style={{position: 'absolute', left: c * cell, top: r * cell, width: cell - 1, height: cell - 1, background: sky(c / cols, r / rows), opacity: on}} />;
  });
  const nums = Array.from({length: 8 * 6}, (_, i) => {
    const r = Math.floor(i / 8), c = i % 8;
    const at = atR + 6 + (r + c) * 0.6;
    const roll = f < at + 14 ? random(`n${i}-${Math.floor(f / 2)}`) : random(`n${i}`);
    const on = appear(f, at, 6);
    const hot = Math.sin((f - at) * 0.25 + c * 0.9 + r * 0.4) > 0.6 && f > at + 14;
    return (
      <div key={i} style={{position: 'absolute', left: 14 + c * 83, top: 18 + r * 64, width: 76, fontFamily: 'KSans', fontWeight: 700, fontSize: 26,
        color: hot ? st.accent : '#e8e2d4', opacity: on, textAlign: 'center', fontVariantNumeric: 'tabular-nums'}}>
        {(roll * 2 - 1).toFixed(2)}
      </div>
    );
  });
  const sp = s.stamp ? pop(f, atOr(s.stamp, 140), fps, 11) : 0;
  return (
    <>
      {panel(0, atL, L.label, L.eq, pixels)}
      {panel(1, atR, R.label, R.eq, nums)}
      {s.stamp && f >= atOr(s.stamp, 140) && (
        <div style={{position: 'absolute', left: W / 2, top: 430, transform: `translate(-50%,-50%) rotate(-7deg) scale(${lerp(2.2, 1, sp)})`,
          opacity: Math.min(1, sp * 1.8), border: `8px solid ${st.accent}`, color: st.accent, background: st.bg2, padding: '16px 46px',
          fontFamily: 'KSerif', fontWeight: 900, fontSize: 74, letterSpacing: 8, whiteSpace: 'nowrap', borderRadius: st.photo === 'frame' ? 999 : 8,
          boxShadow: '0 12px 30px rgba(0,0,0,.18)'}}>
          {s.stamp.text}
        </div>
      )}
    </>
  );
};

// ---------------------------------------------------------------- split：一张图劈成两半
export const SplitScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const st = useStyle();
  const at = atOr(s, 40);
  const p = appear(f, at, 16);
  const w = 1560, h = Math.round(w * (s.ratio ?? 251 / 800));
  const gap = 70 * p;
  const x0 = (W - w) / 2, y0 = 240;
  const tp = appear(f, 2, 14);
  const half = (k: number) => (
    <div style={{position: 'absolute', left: 0, top: k === 0 ? -gap / 2 : h / 2 + gap / 2, width: w, height: h / 2, overflow: 'hidden', background: '#fff'}}>
      <Img src={asset(s.img)} style={{position: 'absolute', left: 0, top: k === 0 ? 0 : -h / 2, width: w, height: h}} />
      <div style={{position: 'absolute', left: 16, top: 12, opacity: appear(f, at + 10 + k * 6, 10), background: k ? st.accent2 : st.accent, color: '#fff',
        fontFamily: 'KSans', fontWeight: 700, fontSize: 30, padding: '6px 18px', borderRadius: 4}}>{(s.labels ?? ['GPU 1', 'GPU 2'])[k]}</div>
    </div>
  );
  const credit = useContext(CreditsCtx)[s.img];
  return (
    <>
      <div style={{position: 'absolute', top: 70, left: 0, right: 0, textAlign: 'center', opacity: tp}}>
        <div style={{fontFamily: st.fontTitle, fontWeight: st.titleWeight, fontSize: 60, color: st.ink}}>{s.title}</div>
        {s.note && <div style={{fontFamily: 'KSans', fontWeight: 500, fontSize: 30, color: st.mute, marginTop: 10}}>{s.note}</div>}
      </div>
      <div style={{position: 'absolute', left: x0 - 20, top: y0 - 20, width: w + 40, height: h + 40 + gap, background: st.photo === 'print' ? '#FBF8F1' : st.bg2,
        border: st.photo === 'frame' ? `6px solid ${st.ink}` : undefined, boxShadow: st.photo === 'print' ? '0 18px 40px rgba(40,28,10,.22)' : undefined}} />
      <div style={{position: 'absolute', left: x0, top: y0, width: w, height: h + gap}}>
        {half(0)}
        {half(1)}
        <svg width={w + 120} height={20} style={{position: 'absolute', left: -60, top: h / 2 - 10, overflow: 'visible', opacity: f >= at - 10 ? 1 : 0}}>
          <line x1={0} y1={10} x2={(w + 120) * appear(f, at - 10, 10)} y2={10} stroke={st.accent} strokeWidth={5} strokeDasharray="22 14" />
        </svg>
      </div>
      {credit && <div style={{position: 'absolute', right: x0 - 20, top: y0 + h + gap + 30, fontFamily: 'KSans', fontSize: 15, color: st.mute}}>图：{credit}</div>}
    </>
  );
};

// ---------------------------------------------------------------- end：打勾回顾 + 点题
export const EndScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const st = useStyle();
  const items: any[] = s.items ?? [];
  const center = st.layout === 'center';
  return (
    <div style={{position: 'absolute', left: center ? 0 : 220, right: center ? 0 : 170, top: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column',
      justifyContent: 'center', alignItems: center ? 'center' : 'flex-start'}}>
      <Kicker text={s.kicker ?? '你已经懂了'} p={appear(f, 4, 12)} center={center} />
      <div style={{marginTop: 34, display: 'flex', flexDirection: 'column', gap: 26}}>
        {items.map((it, i) => {
          const at = atOr(it, 14 + i * 18);
          const p = appear(f, at, 12);
          const pre = appear(f, 6 + i * 4, 12);
          const ck = pop(f, at + 4, fps);
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 28, opacity: pre * lerp(0.28, 1, p), transform: `translateX(${(1 - p) * 18}px) scale(${lerp(0.97, 1, p)})`, transformOrigin: 'left center'}}>
              <div style={{width: 64, height: 64, border: `5px solid ${st.ink}`, borderRadius: center ? 99 : 6, position: 'relative', flex: 'none'}}>
                <svg width={64} height={64} style={{position: 'absolute', left: -5, top: -5, overflow: 'visible'}}>
                  <path d="M12 34 L27 48 L56 14" stroke={st.accent} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round"
                    strokeDasharray={70} strokeDashoffset={70 * (1 - Math.min(1, ck))} />
                </svg>
              </div>
              <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 60, color: st.ink}}>{it.text}</div>
            </div>
          );
        })}
      </div>
      {s.line && (
        <div style={{marginTop: 80, fontFamily: st.fontTitle, fontWeight: st.titleWeight, fontSize: 76, color: st.accent, textAlign: center ? 'center' : 'left',
          opacity: appear(f, atOr(s.line, 90), 16)}}>
          {s.line.text}
        </div>
      )}
    </div>
  );
};

export const SCENES: Record<string, React.FC<SceneProps>> = {
  title: TitleScene,
  photo: PhotoScene,
  number: NumberScene,
  compare: CompareScene,
  cores: CoresScene,
  twin: TwinScene,
  split: SplitScene,
  end: EndScene,
};
export const _unused = {H, ease, interpolate};
