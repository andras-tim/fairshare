import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Only the build gets the CSP: the dev server injects its styles inline.
const csp = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:" },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  base: './', // served from a sub-path on GitHub Pages
  plugins: [vue(), csp],
  build: { target: 'es2022' },
});
