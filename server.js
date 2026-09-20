const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/excel', (req, res) => res.sendFile(path.join(__dirname, 'public', 'excel.html')));
app.get('/word', (req, res) => res.sendFile(path.join(__dirname, 'public', 'word.html')));
app.get('/view/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'viewer.html')));

app.get('/api/files', (req, res) => {
  const files = fs.readdirSync(UPLOADS_DIR)
    .filter(f => f.endsWith('.kvcel') || f.endsWith('.kvw'))
    .map(f => {
      const s = fs.statSync(path.join(UPLOADS_DIR, f));
      return { name: f, size: s.size, modified: s.mtime, type: f.endsWith('.kvcel') ? 'excel' : 'word' };
    })
    .sort((a, b) => new Date(b.modified) - new Date(a.modified));
  res.json(files);
});

app.get('/api/file/:filename', (req, res) => {
  const fp = path.join(UPLOADS_DIR, req.params.filename);
  if (!fs.existsSync(fp)) return res.status(404).json({ error: 'Not found' });
  res.json({ filename: req.params.filename, content: JSON.parse(fs.readFileSync(fp, 'utf8')) });
});

app.post('/api/file/save', (req, res) => {
  const { filename, content, type } = req.body;
  if (!filename || !content) return res.status(400).json({ error: 'Missing data' });
  const ext = type === 'excel' ? '.kvcel' : '.kvw';
  const safe = filename.replace(/[^a-zA-Z0-9_\- ]/g, '_');
  const full = safe.endsWith(ext) ? safe : safe + ext;
  fs.writeFileSync(path.join(UPLOADS_DIR, full), JSON.stringify(content, null, 2));
  res.json({ success: true, filename: full });
});

app.delete('/api/file/:filename', (req, res) => {
  const fp = path.join(UPLOADS_DIR, req.params.filename);
  if (fs.existsSync(fp)) { fs.unlinkSync(fp); res.json({ success: true }); }
  else res.status(404).json({ error: 'Not found' });
});

app.get('/api/export/:filename', (req, res) => {
  const fp = path.join(UPLOADS_DIR, req.params.filename);
  if (!fs.existsSync(fp)) return res.status(404).send('Not found');

  const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
  const name = req.params.filename;
  const shortName = name.replace(/\.(kvcel|kvw)$/, '');

  if (name.endsWith('.kvw')) {
    const html = generateWordExport(shortName, data);
    res.setHeader('Content-Disposition', `attachment; filename="${shortName}.html"`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  }

  if (name.endsWith('.kvcel')) {
    const html = generateExcelExport(shortName, data);
    res.setHeader('Content-Disposition', `attachment; filename="${shortName}.html"`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  }

  res.download(fp);
});

function generateWordExport(name, data) {
  const content = data.html || data.text || '';
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#0c0c0c;color:#cccccc;font-family:'Consolas','Courier New',monospace;min-height:100vh;display:flex;flex-direction:column}
.titlebar{background:#012456;padding:6px 12px;display:flex;align-items:center;gap:10px;border-bottom:1px solid #333}
.titlebar-icon{width:16px;height:16px;background:#2b579a;border-radius:2px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff;font-weight:700}
.titlebar-text{color:#ccc;font-size:12px;flex:1}
.titlebar-dots{display:flex;gap:2px}
.titlebar-dots span{width:12px;height:12px;border-radius:50%}
.titlebar-dots .close{background:#e81123}
.terminal{flex:1;padding:20px;overflow:auto}
.prompt{color:#569cd6;margin-bottom:4px;font-size:13px}
.prompt::before{content:'C:\\\\Users\\\\Viewer> ';color:#6a9955}
.content{padding:8px 0 8px 0;font-size:14px;line-height:1.7;white-space:pre-wrap;word-wrap:break-word;color:#d4d4d4}
.doc-content{font-family:'Segoe UI',sans-serif;color:#d4d4d4;line-height:1.8;white-space:pre-wrap}
.doc-content h1{font-size:24px;color:#569cd6;margin:16px 0 8px;border-bottom:1px solid #333;padding-bottom:6px}
.doc-content h2{font-size:20px;color:#4ec9b0;margin:14px 0 6px}
.doc-content h3{font-size:16px;color:#dcdcaa;margin:12px 0 4px}
.doc-content p{margin:6px 0}
.doc-content blockquote{border-left:3px solid #2b579a;padding-left:12px;color:#888;margin:8px 0}
.footer{background:#012456;padding:4px 12px;font-size:11px;color:#888;display:flex;justify-content:space-between}
</style>
</head>
<body>
<div class="titlebar">
  <div class="titlebar-icon">KV</div>
  <div class="titlebar-text">${name}.kvw</div>
  <div class="titlebar-dots"><span class="close"></span></div>
</div>
<div class="terminal">
  <div class="prompt">type "${name}.kvw"</div>
  <div class="doc-content">${escapeHtml(content)}</div>
</div>
<div class="footer"><span>KV Suite Viewer</span><span>UTF-8</span></div>
</body>
</html>`;
}

function generateExcelExport(name, data) {
  const cells = data.cells || {};
  const keys = Object.keys(cells);
  let maxRow = 0, maxCol = 0;
  keys.forEach(k => {
    const m = k.match(/^([A-Z]+)(\d+)$/);
    if (m) { maxCol = Math.max(maxCol, m[1].charCodeAt(0) - 65); maxRow = Math.max(maxRow, parseInt(m[2]) - 1); }
  });

  let tableHtml = '<table><thead><tr><th></th>';
  for (let c = 0; c <= maxCol; c++) tableHtml += `<th>${String.fromCharCode(65 + c)}</th>`;
  tableHtml += '</tr></thead><tbody>';
  for (let r = 0; r <= maxRow; r++) {
    tableHtml += `<tr><th>${r + 1}</th>`;
    for (let c = 0; c <= maxCol; c++) {
      const key = `${String.fromCharCode(65 + c)}${r + 1}`;
      const cell = cells[key] || {};
      let val = cell.value || '';
      if (val.startsWith('=')) val = evalFormulaExport(val, cells);
      const s = [];
      if (cell.bold) s.push('font-weight:700');
      if (cell.italic) s.push('font-style:italic');
      if (cell.fontColor) s.push(`color:${cell.fontColor}`);
      if (cell.bgColor && cell.bgColor !== '#ffffff') s.push(`background:${cell.bgColor}`);
      if (cell.align) s.push(`text-align:${cell.align}`);
      tableHtml += `<td style="${s.join(';')}">${escapeHtml(String(val))}</td>`;
    }
    tableHtml += '</tr>';
  }
  tableHtml += '</tbody></table>';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#0c0c0c;color:#cccccc;font-family:'Consolas','Courier New',monospace;min-height:100vh;display:flex;flex-direction:column}
.titlebar{background:#012456;padding:6px 12px;display:flex;align-items:center;gap:10px;border-bottom:1px solid #333}
.titlebar-icon{width:16px;height:16px;background:#217346;border-radius:2px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#fff;font-weight:700}
.titlebar-text{color:#ccc;font-size:12px;flex:1}
.titlebar-dots{display:flex;gap:2px}
.titlebar-dots span{width:12px;height:12px;border-radius:50%}
.titlebar-dots .close{background:#e81123}
.terminal{flex:1;padding:20px;overflow:auto}
.prompt{color:#569cd6;margin-bottom:12px;font-size:13px}
.prompt::before{content:'C:\\\\Users\\\\Viewer> ';color:#6a9955}
table{border-collapse:collapse;width:100%;font-size:13px;font-family:'Consolas',monospace}
th{background:#1a1a2e;border:1px solid #333;padding:6px 12px;font-weight:600;color:#569cd6;text-align:center;position:sticky;top:0}
td{border:1px solid #2a2a3e;padding:5px 10px;color:#d4d4d4;white-space:nowrap;min-width:80px}
tr:nth-child(even) td{background:#111122}
tr:hover td{background:#1a1a3e}
.footer{background:#012456;padding:4px 12px;font-size:11px;color:#888;display:flex;justify-content:space-between}
</style>
</head>
<body>
<div class="titlebar">
  <div class="titlebar-icon">KV</div>
  <div class="titlebar-text">${name}.kvcel</div>
  <div class="titlebar-dots"><span class="close"></span></div>
</div>
<div class="terminal">
  <div class="prompt">type "${name}.kvcel"</div>
  ${tableHtml}
</div>
<div class="footer"><span>KV Suite Viewer</span><span>${keys.length} cells</span></div>
</body>
</html>`;
}

function evalFormulaExport(formula, cells) {
  try {
    let e = formula.substring(1).toUpperCase();
    const sm = e.match(/SUM\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (sm) return rangeExport(sm[1], sm[2], cells).reduce((a, b) => a + (parseFloat(b) || 0), 0);
    const am = e.match(/AVG\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (am) { const v = rangeExport(am[1], am[2], cells).map(Number); return (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2); }
    const cm = e.match(/COUNT\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (cm) return rangeExport(cm[1], cm[2], cells).filter(v => !isNaN(v)).length;
    let ev = e.replace(/([A-Z]+)(\d+)/g, (m, col, row) => {
      const k = col + row; const c = cells[k] || {}; let v = c.value || '0';
      if (v.startsWith('=')) v = evalFormulaExport(v, cells); return parseFloat(v) || 0;
    });
    return Function('"use strict"; return (' + ev + ')')();
  } catch { return '#ERROR'; }
}

function rangeExport(s, e, cells) {
  const sc = s.charCodeAt(0) - 65, sr = parseInt(s.substring(1)) - 1;
  const ec = e.charCodeAt(0) - 65, er = parseInt(e.substring(1)) - 1;
  const v = [];
  for (let r = sr; r <= er; r++) for (let c = sc; c <= ec; c++) {
    const k = `${String.fromCharCode(65 + c)}${r + 1}`;
    const cell = cells[k] || {}; let val = cell.value || '';
    if (val.startsWith('=')) val = evalFormulaExport(val, cells); v.push(val);
  }
  return v;
}

function escapeHtml(str) {
  return str.replace(/&(?![a-zA-Z]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

app.listen(PORT, () => console.log(`KV Suite: http://localhost:${PORT}`));
