import { defineConfig } from 'vite';

// GitHub Pages serves project sites from /<repo>/, so every emitted asset URL
// has to be relative to that. Locally (and on a root/apex domain) serve from /.
const base = process.env.GITHUB_ACTIONS ? '/game2/' : '/';

export default defineConfig({
  base,
  server: {
    host: '0.0.0.0',
    port: 3000,
    cors: true,
    allowedHosts: true
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js']
  }
});
