import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const OUTPUT_FILE = path.join(ROOT_DIR, 'local-preview.html');

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function decodeEntities(raw) {
  return raw
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .trim();
}

function serializeJsonScript(obj) {
  return JSON.stringify(obj)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

function distFileToRoute(filePath) {
  const rel = path.relative(DIST_DIR, filePath).replaceAll('\\', '/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel;
}

function toDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
  };
  const mime = mimeMap[ext];
  if (!mime || !fs.existsSync(filePath)) return null;
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

function inlineBodyImageAssets(htmlBody, assetMap) {
  return htmlBody.replace(/src="(\/images\/[^"]+)"/gi, (full, assetPath) => {
    const uri = assetMap.get(assetPath);
    return uri ? `src="${uri}"` : full;
  });
}

function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.log('[offline-preview] 未检测到 dist/index.html，正在运行静态构建...');
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const res = spawnSync(npmBin, ['run', 'build'], { cwd: ROOT_DIR, stdio: 'inherit' });
    if (res.status !== 0 || !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
      console.error('[offline-preview] 构建失败，无法生成离线预览文件。');
      process.exit(res.status ?? 1);
    }
  }

  const distFiles = walkFiles(DIST_DIR);
  const cssBlocks = [];
  for (const f of distFiles) {
    if (f.endsWith('.css')) {
      cssBlocks.push(fs.readFileSync(f, 'utf8').replace(/<\/style/gi, '<\\/style'));
    }
  }
  const bundledCss = cssBlocks.join('\n');

  const assetDataMap = new Map();
  for (const f of distFiles) {
    const route = distFileToRoute(f);
    if (route === '/favicon.svg' || route.startsWith('/images/')) {
      const uri = toDataUri(f);
      if (uri) assetDataMap.set(route, uri);
    }
  }
  const faviconUri = assetDataMap.get('/favicon.svg') || '';

  const pages = {};
  for (const f of distFiles) {
    if (!f.endsWith('.html')) continue;
    const html = fs.readFileSync(f, 'utf8');
    const route = distFileToRoute(f);
    const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
    const bodyMatch = /<body\b([^>]*)>([\s\S]*)<\/body>/i.exec(html);
    const classMatch = /class="([^"]*)"/i.exec(bodyMatch?.[1] || '');
    const rawBody = bodyMatch ? bodyMatch[2] : html;
    pages[route] = {
      title: titleMatch ? decodeEntities(titleMatch[1]) : '2027梯子查',
      body: inlineBodyImageAssets(rawBody, assetDataMap),
      bodyClass: classMatch
        ? classMatch[1]
        : 'flex min-h-screen flex-col bg-[#EDEFF4] text-[#161D2C]',
    };
  }

  const searchJsonPath = path.join(DIST_DIR, 'search-index.json');
  const searchIndex = fs.existsSync(searchJsonPath)
    ? JSON.parse(fs.readFileSync(searchJsonPath, 'utf8'))
    : [];

  const rawFiles = {};
  for (const fname of ['sitemap.xml', 'feed.xml', 'robots.txt']) {
    const fp = path.join(DIST_DIR, fname);
    if (fs.existsSync(fp)) rawFiles['/' + fname] = fs.readFileSync(fp, 'utf8');
  }

  const pageCount = Object.keys(pages).length;
  const homePage = pages['/'] || {
    title: '2027梯子查',
    body: '',
    bodyClass: 'flex min-h-screen flex-col bg-[#EDEFF4] text-[#161D2C]',
  };

  const outHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${homePage.title}</title>
  ${faviconUri ? `<link rel="icon" type="image/svg+xml" href="${faviconUri}" />` : ''}
  <style>${bundledCss}</style>
  <style>
    #cha-offline-pill {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 9999;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      border-radius: 8px;
      background: #161D2C;
      color: #EDF2F7;
      border: 1px solid #1155CC;
      padding: 8px 14px;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      box-shadow: 0 8px 24px rgba(17, 85, 204, 0.22);
    }
    #cha-offline-pill a,
    #cha-offline-pill button {
      color: #93C5FD;
      background: transparent;
      border: 0;
      padding: 0;
      cursor: pointer;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
    }
    #cha-offline-pill a:hover,
    #cha-offline-pill button:hover {
      color: #FFFFFF;
      text-decoration: underline;
    }
  </style>
</head>
<body class="${homePage.bodyClass}">
  <div id="cha-offline-root" class="flex min-h-screen flex-col"></div>

  <div id="cha-offline-pill" role="status" aria-label="单文件离线预览控制条">
    <span>2027梯子查 · 本地单文件离线预览 (${pageCount} 页)</span>
    <a href="/">首页</a>
    <a href="/ranking/">机场排行</a>
    <a href="/tier-list/">三梯队</a>
    <a href="/providers/">全览</a>
    <button type="button" id="cha-offline-close" aria-label="隐藏离线提示">×</button>
  </div>

  <script>
    (function () {
      const PAGES = ${serializeJsonScript(pages)};
      const SEARCH_INDEX = ${serializeJsonScript(searchIndex)};
      const RAW_FILES = ${serializeJsonScript(rawFiles)};

      const rootEl = document.getElementById('cha-offline-root');
      const pillEl = document.getElementById('cha-offline-pill');
      const closeBtn = document.getElementById('cha-offline-close');
      if (closeBtn && pillEl) {
        closeBtn.addEventListener('click', function () {
          pillEl.style.display = 'none';
        });
      }

      const nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
      window.fetch = function (input, init) {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url === '/search-index.json' || url.endsWith('/search-index.json')) {
          return Promise.resolve(
            new Response(JSON.stringify(SEARCH_INDEX), {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            })
          );
        }
        if (nativeFetch) return nativeFetch(input, init);
        return Promise.reject(new Error('Offline preview'));
      };

      function normalizeRoute(rawPath) {
        let p = (rawPath || '/').split('?')[0].split('#')[0];
        if (!p.startsWith('/')) p = '/' + p;
        const last = p.split('/').pop() || '';
        if (p !== '/' && !p.endsWith('/') && !last.includes('.')) {
          p += '/';
        }
        return p;
      }

      function parseTargetUrl(target) {
        let str = target || '/';
        let hash = '';
        const hashIdx = str.indexOf('#');
        if (hashIdx >= 0) {
          hash = str.slice(hashIdx);
          str = str.slice(0, hashIdx);
        }
        let search = '';
        const qIdx = str.indexOf('?');
        if (qIdx >= 0) {
          search = str.slice(qIdx);
          str = str.slice(0, qIdx);
        }
        return {
          path: normalizeRoute(str),
          search,
          hash,
        };
      }

      function escapeHtmlText(text) {
        return text
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;');
      }

      function runPageInlineScripts(container) {
        const scripts = Array.from(container.querySelectorAll('script'));
        for (const oldScript of scripts) {
          const type = (oldScript.getAttribute('type') || '').toLowerCase();
          if (type === 'application/ld+json') continue;
          const code = (oldScript.textContent || '').replaceAll(
            'window.location.search',
            '(window.__CHA_OFFLINE_SEARCH__ || "")'
          );
          const fresh = document.createElement('script');
          fresh.textContent = '(function(){\\n' + code + '\\n})();';
          oldScript.replaceWith(fresh);
        }
      }

      let ignoreHashChange = false;

      function showRawFilePage(filePath) {
        const home = PAGES['/'];
        document.title = filePath + ' · 2027梯子查离线预览';
        rootEl.innerHTML = home.body;
        const mainEl = rootEl.querySelector('main');
        if (mainEl) {
          mainEl.innerHTML =
            '<div class="rounded-md border border-[#CBD2E0] bg-white p-6 space-y-4">' +
              '<div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3E7F0] pb-3">' +
                '<h1 class="text-lg font-extrabold text-[#161D2C]">静态文件离线预览：' + escapeHtmlText(filePath) + '</h1>' +
                '<a href="/" class="rounded bg-[#1155CC] px-3 py-1.5 text-xs font-extrabold text-white whitespace-nowrap hover:bg-[#0C419E]">返回首页</a>' +
              '</div>' +
              '<pre class="overflow-x-auto rounded border border-[#CBD2E0] bg-[#EDEFF4] p-4 font-mono text-xs leading-relaxed text-[#3D485E]">' +
                escapeHtmlText(RAW_FILES[filePath]) +
              '</pre>' +
            '</div>';
        }
        window.scrollTo(0, 0);
      }

      function goToRoute(target, pushHash) {
        const parsed = parseTargetUrl(target);
        const routeWithQuery = parsed.path + parsed.search;

        if (pushHash) {
          const nextHash = '#' + routeWithQuery;
          if (window.location.hash !== nextHash) {
            ignoreHashChange = true;
            window.location.hash = nextHash;
            setTimeout(function () {
              ignoreHashChange = false;
            }, 0);
          }
        }

        if (Object.prototype.hasOwnProperty.call(RAW_FILES, parsed.path)) {
          showRawFilePage(parsed.path);
          return;
        }

        const page = PAGES[parsed.path] || PAGES['/'];
        document.title = page.title;
        document.body.className = page.bodyClass;
        window.__CHA_OFFLINE_SEARCH__ = parsed.search;

        rootEl.innerHTML = page.body;
        runPageInlineScripts(rootEl);

        if (parsed.hash && parsed.hash.length > 1) {
          const targetId = decodeURIComponent(parsed.hash.slice(1));
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
            return;
          }
        }
        window.scrollTo(0, 0);
      }

      document.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
          return;
        }
        const anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!anchor) return;
        if (anchor.hasAttribute('download')) return;
        const targetAttr = anchor.getAttribute('target');
        if (targetAttr && targetAttr !== '_self') return;

        const href = anchor.getAttribute('href') || '';
        if (!href) return;

        if (href.startsWith('#')) {
          if (href.startsWith('#/')) {
            e.preventDefault();
            goToRoute(href.slice(1), true);
            return;
          }
          e.preventDefault();
          const id = decodeURIComponent(href.slice(1));
          const targetEl = id ? document.getElementById(id) : null;
          if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth' });
          return;
        }

        if (/^(?:https?:|mailto:|tel:|javascript:)/i.test(href)) return;

        if (href.startsWith('/')) {
          e.preventDefault();
          goToRoute(href, true);
        }
      });

      document.addEventListener('submit', function (e) {
        const form = e.target;
        if (!form || form.tagName !== 'FORM') return;
        const action = form.getAttribute('action') || '';
        if (!action.startsWith('/')) return;
        e.preventDefault();
        const fd = new FormData(form);
        const params = new URLSearchParams();
        for (const [k, v] of fd.entries()) params.append(k, String(v));
        const qs = params.toString();
        goToRoute(action + (qs ? '?' + qs : ''), true);
      });

      window.addEventListener('hashchange', function () {
        if (ignoreHashChange) return;
        const h = window.location.hash || '';
        if (h.startsWith('#/')) goToRoute(h.slice(1), false);
        else if (!h || h === '#') goToRoute('/', false);
      });

      const initialHash = window.location.hash || '';
      if (initialHash.startsWith('#/')) goToRoute(initialHash.slice(1), false);
      else goToRoute('/', false);
    })();
  </script>
</body>
</html>
`;

  fs.writeFileSync(OUTPUT_FILE, outHtml, 'utf8');
  const sizeKb = (Buffer.byteLength(outHtml, 'utf8') / 1024).toFixed(1);
  console.log(`[offline-preview] 已生成单文件离线预览: ${OUTPUT_FILE} (内置 ${pageCount} 页, ${sizeKb} KB)`);
}

main();
