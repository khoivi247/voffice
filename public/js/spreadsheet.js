var ROWS = 50, COLS = 26;
var selectedCell = null, isEditing = false;
var colWidths = {}, rowHeights = {};

function colName(idx) {
  var n = '';
  while (idx >= 0) { n = String.fromCharCode(65 + (idx % 26)) + n; idx = Math.floor(idx / 26) - 1; }
  return n;
}

function cellKey(r, c) { return colName(c) + (r + 1); }

function initSpreadsheet() {
  var s = document.getElementById('spreadsheet');
  var h = '<thead><tr><th class="corner"></th>';
  for (var c = 0; c < COLS; c++) h += '<th class="col-header" onclick="selectCol(' + c + ')">' + colName(c) + '</th>';
  h += '</tr></thead><tbody>';
  for (var r = 0; r < ROWS; r++) {
    h += '<tr><th class="row-header" onclick="selectRow(' + r + ')">' + (r + 1) + '</th>';
    for (var c = 0; c < COLS; c++) {
      var k = cellKey(r, c);
      h += '<td id="c-' + k + '" onclick="sel(' + r + ',' + c + ')" ondblclick="edit(' + r + ',' + c + ')"></td>';
    }
    h += '</tr>';
  }
  h += '</tbody>';
  s.innerHTML = h;
}

function sel(r, c) {
  if (isEditing) finish();
  clearSel();
  selectedCell = { row: r, col: c };
  var k = cellKey(r, c);
  document.getElementById('c-' + k).classList.add('selected');
  document.getElementById('cellInfo').textContent = k;
  var d = getData(k);
  document.getElementById('formulaInput').value = d.value || '';
  document.getElementById('cellValue').textContent = d.value || '';
}

function clearSel() {
  document.querySelectorAll('.selected').forEach(function(e) { e.classList.remove('selected'); });
}

function edit(r, c) {
  var k = cellKey(r, c);
  var td = document.getElementById('c-' + k);
  isEditing = true;
  td.classList.add('editing');
  var d = getData(k);
  td.innerHTML = '<input type="text" value="' + esc(d.value || '') + '" onkeydown="editKey(event,' + r + ',' + c + ')" onblur="finish()" id="ei-' + k + '">';
  var inp = document.getElementById('ei-' + k);
  inp.focus();
  inp.setSelectionRange(inp.value.length, inp.value.length);
}

function esc(s) { return String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

function editKey(e, r, c) {
  if (e.key === 'Enter') { finish(); sel(Math.min(r + 1, ROWS - 1), c); }
  else if (e.key === 'Tab') { e.preventDefault(); finish(); sel(r, Math.min(c + 1, COLS - 1)); }
  else if (e.key === 'Escape') { cancelEdit(); }
}

function finish() {
  if (!isEditing) return;
  var inp = document.querySelector('[id^="ei-"]');
  if (inp) {
    var k = inp.id.replace('ei-', '');
    setData(k, { value: inp.value });
    renderCell(k);
  }
  isEditing = false;
}

function cancelEdit() {
  if (!isEditing) return;
  var inp = document.querySelector('[id^="ei-"]');
  if (inp) renderCell(inp.id.replace('ei-', ''));
  isEditing = false;
}

function getData(k) {
  if (!window._cd) window._cd = {};
  return window._cd[k] || {};
}

function setData(k, d) {
  if (!window._cd) window._cd = {};
  window._cd[k] = Object.assign({}, getData(k), d);
}

function renderCell(k) {
  var td = document.getElementById('c-' + k);
  if (!td) return;
  var d = getData(k);
  var v = d.value || '';
  if (v.startsWith('=')) v = evalFormula(v);
  td.textContent = v;
  td.style.fontWeight = d.bold ? 'bold' : '';
  td.style.fontStyle = d.italic ? 'italic' : '';
  td.style.textDecoration = d.underline ? 'underline' : '';
  td.style.color = d.fontColor || '';
  td.style.backgroundColor = (d.bgColor && d.bgColor !== '#ffffff') ? d.bgColor : '';
  td.style.textAlign = d.align || '';
  if (d.fontFamily) td.style.fontFamily = d.fontFamily;
  if (d.fontSize) td.style.fontSize = d.fontSize + 'px';
}

function evalFormula(f) {
  try {
    var e = f.substring(1).toUpperCase();
    var sm = e.match(/SUM\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (sm) return getRange(sm[1], sm[2]).reduce(function(a, b) { return a + (parseFloat(getVal(b)) || 0); }, 0);
    var am = e.match(/AVG\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (am) { var ns = getRange(am[1], am[2]).map(function(c) { return parseFloat(getVal(c)) || 0; }); return (ns.reduce(function(a, b) { return a + b; }, 0) / ns.length).toFixed(2); }
    var cm = e.match(/COUNT\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (cm) return getRange(cm[1], cm[2]).filter(function(c) { return !isNaN(parseFloat(getVal(c))); }).length;
    var mm = e.match(/MAX\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (mm) return Math.max.apply(null, getRange(mm[1], mm[2]).map(function(c) { return parseFloat(getVal(c)) || 0; }));
    var mn = e.match(/MIN\(([A-Z]+\d+):([A-Z]+\d+)\)/);
    if (mn) return Math.min.apply(null, getRange(mn[1], mn[2]).map(function(c) { return parseFloat(getVal(c)) || 0; }));
    var ev = e.replace(/([A-Z]+)(\d+)/g, function(m) { return getVal(m) || '0'; });
    var r = Function('"use strict"; return (' + ev + ')')();
    return isNaN(r) ? r : (Number.isInteger(r) ? r : r.toFixed(2));
  } catch (ex) { return '#ERROR'; }
}

function getRange(s, e) {
  var sc = s.charCodeAt(0) - 65, sr = parseInt(s.substring(1)) - 1;
  var ec = e.charCodeAt(0) - 65, er = parseInt(e.substring(1)) - 1;
  var a = [];
  for (var r = sr; r <= er; r++) for (var c = sc; c <= ec; c++) a.push(cellKey(r, c));
  return a;
}

function getVal(k) {
  var d = getData(k);
  var v = d.value || '';
  if (v.startsWith('=')) v = evalFormula(v);
  return v;
}

function toggleBold() { if (!selectedCell) return; var k = cellKey(selectedCell.row, selectedCell.col); setData(k, { bold: !getData(k).bold }); renderCell(k); }
function toggleItalic() { if (!selectedCell) return; var k = cellKey(selectedCell.row, selectedCell.col); setData(k, { italic: !getData(k).italic }); renderCell(k); }
function toggleUnderline() { if (!selectedCell) return; var k = cellKey(selectedCell.row, selectedCell.col); setData(k, { underline: !getData(k).underline }); renderCell(k); }
function setFontFamily() { if (!selectedCell) return; setData(cellKey(selectedCell.row, selectedCell.col), { fontFamily: document.getElementById('fontFamily').value }); renderCell(cellKey(selectedCell.row, selectedCell.col)); }
function setFontSize() { if (!selectedCell) return; setData(cellKey(selectedCell.row, selectedCell.col), { fontSize: parseInt(document.getElementById('fontSize').value) }); renderCell(cellKey(selectedCell.row, selectedCell.col)); }
function setFontColor() { if (!selectedCell) return; setData(cellKey(selectedCell.row, selectedCell.col), { fontColor: document.getElementById('fontColor').value }); renderCell(cellKey(selectedCell.row, selectedCell.col)); }
function setBgColor() { if (!selectedCell) return; setData(cellKey(selectedCell.row, selectedCell.col), { bgColor: document.getElementById('bgColor').value }); renderCell(cellKey(selectedCell.row, selectedCell.col)); }
function setAlign(a) { if (!selectedCell) return; setData(cellKey(selectedCell.row, selectedCell.col), { align: a }); renderCell(cellKey(selectedCell.row, selectedCell.col)); }

function clearCell() {
  if (!selectedCell) return;
  var k = cellKey(selectedCell.row, selectedCell.col);
  window._cd[k] = {};
  renderCell(k);
  document.getElementById('formulaInput').value = '';
  document.getElementById('cellValue').textContent = '';
}

function clearAll() {
  if (!confirm('Xoa tat ca?')) return;
  window._cd = {};
  for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) renderCell(cellKey(r, c));
}

function selectCol(c) {
  clearSel();
  for (var r = 0; r < ROWS; r++) document.getElementById('c-' + cellKey(r, c)).classList.add('selected');
}

function selectRow(r) {
  clearSel();
  for (var c = 0; c < COLS; c++) document.getElementById('c-' + cellKey(r, c)).classList.add('selected');
}

function getAllCellsData() { return window._cd || {}; }

function loadCellsFromData(d) {
  window._cd = d;
  Object.keys(d).forEach(function(k) { renderCell(k); });
}

function applyFormula() {
  if (!selectedCell) return;
  var k = cellKey(selectedCell.row, selectedCell.col);
  setData(k, { value: document.getElementById('formulaInput').value });
  renderCell(k);
  document.getElementById('cellValue').textContent = getData(k).value || '';
}

function showToast(m) {
  var t = document.getElementById('toast');
  if (!t) return;
  t.textContent = m; t.classList.add('show');
  setTimeout(function() { t.classList.remove('show'); }, 2000);
}

function renderSheet() {
  for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) renderCell(cellKey(r, c));
}

document.addEventListener('keydown', function(e) {
  if (isEditing) return;
  if (!selectedCell) return;
  var r = selectedCell.row, c = selectedCell.col;
  if (e.key === 'ArrowUp' && r > 0) sel(r - 1, c);
  else if (e.key === 'ArrowDown' && r < ROWS - 1) sel(r + 1, c);
  else if (e.key === 'ArrowLeft' && c > 0) sel(r, c - 1);
  else if (e.key === 'ArrowRight' && c < COLS - 1) sel(r, c + 1);
  else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); edit(r, c); }
  else if (e.key === 'Delete' || e.key === 'Backspace') clearCell();
  else if (e.ctrlKey && e.key === 's') { e.preventDefault(); if (typeof saveFile === 'function') saveFile(); }
  else if (e.key.length === 1 && !e.ctrlKey && !e.altKey) {
    edit(r, c);
    var inp = document.querySelector('[id^="ei-"]');
    if (inp) inp.value = e.key;
  }
});

initSpreadsheet();
sel(0, 0);
