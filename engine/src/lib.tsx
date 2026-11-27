import React, {createContext, useContext, useEffect, useState} from 'react';
import {continueRender, delayRender, Easing, interpolate, spring, staticFile} from 'remotion';
import type {Style} from './styles';
import {archive} from './styles';

export type Scene = Record<string, any> & {type: string};
export type SceneProps = {s: Scene; f: number; dur: number; talk: number[]; fps: number; chapter: number};

export const StyleCtx = createContext<Style>(archive);
export const useStyle = () => useContext(StyleCtx);

export const W = 1920;
export const H = 1080;
/** 字幕区从这里往下，画面内容别压进来 */
export const SAFE_BOTTOM = 880;

export const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** at 帧之后 d 帧内从 0 走到 1 */
export const appear = (f: number, at: number, d = 12) => interpolate(f, [at, at + d], [0, 1], {...clamp, easing: ease});
/** 弹簧砸入（数字、印章、关键词） */
export const pop = (f: number, at: number, fps: number, damping = 13) =>
  spring({frame: f - at, fps, config: {damping, stiffness: 190, mass: 0.7}});
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 场景里写了 at 关键词就用对好的帧，没写就按出场顺序错开 */
export const atOr = (o: any, fallback: number) => (o && typeof o.atF === 'number' ? o.atF : fallback);

export const fmtNum = (v: number, decimals = 0) => {
  const s = v.toFixed(decimals);
  const [i, d] = s.split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : '');
};

/** 数字从 from 滚到 to，时长 d 帧，末尾减速 */
export const countUp = (f: number, at: number, to: number, d = 24, from = 0) =>
  interpolate(f, [at, at + d], [from, to], {...clamp, easing: Easing.out(Easing.cubic)});

export const asset = (key: string) => staticFile(`assets/${key}.jpg`);

// ---------- 字体：全部本地加载，渲染不依赖网络和系统字体 ----------
const FACES: [string, string, string][] = [
  ['KSans', 'fonts/NotoSansSC-Regular.otf', '400'],
  ['KSans', 'fonts/NotoSansSC-Medium.otf', '500'],
  ['KSans', 'fonts/NotoSansSC-Bold.otf', '700'],
  ['KSerif', 'fonts/NotoSerifSC-Bold.otf', '200 800'],
  ['KSerif', 'fonts/NotoSerifSC-Black.otf', '900'],
  ['KDisplay', 'fonts/PangMenZhengDao.ttf', '400'],
  ['KMono', 'fonts/JetBrainsMono-400.woff2', '400'],
  ['KMono', 'fonts/JetBrainsMono-500.woff2', '500'],
  ['KMono', 'fonts/JetBrainsMono-700.woff2', '700'],
];
/**
 * 大数字：站酷高端黑横向压到 60%（scripts/condense_font.py 生成）。注册成 KDisplay 的一个"只管数字"的分面，
 * 所以所有用标题字的地方，数字自动变成窄方块字形，汉字仍是庞门正道。必须在庞门正道之后加入（后加的分面优先）。
 */
const NUM_FACE: [string, string, string] = ['KDisplay', 'fonts/KNum.ttf', 'U+0030-0039, U+0025, U+002B, U+002D'];
/** 得意黑（字幕）按字符区间拆成几十个小文件，逐个注册，unicode-range 让浏览器只用到需要的那几片 */
const loadSmiley = () =>
  fetch(staticFile('fonts/smiley/ranges.json'))
    .then((r) => r.json())
    .then((list: [string, string][]) =>
      Promise.all(
        list.map(([file, range]) =>
          new FontFace('KCap', `url(${staticFile('fonts/smiley/' + file)})`, {unicodeRange: range}).load().then((ff) => document.fonts.add(ff)),
        ),
      ),
    );
let fontsP: Promise<unknown> | null = null;
export const useFonts = () => {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const h = delayRender('fonts');
    fontsP =
      fontsP ??
      Promise.all([
        loadSmiley().catch((e) => {
          throw new Error(`KCap smiley: ${e?.message ?? e}`);
        }),
        Promise.all(FACES.map(([fam, url, weight]) =>
          new FontFace(fam, `url(${staticFile(url)})`, {weight}).load().catch((e) => {
            throw new Error(`${fam} ${url}: ${e?.message ?? e}`);
          }),
        )).then((faces) => {
          faces.forEach((ff) => document.fonts.add(ff)); // 按声明顺序加入
          return new FontFace(NUM_FACE[0], `url(${staticFile(NUM_FACE[1])})`, {unicodeRange: NUM_FACE[2]}).load()
            .then((ff) => document.fonts.add(ff))
            .catch(() => console.warn('没有 fonts/KNum.ttf（跑 python scripts/setup_assets.py 生成），数字用庞门正道'));
        }),
      ]);
    fontsP
      .then(() => {
        setOk(true);
        continueRender(h);
      })
      .catch((e) => {
        console.error('字体加载失败 ' + String(e?.message ?? e));
        continueRender(h);
      });
  }, []);
  return ok;
};

/** 关键词高亮：把 hl 里的词包成重点色块 */
export const Highlight: React.FC<{text: string; hl?: string[]; color: string; ink: string}> = ({text, hl = [], color, ink}) => {
  if (!hl.length) return <>{text}</>;
  const re = new RegExp(`(${hl.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
  return (
    <>
      {text.split(re).map((p, i) =>
        hl.includes(p) ? (
          <span key={i} style={{background: color, color: ink, padding: '0 8px', margin: '0 2px', borderRadius: 4}}>
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
};
