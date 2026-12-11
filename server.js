// Minimal local Overleaf: projects on disk, LaTeX compile via latexmk (or tectonic).
const http = require('http'), fs = require('fs'), path = require('path');
const { spawn, spawnSync } = require('child_process');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, 'projects');
const PUB = path.join(__dirname, 'public');
const CM = path.join(__dirname, 'node_modules', 'codemirror');
process.env.PATH += ':/Library/TeX/texbin:/opt/homebrew/bin:/usr/local/bin';
fs.mkdirSync(ROOT, { recursive: true });

const has = c => spawnSync('which', [c]).status === 0;
const ENGINE = has('latexmk') ? 'latexmk' : has('tectonic') ? 'tectonic' : null;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.pdf': 'application/pdf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif' };

const TEMPLATES = {
  article: `\\documentclass[11pt]{article}
\\usepackage[utf8]{inputenc}
\\usepackage{amsmath, graphicx}
\\title{Untitled}
\\author{Your Name}
\\date{\\today}

\\begin{document}
\\maketitle

\\section{Introduction}
Hello, world! Edit this file, then press \\textbf{Recompile}.

\\section{Method}
\\subsection{Setup}
Inline math $e^{i\\pi}+1=0$ and a display equation:
\\begin{equation}
  \\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
\\end{equation}

\\section{Conclusion}
Done.

\\end{document}
`,
  report: `\\documentclass[11pt]{report}
\\usepackage[utf8]{inputenc}
\\title{Untitled Report}
\\author{Your Name}

\\begin{document}
\\maketitle
\\tableofcontents

\\chapter{Introduction}
\\section{Background}
Text goes here.

\\chapter{Results}
\\section{Findings}
More text.

\\end{document}
`,
  beamer: `\\documentclass{beamer}
\\usetheme{Madrid}
\\title{Untitled Talk}
\\author{Your Name}

\\begin{document}
\\frame{\\titlepage}

\\section{Overview}
\\begin{frame}{Outline}
  \\begin{itemize}
    \\item First point
    \\item Second point
  \\end{itemize}
\\end{frame}

\\end{document}
`,
  blank: `\\documentclass{article}
\\begin{document}

\\end{document}
`,
};

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};
const fail = (res, code, msg) => send(res, code, { error: msg });

const projDir = id => /^[a-z0-9-]+$/.test(id) ? path.join(ROOT, id) : null;
// Resolve a user-supplied relative path inside a project; null if it escapes or hits internals.
function safe(dir, rel) {
  if (!rel) return null;
  const p = path.resolve(dir, rel);
  if (!p.startsWith(dir + path.sep) || rel.split(/[\\/]/).some(s => s.startsWith('.'))) return null;
  return p;
}
const touch = dir => { const t = new Date(); try { fs.utimesSync(path.join(dir, '.minileaf.json'), t, t); } catch {} };
const meta = dir => JSON.parse(fs.readFileSync(path.join(dir, '.minileaf.json'), 'utf8'));

function tree(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true })
    .filter(e => !e.name.startsWith('.'))
    .map(e => {
      const p = rel ? rel + '/' + e.name : e.name;
      return e.isDirectory() ? { name: e.name, path: p, type: 'dir', children: tree(dir, p) } : { name: e.name, path: p, type: 'file' };
    })
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
}

function mainFile(dir) {
  if (fs.existsSync(path.join(dir, 'main.tex'))) return 'main.tex';
  return fs.readdirSync(dir).find(f => f.endsWith('.tex') && /\\documentclass/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
}

const running = new Set();
function compile(id, dir) {
  return new Promise(resolve => {
    const main = mainFile(dir);
    if (!main) return resolve({ ok: false, log: 'No main .tex file with \\documentclass found in the project root.', main: null });
    if (!ENGINE) return resolve({ ok: false, log: 'Neither latexmk nor tectonic is installed.', main });
    const args = ENGINE === 'latexmk'
      ? ['-pdf', '-interaction=nonstopmode', '-file-line-error', '-outdir=.build', main]
      : ['--outdir', '.build', '--keep-logs', main];
    fs.mkdirSync(path.join(dir, '.build'), { recursive: true });
    const p = spawn(ENGINE, args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    p.stdout.on('data', d => (log += d)); p.stderr.on('data', d => (log += d));
    const timer = setTimeout(() => { p.kill('SIGKILL'); log += '\n[minileaf] Compile timed out after 90s and was killed.\n'; }, 90000);
    p.on('error', e => { log += String(e); });
    p.on('close', code => {
      clearTimeout(timer);
      resolve({ ok: code === 0, log, main, pdf: fs.existsSync(path.join(dir, '.build', main.replace(/\.tex$/, '.pdf'))) });
    });
  });
}

const readBody = req => new Promise((ok, no) => {
  const chunks = []; let n = 0;
  req.on('data', c => { n += c.length; if (n > 50e6) { no(new Error('too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => ok(Buffer.concat(chunks)));
  req.on('error', no);
});

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // after "api"
  const m = req.method, q = url.searchParams;

  if (parts[0] === 'projects' && parts.length === 1) {
    if (m === 'GET') {
      const list = fs.readdirSync(ROOT).filter(d => fs.existsSync(path.join(ROOT, d, '.minileaf.json'))).map(id => {
        const dir = path.join(ROOT, id);
        return { id, name: meta(dir).name, modified: fs.statSync(path.join(dir, '.minileaf.json')).mtimeMs };
      }).sort((a, b) => b.modified - a.modified);
      return send(res, 200, list);
    }
    if (m === 'POST') {
      const { name, template } = JSON.parse((await readBody(req)).toString() || '{}');
      if (!name || !name.trim()) return fail(res, 400, 'Name required');
      const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
      let id = base, i = 2;
      while (fs.existsSync(path.join(ROOT, id))) id = base + '-' + i++;
      const dir = path.join(ROOT, id);
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'main.tex'), (TEMPLATES[template] || TEMPLATES.article).replace('Untitled', name.trim().replace(/[\\{}$&#^_%~]/g, '')));
      fs.writeFileSync(path.join(dir, '.minileaf.json'), JSON.stringify({ name: name.trim() }));
      return send(res, 201, { id });
    }
  }

  if (parts[0] === 'projects' && parts.length === 2 && m === 'DELETE') {
    const dir = projDir(parts[1]);
    if (!dir || !fs.existsSync(path.join(dir, '.minileaf.json'))) return fail(res, 404, 'No such project');
    fs.rmSync(dir, { recursive: true });
    return send(res, 200, {});
  }

  if (parts[0] === 'p' && parts[1]) {
    const dir = projDir(parts[1]);
    if (!dir || !fs.existsSync(path.join(dir, '.minileaf.json'))) return fail(res, 404, 'No such project');
    const what = parts[2], rel = q.get('path');

    if (what === 'info') return send(res, 200, { name: meta(dir).name, main: mainFile(dir), engine: ENGINE, hasPdf: fs.existsSync(path.join(dir, '.build')) && fs.readdirSync(path.join(dir, '.build')).some(f => f.endsWith('.pdf')) });
    if (what === 'tree') return send(res, 200, tree(dir));
    if (what === 'compile' && m === 'POST') {
      if (running.has(parts[1])) return fail(res, 409, 'Already compiling');
      running.add(parts[1]);
      try { return send(res, 200, await compile(parts[1], dir)); } finally { running.delete(parts[1]); }
    }
    if (what === 'pdf') {
      const main = mainFile(dir), f = main && path.join(dir, '.build', main.replace(/\.tex$/, '.pdf'));
      if (!f || !fs.existsSync(f)) return fail(res, 404, 'No PDF yet');
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store', ...(q.has('dl') && { 'Content-Disposition': `attachment; filename="${main.replace(/\.tex$/, '.pdf')}"` }) });
      return fs.createReadStream(f).pipe(res);
    }

    const target = safe(dir, rel);
    if (what === 'file') {
      if (!target) return fail(res, 400, 'Bad path');
      if (m === 'GET') {
        if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) return fail(res, 404, 'Not found');
        res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        return fs.createReadStream(target).pipe(res);
      }
      if (m === 'PUT') { // also used for uploads (raw bytes)
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, await readBody(req)); touch(dir);
        return send(res, 200, {});
      }
      if (m === 'POST') { // create file or folder
        if (fs.existsSync(target)) return fail(res, 409, 'Already exists');
        if (q.get('type') === 'dir') fs.mkdirSync(target, { recursive: true });
        else { fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, ''); }
        touch(dir); return send(res, 201, {});
      }
      if (m === 'DELETE') {
        if (!fs.existsSync(target)) return fail(res, 404, 'Not found');
        fs.rmSync(target, { recursive: true }); touch(dir); return send(res, 200, {});
      }
    }
    if (what === 'rename' && m === 'POST') {
      const to = safe(dir, q.get('to'));
      if (!target || !to || !fs.existsSync(target)) return fail(res, 400, 'Bad path');
      if (fs.existsSync(to)) return fail(res, 409, 'Target exists');
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(target, to); touch(dir); return send(res, 200, {});
    }
  }
  fail(res, 404, 'Not found');
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    let f;
    if (url.pathname.startsWith('/vendor/')) f = path.join(CM, url.pathname.slice(8));
    else f = path.join(PUB, url.pathname === '/' ? 'index.html' : url.pathname);
    const base = url.pathname.startsWith('/vendor/') ? CM : PUB;
    if (!path.resolve(f).startsWith(base + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, 'Not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) fail(res, 500, e.message); else res.end();
  }
}).listen(PORT, '127.0.0.1', () => console.log(`minileaf on http://localhost:${PORT}  (engine: ${ENGINE})`));
