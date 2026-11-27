// 抽帧审片：node stills.mjs <bundle目录> <输出目录> 秒数...   （一次开浏览器出多张，比 remotion still 快很多）
import {renderStill, selectComposition} from '@remotion/renderer';
const [serve, out, ...ts] = process.argv.slice(2);
const browserExecutable = process.env.CHROME_PATH;
const comp = await selectComposition({browserExecutable, serveUrl: serve, id: 'Explainer'});
for (const t of ts.map(Number)) {
  const f = Math.min(comp.durationInFrames - 1, Math.round(t * comp.fps));
  await renderStill({browserExecutable, composition: comp, serveUrl: serve, output: `${out}/s_${String(f).padStart(5, '0')}.jpg`, frame: f, imageFormat: 'jpeg', jpegQuality: 85});
  process.stdout.write(`${t} `);
}
console.log();
