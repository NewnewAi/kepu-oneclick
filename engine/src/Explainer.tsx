import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {CreditsCtx} from './components/Photo';
import {SCENES} from './components/Scenes';
import {isLightScene, STUDIO, StudioChrome} from './components/Studio';
import {ease, H, Highlight, StyleCtx, useFonts, W} from './lib';
import {getStyle, Style} from './styles';
import {autoCam, Key, poseAt, poseCss} from './camera';

export type Timeline = {
  fps: number; width: number; height: number; durationInFrames: number; style: string; title: string;
  shots: {from: number; dur: number; scene: any; cam?: string; talk: number[]}[];
  captions: {from: number; to: number; text: string; hl: string[]}[];
  voice: {src: string; from: number; dur?: number}[];
  bgm?: {src: string; volume: number; duck: number; offset?: number} | null;
  sfx?: {src: string; from: number; vol: number; kind?: string}[];
  credits: {key: string; text: string}[];
  sources: string[];
  tabs?: string[];
  brand?: {text: string; tag?: string};
};

/** 转场时长（帧）：0.4 秒，快进快停 */
const T = 12;

const Background: React.FC<{st: Style; chapter: number}> = ({st, chapter}) => (
  <AbsoluteFill style={{background: st.palette[chapter % st.palette.length] ?? st.bg}}>
    {st.texture === 'paper' && (
      <>
        <svg width={W} height={H} style={{position: 'absolute', inset: 0, opacity: 0.5, mixBlendMode: 'multiply'}}>
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={3} />
            <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.22 0" />
          </filter>
          <rect width={W} height={H} filter="url(#grain)" />
        </svg>
        <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(80,60,30,.22) 100%)'}} />
      </>
    )}
    {st.layout === 'center' && (
      <>
        <div style={{position: 'absolute', inset: 34, border: `2px solid ${st.ink}`, opacity: 0.55}} />
        <div style={{position: 'absolute', inset: 44, border: `1px solid ${st.ink}`, opacity: 0.35}} />
      </>
    )}
  </AbsoluteFill>
);

const Shot: React.FC<{shot: Timeline['shots'][0]; st: Style; chapter: number; last: boolean; first: boolean; fps: number}> = ({shot, st, chapter, last, first, fps}) => {
  const f = useCurrentFrame();
  const Comp = (st.id === 'studio' ? STUDIO[shot.scene.type] : undefined) ?? SCENES[shot.scene.type];
  // 入场 / 出场进度
  const pin = first ? 1 : interpolate(f, [0, T], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
  const pout = last ? 0 : interpolate(f, [shot.dur, shot.dur + T], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
  let tf = '';
  let op = 1;
  if (st.transition === 'fade') {
    op = pin;
    tf = `scale(${1 + (1 - pin) * 0.04})`;
  } else if (st.transition === 'pan') {
    tf = `translateX(${(1 - pin) * W - pout * W}px)`;
  } else {
    // 一页新纸从右侧压上来，带一点旋转；旧画面原地不动被盖住
    tf = `translateX(${(1 - pin) * W * 1.05}px) rotate(${(1 - pin) * 4}deg)`;
  }
  // 镜头内：锁机位极慢推（≤1.5%）+ 关键词时刻的快速推拉摇移（见 camera.ts）
  const drift = shot.cam === 'still' ? 0 : 0.015 * ease(Math.min(1, f / Math.max(1, shot.dur)));
  const custom: Key[] = (shot.scene.camera ?? []).map((k: any) => ({...k, t: typeof k.atF === 'number' ? k.atF : k.t ?? 0}));
  const keys = shot.cam === 'still' ? [] : custom.length ? custom : autoCam(shot.scene, shot.dur);
  const camTf = poseCss(poseAt(f, keys), W, H, drift);
  return (
    <AbsoluteFill style={{transform: tf, opacity: op, transformOrigin: '50% 60%', boxShadow: st.transition === 'place' && pin < 1 ? '-30px 0 60px rgba(40,28,10,.35)' : undefined}}>
      <Background st={st} chapter={chapter} />
      <AbsoluteFill style={{transform: camTf, transformOrigin: '50% 50%'}}>
        {Comp ? <Comp s={shot.scene} f={f} dur={shot.dur} talk={shot.talk} fps={fps} chapter={chapter} /> : (
          <div style={{color: 'red', fontSize: 60, padding: 100}}>未知场景类型：{shot.scene.type}</div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Captions: React.FC<{caps: Timeline['captions']; st: Style}> = ({caps, st}) => {
  const f = useCurrentFrame();
  const c = caps.find((x) => f >= x.from && f < x.to);
  if (!c) return null;
  const p = interpolate(f, [c.from, c.from + 4], [0, 1], {extrapolateRight: 'clamp'});
  const strip = st.caption === 'strip';
  if (st.caption === 'pill') {
    return (
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 26, display: 'flex', justifyContent: 'center', opacity: p}}>
        <div style={{fontFamily: 'KCap, KSans', fontSize: 52, lineHeight: 1.25, color: '#fff', background: '#0C0C0E', padding: '18px 30px',
          borderRadius: 16, maxWidth: 1500, textAlign: 'center', letterSpacing: 1}}>
          <Highlight text={c.text} hl={c.hl} color="#7B5CF0" ink="#fff" />
        </div>
      </div>
    );
  }
  return (
    <div style={{position: 'absolute', left: 0, right: 0, bottom: 64, display: 'flex', justifyContent: 'center', opacity: p}}>
      <div style={{fontFamily: strip ? 'KSans' : 'KSerif', fontWeight: strip ? 700 : 800, fontSize: 46, lineHeight: 1.3, letterSpacing: 2,
        color: strip ? '#F4EEDF' : st.ink, background: strip ? 'rgba(30,27,22,.9)' : st.bg2, padding: strip ? '10px 30px' : '10px 40px',
        border: strip ? undefined : `3px solid ${st.ink}`, borderRadius: strip ? 4 : 0, maxWidth: 1500, textAlign: 'center',
        transform: `translateY(${(1 - p) * 6}px)`}}>
        <Highlight text={c.text} hl={c.hl} color={st.accent} ink="#fff" />
      </div>
    </div>
  );
};

const Chrome: React.FC<{tl: Timeline}> = ({tl}) => {
  const f = useCurrentFrame();
  const cur = [...tl.shots].reverse().find((s) => f >= s.from) ?? tl.shots[0];
  const sc = cur.scene;
  const hide = sc.type === 'hero' || sc.type === 'title';
  return <StudioChrome brand={tl.brand} tabs={hide ? undefined : tl.tabs} tab={sc.tab} light={isLightScene(sc)} f={f} />;
};

export const Explainer: React.FC<{tl: Timeline | null}> = ({tl}) => {
  const ok = useFonts();
  const {fps} = useVideoConfig();
  const st = getStyle(tl?.style ?? 'archive');
  const credits = useMemo(() => Object.fromEntries((tl?.credits ?? []).map((c) => [c.key, c.text])), [tl]);
  if (!tl || !ok) return <AbsoluteFill style={{background: st.bg}} />;
  let chapter = 0;
  const chapters = tl.shots.map((s) => (s.scene.type === 'title' ? ++chapter : chapter));
  // 背景音乐：有人声时压低（ducking）
  const voiceOn = (fr: number) => tl.voice.some((v) => fr >= v.from - 4 && fr <= v.from + (v.dur ?? 60) + 4);
  return (
    <StyleCtx.Provider value={st}>
      <CreditsCtx.Provider value={credits}>
        <AbsoluteFill style={{background: st.bg, overflow: 'hidden'}}>
          {tl.shots.map((s, i) => (
            <Sequence key={i} from={s.from} durationInFrames={s.dur + (i < tl.shots.length - 1 ? T : 0)} layout="none">
              <Shot shot={s} st={st} chapter={chapters[i]} last={i === tl.shots.length - 1} first={i === 0} fps={fps} />
            </Sequence>
          ))}
          {st.id === 'studio' && <Chrome tl={tl} />}
          <Captions caps={tl.captions} st={st} />
          {tl.voice.map((v, i) => (
            <Sequence key={'v' + i} from={v.from} durationInFrames={(v.dur ?? 300) + 6} layout="none">
              <Audio src={staticFile(v.src)} />
            </Sequence>
          ))}
          {(tl.sfx ?? []).map((x, i) => (
            <Sequence key={'x' + i} from={x.from} durationInFrames={30} layout="none">
              <Audio src={staticFile(x.src)} volume={x.vol} />
            </Sequence>
          ))}
          {tl.bgm && (
            <Audio src={staticFile(tl.bgm.src)} loop
              volume={(fr) => {
                const fadeOut = interpolate(fr, [tl.durationInFrames - 45, tl.durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
                const fadeIn = interpolate(fr, [0, 15], [0, 1], {extrapolateRight: 'clamp'});
                return tl.bgm!.volume * (voiceOn(fr) ? 1 - tl.bgm!.duck : 1) * fadeOut * fadeIn;
              }} />
          )}
        </AbsoluteFill>
      </CreditsCtx.Provider>
    </StyleCtx.Provider>
  );
};
