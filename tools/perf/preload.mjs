// Writes the list of program files into index.html, so that the browser asks for all of them at once instead of finding them one layer after the other.
// Run it after adding, renaming or removing a file under js/:   node tools/perf/preload.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), page = path.join(root, 'index.html'), seen = new Set(), far = new Set();
const walk = f => { if (seen.has(f)) return; seen.add(f); const t = fs.readFileSync(path.join(root, f), 'utf8'); for (const m of t.matchAll(/(?:^|[;\n])\s*(?:import|export)\s+(?:[\w*{][^;'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g)) { const s = m[1]; if (s.startsWith('.')) walk(path.posix.join(path.posix.dirname(f), s)); else far.add(s); } };
walk('js/main.js'); let html = fs.readFileSync(page, 'utf8'); const map = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports, url = s => map[s] ?? map['three/addons/'] + s.slice(13);
const list = [...[...far].map(url), map.three.replace('three.module.js', 'three.core.js')].sort().map(u => `<link rel="modulepreload" crossorigin href="${u}">`).concat([...seen].map(f => `<link rel="modulepreload" href="${f}">`)).join('\n');
html = html.replace(/\n<!-- files -->.*?<!-- \/files -->/s, '').replace(/(<script type="importmap">.*?<\/script>)/s, (_, a) => `${a}\n<!-- files -->\n${list}\n<!-- /files -->`); fs.writeFileSync(page, html); console.log(`${seen.size} own files, ${far.size + 1} from outside`);
