import { exec, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function ensureDistReady() {
  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexHtml)) return;
  console.log('[preview] 未检测到 dist/index.html，正在执行静态构建...');
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const res = spawnSync(npmBin, ['run', 'build'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });
  if (res.status !== 0 || !fs.existsSync(indexHtml)) {
    console.error('[preview] 构建失败，无法启动本地预览服务。');
    process.exit(res.status ?? 1);
  }
}

function resolveFileTarget(reqUrl) {
  let cleanPath = '/';
  try {
    cleanPath = decodeURIComponent((reqUrl || '/').split('?')[0].split('#')[0]);
  } catch {
    cleanPath = '/';
  }
  const normalized = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const rel = normalized.replace(/^[/\\]+/, '');
  const candidate = path.join(DIST_DIR, rel);

  if (!candidate.startsWith(DIST_DIR)) return null;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  const indexTarget = path.join(candidate, 'index.html');
  if (fs.existsSync(indexTarget) && fs.statSync(indexTarget).isFile()) {
    return indexTarget;
  }
  return null;
}

function openBrowser(targetUrl) {
  if (process.platform === 'win32') {
    exec(`cmd /c start "" "${targetUrl}"`);
  } else if (process.platform === 'darwin') {
    exec(`open "${targetUrl}"`);
  } else {
    exec(`xdg-open "${targetUrl}"`);
  }
}

function startServer(port, maxPort, shouldOpen, smokeTest) {
  const server = http.createServer((req, res) => {
    const filePath = resolveFileTarget(req.url ?? '/');
    if (!filePath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && port < maxPort) {
      console.log(`[preview] 端口 ${port} 已被占用，自动切换至端口 ${port + 1}...`);
      startServer(port + 1, maxPort, shouldOpen, smokeTest);
      return;
    }
    console.error(`[preview] 本地服务启动失败: ${err.message}`);
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    const previewUrl = `http://localhost:${port}/`;
    console.log('==========================================================');
    console.log('2027梯子查 · 本地静态预览服务已启动');
    console.log(`本地预览地址: ${previewUrl}`);
    console.log('使用说明: 保持本窗口开启即可浏览全站，按 Ctrl+C 停止服务');
    console.log('==========================================================');

    if (shouldOpen) {
      openBrowser(previewUrl);
    }

    if (smokeTest) {
      const probeUrls = [
        `http://127.0.0.1:${port}/`,
        `http://127.0.0.1:${port}/ranking/`,
        `http://127.0.0.1:${port}/tier-list/`,
        `http://127.0.0.1:${port}/sitemap.xml`,
        `http://127.0.0.1:${port}/robots.txt`,
        `http://127.0.0.1:${port}/guides/selection-matrix-2027/`,
        `http://127.0.0.1:${port}/clients/clash-verge/`,
        `http://127.0.0.1:${port}/issues/ai-captcha-frequent-risk/`,
      ];
      Promise.all(probeUrls.map((u) => fetch(u).then((r) => r.status)))
        .then((statuses) => {
          console.log(`[preview] smoke-test HTTP 状态码: ${statuses.join(', ')}`);
          server.close(() => process.exit(statuses.every((s) => s === 200) ? 0 : 1));
        })
        .catch((err) => {
          console.error('[preview] smoke-test 异常:', err.message);
          server.close(() => process.exit(1));
        });
    }
  });
}

ensureDistReady();

const shouldOpen = process.argv.includes('--open');
const smokeTest = process.argv.includes('--smoke-test');
const portArg = process.argv.find((a) => a.startsWith('--port='));
const startPort = portArg ? Number(portArg.split('=')[1]) || 4321 : 4321;

startServer(startPort, startPort + 50, shouldOpen, smokeTest);
