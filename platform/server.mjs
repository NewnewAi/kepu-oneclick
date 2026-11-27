#!/usr/bin/env node
/**
 * 一键科普 · 工作台（本地可视化平台）
 *   node platform/server.mjs [--port 7788]     然后浏览器打开 http://localhost:7788
 *
 * 只监听 127.0.0.1。前端用 Remotion Player 直接跑引擎组件，所见即成片。
 * 接口：
 *   GET  /api/projects                     examples/ 下所有项目
 *   GET  /api/project?name=                载入项目（之后 /assets /voice /bgm.mp3 都从这个项目取）
 *   POST /api/save?name=                   保存 storyboard.json（自动留 .bak）
 *   POST /api/rebuild?name=&style=         重配改过的句子 + 重排时间轴
 *   POST /api/render?name=&style=          后台出整片（make.py），GET /api/job 看进度
 *   GET  /api/presets                      组件库预设
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {pathToFileURL, fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = path.join(ROOT, 'engine');
// 项目目录：默认仓库里的 examples/；技能装在别处时用 --projects <目录> 指向用户自己的项目文件夹
const EX = process.argv.includes('--projects') ? path.resolve(process.argv[process.argv.indexOf('--projects') + 1]) : path.join(ROOT, 'examples');
const PORT = Number(process.argv[process.argv.indexOf('--port') + 1]) || 7788;
const MIME = {'.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.otf': 'font/otf', '.ttf': 'font/ttf',
  '.woff2': 'font/woff2', '.css': 'text/css'};

let current = fs.existsSync(path.join(EX, 'gpu-ai-studio')) ? 'gpu-ai-studio' : null;
let job = null; // {name, log, done, code}

// ---------- 前端打包（esbuild，启动时打一次；--watch 时改代码自动重打） ----------
const esbuild = await import(pathToFileURL(path.join(ENGINE, 'node_modules', 'esbuild', 'lib', 'main.js')).href).then((m) => m.default ?? m);
const buildOpts = {
  entryPoints: [path.join(ROOT, 'platform', 'src', 'main.tsx')], bundle: true, write: false, format: 'esm', jsx: 'automatic',
  nodePaths: [path.join(ENGINE, 'node_modules')], define: {'process.env.NODE_ENV': '"production"'}, minify: false,
  loader: {'.tsx': 'tsx', '.ts': 'ts'}, logLevel: 'warning',
};
let bundle = '';
const rebuildApp = async () => {
  const r = await esbuild.build(buildOpts);
  bundle = r.outputFiles[0].text;
  console.log(`前端打包完成 ${(bundle.length / 1024).toFixed(0)} KB`);
};
await rebuildApp();
if (process.argv.includes('--watch')) {
  for (const d of [path.join(ROOT, 'platform', 'src'), path.join(ENGINE, 'src')]) {
    fs.watch(d, {recursive: true}, () => rebuildApp().catch((e) => console.error(e.message)));
  }
}

const projects = () =>
  fs.readdirSync(EX).filter((n) => fs.existsSync(path.join(EX, n, 'storyboard.json'))).map((n) => {
    const sb = JSON.parse(fs.readFileSync(path.join(EX, n, 'storyboard.json'), 'utf8'));
    const out = fs.readdirSync(path.join(EX, n)).filter((f) => f.endsWith('.mp4'));
    return {name: n, title: sb.title, style: sb.style, beats: sb.beats.length, videos: out,
      built: fs.existsSync(path.join(EX, n, 'build', 'public', 'timeline.json'))};
  });

const readJson = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
const body = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => ok(b)); });
const send = (res, code, data, type = 'application/json') => {
  res.writeHead(code, {'Content-Type': type, 'Cache-Control': 'no-store'});
  res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
};
const safeName = (n) => {
  if (!n || !/^[\w.-]+$/.test(n) || n === '.' || n === '..') return null;
  try {
    const target = fs.realpathSync(path.join(EX, n));
    return path.dirname(target) === fs.realpathSync(EX) && fs.statSync(target).isDirectory()
      && fs.statSync(path.join(target, 'storyboard.json')).isFile() ? n : null;
  } catch { return null; }
};

const run = (cmd, args, cwd) => new Promise((ok) => {
  const env = {...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8"};  // Windows 默认 GBK，统一 UTF-8
  const p = spawn(cmd, args, {cwd, env}); let log = '';
  p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  p.on('error', (e) => ok({code: 1, log: log + e.message}));
  p.on('close', (code) => ok({code: code ?? 1, log}));
});

const serveFile = (res, file, range) => {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'not found', 'text/plain');
  const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  const size = fs.statSync(file).size;
  if (range && /^bytes=/.test(range)) { // 音视频拖动进度要支持 Range
    const [a, b] = range.slice(6).split('-'); const s = Number(a) || 0; const e = b ? Number(b) : size - 1;
    res.writeHead(206, {'Content-Type': type, 'Content-Range': `bytes ${s}-${e}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': e - s + 1});
    return fs.createReadStream(file, {start: s, end: e}).pipe(res);
  }
  res.writeHead(200, {'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes'});
  fs.createReadStream(file).pipe(res);
};

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const q = Object.fromEntries(u.searchParams);
  try {
    if (u.pathname === '/') return serveFile(res, path.join(ROOT, 'platform', 'index.html'));
    if (u.pathname === '/app.js') return send(res, 200, bundle, 'text/javascript');
    if (u.pathname === '/api/projects') return send(res, 200, {current, projects: projects()});
    if (u.pathname === '/api/presets') return send(res, 200, readJson(path.join(ROOT, 'platform', 'presets.json')));
    if (u.pathname === '/api/project') {
      const n = safeName(q.name); if (!n) return send(res, 404, {error: '没有这个项目'});
      current = n;
      return send(res, 200, {name: n, storyboard: readJson(path.join(EX, n, 'storyboard.json')),
        timeline: readJson(path.join(EX, n, 'build', 'public', 'timeline.json'))});
    }
    if (u.pathname === '/api/save' && req.method === 'POST') {
      const n = safeName(q.name); if (!n) return send(res, 404, {error: '没有这个项目'});
      const sb = JSON.parse(await body(req));
      const f = path.join(EX, n, 'storyboard.json');
      fs.copyFileSync(f, f + '.bak');
      fs.writeFileSync(f, JSON.stringify(sb, null, 1));
      return send(res, 200, {ok: true});
    }
    if (u.pathname === '/api/rebuild' && req.method === 'POST') {
      const n = safeName(q.name); if (!n) return send(res, 404, {error: '没有这个项目'});
      const P = path.join(EX, n); let log = '';
      for (const [s, extra] of [['assets.py', ['fetch']], ['voice.py', []], ['timeline.py', q.style ? ['--style', q.style] : []]]) {
        const args = s === 'assets.py' ? [path.join(ROOT, 'scripts', s), 'fetch', P] : [path.join(ROOT, 'scripts', s), P, ...extra];
        const r = await run(process.platform === 'win32' ? 'python' : 'python3', args, ROOT); log += r.log;
        if (r.code) return send(res, 200, {ok: false, log});
      }
      return send(res, 200, {ok: true, log, timeline: readJson(path.join(P, 'build', 'public', 'timeline.json'))});
    }
    if (u.pathname === '/api/render' && req.method === 'POST') {
      const n = safeName(q.name); if (!n) return send(res, 404, {error: '没有这个项目'});
      if (job && !job.done) return send(res, 409, {error: '已经有一个渲染在跑'});
      job = {name: n, log: '', done: false, code: null, started: Date.now()};
      const env = {...process.env, PATH: `${process.env.HOME}/tools/bin:${process.env.PATH}`};
      const p = spawn(process.platform === 'win32' ? 'python' : 'python3', [path.join(ROOT, 'make.py'), path.join(EX, n), ...(q.style ? ['--style', q.style] : [])], {cwd: ROOT, env});
      const add = (d) => { job.log = (job.log + d).slice(-20000); };
      p.stdout.on('data', add); p.stderr.on('data', add);
      p.on('error', (e) => { add(e.message); job.done = true; job.code = 1; });
      p.on('close', (c) => { job.done = true; job.code = c ?? 1; });
      return send(res, 200, {ok: true});
    }
    if (u.pathname === '/api/job') return send(res, 200, job ?? {});
    if (u.pathname.startsWith('/video/')) { // 成片预览
      const n = safeName(q.name); return n ? serveFile(res, path.join(EX, n, path.basename(decodeURIComponent(u.pathname.slice(7)))), req.headers.range) : send(res, 404, '');
    }
    // 静态资源：字体走引擎，其余走当前项目的 build/public
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    if (rel.includes('..')) return send(res, 400, 'bad path', 'text/plain');
    if (rel.startsWith('fonts/')) return serveFile(res, path.join(ENGINE, 'public', rel), req.headers.range);
    if (current) return serveFile(res, path.join(EX, current, 'build', 'public', rel), req.headers.range);
    return send(res, 404, 'not found', 'text/plain');
  } catch (e) {
    console.error(e);
    return send(res, 500, {error: String(e?.message ?? e)});
  }
}).listen(PORT, '127.0.0.1', () => console.log(`工作台 → http://localhost:${PORT}`));
