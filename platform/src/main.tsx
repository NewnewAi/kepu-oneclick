import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Player, PlayerRef, Thumbnail} from '@remotion/player';
import {Explainer, Timeline} from '../../engine/src/Explainer';
import {STYLES} from '../../engine/src/styles';

/* ============================================================================================
 * 一键科普 · 工作台
 * 组件库：每个组件 × 每种风格实时预览，改参数立刻看到，复制 JSON 贴进分镜。
 * 项目：整片播放 + 镜头条 + 单镜头编辑 → 保存回 storyboard.json → 重排时间轴 → 一键渲染。
 * 预览直接跑引擎里的同一套 React 组件，所以这里看到的就是成片。
 * ========================================================================================== */

type Preset = {id: string; name: string; group: string; desc: string; dur: number; scene: any; captions: any[]};
type Presets = {tabs: string[]; brand: any; presets: Preset[]};

const api = async (url: string, opt?: RequestInit) => {
  const r = await fetch(url, opt);
  return r.json();
};

const TYPE_COLOR: Record<string, string> = {
  hero: '#7B5CF0', title: '#5B5BD6', photo: '#2F9E8F', number: '#D9A441', sheet: '#C97B3D', compare: '#B8549A',
  cores: '#3D8BD9', twin: '#4AA7C9', split: '#6F9E3A', end: '#8C8C97',
};

/** 去掉时间轴算出来的 atF，留下可读的 at 关键词（复制、保存用） */
const stripAtF = (o: any): any =>
  Array.isArray(o) ? o.map(stripAtF) : o && typeof o === 'object'
    ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'atF').map(([k, v]) => [k, stripAtF(v)])) : o;

/** 编辑后的 JSON 合并回旧的 atF：同一位置的 at 关键词没变，就沿用原来的帧号（不用重排时间轴就能预览） */
const keepAtF = (next: any, prev: any): any => {
  if (Array.isArray(next)) return next.map((v, i) => keepAtF(v, Array.isArray(prev) ? prev[i] : undefined));
  if (next && typeof next === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(next)) out[k] = keepAtF(v, prev?.[k]);
    if (prev && typeof prev === 'object' && out.at === prev.at && typeof prev.atF === 'number' && out.atF === undefined) out.atF = prev.atF;
    return out;
  }
  return next;
};

const oneShotTimeline = (p: Preset, style: string, extra: Presets, scene?: any): Timeline => ({
  fps: 30, width: 1920, height: 1080, durationInFrames: p.dur, style, title: p.name,
  shots: [{from: 0, dur: p.dur, scene: scene ?? p.scene, talk: [0]}], captions: p.captions.map((c) => ({...c, hl: []})),
  voice: [], bgm: null, credits: [], sources: [], tabs: extra.tabs, brand: extra.brand,
});

// ------------------------------------------------------------------ 通用小件
const Pill: React.FC<{on?: boolean; onClick?: () => void; children: React.ReactNode}> = ({on, onClick, children}) => (
  <button onClick={onClick} style={{borderRadius: 999, padding: '6px 16px', background: on ? '#fff' : 'var(--panel2)', color: on ? '#121216' : 'var(--ink)',
    fontWeight: on ? 700 : 400}}>{children}</button>
);

const StyleBar: React.FC<{style: string; setStyle: (s: string) => void}> = ({style, setStyle}) => {
  const st = STYLES[style];
  return (
    <div style={{display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap'}}>
      {Object.values(STYLES).map((s) => <Pill key={s.id} on={s.id === style} onClick={() => setStyle(s.id)}>{s.name}</Pill>)}
      <div style={{display: 'flex', gap: 6, marginLeft: 8}}>
        {[st.bg, st.bg2, st.ink, st.accent, st.accent2].map((c, i) => (
          <div key={i} title={c} style={{width: 22, height: 22, borderRadius: 6, background: c, border: '1px solid #333'}} />
        ))}
      </div>
      <span style={{color: 'var(--mute)', fontSize: 12.5, maxWidth: 560}}>{st.grammar}</span>
    </div>
  );
};

const JsonBox: React.FC<{value: any; onApply: (v: any) => void; rows?: number; extra?: React.ReactNode}> = ({value, onApply, rows = 18, extra}) => {
  const [text, setText] = useState(JSON.stringify(value, null, 2));
  const [err, setErr] = useState('');
  useEffect(() => setText(JSON.stringify(value, null, 2)), [value]);
  const apply = () => {
    try { onApply(JSON.parse(text)); setErr(''); } catch (e: any) { setErr('JSON 格式错误：' + e.message); }
  };
  return (
    <div>
      <textarea rows={rows} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
        onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') apply(); }} />
      <div style={{display: 'flex', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap'}}>
        <button className="primary" onClick={apply}>应用预览（Ctrl+Enter）</button>
        <button onClick={() => navigator.clipboard?.writeText(text)}>复制 JSON</button>
        {extra}
        {err && <span style={{color: 'var(--bad)'}}>{err}</span>}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ 组件库
const Gallery: React.FC<{data: Presets; style: string; setStyle: (s: string) => void}> = ({data, style, setStyle}) => {
  const [sel, setSel] = useState<Preset | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [edited, setEdited] = useState<any>(null);
  const [group, setGroup] = useState('全部');
  const groups = ['全部', ...Array.from(new Set(data.presets.map((p) => p.group)))];
  const list = data.presets.filter((p) => group === '全部' || p.group === group);
  useEffect(() => setEdited(null), [sel]);
  return (
    <div>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20, marginBottom: 16, flexWrap: 'wrap'}}>
        <StyleBar style={style} setStyle={setStyle} />
      </div>
      <div style={{display: 'flex', gap: 8, marginBottom: 18}}>
        {groups.map((g) => <Pill key={g} on={g === group} onClick={() => setGroup(g)}>{g}</Pill>)}
        <span style={{color: 'var(--mute)', alignSelf: 'center', marginLeft: 8}}>{list.length} 个组件 · 鼠标悬停播放 · 点开改参数</span>
      </div>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 18}}>
        {list.map((p) => {
          const tl = oneShotTimeline(p, style, data);
          return (
            <div key={p.id} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} onClick={() => setSel(p)}
              style={{background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 16, overflow: 'hidden', cursor: 'pointer'}}>
              <div style={{aspectRatio: '16/9', background: '#000'}}>
                {hover === p.id ? (
                  <Player component={Explainer as any} inputProps={{tl}} durationInFrames={p.dur} fps={30} compositionWidth={1920} compositionHeight={1080}
                    style={{width: '100%'}} autoPlay loop />
                ) : (
                  <Thumbnail component={Explainer as any} inputProps={{tl}} durationInFrames={p.dur} fps={30} compositionWidth={1920} compositionHeight={1080}
                    frameToDisplay={Math.round(p.dur * 0.82)} style={{width: '100%'}} />
                )}
              </div>
              <div style={{padding: '12px 14px'}}>
                <div style={{display: 'flex', justifyContent: 'space-between'}}>
                  <b>{p.name}</b>
                  <span className="mono" style={{color: TYPE_COLOR[p.scene.type] ?? 'var(--mute)', fontSize: 12}}>{p.scene.type}</span>
                </div>
                <div style={{color: 'var(--mute)', fontSize: 12.5, marginTop: 4}}>{p.desc}</div>
              </div>
            </div>
          );
        })}
      </div>
      {sel && (
        <div onClick={() => setSel(null)} style={{position: 'fixed', inset: 0, background: 'rgba(0,0,0,.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10}}>
          <div onClick={(e) => e.stopPropagation()} style={{width: 'min(1500px, 96vw)', maxHeight: '94vh', overflow: 'auto', background: 'var(--panel)', borderRadius: 18,
            border: '1px solid var(--line)', padding: 20, display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 20}}>
            <div>
              <Player component={Explainer as any} inputProps={{tl: oneShotTimeline(sel, style, data, edited ?? sel.scene)}} durationInFrames={sel.dur} fps={30}
                compositionWidth={1920} compositionHeight={1080} style={{width: '100%', borderRadius: 12, overflow: 'hidden'}} controls autoPlay loop
                initialFrame={Math.round(sel.dur * 0.82)} />
              <div style={{marginTop: 12}}><StyleBar style={style} setStyle={setStyle} /></div>
            </div>
            <div>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
                <h2 style={{margin: '4px 0 6px'}}>{sel.name}</h2>
                <button onClick={() => setSel(null)}>关闭</button>
              </div>
              <div style={{color: 'var(--mute)', marginBottom: 12}}>{sel.desc}</div>
              <div style={{color: 'var(--mute)', fontSize: 12.5, marginBottom: 8}}>
                这里的 <span className="mono">atF</span> 是演示用的帧号；贴进分镜时改成 <span className="mono">"at": "口播里的关键词"</span>，时间轴会自动对上。
              </div>
              <JsonBox value={edited ?? sel.scene} onApply={setEdited} rows={22}
                extra={<button onClick={() => setEdited(null)}>还原</button>} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------------ 项目
const ProjectView: React.FC<{style: string; setStyle: (s: string) => void}> = ({style, setStyle}) => {
  const [list, setList] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [sb, setSb] = useState<any>(null);
  const [tl, setTl] = useState<Timeline | null>(null);
  const [sel, setSel] = useState(0);
  const [frame, setFrame] = useState(0);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [job, setJob] = useState<any>({});
  const ref = useRef<PlayerRef>(null);

  useEffect(() => { api('/api/projects').then((d) => { setList(d.projects); setName(d.current ?? d.projects[0]?.name ?? ''); }); }, []);
  const load = useCallback(async (n: string) => {
    const d = await api(`/api/project?name=${encodeURIComponent(n)}`);
    setSb(d.storyboard); setTl(d.timeline); setSel(0);
    if (d.timeline?.style) setStyle(d.timeline.style);
  }, [setStyle]);
  useEffect(() => { if (name) load(name); }, [name, load]);
  useEffect(() => {
    const p = ref.current; if (!p) return;
    const h = (e: any) => setFrame(e.detail.frame);
    p.addEventListener('frameupdate', h);
    return () => p.removeEventListener('frameupdate', h);
  }, [tl]);
  useEffect(() => {
    if (!busy.startsWith('render')) return;
    const t = setInterval(async () => {
      const j = await api('/api/job'); setJob(j);
      if (j.done) { setBusy(''); setMsg(j.code === 0 ? '✓ 成片完成' : '✗ 渲染失败，看日志'); api('/api/projects').then((d) => setList(d.projects)); }
    }, 2000);
    return () => clearInterval(t);
  }, [busy]);

  const view = useMemo(() => (tl ? {...tl, style} : null), [tl, style]);
  const shot = tl?.shots[sel];
  const cur = tl ? tl.shots.findIndex((s, i) => frame >= s.from && (i === tl.shots.length - 1 || frame < tl.shots[i + 1].from)) : -1;
  const proj = list.find((p) => p.name === name);

  const applyShot = (scene: any) => {
    if (!tl || !shot) return;
    const shots = tl.shots.map((s, i) => (i === sel ? {...s, scene: keepAtF(scene, s.scene)} : s));
    setTl({...tl, shots}); setMsg('已在预览里应用（还没保存）。改了 at 关键词的话，保存后点「重排时间轴」。');
  };
  const saveAll = async () => {
    if (!tl || !sb) return;
    const next = JSON.parse(JSON.stringify(sb));
    next.style = style;
    tl.shots.forEach((s: any) => {
      const b = typeof s.beat === 'number' ? next.beats[s.beat] : null;
      if (!b) return;
      // 一句话里切出来的镜头（cuts）写回 cuts[n].scene，别覆盖这一拍本身的 scene
      if (typeof s.cut === 'number') { if (b.cuts?.[s.cut]) b.cuts[s.cut].scene = stripAtF(s.scene); }
      else b.scene = stripAtF(s.scene);
    });
    setBusy('save');
    await api(`/api/save?name=${name}`, {method: 'POST', body: JSON.stringify(next)});
    setSb(next); setBusy(''); setMsg('✓ 已保存到 storyboard.json（旧版本留在 .bak）');
  };
  const rebuild = async () => {
    setBusy('rebuild'); setMsg('配音（只重配改过的句子）+ 重排时间轴…');
    const r = await api(`/api/rebuild?name=${name}&style=${style}`, {method: 'POST'});
    setBusy('');
    if (r.ok) { setTl(r.timeline); setMsg('✓ 时间轴已更新'); } else setMsg('✗ ' + (r.log ?? '').split('\n').filter(Boolean).slice(-3).join(' | '));
  };
  const render = async () => {
    const r = await api(`/api/render?name=${name}&style=${style}`, {method: 'POST'});
    if (r.error) return setMsg('✗ ' + r.error);
    setBusy('render'); setMsg('渲染中…（CPU 渲染，98 秒的片子约 15 分钟）');
  };

  if (!tl || !view) return <div style={{color: 'var(--mute)'}}>{name ? '载入中…（项目还没排过时间轴的话，先在命令行跑一次 make.sh）' : '没有项目'}</div>;
  const total = tl.durationInFrames;
  return (
    <div>
      <div style={{display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap'}}>
        <select value={name} onChange={(e) => setName(e.target.value)}>
          {list.map((p) => <option key={p.name} value={p.name}>{p.name} · {p.title}</option>)}
        </select>
        <StyleBar style={style} setStyle={setStyle} />
      </div>
      <div style={{display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(360px, 1fr)', gap: 18}}>
        <div>
          <Player ref={ref} component={Explainer as any} inputProps={{tl: view}} durationInFrames={total} fps={tl.fps} compositionWidth={1920}
            compositionHeight={1080} style={{width: '100%', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)'}} controls
            numberOfSharedAudioTags={12} initialFrame={Math.min(total - 1, 90)} />
          {/* 镜头条：宽度 = 时长，颜色 = 场景类型 */}
          <div style={{position: 'relative', display: 'flex', height: 64, marginTop: 12, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--line)'}}>
            {tl.shots.map((s: any, i) => (
              <div key={i} onClick={() => { setSel(i); ref.current?.seekTo(s.from + 8); }}
                title={s.text}
                style={{width: `${(s.dur / total) * 100}%`, background: TYPE_COLOR[s.scene.type] ?? '#555', opacity: i === sel ? 1 : i === cur ? 0.85 : 0.55,
                  borderRight: '2px solid var(--bg)', padding: '6px 8px', cursor: 'pointer', overflow: 'hidden', whiteSpace: 'nowrap', fontSize: 12,
                  outline: i === sel ? '2px solid #fff' : undefined, outlineOffset: -2}}>
                <div className="mono" style={{fontWeight: 700}}>#{i + 1} {s.scene.type}</div>
                <div style={{opacity: 0.85}}>{(s.dur / tl.fps).toFixed(1)}s · {s.text}</div>
              </div>
            ))}
            <div style={{position: 'absolute', top: 0, bottom: 0, left: `${(frame / total) * 100}%`, width: 2, background: '#fff', pointerEvents: 'none'}} />
          </div>
          <div style={{display: 'flex', gap: 10, marginTop: 14, alignItems: 'center', flexWrap: 'wrap'}}>
            <button onClick={saveAll} disabled={!!busy}>保存到分镜</button>
            <button onClick={rebuild} disabled={!!busy}>重排时间轴</button>
            <button className="primary" onClick={render} disabled={!!busy}>渲染成片</button>
            <span style={{color: msg.startsWith('✗') ? 'var(--bad)' : 'var(--mute)'}}>{msg}</span>
          </div>
          {busy === 'render' && <pre className="mono" style={{background: '#0B0B0E', border: '1px solid var(--line)', borderRadius: 12, padding: 12, maxHeight: 220, overflow: 'auto', fontSize: 12}}>
            {(job.log ?? '').split('\n').slice(-18).join('\n')}</pre>}
          {proj?.videos?.length > 0 && (
            <div style={{marginTop: 14, color: 'var(--mute)'}}>成片：{proj.videos.map((v: string) => (
              <a key={v} href={`/video/${encodeURIComponent(v)}?name=${name}`} target="_blank" style={{color: 'var(--lav)', marginRight: 14}}>{v}</a>))}
            </div>
          )}
        </div>
        <div style={{background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 16, padding: 16}}>
          {shot && (
            <>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
                <h3 style={{margin: 0}}>镜头 #{sel + 1} <span className="mono" style={{color: TYPE_COLOR[shot.scene.type]}}>{shot.scene.type}</span></h3>
                <span className="mono" style={{color: 'var(--mute)'}}>{(shot.from / tl.fps).toFixed(2)}s · {(shot.dur / tl.fps).toFixed(2)}s</span>
              </div>
              <div style={{margin: '10px 0', padding: 12, background: 'var(--panel2)', borderRadius: 12, lineHeight: 1.7}}>{(shot as any).text}</div>
              <div style={{color: 'var(--mute)', fontSize: 12.5, marginBottom: 8}}>
                场景参数（<span className="mono">at</span> = 口播关键词，说到这个词时触发；<span className="mono">camera</span> 可手写机位关键帧）
              </div>
              <JsonBox value={stripAtF(shot.scene)} onApply={applyShot} rows={24} />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ 外壳
const App: React.FC = () => {
  const [page, setPage] = useState<'lib' | 'proj'>('lib');
  const [style, setStyle] = useState('studio');
  const [data, setData] = useState<Presets | null>(null);
  useEffect(() => { api('/api/presets').then(setData); }, []);
  return (
    <div style={{display: 'grid', gridTemplateColumns: '210px 1fr', minHeight: '100vh'}}>
      <aside style={{background: 'var(--panel)', borderRight: '1px solid var(--line)', padding: '22px 14px'}}>
        <div style={{fontWeight: 800, fontSize: 18, marginBottom: 4}}>一键科普</div>
        <div style={{color: 'var(--mute)', fontSize: 12, marginBottom: 26}}>工作台 · kepu-oneclick</div>
        {[['lib', '组件库'], ['proj', '项目']].map(([k, t]) => (
          <div key={k} onClick={() => setPage(k as any)} style={{padding: '10px 14px', borderRadius: 10, cursor: 'pointer', marginBottom: 6,
            background: page === k ? 'var(--panel2)' : undefined, color: page === k ? '#fff' : 'var(--mute)', fontWeight: page === k ? 700 : 400}}>{t}</div>
        ))}
        <div style={{color: 'var(--mute)', fontSize: 12, marginTop: 30, lineHeight: 1.7}}>
          组件库：看每个组件长什么样、改参数。<br />项目：整片预览，逐镜头调，保存后一键出片。
        </div>
      </aside>
      <main style={{padding: '22px 26px', minWidth: 0}}>
        {page === 'lib' ? (data ? <Gallery data={data} style={style} setStyle={setStyle} /> : '载入中…') : <ProjectView style={style} setStyle={setStyle} />}
      </main>
    </div>
  );
};

// 界面字体：用引擎自带的思源黑体 / JetBrains Mono（不依赖系统字体，任何机器上中文都能显示）
for (const [fam, url, weight] of [['KUI', '/fonts/NotoSansSC-Regular.otf', '400'], ['KUI', '/fonts/NotoSansSC-Bold.otf', '700'],
  ['KUIMono', '/fonts/JetBrainsMono-400.woff2', '400']]) {
  new FontFace(fam, `url(${url})`, {weight}).load().then((f) => document.fonts.add(f)).catch((e) => console.error('界面字体', url, e));
}
createRoot(document.getElementById('root')!).render(<App />);
