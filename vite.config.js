import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

// Only the build gets the CSP: the dev server injects its styles inline.
const csp = (shareApi) => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'" + (shareApi && ` ${new URL(shareApi).origin}`) },
      injectTo: 'head-prepend',
    },
  ],
});

// Writes sw.js from src/sw.js: the files of this build, and a version that changes with any of them.
const serviceWorker = () => ({
  name: 'service-worker',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const hash = createHash('sha256');
    const files = ['./'];
    for (const [name, file] of Object.entries(bundle)) {
      hash.update(name).update(file.code ?? file.source);
      if (name !== 'index.html') files.push(name);
    }
    for (const name of readdirSync('public')) {
      hash.update(name).update(readFileSync(`public/${name}`));
      files.push(name);
    }
    const source = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace("['__FILES__']", JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});

// VITE_SHARE_API: address of the worker that stores the shared sheets; without it the page has no such feature.
export default defineConfig(({ mode }) => ({
  base: './', // served from a sub-path on GitHub Pages
  plugins: [vue(), csp(loadEnv(mode, process.cwd()).VITE_SHARE_API ?? ''), serviceWorker()],
  build: { target: 'es2022' },
}));
