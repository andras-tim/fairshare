import { createApp } from 'vue';
import App from './App.vue';
import './fonts/fonts.css';
import './app.css';

createApp(App).mount('#app');

// Starts without a connection too, and lets the browser install the page as an app; the build writes sw.js (vite.config.js).
if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js').catch(() => {});
