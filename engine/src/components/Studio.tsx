import React, {useContext} from 'react';
import {Img, interpolate, OffthreadVideo, random, staticFile} from 'remotion';
import {Easing} from 'remotion';
import {appear, asset, atOr, countUp, ease, fmtNum, lerp, pop, SAFE_BOTTOM, SceneProps, W} from '../lib';
import {CreditsCtx} from './Photo';

/* =============================================================================================
 * studio 风格（科技卡片）的场景库。
 * 设计规范（从参考片量出来的）：
 *   底色    深 #141417（可垫预模糊实拍 + 55% 压暗）/ 浅 #F7F7F9，场景之间深浅交替
 *   卡片    白卡 圆角 28、阴影 0 30 80 rgba(0,0,0,.16)；深卡 #222226 + 1px 白 6% 描边
 *   字      KDisplay 庞门正道标题体：大数字、大标题；KSans 思源黑体 700：正文；KMono：编号/注释/路径
 *   色      紫 #7B5CF0 强调词，浅紫 #C8B6FF 深底上的大数字，金 #E8B85A 图表对比，红 #F06A6A 负面
 *   动效    卡片从下方 60px + 透视 rotateX 10° 弹入；行逐条错开 5 帧；数字滚动；关键词紫色底条扫过
 * ============================================================================================= */

export const C = {
  dark: '#141417', light: '#F7F7F9', card: '#FFFFFF', cardD: '#222226', ink: '#121216', inkD: '#F4F4F6',
  mute: '#8B8B95', muteD: '#9C9CA6', purple: '#7B5CF0', lav: '#C8B6FF', gold: '#E8B85A', red: '#F06A6A', line: '#E6E6EC',
};
const shadowL = '0 30px 80px rgba(20,20,40,.16), 0 4px 14px rgba(20,20,40,.06)';
const shadowD = '0 30px 90px rgba(0,0,0,.55)';

/** 场景底：dark / light，可选一张预模糊的实拍图垫底 */
/** 背景始终在动：模糊实拍底慢推 + 漂移；纯色底有两团缓慢游走的光 + 细点阵（点阵是清晰细节，平台不会判糊） */
export const Stage: React.FC<{mode?: 'dark' | 'light'; blur?: string; f: number; children?: React.ReactNode}> = ({mode = 'dark', blur, f, children}) => {
  const dark = mode === 'dark';
  const t = f / 30;
  const gx1 = 22 + 9 * Math.sin(t * 0.35), gy1 = 28 + 7 * Math.cos(t * 0.29);
  const gx2 = 78 - 8 * Math.sin(t * 0.27 + 1), gy2 = 74 - 6 * Math.cos(t * 0.33 + 2);
  const glow = blur ? 0.55 : 1;
  const g1 = dark ? `rgba(123,92,240,${0.2 * glow})` : `rgba(123,92,240,${0.08 * glow})`;
  const g2 = dark ? `rgba(200,182,255,${0.09 * glow})` : `rgba(200,182,255,${0.22 * glow})`;
  const dot = dark ? 'rgba(255,255,255,.05)' : 'rgba(18,18,22,.055)';
  const step = 44, off = (f * 0.35) % step;
  return (
    <div style={{position: 'absolute', inset: 0, background: dark ? C.dark : C.light, overflow: 'hidden'}}>
      {blur && (
        <>
          <Img src={staticFile(`assets/${blur}_blur.jpg`)} style={{position: 'absolute', inset: -80, width: W + 160, height: 1240, objectFit: 'cover',
            transform: `translate(${28 * Math.sin(t * 0.3)}px, ${18 * Math.cos(t * 0.24)}px) scale(${1.08 + Math.min(f, 600) * 0.0011})`,
            opacity: dark ? 0.75 : 0.35}} />
          <div style={{position: 'absolute', inset: 0, background: dark ? 'rgba(12,12,16,.62)' : 'rgba(247,247,249,.72)'}} />
        </>
      )}
      <div style={{position: 'absolute', inset: 0,
        background: `radial-gradient(900px circle at ${gx1}% ${gy1}%, ${g1}, transparent 70%), radial-gradient(800px circle at ${gx2}% ${gy2}%, ${g2}, transparent 70%)`}} />
      <div style={{position: 'absolute', inset: -step, transform: `translate(${off}px, ${off * 0.6}px)`,
        backgroundImage: `radial-gradient(${dot} 1.6px, transparent 2px)`, backgroundSize: `${step}px ${step}px`}} />
      {children}
    </div>
  );
};

/** 卡片入场：下方 + 透视倾斜 → 弹到位 */
const useEnter = (f: number, at: number, fps: number) => {
  const s = pop(f, at, fps, 15);
  return {
    opacity: Math.min(1, s * 1.5),
    transform: `perspective(1600px) translateY(${(1 - s) * 70}px) rotateX(${(1 - s) * 12}deg) scale(${lerp(0.95, 1, s)})`,
  } as React.CSSProperties;
};

const Card: React.FC<{dark?: boolean; style?: React.CSSProperties; children?: React.ReactNode}> = ({dark, style, children}) => (
  <div style={{background: dark ? C.cardD : C.card, borderRadius: 28, boxShadow: dark ? shadowD : shadowL,
    border: dark ? '1px solid rgba(255,255,255,.07)' : undefined, overflow: 'hidden', position: 'relative', ...style}}>
    {children}
  </div>
);

const Mono: React.FC<{c?: string; size?: number; style?: React.CSSProperties; children?: React.ReactNode}> = ({c = C.purple, size = 28, style, children}) => (
  <span style={{fontFamily: 'KMono, KSans', fontWeight: 500, fontSize: size, color: c, letterSpacing: 1, ...style}}>{children}</span>
);

/** 文本里用 {花括号} 包住的部分用强调色（大标题里常用：「104 条视频」只有数字是浅紫） */
const Accent: React.FC<{text: string; color: string}> = ({text, color}) => (
  <>
    {String(text).split(/(\{[^}]*\})/).map((p, i) =>
      p.startsWith('{') ? <span key={i} style={{color}}>{p.slice(1, -1)}</span> : <span key={i}>{p}</span>,
    )}
  </>
);

/** 标签胶囊（深色半透明 / 紫色 / 白色） */
const Chip: React.FC<{text: string; tone?: 'dark' | 'purple' | 'white'; size?: number; style?: React.CSSProperties}> = ({text, tone = 'dark', size = 26, style}) => (
  <div style={{display: 'inline-flex', alignItems: 'center', gap: 10, padding: `${size * 0.32}px ${size * 0.7}px`, borderRadius: 999,
    background: tone === 'purple' ? C.purple : tone === 'white' ? '#fff' : 'rgba(18,18,22,.78)',
    color: tone === 'white' ? C.ink : '#fff', fontFamily: 'KSans', fontWeight: 700, fontSize: size, whiteSpace: 'nowrap',
    boxShadow: tone === 'white' ? '0 10px 30px rgba(0,0,0,.25)' : undefined, ...style}}>
    {text}
  </div>
);

const CheckDot: React.FC<{p: number; size?: number}> = ({p, size = 54}) => (
  <div style={{width: size, height: size, borderRadius: 99, background: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center',
    transform: `scale(${lerp(0.4, 1, Math.min(1, p))})`, opacity: Math.min(1, p * 2), flex: 'none'}}>
    <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24">
      <path d="M4 12.5 L10 18 L20 6" stroke="#fff" strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={30} strokeDashoffset={30 * (1 - Math.min(1, p))} />
    </svg>
  </div>
);

/** 图片卡：圆角大卡 + 内部慢推 + 左上角标签 + 署名；marks 用紫色框/紫色胶囊/深色标签 */
const MediaCard: React.FC<{k: string; w: number; h: number; f: number; dur: number; fps: number; chip?: string; focus?: [number, number];
  fit?: 'cover' | 'contain'; marks?: any[]; zoom?: number; dark?: boolean; video?: string}> = ({k, w, h, f, dur, fps, chip, focus = [0.5, 0.5], fit = 'cover', marks = [], zoom = 0.08, dark, video}) => {
  const credit = useContext(CreditsCtx)[video ?? k];
  const t = Math.min(1, f / Math.max(1, dur));
  return (
    <div style={{position: 'relative'}}>
      <Card dark={dark} style={{width: w, height: h, background: fit === 'contain' ? '#fff' : '#111'}}>
        {video ? (
          <OffthreadVideo src={staticFile(`clips/${video}.webm`)} muted style={{width: '100%', height: '100%', objectFit: 'cover',
            transform: `scale(${1.02 + zoom * 0.5 * ease(t)})`}} />
        ) : (
          <Img src={asset(k)} style={{width: '100%', height: '100%', objectFit: fit, padding: fit === 'contain' ? 30 : 0, boxSizing: 'border-box',
            transform: `scale(${fit === 'cover' ? 1.03 + zoom * ease(t) : 1})`, transformOrigin: `${focus[0] * 100}% ${focus[1] * 100}%`}} />
        )}
        {chip && <Chip text={chip} size={24} style={{position: 'absolute', left: 18, top: 18}} />}
        {marks.map((m, i) => {
          const at = m.atF ?? 10;
          if (m.type === 'circle') {
            const p = appear(f, at, 12);
            const rw = (m.rx ?? 0.2) * 2 * w, rh = (m.ry ?? 0.15) * 2 * h;
            return (
              <div key={i} style={{position: 'absolute', left: m.x * w - rw / 2, top: m.y * h - rh / 2, width: rw, height: rh, borderRadius: 22,
                border: `5px solid ${C.lav}`, boxShadow: `0 0 0 2px rgba(123,92,240,.5), 0 0 30px rgba(200,182,255,.45)`, opacity: p,
                transform: `scale(${lerp(1.15, 1, p)})`}} />
            );
          }
          if (m.type === 'cross') {
            // 红叉划掉整张图 + 一个说明胶囊（"没用这个"）
            const p1 = appear(f, at, 8), p2 = appear(f, at + 5, 8);
            return (
              <React.Fragment key={i}>
                <div style={{position: 'absolute', inset: 0, background: `rgba(10,10,14,${0.45 * p1})`}} />
                <svg width={w} height={h} style={{position: 'absolute', inset: 0}}>
                  {[[0.3, 0.2, 0.7, 0.8, p1], [0.7, 0.2, 0.3, 0.8, p2]].map(([x1, y1, x2, y2, p], j) => (
                    <line key={j} x1={x1 * w} y1={y1 * h} x2={(x1 + (x2 - x1) * p) * w} y2={(y1 + (y2 - y1) * p) * h}
                      stroke={C.red} strokeWidth={Math.max(14, w * 0.018)} strokeLinecap="round" />
                  ))}
                </svg>
                {m.text && <div style={{position: 'absolute', left: '50%', bottom: 26, transform: `translateX(-50%) scale(${lerp(0.6, 1, pop(f, at + 8, fps))})`,
                  opacity: appear(f, at + 8, 6)}}><Chip text={m.text} tone="white" size={30} /></div>}
              </React.Fragment>
            );
          }
          const s = pop(f, at, fps, 12);
          return (
            <div key={i} style={{position: 'absolute', left: m.x * w, top: m.y * h, transform: `translate(-50%,-50%) scale(${lerp(0.5, 1, s)})`,
              opacity: f >= at ? Math.min(1, s * 2) : 0}}>
              {m.type === 'stamp' ? (
                <div style={{display: 'flex', alignItems: 'center', gap: 14, background: '#fff', borderRadius: 999, padding: '12px 30px 12px 14px',
                  boxShadow: '0 16px 40px rgba(0,0,0,.35)'}}>
                  <CheckDot p={appear(f, at + 4, 10)} size={50} />
                  <span style={{fontFamily: 'KDisplay, KSans', fontSize: 54, color: C.ink, whiteSpace: 'nowrap'}}>{m.text}</span>
                </div>
              ) : (
                <Chip text={m.text} tone="purple" size={30} />
              )}
            </div>
          );
        })}
      </Card>
      {credit && <div style={{position: 'absolute', right: 6, bottom: -28, fontFamily: 'KSans', fontSize: 15, color: dark ? C.muteD : C.mute, whiteSpace: 'nowrap'}}>图：{credit}</div>}
    </div>
  );
};

// ------------------------------------------------------------------ hero：3D 卡片墙 + 巨型标题
const HeroScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const imgs: string[] = s.wall ?? [];
  const words: string[] = s.tiles ?? [];
  const at = atOr(s, 6);
  const tiles = Array.from({length: 24}, (_, i) => i);
  const drift = f * 0.9;
  return (
    <Stage mode="dark" blur={s.blur} f={f}>
      <div style={{position: 'absolute', left: -500, top: -420, width: 2900, height: 1900, transform: `perspective(2200px) rotateX(38deg) rotateZ(-14deg) translateX(${-drift}px)`,
        transformOrigin: '50% 50%', display: 'grid', gridTemplateColumns: 'repeat(6, 440px)', gap: 36, opacity: 0.55}}>
        {tiles.map((i) => {
          const key = imgs.length ? imgs[i % imgs.length] : null;
          const useImg = key && random(`h${i}`) > 0.35;
          const light = random(`l${i}`) > 0.5;
          return (
            <div key={i} style={{height: 260, borderRadius: 22, overflow: 'hidden', background: light ? '#ECECF0' : '#26262B', boxShadow: '0 20px 50px rgba(0,0,0,.5)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box'}}>
              {useImg ? <Img src={asset(key!)} style={{width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10}} /> : (
                <span style={{fontFamily: 'KDisplay, KSans', fontSize: 64, color: light ? C.ink : C.lav, textAlign: 'center', lineHeight: 1.1}}>
                  {words.length ? words[i % words.length] : ''}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 45%, rgba(20,20,23,.35) 0%, rgba(20,20,23,.88) 75%)'}} />
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 58, color: C.inkD, opacity: appear(f, at - 4, 10), letterSpacing: 2}}>
          <Accent text={s.kicker ?? ''} color={C.lav} />
        </div>
        <div style={{fontFamily: 'KDisplay, KSans', fontSize: s.size ?? 230, color: '#fff', lineHeight: 1.05, marginTop: 20, whiteSpace: 'nowrap',
          transform: `scale(${lerp(1.25, 1, pop(f, at, fps, 14))})`, opacity: f >= at ? 1 : 0}}>
          <Accent text={s.title ?? ''} color={C.lav} />
        </div>
        {s.badge && (() => {
          const ba = atOr(s.badge, at + 30); const bp = pop(f, ba, fps, 12);
          return (
            <div style={{marginTop: 34, opacity: f >= ba ? Math.min(1, bp * 2) : 0, transform: `scale(${lerp(0.5, 1, bp)})`}}>
              <div style={{display: 'flex', alignItems: 'center', gap: 14, background: '#fff', borderRadius: 999, padding: '12px 32px 12px 14px', boxShadow: '0 16px 40px rgba(0,0,0,.45)'}}>
                <CheckDot p={appear(f, ba + 4, 10)} size={48} />
                <span style={{fontFamily: 'KDisplay, KSans', fontSize: 50, color: C.ink, whiteSpace: 'nowrap'}}>{s.badge.text}</span>
              </div>
            </div>
          );
        })()}
      </div>
    </Stage>
  );
};

// ------------------------------------------------------------------ photo：左文右图（或整幅大图卡）
const PhotoScene: React.FC<SceneProps> = ({s, f, dur, fps}) => {
  const mode = s.bg ?? 'light';
  const dark = mode === 'dark';
  const enter = useEnter(f, 2, fps);
  if (!s.title && !s.name) {
    // 有章节胶囊栏时，从 130px 往下排，别顶到胶囊和台标
    const top0 = typeof s.tab === 'number' ? 130 : 60;
    const hMax = SAFE_BOTTOM - top0 - 30;
    const h = Math.min(hMax, Math.round(1480 * (s.ratio ?? 9 / 16)));
    const w = Math.round(Math.min(1480, h / (s.ratio ?? 9 / 16)));
    return (
      <Stage mode={mode} blur={dark ? s.img ?? s.video : undefined} f={f}>
        <div style={{position: 'absolute', left: (1920 - w) / 2, top: Math.max(top0, top0 + (hMax - h) / 2), ...enter}}>
          <MediaCard k={s.img} w={w} h={h} f={f} dur={dur} fps={fps} chip={s.caption} focus={s.focus} fit={s.fit} marks={s.marks} zoom={s.zoom} dark={dark} video={s.video} />
        </div>
      </Stage>
    );
  }
  const tp = (d: number) => appear(f, atOr(s, 6) + d, 12);
  const ink = dark ? C.inkD : C.ink;
  return (
    <Stage mode={mode} blur={dark ? s.img ?? s.video : undefined} f={f}>
      <div style={{position: 'absolute', left: 120, top: 0, width: 700, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>
        {s.kicker && <div style={{opacity: tp(0)}}><Mono size={28}>{s.kicker}</Mono></div>}
        {s.name && <div style={{fontFamily: 'KDisplay, KSans', fontSize: s.nameSize ?? 120, color: ink, lineHeight: 1.05, marginTop: 10, opacity: tp(2),
          transform: `translateY(${(1 - tp(2)) * 20}px)`}}>{s.name}</div>}
        {s.title && <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: s.titleSize ?? 56, color: ink, lineHeight: 1.35, marginTop: 26, opacity: tp(6),
          whiteSpace: 'pre-line'}}><Accent text={s.title} color={C.purple} /></div>}
        {s.note && <div style={{marginTop: 26, opacity: tp(10), whiteSpace: 'pre-line', lineHeight: 1.6}}><Mono c={dark ? C.muteD : C.mute} size={26}>{s.note}</Mono></div>}
      </div>
      <div style={{position: 'absolute', left: 860, top: 150, ...enter}}>
        <MediaCard k={s.img} w={960} h={Math.round(960 * (s.ratio ?? 9 / 16))} f={f} dur={dur} fps={fps} chip={s.caption} focus={s.focus}
          fit={s.fit} marks={s.marks} zoom={s.zoom} dark={dark} video={s.video} />
      </div>
    </Stage>
  );
};

// ------------------------------------------------------------------ number：模糊底 + 巨型数字
const NumberScene: React.FC<SceneProps> = ({s, f, dur, fps}) => {
  const at = atOr(s, 8);
  const v = countUp(f, at, s.value ?? 0, s.count ?? 24, s.from ?? 0);
  const pp = pop(f, at, fps, 13);
  const big = s.text ?? `${s.prefix ?? ''}${s.sep === false ? v.toFixed(s.decimals ?? 0) : fmtNum(v, s.decimals ?? 0)}`;
  const label = (
    <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 46, color: 'rgba(244,244,246,.72)', opacity: appear(f, 4, 12)}}>
      <Accent text={s.label ?? ''} color={C.lav} />
    </div>
  );
  const num = (
    <div style={{display: 'flex', alignItems: 'baseline', gap: 18, marginTop: 8, opacity: f >= at ? Math.max(s.text ? 0.12 : 0, Math.min(1, pp * 2)) : s.text ? 0.12 * appear(f, 4, 12) : 0,
      transform: `scale(${lerp(0.8, 1, pp)})`, transformOrigin: s.img ? 'left center' : 'center'}}>
      <span style={{fontFamily: 'KDisplay, KSans', fontSize: s.size ?? (s.img ? 230 : 280), color: s.img ? '#fff' : C.lav, lineHeight: 1, whiteSpace: 'nowrap'}}>{big}</span>
      {s.suffix && <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 64, color: '#fff'}}>{s.suffix}</span>}
    </div>
  );
  const sub = s.sub && <div style={{marginTop: 22, opacity: appear(f, atOr(s.subAt, 8), 12)}}><Mono c={C.muteD} size={28}>{s.sub}</Mono></div>;
  return (
    <Stage mode="dark" blur={s.img ?? s.blur} f={f}>
      {s.img ? (
        <>
          <div style={{position: 'absolute', left: 120, top: 170, ...useEnter(f, 2, fps)}}>
            <MediaCard k={s.img} w={760} h={500} f={f} dur={dur} fps={fps} chip={s.caption} fit={s.fit} />
          </div>
          <div style={{position: 'absolute', left: 960, right: 60, top: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>
            {label}{num}{sub}
          </div>
        </>
      ) : (
        <div style={{position: 'absolute', inset: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
          {label}{num}{sub}
        </div>
      )}
    </Stage>
  );
};

// ------------------------------------------------------------------ sheet：小票卡（逐行 + 合计）
const SheetScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const rows: any[] = s.rows ?? [];
  const enter = useEnter(f, 2, fps);
  // 行少时卡片放大、上下居中，不留一大片空白
  const k = rows.length + (s.total ? 1 : 0) <= 2 ? 1.3 : rows.length + (s.total ? 1 : 0) === 3 ? 1.12 : 1;
  const w = 900 * k;
  return (
    <Stage mode="light" blur={s.blur} f={f}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 120, bottom: 1080 - SAFE_BOTTOM + 10, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <div style={{width: w, ...enter}}>
        <Card style={{padding: `${34 * k}px ${48 * k}px ${28 * k}px`}}>
          <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 44 * k, color: C.ink}}>{s.title}</div>
          {s.sub && <div style={{marginTop: 8}}><Mono c={C.mute} size={24 * k}>{s.sub}</Mono></div>}
          <div style={{borderTop: `2px dashed ${C.line}`, margin: '20px 0 16px'}} />
          <div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
            {rows.map((r, i) => {
              const a = atOr(r, 10 + i * 14);
              const p = appear(f, a, 12);
              return (
                <div key={i} style={{display: 'flex', alignItems: 'center', background: '#F5F5F8', borderRadius: 18, padding: `${20 * k}px ${26 * k}px`, opacity: Math.max(0.18, p),
                  transform: `translateY(${(1 - p) * 24}px)`}}>
                  <Mono c={C.purple} size={26 * k} style={{width: 56 * k}}>{String(i + 1).padStart(2, '0')}</Mono>
                  <div style={{flex: 1, whiteSpace: 'nowrap'}}>
                    <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 36 * k, color: C.ink}}>{r.k}</div>
                    {r.sub && <Mono c={C.mute} size={22 * k}>{r.sub}</Mono>}
                  </div>
                  <div style={{fontFamily: 'KDisplay, KSans', fontSize: 64 * k, color: C.ink, whiteSpace: 'nowrap', marginLeft: 24}}>{r.v}</div>
                </div>
              );
            })}
          </div>
          {s.total && (() => {
            const a = atOr(s.total, 10 + rows.length * 14 + 10);
            const pp = pop(f, a, fps, 13);
            return (
              <>
                <div style={{borderTop: `2px dashed ${C.line}`, margin: '20px 0 10px'}} />
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', opacity: f >= a ? 1 : 0.15}}>
                  <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 36 * k, color: '#55555E'}}>{s.total.k}</span>
                  <span style={{fontFamily: 'KDisplay, KSans', fontSize: 96 * k, color: C.purple, transform: `scale(${lerp(0.7, 1, pp)})`, transformOrigin: 'right center'}}>
                    {s.total.v}
                  </span>
                </div>
              </>
            );
          })()}
        </Card>
      </div>
      </div>
    </Stage>
  );
};

// ------------------------------------------------------------------ compare：图表卡（深底）
const CompareScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const items: any[] = s.items ?? [];
  const max = s.max ?? Math.max(...items.map((i) => i.value));
  const enter = useEnter(f, 2, fps);
  const cw = 1400, chH = 290, base = 590;
  const colW = 190, gap = 260;
  const total = items.length * colW + (items.length - 1) * gap;
  const x0 = (cw - total) / 2 + 120;
  return (
    <Stage mode="dark" blur={s.blur} f={f}>
      <div style={{position: 'absolute', left: (1920 - cw) / 2, top: 150, ...enter}}>
        <Card dark style={{width: cw, height: 700, background: 'rgba(34,34,38,.92)'}}>
          <div style={{position: 'absolute', left: 56, top: 48}}>
            {s.kicker && <Mono c={C.lav} size={26}>{s.kicker}</Mono>}
            <div style={{fontFamily: 'KDisplay, KSans', fontSize: 72, color: '#fff', marginTop: 8, whiteSpace: 'pre-line', lineHeight: 1.1}}>{String(s.title ?? '').replace(/\n/g, ' ')}</div>
            {s.note && <div style={{marginTop: 10}}><Mono c={C.muteD} size={24}>{s.note}</Mono></div>}
          </div>
          <div style={{position: 'absolute', left: 80, right: 80, top: base, height: 3, background: 'rgba(255,255,255,.18)'}} />
          {items.map((it, i) => {
            const at = atOr(it, 10 + i * 20);
            const g = appear(f, at, 20);
            const hgt = (it.value / max) * chH * g;
            const x = x0 + i * (colW + gap);
            const col = it.win ? C.lav : '#8C8478';
            return (
              <React.Fragment key={i}>
                <div style={{position: 'absolute', left: x, width: colW, top: base - hgt, height: hgt, background: col, borderRadius: '10px 10px 0 0'}} />
                <div style={{position: 'absolute', left: x - 80, width: colW + 160, top: base - hgt - 112, textAlign: 'center', opacity: g}}>
                  <span style={{fontFamily: 'KDisplay, KSans', fontSize: 92, color: it.win ? C.lav : '#fff'}}>{fmtNum(countUp(f, at, it.value, 20), it.decimals ?? 1)}</span>
                  <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 40, color: '#fff', marginLeft: 6}}>{it.suffix ?? ''}</span>
                </div>
                <div style={{position: 'absolute', left: x - 60, width: colW + 120, top: base + 22, textAlign: 'center', opacity: appear(f, 6 + i * 3, 10)}}>
                  <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 38, color: '#fff'}}>{it.label}</div>
                  {it.badge && <div style={{marginTop: 4, opacity: appear(f, at + 16, 10)}}><Mono c={it.win ? C.lav : C.muteD} size={22}>{it.badge}</Mono></div>}
                </div>
              </React.Fragment>
            );
          })}
          {s.delta && (() => {
            const at = atOr(s.delta, 60);
            const sp = pop(f, at, fps, 12);
            return (
              <div style={{position: 'absolute', right: 70, top: 70, opacity: f >= at ? 1 : 0, transform: `scale(${lerp(0.6, 1, sp)})`, transformOrigin: 'right top'}}>
                <Chip text={String(s.delta.text).replace(/\n/g, ' ')} tone="purple" size={34} />
              </div>
            );
          })()}
        </Card>
      </div>
    </Stage>
  );
};

// ------------------------------------------------------------------ cores：两张卡（大核 vs 小核阵列）
const CoresScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const panels = [s.left, s.right];
  return (
    <Stage mode="dark" blur={s.blur} f={f}>
      {panels.map((pn: any, k: number) => {
        const at = atOr(pn, 8 + k * 40);
        const on = appear(f, at, 14);
        const vis = lerp(0.25 * appear(f, 2, 12), 1, on);
        const x = k === 0 ? 110 : 990, w = 820, h = 690;
        const n = pn.count;
        const big = n <= 8;
        const cols = big ? 3 : 32, cell = big ? 160 : 18, gap = big ? 26 : 5;
        const rows = Math.ceil(n / cols);
        const gw = cols * cell + (cols - 1) * gap;
        return (
          <div key={k} style={{position: 'absolute', left: x, top: 150, opacity: vis, transform: `translateY(${(1 - on) * 16}px)`}}>
            <Card dark style={{width: w, height: h}}>
              {pn.hint && (() => {
                const ha = atOr(pn.hint, at + 30); const hp = pop(f, ha, fps, 12);
                return <div style={{position: 'absolute', right: 40, top: 44, opacity: f >= ha ? Math.min(1, hp * 2) : 0, transform: `scale(${lerp(0.5, 1, hp)})`, transformOrigin: 'right top'}}>
                  <Chip text={pn.hint.text} tone={big ? 'white' : 'purple'} size={32} /></div>;
              })()}
              <div style={{position: 'absolute', left: 48, top: 40}}>
                <Mono c={C.lav} size={26}>{String(k + 1).padStart(2, '0')} · {pn.tag ?? (big ? 'FEW BIG CORES' : 'MANY SMALL CORES')}</Mono>
                <div style={{fontFamily: 'KDisplay, KSans', fontSize: 64, color: '#fff', marginTop: 6}}>{pn.label}</div>
              </div>
              <div style={{position: 'absolute', top: 190, left: (w - gw) / 2, width: gw, height: rows * cell + (rows - 1) * gap}}>
                {Array.from({length: n}, (_, i) => {
                  const r = Math.floor(i / cols), c = i % cols;
                  const t0 = big ? at + 8 + i * 5 : at + 8 + (r + c) * 0.35;
                  const lit = appear(f, t0, big ? 8 : 5);
                  return (
                    <div key={i} style={{position: 'absolute', left: c * (cell + gap), top: r * (cell + gap), width: cell, height: cell,
                      borderRadius: big ? 22 : 4, background: lit > 0.02 ? (big ? '#fff' : C.lav) : 'rgba(255,255,255,.06)', opacity: lerp(0.5, 1, lit),
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'KSans', fontWeight: 700, fontSize: 40, color: C.ink,
                      boxShadow: lit > 0.5 && !big ? `0 0 8px rgba(200,182,255,.5)` : undefined}}>
                      {big && lit > 0.5 ? '核' : ''}
                    </div>
                  );
                })}
              </div>
              <div style={{position: 'absolute', left: 48, right: 48, bottom: 40, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between'}}>
                <div>
                  <span style={{fontFamily: 'KDisplay, KSans', fontSize: 120, color: big ? '#fff' : C.lav, lineHeight: 1}}>{Math.round(countUp(f, at + 8, n, big ? 30 : 16))}</span>
                  <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 40, color: '#fff', marginLeft: 10}}>{pn.unit ?? '个核心'}</span>
                </div>
                <Mono c={C.muteD} size={24} style={{maxWidth: 380, textAlign: 'right'}}>{pn.sub}</Mono>
              </div>
            </Card>
          </div>
        );
      })}
    </Stage>
  );
};

// ------------------------------------------------------------------ twin：两个 Mac 窗口 → 同一种活
const sky = (u: number, v: number) => {
  const sun = Math.hypot(u - 0.72, v - 0.3) < 0.11;
  const m1 = v > 0.55 + 0.12 * Math.sin(u * 7.0), m2 = v > 0.68 + 0.06 * Math.sin(u * 13 + 1);
  if (v > 0.86) return `hsl(${95 + u * 20}, 38%, ${34 + 6 * Math.sin(u * 40)}%)`;
  if (m2) return `hsl(150, 26%, ${30 + v * 10}%)`;
  if (m1) return `hsl(250, 22%, ${44 + v * 8}%)`;
  if (sun) return 'hsl(40, 95%, 66%)';
  const k = Math.min(1, v / 0.62);
  return `hsl(${250 - k * 220}, ${55 + k * 25}%, ${62 + k * 16}%)`;
};
/** 鼠标光标：从 from 移到 to，at 帧点击（按下缩小 + 点击波纹） */
export const Cursor: React.FC<{f: number; at: number; from: [number, number]; to: [number, number]}> = ({f, at, from, to}) => {
  const p = interpolate(f, [at - 16, at - 2], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
  const x = lerp(from[0], to[0], p), y = lerp(from[1], to[1], p);
  const press = f >= at && f < at + 5 ? 0.82 : 1;
  const ring = appear(f, at, 12);
  if (f < at - 22 || f > at + 24) return null;
  return (
    <div style={{position: 'absolute', left: x, top: y, pointerEvents: 'none', zIndex: 5}}>
      {f >= at && <div style={{position: 'absolute', left: -30, top: -30, width: 60, height: 60, borderRadius: 99, border: `3px solid ${C.lav}`,
        transform: `scale(${lerp(0.3, 1.4, ring)})`, opacity: 1 - ring}} />}
      <svg width={34} height={40} viewBox="0 0 17 20" style={{transform: `scale(${press})`, transformOrigin: '0 0', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.5))'}}>
        <path d="M1 1 L1 16 L5 12.5 L8 19 L10.5 18 L7.6 11.6 L13 11.6 Z" fill="#fff" stroke="#111" strokeWidth={1.2} strokeLinejoin="round" />
      </svg>
    </div>
  );
};
const Win: React.FC<{title: string; w: number; h: number; run?: {at: number; f: number}; children?: React.ReactNode}> = ({title, w, h, run, children}) => (
  <Card dark style={{width: w, height: h}}>
    <div style={{height: 60, display: 'flex', alignItems: 'center', gap: 10, padding: '0 22px', borderBottom: '1px solid rgba(255,255,255,.06)'}}>
      {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => <div key={c} style={{width: 16, height: 16, borderRadius: 99, background: c}} />)}
      <Mono c={C.muteD} size={22} style={{marginLeft: 14}}>{title}</Mono>
      {run && (
        <div style={{marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, padding: '6px 16px', borderRadius: 10,
          background: run.f >= run.at ? C.purple : 'rgba(255,255,255,.08)', color: '#fff', fontFamily: 'KSans', fontWeight: 700, fontSize: 22}}>
          {run.f >= run.at ? '● 运行中' : '▶ 运行'}
        </div>
      )}
    </div>
    <div style={{position: 'relative', height: h - 60}}>{children}</div>
    {run && <Cursor f={run.f} at={run.at} from={[w * 0.45, h * 0.8]} to={[w - 80, 30]} />}
  </Card>
);
const TwinScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const L = s.left, R = s.right;
  const atL = atOr(L, 8), atR = atOr(R, 60);
  const cols = 32, rows = 18, cell = 22;
  const panel = (k: number, at: number, side: any, body: React.ReactNode) => {
    const on = appear(f, at, 14);
    const vis = lerp(0.25 * appear(f, 2, 12), 1, on);
    return (
      <div style={{position: 'absolute', left: k === 0 ? 120 : 990, top: 160, opacity: vis, transform: `perspective(1600px) translateY(${(1 - on) * 30}px) rotateX(${(1 - on) * 8}deg)`}}>
        <Win title={side.file ?? side.label} w={810} h={500} run={k === 1 && side.run !== false ? {at, f} : undefined}>{f >= at ? body : null}</Win>
        <div style={{marginTop: 30, display: 'flex', alignItems: 'baseline', gap: 18, opacity: appear(f, at + 16, 12)}}>
          <span style={{fontFamily: 'KDisplay, KSans', fontSize: 56, color: '#fff'}}>{side.label}</span>
          <span style={{fontFamily: 'KMono, KSans', fontSize: 30, color: C.inkD}}>
            {String(side.eq ?? '').split(/([×+])/).map((t: string, i: number) => (t === '×' || t === '+' ? (
              <span key={i} style={{color: C.lav, fontWeight: 700, margin: '0 6px', fontSize: 38}}>{t}</span>) : <span key={i}>{t}</span>))}
          </span>
        </div>
      </div>
    );
  };
  const pixels = (
    <div style={{position: 'absolute', left: (810 - cols * cell) / 2, top: (460 - rows * cell) / 2}}>
      {Array.from({length: cols * rows}, (_, i) => {
        const r = Math.floor(i / cols), c = i % cols;
        const on = appear(f, atL + 6 + (r + c) * 0.22, 4);
        return <div key={i} style={{position: 'absolute', left: c * cell, top: r * cell, width: cell - 2, height: cell - 2, borderRadius: 3, background: sky(c / cols, r / rows), opacity: on}} />;
      })}
    </div>
  );
  const nums = Array.from({length: 8 * 6}, (_, i) => {
    const r = Math.floor(i / 8), c = i % 8;
    const at = atR + 6 + (r + c) * 0.6;
    const roll = f < at + 14 ? random(`n${i}-${Math.floor(f / 2)}`) : random(`n${i}`);
    const hot = Math.sin((f - at) * 0.25 + c * 0.9 + r * 0.4) > 0.6 && f > at + 14;
    return (
      <div key={i} style={{position: 'absolute', left: 40 + c * 92, top: 40 + r * 64, width: 84, textAlign: 'center', fontFamily: 'KMono', fontSize: 28,
        color: hot ? C.lav : 'rgba(244,244,246,.75)', opacity: appear(f, at, 6), fontWeight: hot ? 700 : 400}}>
        {(roll * 2 - 1).toFixed(2)}
      </div>
    );
  });
  const sAt = s.stamp ? atOr(s.stamp, 140) : 1e9;
  // 印章放在两个窗口中间偏上
  const sp = pop(f, sAt, fps, 12);
  return (
    <Stage mode="dark" blur={s.blur} f={f}>
      {panel(0, atL, L, pixels)}
      {panel(1, atR, R, nums)}
      {f >= sAt && (
        <div style={{position: 'absolute', left: W / 2, top: 420, transform: `translate(-50%,-50%) scale(${lerp(0.5, 1, sp)})`, opacity: Math.min(1, sp * 2)}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 18, background: '#fff', borderRadius: 999, padding: '18px 44px 18px 20px', boxShadow: '0 24px 60px rgba(0,0,0,.5)'}}>
            <CheckDot p={appear(f, sAt + 4, 10)} size={64} />
            <span style={{fontFamily: 'KDisplay, KSans', fontSize: 76, color: C.ink, whiteSpace: 'nowrap'}}>{s.stamp.text}</span>
          </div>
        </div>
      )}
    </Stage>
  );
};

// ------------------------------------------------------------------ split：白底大图卡劈开
const SplitScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const at = atOr(s, 40);
  const p = appear(f, at, 16);
  const w = 1440, h = Math.round(w * (s.ratio ?? 251 / 800));
  const gap = 70 * p;
  const enter = useEnter(f, 2, fps);
  const credit = useContext(CreditsCtx)[s.img];
  const half = (k: number) => (
    <div style={{position: 'absolute', left: 0, top: k === 0 ? -gap / 2 : h / 2 + gap / 2, width: w, height: h / 2, overflow: 'hidden', background: '#fff', borderRadius: k ? '0 0 20px 20px' : '20px 20px 0 0'}}>
      <Img src={asset(s.img)} style={{position: 'absolute', left: 30, top: k === 0 ? 20 : -h / 2 + 20, width: w - 60, height: h - 40, objectFit: 'contain'}} />
      <div style={{position: 'absolute', right: 22, top: 18, opacity: appear(f, at + 8 + k * 5, 10)}}>
        <Chip text={(s.labels ?? ['GPU 1', 'GPU 2'])[k]} tone={k ? 'dark' : 'purple'} size={28} />
      </div>
    </div>
  );
  return (
    <Stage mode="light" f={f}>
      <div style={{position: 'absolute', left: 120, top: 140}}>
        {s.kicker && <Mono size={26}>{s.kicker}</Mono>}
        <div style={{fontFamily: 'KDisplay, KSans', fontSize: 84, color: C.ink, marginTop: 6}}><Accent text={s.title ?? ''} color={C.purple} /></div>
        {s.note && <div style={{marginTop: 4}}><Mono c={C.mute} size={24}>{s.note}</Mono></div>}
      </div>
      <div style={{position: 'absolute', left: (1920 - w) / 2, top: 410 - gap / 2, width: w, height: h + gap, ...enter}}>
        <div style={{position: 'absolute', inset: 0, borderRadius: 24, boxShadow: shadowL}} />
        {half(0)}
        {half(1)}
        <svg width={w + 80} height={10} style={{position: 'absolute', left: -40, top: h / 2 + gap / 2 - 5, overflow: 'visible', opacity: f >= at - 10 ? 1 : 0}}>
          <line x1={0} y1={5} x2={(w + 80) * appear(f, at - 10, 10)} y2={5} stroke={C.purple} strokeWidth={4} strokeDasharray="18 12" />
        </svg>
      </div>
      {credit && <div style={{position: 'absolute', right: (1920 - w) / 2, top: 410 + h + gap / 2 + 18, fontFamily: 'KSans', fontSize: 15, color: C.mute}}>图：{credit}</div>}
    </Stage>
  );
};

// ------------------------------------------------------------------ title：章节大字（深底）
const TitleScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const at = atOr(s, 4);
  const pp = pop(f, at, fps, 14);
  return (
    <Stage mode="dark" blur={s.video ? undefined : s.blur} f={f}>
      {s.video && (
        <>
          <OffthreadVideo src={staticFile(`clips/${s.video}.webm`)} muted style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}} />
          <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 50%, rgba(14,14,18,.55), rgba(14,14,18,.85))'}} />
        </>
      )}
      <div style={{position: 'absolute', inset: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
        {s.kicker && <div style={{opacity: appear(f, at - 4, 10)}}><Mono c={C.lav} size={30}>{s.kicker}</Mono></div>}
        <div style={{fontFamily: 'KDisplay, KSans', fontSize: s.size ?? 170, color: '#fff', marginTop: 16, lineHeight: 1.05, whiteSpace: 'nowrap',
          transform: `scale(${lerp(1.2, 1, pp)})`, opacity: f >= at ? 1 : 0}}>
          <Accent text={s.title ?? ''} color={C.lav} />
        </div>
        {s.sub && <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 40, color: 'rgba(244,244,246,.6)', marginTop: 24, opacity: appear(f, at + 10, 12)}}>{s.sub}</div>}
      </div>
    </Stage>
  );
};

// ------------------------------------------------------------------ end：清单卡 + 点题
const EndScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const items: any[] = s.items ?? [];
  const enter = useEnter(f, 2, fps);
  return (
    <Stage mode="light" blur={s.blur} f={f}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 1080 - SAFE_BOTTOM, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
        <div style={enter}>
          <Card style={{width: 1100, padding: '46px 56px'}}>
            <Mono size={26}>{s.kicker ?? '三句话记住'}</Mono>
            <div style={{display: 'flex', flexDirection: 'column', gap: 22, marginTop: 26}}>
              {items.map((it, i) => {
                const a = atOr(it, 14 + i * 18);
                const p = appear(f, a, 12);
                return (
                  <div key={i} style={{display: 'flex', alignItems: 'center', gap: 26, background: p > 0.5 ? '#F3F0FF' : '#F5F5F8', borderRadius: 18, padding: '20px 26px',
                    opacity: lerp(0.35, 1, p) * appear(f, 6 + i * 4, 10)}}>
                    <CheckDot p={appear(f, a + 2, 10)} size={52} />
                    <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 46, color: C.ink}}><Accent text={it.text} color={C.purple} /></span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
        {s.line && (
          <div style={{marginTop: 54, fontFamily: 'KDisplay, KSans', fontSize: 78, color: C.ink, opacity: appear(f, atOr(s.line, 90), 14),
            transform: `translateY(${(1 - appear(f, atOr(s.line, 90), 14)) * 20}px)`}}>
            <Accent text={s.line.text} color={C.purple} />
          </div>
        )}
      </div>
    </Stage>
  );
};

// ------------------------------------------------------------------ grid：照片墙快速逐张弹出（看图识物、案例墙）
const GridScene: React.FC<SceneProps> = ({s, f, fps}) => {
  const items: any[] = s.items ?? [];
  const cols = s.cols ?? 4;
  const rows = Math.ceil(items.length / cols);
  // 一排且不超过 3 张时放大，整组上下居中，别在下面留半屏空白
  const big = rows === 1 && items.length <= 3;
  const tw = big ? 520 : 390, th = big ? 330 : 250, gap = big ? 34 : 26;
  const gw = Math.min(cols, items.length) * tw + (Math.min(cols, items.length) - 1) * gap;
  const head = s.title ? 160 : s.kicker ? 60 : 0;
  const top0 = big ? Math.round((120 + SAFE_BOTTOM - (head + th)) / 2) : 120;
  const at = atOr(s, 6);
  const step = s.step ?? 4;
  return (
    <Stage mode={s.bg ?? 'dark'} f={f}>
      <div style={{position: 'absolute', left: (1920 - gw) / 2, top: top0}}>
        {s.kicker && <div style={{opacity: appear(f, 2, 10)}}><Mono c={C.lav} size={26}>{s.kicker}</Mono></div>}
        {s.title && <div style={{fontFamily: 'KDisplay, KSans', fontSize: 72, color: '#fff', marginTop: 6, opacity: appear(f, 4, 10)}}><Accent text={s.title} color={C.lav} /></div>}
      </div>
      <div style={{position: 'absolute', left: (1920 - gw) / 2, top: big ? top0 + head : 280, width: gw, height: rows * th + (rows - 1) * gap}}>
        {items.map((it, i) => {
          const a = atOr(it, at + i * step);
          const sp = pop(f, a, fps, 14);
          const r = Math.floor(i / cols), c = i % cols;
          const lab = appear(f, a + 6, 8);
          return (
            <div key={i} style={{position: 'absolute', left: c * (tw + gap), top: r * (th + gap), width: tw, height: th, opacity: Math.min(1, sp * 1.6),
              transform: `perspective(1200px) translateY(${(1 - sp) * 40}px) rotateX(${(1 - sp) * 18}deg) scale(${lerp(0.9, 1, sp)})`}}>
              <Card dark style={{width: tw, height: th}}>
                <Img src={asset(it.img)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
                <div style={{position: 'absolute', left: 14, bottom: 14, opacity: lab}}><Chip text={it.label} size={26} /></div>
                {it.guess && <div style={{position: 'absolute', right: 14, top: 14, opacity: appear(f, atOr(s.guessAt, a + 14), 8)}}>
                  <Chip text={it.guess} tone={it.ok === false ? 'white' : 'purple'} size={22} /></div>}
              </Card>
            </div>
          );
        })}
      </div>
      {s.note && <div style={{position: 'absolute', right: (1920 - gw) / 2, top: big ? top0 + head - 50 : 230, opacity: appear(f, 10, 10)}}><Mono c={C.muteD} size={24}>{s.note}</Mono></div>}
    </Stage>
  );
};

// ------------------------------------------------------------------ days：按天走的进度条（训练了几天、项目周期）
const DaysScene: React.FC<SceneProps> = ({s, f, dur, fps}) => {
  const n = s.days ?? 6;
  const at = atOr(s, 4);
  const end = atOr(s.done, Math.max(at + 30, dur - 24));
  const prog = interpolate(f, [at, end], [0, n], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const W0 = 1500, segW = (W0 - (n - 1) * 14) / n;
  const pp = pop(f, end, fps, 12);
  const gpus: string[] = s.gpus ?? ['GPU 1 · GTX 580', 'GPU 2 · GTX 580'];
  return (
    <Stage mode="dark" blur={s.blur} f={f}>
      <div style={{position: 'absolute', left: (1920 - W0) / 2, top: 190, width: W0}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', opacity: appear(f, 2, 10)}}>
          <div>
            {s.kicker && <Mono c={C.lav} size={26}>{s.kicker}</Mono>}
            <div style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 46, color: '#fff', marginTop: 6}}>{s.title}</div>
          </div>
          <div style={{display: 'flex', alignItems: 'baseline', gap: 10}}>
            <span style={{fontFamily: 'KDisplay, KSans', fontSize: 200, color: f >= end ? C.lav : '#fff', lineHeight: 0.9,
              transform: `scale(${f >= end ? lerp(1.2, 1, pp) : 1})`, display: 'inline-block', transformOrigin: 'right bottom'}}>
              {f >= end ? (s.text ?? n) : Math.min(n, Math.floor(prog) + 1)}
            </span>
            <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 56, color: '#fff'}}>{s.unit ?? '天'}</span>
          </div>
        </div>
        <div style={{display: 'flex', gap: 14, marginTop: 40}}>
          {Array.from({length: n}, (_, i) => {
            const fill = Math.max(0, Math.min(1, prog - i));
            return (
              <div key={i} style={{width: segW}}>
                <div style={{height: 46, borderRadius: 12, background: 'rgba(255,255,255,.08)', overflow: 'hidden'}}>
                  <div style={{width: `${fill * 100}%`, height: '100%', background: `linear-gradient(90deg, ${C.purple}, ${C.lav})`}} />
                </div>
                <div style={{marginTop: 12, textAlign: 'center'}}><Mono c={fill > 0 ? C.inkD : '#5A5A63'} size={24}>DAY {i + 1}</Mono></div>
              </div>
            );
          })}
        </div>
        <div style={{display: 'flex', gap: 22, marginTop: 56, justifyContent: 'center'}}>
          {gpus.map((g, i) => {
            const pulse = f >= at && f < end ? 0.65 + 0.35 * Math.abs(Math.sin((f + i * 9) * 0.18)) : f >= end ? 1 : 0.4;
            return (
              <div key={i} style={{display: 'flex', alignItems: 'center', gap: 14, padding: '14px 26px', borderRadius: 999, background: 'rgba(255,255,255,.06)',
                border: '1px solid rgba(255,255,255,.08)', opacity: appear(f, 6 + i * 4, 10)}}>
                <div style={{width: 16, height: 16, borderRadius: 99, background: C.lav, opacity: pulse, boxShadow: `0 0 14px rgba(200,182,255,${pulse})`}} />
                <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 30, color: '#fff'}}>{g}</span>
              </div>
            );
          })}
        </div>
      </div>
    </Stage>
  );
};

export const STUDIO: Record<string, React.FC<SceneProps>> = {
  grid: GridScene, days: DaysScene,
  hero: HeroScene, photo: PhotoScene, number: NumberScene, sheet: SheetScene, compare: CompareScene,
  cores: CoresScene, twin: TwinScene, split: SplitScene, title: TitleScene, end: EndScene,
};

/** 常驻层：右上角台标 + 顶部章节胶囊 */
export const StudioChrome: React.FC<{brand?: {text: string; tag?: string}; tabs?: string[]; tab?: number; light: boolean; f: number}> = ({brand, tabs, tab, light}) => (
  <>
    {brand && (
      <div style={{position: 'absolute', right: 56, top: 44, display: 'flex', alignItems: 'center', gap: 10}}>
        <span style={{fontFamily: 'KCap, KSans', fontSize: 50, color: light ? C.ink : '#fff', letterSpacing: 1}}>{brand.text}</span>
        {brand.tag && <span style={{fontFamily: 'KDisplay, KSans', fontSize: 34, color: '#fff', background: C.purple, borderRadius: 12, padding: '4px 14px'}}>{brand.tag}</span>}
      </div>
    )}
    {tabs && typeof tab === 'number' && (
      <div style={{position: 'absolute', left: 90, top: 42, display: 'flex', gap: 14}}>
        {tabs.map((t, i) => {
          const on = i === tab;
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 12, height: 66, padding: '0 30px', borderRadius: 999,
              background: on ? (light ? C.ink : '#fff') : light ? '#EDEDF1' : 'rgba(255,255,255,.07)',
              boxShadow: on ? '0 10px 26px rgba(0,0,0,.22)' : undefined}}>
              <Mono c={on ? C.purple : light ? '#B4B4BC' : '#6E6E78'} size={24}>{String(i + 1).padStart(2, '0')}</Mono>
              <span style={{fontFamily: 'KSans', fontWeight: 700, fontSize: 28, color: on ? (light ? '#fff' : C.ink) : light ? '#B4B4BC' : '#6E6E78'}}>{t}</span>
            </div>
          );
        })}
      </div>
    )}
  </>
);
export const isLightScene = (s: any) => (s.bg ? s.bg === 'light' : ['sheet', 'split', 'end', 'photo'].includes(s.type) && s.bg !== 'dark');
