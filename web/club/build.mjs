import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
await mkdir('dist/club', { recursive: true });
await build({
  entryPoints: { app: 'club/main.tsx', wardrobe: 'club/legacy.tsx' },
  outdir: 'dist/club',
  bundle: true,
  jsx: 'automatic',
  target: 'es2020',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});
for (const f of ['index.html', 'globals.css', 'shirt.css', 'share.css', 'gift.svg', 'polo.webp'])
  await copyFile('club/' + f, 'dist/club/' + f);
