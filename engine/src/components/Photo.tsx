import React, {createContext, useContext} from 'react';
import {Img, interpolate} from 'remotion';
import {appear, asset, ease, pop, useStyle} from '../lib';

export const CreditsCtx = createContext<Record<string, string>>({});

export type Mark = {type: 'circle' | 'stamp' | 'label'; x: number; y: number; rx?: number; ry?: number; text?: string; atF?: number};

/**
 * 一张真实照片在画面里的样子由风格决定：
 * archive → 冲印相纸（白边、胶带、微微倾斜、底边手写说明）
 * theater → 居中画框（粗描边 + 内衬 + 底部铭牌）
 * 照片内部做慢推（Ken Burns），朝 focus 点推进；图表类素材用 fit=contain，不推。
 */
export const Photo: React.FC<{
  k: string; w: number; h: number; f: number; dur: number; caption?: string; focus?: [number, number];
  fit?: 'cover' | 'contain'; rot?: number; marks?: Mark[]; fps: number; zoom?: number;
}> = ({k, w, h, f, dur, caption, focus = [0.5, 0.5], fit = 'cover', rot = -1.2, marks = [], fps, zoom = 0.1}) => {
  const st = useStyle();
  const credit = useContext(CreditsCtx)[k];
  const t = interpolate(f, [0, Math.max(1, dur)], [0, 1], {extrapolateRight: 'clamp'});
  const kb = fit === 'cover' ? 1.04 + zoom * ease(t) : 1;
  const img = (
    <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', background: fit === 'contain' ? '#fff' : '#222'}}>
      <Img
        src={asset(k)}
        style={{
          width: '100%', height: '100%', objectFit: fit, transform: `scale(${kb})`,
          transformOrigin: `${focus[0] * 100}% ${focus[1] * 100}%`,
          filter: st.texture === 'paper' && fit === 'cover' ? 'sepia(0.12) contrast(1.04)' : undefined,
        }}
      />
      <Marks marks={marks} w={w} h={h} f={f} fps={fps} />
    </div>
  );
  if (st.photo === 'print') {
    return (
      <div style={{position: 'relative', transform: `rotate(${rot}deg)`, padding: '18px 18px 66px', background: '#FBF8F1',
        boxShadow: '0 22px 46px rgba(40,28,10,.30), 0 2px 6px rgba(40,28,10,.2)'}}>
        {img}
        {[-1, 1].map((s) => (
          <div key={s} style={{position: 'absolute', top: -14, [s < 0 ? 'left' : 'right']: 40, width: 150, height: 40,
            background: 'rgba(228,214,178,.78)', transform: `rotate(${s * 4}deg)`, boxShadow: '0 1px 2px rgba(0,0,0,.08)'}} />
        ))}
        {caption && (
          <div style={{position: 'absolute', left: 24, bottom: 16, fontFamily: 'KSans', fontWeight: 500, fontSize: 28, color: st.ink}}>
            {caption}
          </div>
        )}
        <div style={{position: 'absolute', right: 18, bottom: -34, fontFamily: 'KSans', fontSize: 15, color: st.mute, whiteSpace: 'nowrap'}}>
          {credit ? `图：${credit}` : ''}
        </div>
      </div>
    );
  }
  return (
    <div style={{position: 'relative', border: `10px solid ${st.ink}`, padding: 12, background: st.bg2}}>
      <div style={{border: `2px solid ${st.ink}`}}>{img}</div>
      {caption && (
        <div style={{position: 'absolute', left: '50%', bottom: -30, transform: 'translateX(-50%)', background: st.bg2,
          border: `3px solid ${st.ink}`, padding: '6px 26px', fontFamily: 'KSerif', fontWeight: 700, fontSize: 28, color: st.ink,
          whiteSpace: 'nowrap', letterSpacing: 2}}>
          {caption}
        </div>
      )}
      {credit && (
        <div style={{position: 'absolute', right: 0, bottom: caption ? -66 : -36, fontFamily: 'KSans', fontSize: 15, color: st.mute, whiteSpace: 'nowrap'}}>
          图：{credit}
        </div>
      )}
    </div>
  );
};

/** 照片上的标注：手画红圈 / 印章砸下 / 引线标签。坐标是照片内的 0–1 比例。 */
export const Marks: React.FC<{marks: Mark[]; w: number; h: number; f: number; fps: number}> = ({marks, w, h, f, fps}) => {
  const st = useStyle();
  return (
    <>
      {marks.map((m, i) => {
        const at = m.atF ?? 10;
        const cx = m.x * w, cy = m.y * h;
        if (m.type === 'circle') {
          const rx = (m.rx ?? 0.18) * w, ry = (m.ry ?? 0.14) * h;
          // 手画感：起点和终点错开，半径轻微抖动
          const pts = Array.from({length: 49}, (_, j) => {
            const a = (j / 44) * Math.PI * 2 - 0.6;
            const r = 1 + 0.035 * Math.sin(j * 1.7);
            return `${cx + Math.cos(a) * rx * r},${cy + Math.sin(a) * ry * r}`;
          });
          const len = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2) * 1.12;
          const p = appear(f, at, 14);
          return (
            <svg key={i} width={w} height={h} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
              <polyline points={pts.join(' ')} fill="none" stroke={st.accent} strokeWidth={8} strokeLinecap="round"
                strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} opacity={p > 0 ? 0.92 : 0} />
            </svg>
          );
        }
        if (m.type === 'stamp') {
          const s = pop(f, at, fps, 11);
          const sc = interpolate(s, [0, 1], [2.4, 1]);
          const round = st.photo === 'frame';
          return (
            <div key={i} style={{position: 'absolute', left: cx, top: cy, transform: `translate(-50%,-50%) rotate(-9deg) scale(${sc})`,
              opacity: f >= at ? Math.min(1, s * 1.6) : 0, color: st.accent, border: `7px solid ${st.accent}`,
              borderRadius: round ? 999 : 6, padding: round ? '34px 40px' : '10px 30px', fontFamily: 'KSerif', fontWeight: 900,
              fontSize: 64, letterSpacing: 8, whiteSpace: 'nowrap', background: 'rgba(250,244,230,.88)',
              boxShadow: '0 8px 22px rgba(0,0,0,.35)'}}>
              {m.text}
            </div>
          );
        }
        const p = appear(f, at, 10);
        return (
          <div key={i} style={{position: 'absolute', left: cx, top: cy, opacity: p, transform: `translateY(${(1 - p) * 14}px)`}}>
            <div style={{width: 16, height: 16, borderRadius: 99, background: st.accent, transform: 'translate(-50%,-50%)', boxShadow: '0 0 0 5px rgba(255,255,255,.7)'}} />
            <div style={{position: 'absolute', left: 30, top: -30, background: st.ink, color: st.bg2, fontFamily: 'KSans', fontWeight: 700,
              fontSize: 30, padding: '8px 18px', whiteSpace: 'nowrap', borderRadius: 4}}>
              {m.text}
            </div>
          </div>
        );
      })}
    </>
  );
};
