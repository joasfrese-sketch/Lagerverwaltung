import { defineConfig } from 'vite';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Jede Bereitstellung bekommt eine Versionskennung. Die App fragt /version.json ab und weist auf neue Versionen hin.
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || String(Date.now());
const versionFile = () => ({
  name: 'version-file',
  apply: 'build',
  closeBundle() { writeFileSync(resolve('dist', 'version.json'), JSON.stringify({ version: VERSION, built: new Date().toISOString() })); },
});

export default defineConfig({ build: { target: 'es2020' }, define: { __APP_VERSION__: JSON.stringify(VERSION) }, plugins: [versionFile()] });
