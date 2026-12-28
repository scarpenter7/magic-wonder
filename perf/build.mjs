// Temporary: builds pages that time the map's movement, one from the sources in each folder given.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const hook = `
;(globalThis as any).__perf = {
  start(state: any) { show(new Game(state)); render(); },
  view: () => view, applyView: (a?: boolean) => applyView(a), render: () => render(), theme: (t: string) => { setTheme(t); render(); },
};`;
const [state, ...pairs] = process.argv.slice(2);
for (const pair of pairs) {
  const [name, root] = pair.split('=');
  const main = resolve(root, 'src/ui/main.ts');
  const r = await build({ stdin: { contents: `import ${JSON.stringify(main)};\nimport './harness.ts';`, resolveDir: resolve('perf'), loader: 'ts' }, bundle: true, format: 'iife', target: 'es2022', minify: true, write: false, nodePaths: [resolve('node_modules')],
    plugins: [{ name: 'hook', setup(b) { b.onLoad({ filter: /src\/ui\/main\.ts$/ }, () => ({ contents: readFileSync(main, 'utf8') + hook, loader: 'ts', resolveDir: resolve(root, 'src/ui') })); } }] });
  const css = ['classic', 'storybook'].map((n) => `<style data-css="${n}">${readFileSync(`${root}/src/ui/style-${n}.css`, 'utf8')}</style>`).join('') + `<style>${readFileSync(`${root}/src/ui/style-shared.css`, 'utf8')}</style>`;
  const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  mkdirSync(`dist/site/${name}`, { recursive: true });
  writeFileSync(`dist/site/${name}/index.html`, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${name}</title>${css}</head><body><div id="app"></div><script>localStorage.setItem('mw-visuals',new URLSearchParams(location.search).get('set')||'midjourney');window.__state=${readFileSync(state, 'utf8').replace(/</g, '\\u003c')};</script><script>${js}</script></body></html>`);
  console.log(name, 'built');
}
