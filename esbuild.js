const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

async function main() {
  const extCtx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    format: 'cjs',
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: 'node',
    outfile: 'dist/extension.js',
    external: ['vscode'],
    logLevel: 'silent',
  });

  const webviewCtx = await esbuild.context({
    entryPoints: ['src/webview/main.ts'],
    bundle: true,
    format: 'iife',
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: 'browser',
    outfile: 'dist/webview/main.js',
    logLevel: 'silent',
  });

  const cssSrc = path.join(__dirname, 'src', 'webview', 'style.css');
  const cssDst = path.join(__dirname, 'dist', 'webview', 'style.css');
  fs.mkdirSync(path.dirname(cssDst), { recursive: true });
  fs.copyFileSync(cssSrc, cssDst);

  if (watch) {
    await Promise.all([extCtx.watch(), webviewCtx.watch()]);
  } else {
    await Promise.all([extCtx.rebuild(), webviewCtx.rebuild()]);
    await extCtx.dispose();
    await webviewCtx.dispose();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
