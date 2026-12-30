import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
await mkdir('dist/club', { recursive: true });
await build({
  entryPoints: ['club/main.tsx'],
  outfile: 'dist/club/app.js',
  bundle: true,
  jsx: 'automatic',
  target: 'es2020',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});
for (const f of ['index.html', 'globals.css', 'share.css', 'gift.svg', 'polo.webp'])
  await copyFile('club/' + f, 'dist/club/' + f);
