/**
 * 虚拟摄像机。
 * 原则（参考片量出来的节奏）：镜头大部分时间锁住，只做极慢推；说到关键词时 0.4 秒快速推近/摇到事件位置，然后停住让人读。
 *
 * 一个机位 = {z 缩放, x/y 关注点(0–1 屏幕坐标), rx/ry 3D 倾角(度)}。
 * 关键帧 {t: 帧, ...机位}：到 t 时用 0.4 秒缓动到新机位并保持。
 * 每种场景有默认运镜（autoCam），分镜里可以写 "camera": [{"at": "关键词", "z": 1.15, "x": 0.7, "y": 0.4}] 覆盖。
 */
import {Easing, interpolate} from 'remotion';

export type Pose = {z: number; x: number; y: number; rx: number; ry: number};
export type Key = Partial<Pose> & {t: number; d?: number};
const BASE: Pose = {z: 1, x: 0.5, y: 0.5, rx: 0, ry: 0};
const ease = Easing.bezier(0.33, 0, 0.12, 1); // 快起快停，落位干脆

export const poseAt = (f: number, keys: Key[]): Pose => {
  const ks = [...keys].sort((a, b) => a.t - b.t);
  let cur: Pose = {...BASE, ...(ks[0] && ks[0].t <= 0 ? ks[0] : {})};
  for (const k of ks) {
    if (k.t <= 0) continue;
    const d = k.d ?? 12;
    if (f < k.t) break;
    const nxt: Pose = {...cur, ...Object.fromEntries(Object.entries(k).filter(([n]) => n in BASE))} as Pose;
    const p = interpolate(f, [k.t, k.t + d], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
    cur = {z: cur.z + (nxt.z - cur.z) * p, x: cur.x + (nxt.x - cur.x) * p, y: cur.y + (nxt.y - cur.y) * p,
      rx: cur.rx + (nxt.rx - cur.rx) * p, ry: cur.ry + (nxt.ry - cur.ry) * p};
    if (p < 1) break;
  }
  return cur;
};

/** 把机位变成 CSS：以关注点为锚缩放（关注点不动，周围放大），再叠 3D 倾角 */
export const poseCss = (p: Pose, W: number, H: number, drift: number) => {
  const z = p.z * (1 + drift);
  const ox = (p.x - 0.5) * W * (1 - z), oy = (p.y - 0.5) * H * (1 - z);
  return `perspective(2400px) translate(${ox}px, ${oy}px) rotateX(${p.rx}deg) rotateY(${p.ry}deg) scale(${z})`;
};

const at = (o: any, fb: number) => (o && typeof o.atF === 'number' ? o.atF : fb);

/** 各场景的默认运镜（坐标按 studio 版式估的，archive/theater 也大致适用） */
export const autoCam = (s: any, dur: number): Key[] => {
  const K: Key[] = [];
  switch (s.type) {
    case 'hero':
      K.push({t: 0, z: 1.08, rx: 8}, {t: 1, z: 1.0, rx: 0, d: 40}); break;
    case 'title':
      K.push({t: 0, z: 1.12, rx: 6}, {t: 1, z: 1.0, rx: 0, d: 22}); break;
    case 'compare': {
      const items = s.items ?? [];
      const win = items.findIndex((i: any) => i.win);
      items.forEach((it: any, i: number) => K.push({t: at(it, 10 + i * 20), z: 1.1, x: items.length === 2 ? (i ? 0.62 : 0.4) : 0.5, y: 0.5}));
      if (s.delta) K.push({t: at(s.delta, 60), z: 1.03, x: 0.5, y: 0.45});
      else if (win >= 0) K.push({t: at(items[win], 30) + 40, z: 1.0});
      break;
    }
    case 'number':
      K.push({t: 0, z: 1.0}, {t: at(s, 8), z: s.img ? 1.05 : 1.12, x: s.img ? 0.62 : 0.5, y: 0.45, d: 10}); break;
    case 'cores':
      K.push({t: at(s.left, 8), z: 1.07, x: 0.3, y: 0.48}, {t: at(s.right, 48), z: 1.07, x: 0.66, y: 0.48, d: 14}); break;
    case 'twin':
      K.push({t: at(s.left, 8), z: 1.07, x: 0.3, y: 0.45}, {t: at(s.right, 60), z: 1.07, x: 0.66, y: 0.45, d: 14});
      if (s.stamp) K.push({t: at(s.stamp, 140), z: 1.0, x: 0.5, y: 0.45, d: 10});
      break;
    case 'sheet': {
      const rows = s.rows ?? [];
      // 卡片上下居中（Studio.tsx SheetScene），行按卡片中心 0.45 往两边排
      const n = rows.length + (s.total ? 1 : 0);
      const k = n <= 2 ? 1.3 : n === 3 ? 1.12 : 1;
      const yOf = (i: number) => 0.45 + (i - (n - 1) / 2) * 0.13 * k;
      rows.forEach((r: any, i: number) => K.push({t: at(r, 10 + i * 14), z: 1.06, x: 0.5, y: yOf(i)}));
      if (s.total) K.push({t: at(s.total, 60), z: 1.05, x: 0.66, y: yOf(rows.length)});
      break;
    }
    case 'split':
      K.push({t: 0, z: 1.02, ry: -5}, {t: 1, ry: 0, d: 30}, {t: at(s, 40), z: 1.07, x: 0.5, y: 0.6});
      break;
    case 'photo':
      // 左文右图时只轻推（推多了左边文字会出画）
      (s.marks ?? []).forEach((m: any) => K.push({t: at(m, 20), z: s.name || s.title ? 1.04 : 1.05,
        x: s.name || s.title ? (860 + m.x * 960) / 1920 : 0.12 + m.x * 0.76, y: s.name || s.title ? (150 + m.y * 560) / 1080 : 0.1 + m.y * 0.7}));
      break;
    case 'end':
      (s.items ?? []).forEach((it: any, i: number) => K.push({t: at(it, 14 + i * 18), z: 1.05, x: 0.5, y: 0.3 + i * 0.12}));
      if (s.line) K.push({t: at(s.line, 90), z: 1.0, x: 0.5, y: 0.5});
      break;
  }
  return K.filter((k) => k.t < dur);
};
