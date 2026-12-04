// Bundles the game into one self-contained HTML file: dist/index.html.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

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
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mage Knight</title>
<link rel="artifact-thumbnail" href="thumb.jpg">
${fonts}
${styles}
${shared}
</head>
<body>
<div id="app"></div>
<script>${js}</script>
</body>
</html>
`;
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KiB`);
