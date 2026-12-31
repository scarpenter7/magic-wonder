// Bundles the game into one self-contained HTML file: dist/index.html.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const result = await build({
  entryPoints: ['src/ui/main.ts'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  write: false,
});
const js = result.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
// Both stylesheets are included; the game switches on the one that belongs to the visuals in use.
const styles = ['classic', 'storybook'].map((name) => `<style data-css="${name}">${readFileSync(`src/ui/style-${name}.css`, 'utf8')}</style>`).join('\n');
// Two typefaces travel inside the page, so it needs nothing from the network: Cinzel for titles and Alegreya Sans
// for text (both SIL Open Font License, from @fontsource). The Midjourney set's first screen uses them.
const FACES = [
  ['MW Cinzel', '@fontsource/cinzel/files/cinzel-latin-600-normal.woff2', 600],
  ['MW Cinzel', '@fontsource/cinzel/files/cinzel-latin-700-normal.woff2', 700],
  ['MW Alegreya Sans', '@fontsource/alegreya-sans/files/alegreya-sans-latin-400-normal.woff2', 400],
  ['MW Alegreya Sans', '@fontsource/alegreya-sans/files/alegreya-sans-latin-500-normal.woff2', 500],
  ['MW Alegreya Sans', '@fontsource/alegreya-sans/files/alegreya-sans-latin-700-normal.woff2', 700],
];
const fonts = `<style>${FACES.map(([family, file, weight]) => `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(`node_modules/${file}`).toString('base64')}) format('woff2')}`).join('')}</style>`;
// The shared stylesheet (encyclopedia, tooltip layers) is always on; it follows whichever of the two is in use.
const shared = `<style>${readFileSync('src/ui/style-shared.css', 'utf8')}</style>`;
/** The page around the game: `head` is what only this way of serving it adds, `script` the game itself. */
const page = (head, script) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mage Knight</title>
${head}
${fonts}
${styles}
${shared}
</head>
<body>
<div id="app"></div>
${script}
</body>
</html>
`;
const html = page('<link rel="artifact-thumbnail" href="thumb.jpg">', `<script>${js}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KiB`);

// The game's own site (Firebase Hosting), where online play has a store of its own and needs nobody's page to be
// open: the same game, started by `src/site/main.ts`, which signs the visitor in before the game runs. The script is
// a file of its own, named for its contents, so a browser fetches it once and again only when the game changes.
// Built only where `firebase.config.json` says which Firebase project the site belongs to.
if (existsSync('firebase.config.json')) {
  const config = JSON.parse(readFileSync('firebase.config.json', 'utf8'));
  const site = await build({
    entryPoints: ['src/site/main.ts'],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
    define: { MW_FIREBASE: JSON.stringify(config) },
  });
  const code = site.outputFiles[0].text;
  const name = `app.${createHash('sha256').update(code).digest('hex').slice(0, 12)}.js`;
  mkdirSync('dist/site', { recursive: true });
  for (const f of readdirSync('dist/site')) if (/^app\.[0-9a-f]+\.js$/.test(f)) rmSync(`dist/site/${f}`);
  cpSync('site', 'dist/site', { recursive: true });
  writeFileSync(`dist/site/${name}`, code);
  const head = '<meta name="theme-color" content="#14110d">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">';
  writeFileSync('dist/site/index.html', page(head, `<script src="${name}"></script>`));
  const pv = await build({ entryPoints: ['preview/online.ts'], bundle: true, format: 'iife', target: 'es2022', minify: true, write: false });
  writeFileSync('dist/site/preview-online.js', pv.outputFiles[0].text);
  writeFileSync('dist/site/preview-online.html', page('', '<script src="preview-online.js"></script>'));
  console.log(`dist/site/index.html + ${name} ${(code.length / 1024).toFixed(0)} KiB (project ${config.projectId})`);
} else {
  console.log('dist/site not built: there is no firebase.config.json (see firebase.config.example.json)');
}
