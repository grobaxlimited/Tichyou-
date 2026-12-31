import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, '.vercel', 'output');
const staticDir = path.join(outDir, 'static');
const funcDir = path.join(outDir, 'functions', 'api', 'index.func');

// Clean previous Vercel Build Output
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(staticDir, { recursive: true });
fs.mkdirSync(funcDir, { recursive: true });

// 1. Build Vite frontend SPA (+ PWA assets) into dist/
execSync('npx vite build', { stdio: 'inherit' });

// 2. Copy dist/ into .vercel/output/static/
fs.cpSync(path.join(root, 'dist'), staticDir, { recursive: true });

// 3. Bundle the Express serverless handler into a single self-contained CJS file
//    (no node_modules lookup or ESM extension ambiguity at runtime on Vercel)
const outfile = path.join(funcDir, 'index.cjs');
execSync(
  [
    'npx esbuild server/vercel-entry.ts',
    '--bundle',
    '--platform=node',
    '--format=cjs',
    '--external:vite',
    `--outfile=${JSON.stringify(outfile)}`,
  ].join(' '),
  { stdio: 'inherit' }
);

// Ensure Node treats index.cjs cleanly as CommonJS even though root package.json is "type": "module"
fs.writeFileSync(
  path.join(funcDir, 'package.json'),
  JSON.stringify({ type: 'commonjs' }, null, 2) + '\n'
);

// Ensure module.exports is the handler function directly for Vercel's Nodejs launcher
const bundled = fs.readFileSync(outfile, 'utf8');
fs.writeFileSync(
  outfile,
  bundled +
    '\nif (module.exports && typeof module.exports.default === "function") { module.exports = module.exports.default; }\n'
);

// 4. Write Vercel function config
fs.writeFileSync(
  path.join(funcDir, '.vc-config.json'),
  JSON.stringify(
    {
      runtime: 'nodejs22.x',
      handler: 'index.cjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
      maxDuration: 30,
    },
    null,
    2
  ) + '\n'
);

// 5. Write Vercel Build Output API v3 routing config
fs.writeFileSync(
  path.join(outDir, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '^/api(?:/.*)?$', dest: '/api/index' },
        { src: '^/sitemap\\.xml$', dest: '/api/index' },
        {
          src: '^/assets/.*$',
          headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
          continue: true,
        },
        {
          src: '^/(?:sw\\.js|manifest\\.webmanifest|index\\.html)?$',
          headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
          continue: true,
        },
        { handle: 'filesystem' },
        // Never serve index.html for missing JS/CSS/font/image assets (causes blank white MIME error on refresh)
        { src: '^/assets/.*$', status: 404 },
        { src: '^/.*\\.(?:js|mjs|css|map|png|jpg|jpeg|webp|svg|ico|woff2?|webmanifest|json)$', status: 404 },
        {
          src: '^/.*$',
          dest: '/index.html',
          headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
        },
      ],
    },
    null,
    2
  ) + '\n'
);

console.log('Built Vercel Build Output API v3 bundle in .vercel/output');
