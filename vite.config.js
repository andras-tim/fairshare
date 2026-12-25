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

// VITE_SHARE_API: address of the worker that stores the shared sheets; without it the page has no such feature.
export default defineConfig(({ mode }) => ({
  base: './', // served from a sub-path on GitHub Pages
  plugins: [vue(), csp(loadEnv(mode, process.cwd()).VITE_SHARE_API ?? '')],
  build: { target: 'es2022' },
}));
