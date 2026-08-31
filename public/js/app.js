/* ═══════════════════════════════════════════════
   MediaLens 洞鉴 · 前端交互引擎
   ═══════════════════════════════════════════════ */
'use strict';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

/* ---------------- 统一图标系统（描边风格 SVG，全站共用） ---------------- */
const GLYPHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.2-4.2"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  video: '<path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  sparkles: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.13-1.58a.5.5 0 0 1 0-.96L8.5 10.06A2 2 0 0 0 9.94 8.62l1.58-6.13a.5.5 0 0 1 .96 0l1.58 6.13a2 2 0 0 0 1.44 1.44l6.13 1.58a.5.5 0 0 1 0 .96l-6.13 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.13a.5.5 0 0 1-.96 0z"/>',
  type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.83 1c0 2-3 2.4-3 4"/><line x1="12" y1="17.5" x2="12.01" y2="17.5"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>',
  harddrive: '<line x1="22" y1="12" x2="2" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" y1="16" x2="6.01" y2="16"/><line x1="10" y1="16" x2="10.01" y2="16"/>',
  fileText: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  imageOff: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.6"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/><path d="m3 3 18 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 13.5"/>',
};

/** 生成统一风格的描边 SVG 图标 */
function icon(name, size = 15, cls = '') {
  return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[name] || GLYPHS.help}</svg>`;
}

/* ---------------- 全局状态 ---------------- */
const state = {
  target: '',
  media: [],
  filter: 'all',
  keyword: '',
  sort: 'order',
  view: [],          // 当前筛选排序后的列表
  lbIndex: -1,
  selection: new Set(),    // 已勾选的媒体 id（勾选框常驻，勾选即批量）
  packing: false,          // 是否正在打包
  text: null,              // 正文文字提取结果
  layout: null,            // 原貌还原数据（净化后的正文 DOM 与原始样式）
  layoutRendered: false,   // 当前扫描是否已渲染过原貌视图
};

const TYPE_META = {
  all:    { label: '全部', glyph: 'layers' },
  image:  { label: '图片', glyph: 'image' },
  video:  { label: '视频', glyph: 'video' },
  audio:  { label: '音频', glyph: 'music' },
  icon:   { label: '图标', glyph: 'sparkles' },
  font:   { label: '字体', glyph: 'type' },
  embed:  { label: '嵌入', glyph: 'code' },
  file:   { label: '文件', glyph: 'archive' },
  other:  { label: '其他', glyph: 'help' },
};

const FALLBACK_GLYPH = {
  image: ['image', '图片资源'], video: ['video', '视频流'], audio: ['music', '音频文件'],
  icon: ['sparkles', '站点图标'], font: ['type', '字体文件'], embed: ['code', '嵌入页面'],
  file: ['archive', '文档/压缩包'], other: ['help', '未知媒体'],
};

/* ---------------- 工具函数 ---------------- */
function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $('#toastStack').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, 2400);
}

function fmtSize(bytes) {
  if (!bytes || bytes <= 0) return null;
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0, v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

function proxyUrl(u, download = false) {
  return `/api/proxy?url=${encodeURIComponent(u)}${download ? '&download=1' : ''}`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
    return true;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 数字滚动动画 */
function countUp(el, to, suffix = '') {
  const dur = 900;
  const start = performance.now();
  function tick(now) {
    const p = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(to * eased).toLocaleString() + suffix;
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ---------------- 示例站点 ---------------- */
const EXAMPLES = [
  { name: 'Unsplash 图片站', url: 'https://unsplash.com' },
  { name: 'MDN 文档', url: 'https://developer.mozilla.org/zh-CN/' },
  { name: 'GitHub 首页', url: 'https://github.com' },
];

function renderExamples() {
  const wrap = $('#quickLinks');
  EXAMPLES.forEach((ex) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'quick-chip';
    b.textContent = ex.name;
    b.addEventListener('click', () => { $('#urlInput').value = ex.url; startScan(ex.url); });
    wrap.appendChild(b);
  });
}

/* ---------------- 扫描流程 ---------------- */
async function startScan(rawUrl) {
  const url = (rawUrl || $('#urlInput').value).trim();
  if (!url) { toast('请先输入网页地址', 'err'); return; }

  // 切换到加载态
  $('#hero').classList.add('hidden');
  $('#resultStage').classList.add('hidden');
  $('#errorPanel').classList.add('hidden');
  $('#scanningStage').classList.remove('hidden');
  $('#scanBtn').disabled = true;

  const phases = ['正在建立连接…', '拉取页面源码…', '解析 DOM 媒体标签…', '挖掘样式表资源…'];
  let phaseIdx = 0;
  const phaseTimer = setInterval(() => {
    $('#radarStatus').textContent = phases[Math.min(phaseIdx++, phases.length - 1)];
  }, 1600);

  try {
    const res = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        deepScan: $('#optDeep').checked,
        skipCss: !$('#optCss').checked,
      }),
    });
    const data = await res.json();
    clearInterval(phaseTimer);

    if (!data.ok) throw new Error(data.error || '扫描失败');

    state.target = data.target;
    state.media = data.media;
    state.filter = 'all';
    state.keyword = '';
    state.sort = 'order';

    renderResult(data);
    saveHistory(data.target, data.stats.total);
    renderHistory();
    toast(`识别完成，共捕获 ${data.stats.total} 项媒体`, 'ok');
  } catch (err) {
    clearInterval(phaseTimer);
    $('#scanningStage').classList.add('hidden');
    $('#errorPanel').classList.remove('hidden');
    $('#errorMsg').textContent = err.message;
    $('#hero').classList.remove('hidden');
  } finally {
    $('#scanningStage').classList.add('hidden');
    $('#scanBtn').disabled = false;
    // 成功后保留主视区（可再次输入网址），并将结果滚动到视野内
    const stage = $('#resultStage');
    if (!stage.classList.contains('hidden')) {
      window.scrollTo({ top: Math.max(stage.offsetTop - 90, 0), behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
}

/* ---------------- 结果渲染 ---------------- */
function renderResult(data) {
  const { pageInfo, stats } = data;

  /* 重置选择、搜索与文字状态 */
  state.selection.clear();
  state.text = data.textContent || null;
  state.layout = data.layout || null;
  state.layoutRendered = false;
  $('#searchInput').value = '';
  $('#searchClear').classList.remove('show');

  /* 档案卡 */
  $('#dossierTitle').textContent = pageInfo.title || '(未获取到标题)';
  $('#dossierUrl').textContent = data.target;
  $('#dossierUrl').href = data.target;
  $('#dossierDesc').textContent = pageInfo.description || '';
  $('#dossierFavicon').src = proxyUrl(pageInfo.favicon || data.target + '/favicon.ico');
  $('#dossierFavicon').onerror = (e) => { e.target.style.visibility = 'hidden'; };

  /* 统计卡 */
  const cards = [
    { cls: '', glyph: 'layers', value: stats.total, label: '媒体总量', suffix: '' },
    { cls: 'tone-cyan', glyph: 'image', value: stats.byType.image || 0, label: '图片 IMAGES', suffix: '' },
    { cls: 'tone-rose', glyph: 'video', value: (stats.byType.video || 0), label: '视频 VIDEOS', suffix: '' },
    { cls: 'tone-gold', glyph: 'music', value: (stats.byType.audio || 0), label: '音频 AUDIO', suffix: '' },
    {
      cls: 'tone-green', glyph: 'harddrive',
      value: fmtSize(stats.totalSize) || '—', label: `已探测体积（${stats.sizedCount} 项）`, suffix: '', raw: true,
    },
    /* 正文字数（提取成功时显示） */
    ...(state.text && state.text.charCount
      ? [{ cls: 'tone-violet', glyph: 'fileText', value: state.text.charCount.toLocaleString(), label: '正文字数 CHARS', raw: true }]
      : []),
  ];
  const row = $('#statsRow');
  row.innerHTML = '';
  cards.forEach((c, i) => {
    const div = document.createElement('div');
    div.className = `stat-card ${c.cls || 'tone-violet'}`;
    div.style.animationDelay = `${i * 70}ms`;
    div.innerHTML = `
      <span class="stat-icon">${icon(c.glyph, 21)}</span>
      <div class="stat-value" id="statV${i}">0</div>
      <div class="stat-label">${c.label}</div>`;
    row.appendChild(div);
    const vEl = div.querySelector('.stat-value');
    if (c.raw) vEl.textContent = c.value;
    else countUp(vEl, c.value, '');
  });

  renderTabs();
  applyView();
  renderText();
  $('#hero').classList.remove('hidden');
  $('#resultStage').classList.remove('hidden');
}

/* 过滤标签 */
function renderTabs() {
  const counts = { all: state.media.length };
  state.media.forEach((m) => (counts[m.type] = (counts[m.type] || 0) + 1));
  const order = ['all', 'image', 'video', 'audio', 'icon', 'font', 'embed', 'file', 'other'];
  const tabs = order.filter((t) => counts[t]);
  $('#filterTabs').innerHTML = tabs.map((t) => `
    <button class="ftab ${state.filter === t ? 'active' : ''}" data-type="${t}">
      ${icon(TYPE_META[t].glyph, 12)}<span>${TYPE_META[t].label}</span><b>${counts[t]}</b>
    </button>`).join('');
  $$('#filterTabs .ftab').forEach((btn) =>
    btn.addEventListener('click', () => { state.filter = btn.dataset.type; renderTabs(); applyView(); }));
}

/* 筛选 + 排序 + 渲染画廊 */
function applyView() {
  let list = state.media.filter((m) => state.filter === 'all' || m.type === state.filter);
  if (state.keyword) {
    const kw = state.keyword.toLowerCase();
    list = list.filter((m) =>
      (m.fileName || '').toLowerCase().includes(kw) ||
      (m.source || '').toLowerCase().includes(kw) ||
      (m.alt || '').toLowerCase().includes(kw));
  }
  switch (state.sort) {
    case 'size-desc': list.sort((a, b) => (b.size || 0) - (a.size || 0)); break;
    case 'size-asc': list.sort((a, b) => (a.size || Infinity) - (b.size || Infinity)); break;
    case 'name': list.sort((a, b) => a.fileName.localeCompare(b.fileName)); break;
    default: break;
  }
  state.view = list;
  renderGallery(list);
  $('#emptyFilter').classList.toggle('hidden', list.length > 0);
}

function mediaPreviewHTML(m) {
  if (m.type === 'image' || m.type === 'icon') {
    return `<img src="${escapeHtml(proxyUrl(m.url))}" loading="lazy"
                 class="ph-zoom" referrerpolicy="no-referrer" alt="${escapeHtml(m.alt || m.fileName)}">`;
  }
  if (m.type === 'video') {
    const posterAttr = m.poster ? `poster="${escapeHtml(proxyUrl(m.poster))}"` : '';
    return `
      <video src="${escapeHtml(proxyUrl(m.url))}" ${posterAttr} preload="metadata" muted loop playsinline></video>
      <div class="play-badge"><span><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5.4v13.2c0 .8.9 1.3 1.6.9l10.2-6.6a1 1 0 0 0 0-1.8L9.6 4.5a1 1 0 0 0-1.6.9z"/></svg></span></div>`;
  }
  const [glyph, label] = FALLBACK_GLYPH[m.type] || FALLBACK_GLYPH.other;
  return `<div class="media-fallback">
      <span class="fb-glyph">${icon(glyph, 40)}</span>
      <span class="fb-ext">${label}${m.ext ? ' · ' + m.ext.toUpperCase() : ''}</span>
    </div>`;
}

function renderGallery(list) {
  const gal = $('#gallery');
  gal.innerHTML = '';
  list.forEach((m, i) => {
    const sizeLabel = m.size ? fmtSize(m.size) : null;
    const card = document.createElement('article');
    card.className = `mcard type-${m.type}${state.selection.has(m.id) ? ' checked' : ''}`;
    card.dataset.id = m.id;
    card.style.animationDelay = `${Math.min(i * 45, 600)}ms`;
    card.innerHTML = `
      <div class="mcard-media" title="点击预览">
        ${/^https?:/.test(m.url) ? `<span class="mcard-check" title="勾选以批量下载">${icon('check', 14)}</span>` : ''}
        <span class="badge badge-type">${icon(TYPE_META[m.type]?.glyph || 'help', 11)}<i>${TYPE_META[m.type]?.label?.toUpperCase() || ''}</i></span>
        ${m.host !== 'data:' ? `<span class="badge badge-host">${escapeHtml(m.host)}</span>` : ''}
        ${m.inline ? '<span class="badge badge-inline">内联</span>' : ''}
        ${mediaPreviewHTML(m)}
        <span class="dim-badge hidden"></span>
      </div>
      <div class="mcard-info">
        <h3 class="mcard-name" title="${escapeHtml(m.fileName)}">${escapeHtml(m.alt || m.fileName)}</h3>
        <div class="mcard-meta">
          ${m.ext ? `<span class="meta-pill">${m.ext.toUpperCase()}</span>` : ''}
          ${sizeLabel ? `<span class="meta-pill">${sizeLabel}</span>` : ''}
          ${m.contentType ? `<span class="meta-pill">${escapeHtml(m.contentType)}</span>` : ''}
        </div>
        <p class="mcard-source" title="${escapeHtml(m.source)}">来源：${escapeHtml(m.source)}</p>
        <div class="mcard-actions">
          <button class="icon-btn act-preview">${icon('expand', 12)}<span>预览</span></button>
          <a class="icon-btn act-origin" href="${escapeHtml(m.url)}" target="_blank" rel="noopener">${icon('external', 12)}<span>原链</span></a>
          ${/^https?:/.test(m.url) ? `<a class="icon-btn act-download" href="${escapeHtml(proxyUrl(m.url, true))}">${icon('download', 12)}<span>下载</span></a>` : ''}
          <button class="icon-btn danger act-copy">${icon('copy', 12)}<span>复制</span></button>
        </div>
      </div>`;

    // 图片真实分辨率 + 加载失败回退
    const img = card.querySelector('.mcard-media img');
    const dimEl = card.querySelector('.dim-badge');
    if (img && dimEl && (m.type === 'image' || m.type === 'icon')) {
      img.addEventListener('load', () => {
        if (img.naturalWidth > 0) {
          dimEl.textContent = `${img.naturalWidth}×${img.naturalHeight}`;
          dimEl.classList.remove('hidden');
        }
      });
      img.addEventListener('error', () => {
        if (card.querySelector('.media-fallback')) return;
        img.replaceWith(Object.assign(document.createElement('div'), {
          className: 'media-fallback',
          innerHTML: `<span class="fb-glyph">${icon('imageOff', 36)}</span><span class="fb-ext">加载失败</span>`,
        }));
      });
    }
    // 视频悬停播放
    const video = card.querySelector('video');
    if (video) {
      card.addEventListener('mouseenter', () => video.play().catch(() => {}));
      card.addEventListener('mouseleave', () => { video.pause(); video.currentTime = 0; });
    }

    card.querySelector('.act-preview').addEventListener('click', () => openLightbox(i));
    card.querySelector('.mcard-media').addEventListener('click', (e) => {
      if (e.target.closest('.mcard-check')) return; // 勾选框不触发预览
      openLightbox(i);
    });
    const chk = card.querySelector('.mcard-check');
    if (chk) chk.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSelect(m.id, card);
    });
    card.querySelector('.act-copy').addEventListener('click', async () => {
      await copyText(m.url);
      toast('链接已复制到剪贴板', 'ok');
    });

    gal.appendChild(card);
  });
}

/* ---------------- 勾选与批量下载（勾选框常驻，勾选即批量） ---------------- */
function toggleSelect(id, cardEl) {
  if (state.selection.has(id)) state.selection.delete(id);
  else state.selection.add(id);
  (cardEl || document.querySelector(`.mcard[data-id="${id}"]`))?.classList.toggle('checked', state.selection.has(id));
  updateSelectionBar();
}

function syncCheckedClasses() {
  $$('.mcard').forEach((c) => c.classList.toggle('checked', state.selection.has(c.dataset.id)));
}

function updateSelectionBar() {
  const n = state.selection.size;
  const mediaActive = !$('#mediaView').classList.contains('hidden');
  const barVisible = mediaActive && n > 0;
  $('#selectionBar').classList.toggle('hidden', !barVisible);
  document.body.classList.toggle('bar-open', barVisible);

  let size = 0;
  state.media.forEach((m) => { if (state.selection.has(m.id) && m.size) size += m.size; });
  $('#selCount').textContent = `已选 ${n} 项`;
  $('#selSize').textContent = n ? (size ? `已探测体积 ${fmtSize(size)}` : '部分项目体积未探测') : '';

  const downloadable = state.view.filter((m) => /^https?:/.test(m.url));
  const allSel = downloadable.length > 0 && downloadable.every((m) => state.selection.has(m.id));
  $('#sbSelectAllFiltered').checked = allSel;
  $('#btnBatchDownload').disabled = n === 0 || state.packing;
}

async function batchDownload() {
  if (state.packing) return;
  const items = state.media
    .filter((m) => state.selection.has(m.id) && /^https?:/.test(m.url))
    .map((m) => ({ url: m.url, name: m.fileName || '' }));
  const skipped = state.selection.size - items.length;
  if (!items.length) { toast('所选内容均不支持打包（内联数据除外）', 'err'); return; }

  state.packing = true;
  const btn = $('#btnBatchDownload');
  btn.disabled = true;
  btn.title = '正在打包…';
  const strip = document.createElement('span');
  strip.className = 'batch-progress-strip';
  btn.appendChild(strip);

  let hostTag = '';
  try { hostTag = new URL(state.target).hostname.replace(/^www\./, ''); } catch { /* 忽略 */ }

  try {
    const res = await fetch('/api/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, name: `${hostTag}-媒体包` }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || `打包失败（${res.status}）`);
    }
    const total = +res.headers.get('content-length') || 0;
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total) strip.style.width = Math.min(99, (got / total) * 100).toFixed(1) + '%';
    }
    const failed = +res.headers.get('x-failed-count') || 0;

    const blob = new Blob(chunks, { type: 'application/zip' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${hostTag || 'medialens'}-媒体包.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);

    toast(
      `已打包 ${items.length - failed}/${items.length} 个文件` +
      (failed ? `，${failed} 个抓取失败（详见压缩包内清单）` : '') +
      (skipped ? `；${skipped} 项内联数据已跳过` : ''),
      failed ? 'err' : 'ok'
    );
  } catch (e) {
    toast(e.message, 'err');
  } finally {
    state.packing = false;
    btn.disabled = state.selection.size === 0;
    btn.title = '';
    strip.remove();
    updateSelectionBar();
  }
}

/* ---------------- 视图切换 ---------------- */
function switchView(view) {
  $$('#viewSwitch .vs-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $('#mediaView').classList.toggle('hidden', view !== 'media');
  $('#textView').classList.toggle('hidden', view !== 'text');
  $('#layoutView').classList.toggle('hidden', view !== 'layout');
  if (view === 'layout') {
    if (!state.layoutRendered) buildLayoutFrame();
    else updateLayoutChrome();
  }
  if (view === 'text' && !$('#readerTitle').textContent) renderText();
  updateSelectionBar();
}

/* ---------------- 原貌还原视图 ---------------- */
function escAttr(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function layoutSrcdoc() {
  const L = state.layout;
  /* 基础样式先注入，站点自身样式随后覆盖；收尾规则负责隐藏残留外围结构 */
  const fallback = [
    'html{background:#fff}',
    'body{margin:0 auto;padding:30px 36px;max-width:960px;color:#24292f;',
    'font:16px/1.85 -apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;}',
    'img,video,canvas,svg{max-width:100%;height:auto;}',
  ].join('');
  const sandbox = [
    'nav,aside,footer,[role="navigation"],[role="banner"],[role="contentinfo"]{display:none!important;}',
    'img,video{max-width:100%;height:auto;}',
    'table{max-width:100%;}',
    '::selection{background:rgba(0,224,255,.3);}',
  ].join('');

  const parts = ['<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<base href="${escAttr(state.target)}">`,
    `<style>${fallback}</style>`];
  for (const u of L.styles || []) parts.push(`<link rel="stylesheet" href="${escAttr(u)}">`);
  if (L.inlineStyles) parts.push(`<style>${L.inlineStyles}</style>`);
  parts.push(`<style>${sandbox}</style>`, `</head><body>${L.html || ''}</body></html>`);
  return parts.join('');
}

function buildLayoutFrame() {
  state.layoutRendered = true;
  const L = state.layout;
  const frame = $('#layoutFrame');
  const loading = $('#layoutLoading');
  const empty = $('#layoutEmpty');

  if (!L || !L.html || L.html.length < 400) {
    frame.removeAttribute('srcdoc');
    frame.src = 'about:blank';
    empty.classList.remove('hidden');
    loading.classList.add('hidden');
    empty.innerHTML =
      '该页面的正文主体无法通过静态源码还原。<br>' +
      '页面内容很可能由前端脚本动态渲染，服务端抓取不到渲染后的版面。<br>' +
      '可尝试「正文文字」或「媒体画廊」视图。';
    updateLayoutChrome();
    return;
  }

  empty.classList.add('hidden');
  loading.classList.remove('hidden');
  frame.onload = () => {
    setTimeout(() => loading.classList.add('hidden'), 350);
  };
  frame.srcdoc = layoutSrcdoc();
  updateLayoutChrome();
}

/** 更新原貌工具栏按钮可用态 */
function updateLayoutChrome() {
  const ok = !!(state.layout && state.layout.html && state.layout.html.length >= 400);
  $('#btnLayoutExport').disabled = !ok;
}

function exportLayoutSnapshot() {
  if (!(state.layout && state.layout.html)) { toast('没有可导出的原貌快照', 'err'); return; }
  let hostTag = '';
  try { hostTag = new URL(state.target).hostname.replace(/^www\./, ''); } catch { /* 忽略 */ }
  downloadBlob(layoutSrcdoc(), 'text/html;charset=utf-8', `${hostTag || 'page'}-原貌快照.html`);
  toast('快照 HTML 已导出（可直接双击打开）', 'ok');
}

/* ---------------- 正文文字：阅读排版渲染 ---------------- */
function esc(s) { return escapeHtml(s); }

function renderText() {
  const t = state.text;
  const wrap = $('#textBlocks');
  wrap.innerHTML = '';
  $('#readerTitle').textContent = $('#dossierTitle').textContent;

  if (!t || !t.blocks || !t.blocks.length) {
    $('#readerMeta').textContent = '';
    wrap.innerHTML = `
      <div class="reader-empty">
        未能在该页面的静态源码中提取到正文文字。<br>
        若页面内容由前端脚本动态渲染，服务端直接抓取将无法获得渲染后的文本。
      </div>`;
    return;
  }

  const readMinutes = Math.max(1, Math.round(t.charCount / 400));
  $('#readerMeta').textContent =
    `全文约 ${t.charCount.toLocaleString()} 字 · ${t.blocks.length} 个文本块 · 预计阅读 ${readMinutes} 分钟`;

  let leadDone = false;
  let cellBuf = [];

  const flushCells = () => {
    if (!cellBuf.length) return;
    const p = document.createElement('p');
    p.className = 'tb-cells';
    p.textContent = cellBuf.join('　·　');
    wrap.appendChild(p);
    cellBuf = [];
  };

  for (const b of t.blocks) {
    if (b.tag === 'cell') { cellBuf.push(b.text); continue; }
    flushCells();

    switch (b.tag) {
      case 'p': {
        const p = document.createElement('p');
        p.className = 'tb-p';
        if (!leadDone) {
          leadDone = true;
          p.classList.add('tb-lead');
        }
        p.textContent = b.text;
        wrap.appendChild(p);
        break;
      }
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': {
        const h = document.createElement(`h${Math.min(+b.level + 1, 6)}`);
        h.className = `tb-heading tb-lv${b.level}`;
        h.textContent = b.text;
        wrap.appendChild(h);
        break;
      }
      case 'li': {
        const d = document.createElement('div');
        d.className = 'tb-li';
        d.innerHTML = '<span class="li-mark">—</span>';
        d.appendChild(Object.assign(document.createElement('span'), { textContent: b.text }));
        wrap.appendChild(d);
        break;
      }
      case 'quote': {
        const q = document.createElement('blockquote');
        q.className = 'tb-quote';
        q.textContent = b.text;
        wrap.appendChild(q);
        break;
      }
      case 'code': {
        const pre = document.createElement('pre');
        pre.className = 'tb-code';
        pre.textContent = b.text;
        wrap.appendChild(pre);
        break;
      }
      case 'caption': {
        const c = document.createElement('p');
        c.className = 'tb-caption';
        c.textContent = `〔 ${b.text} 〕`;
        wrap.appendChild(c);
        break;
      }
      default: {
        const p = document.createElement('p');
        p.className = 'tb-p';
        p.textContent = b.text;
        wrap.appendChild(p);
      }
    }
  }
  flushCells();
}

/* 文字导出 */
function buildPlainText() {
  if (!state.text || !state.text.blocks) return '';
  const head = [
    state.target,
    `提取时间：${new Date().toLocaleString('zh-CN')} · 约 ${state.text.charCount} 字`,
    '—'.repeat(30),
    '',
  ].join('\n');
  const body = state.text.blocks.map((b) => {
    if (/^h/.test(b.tag)) return `\n${b.text}\n`;
    if (b.tag === 'li') return `· ${b.text}`;
    if (b.tag === 'quote') return b.text.split('\n').map((l) => `| ${l}`).join('\n');
    if (b.tag === 'caption') return `〔 ${b.text} 〕`;
    return b.text;
  }).join('\n\n');
  return head + body + '\n';
}

function buildMarkdown() {
  if (!state.text || !state.text.blocks) return '';
  const lines = [`> 来源：${state.target}`, `> 提取时间：${new Date().toLocaleString('zh-CN')}`, ''];
  for (const b of state.text.blocks) {
    if (/^h/.test(b.tag)) lines.push('#'.repeat(Math.min(b.level || 2, 6)) + ' ' + b.text, '');
    else if (b.tag === 'li') lines.push('- ' + b.text);
    else if (b.tag === 'quote') lines.push(b.text.split('\n').map((l) => '> ' + l).join('\n'), '');
    else if (b.tag === 'code') lines.push('```\n' + b.text + '\n```', '');
    else if (b.tag === 'caption') lines.push(`*${b.text}*`, '');
    else lines.push(b.text, '');
  }
  return lines.join('\n');
}

/* ---------------- 灯箱 ---------------- */
function openLightbox(index) {
  state.lbIndex = index;
  renderLightbox();
  $('#lightbox').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeLightbox() {
  $('#lightbox').classList.add('hidden');
  $('#lbStage').innerHTML = '';
  document.body.style.overflow = '';
}
function stepLightbox(delta) {
  const n = state.view.length;
  if (!n) return;
  state.lbIndex = (state.lbIndex + delta + n) % n;
  renderLightbox(true);
}
function renderLightbox(replay = false) {
  const m = state.view[state.lbIndex];
  if (!m) return closeLightbox();
  const stage = $('#lbStage');

  if (m.type === 'image' || m.type === 'icon') {
    stage.innerHTML = `<img src="${escapeHtml(proxyUrl(m.url))}" alt="${escapeHtml(m.fileName)}">`;
  } else if (m.type === 'video') {
    stage.innerHTML = `<video src="${escapeHtml(proxyUrl(m.url))}" controls autoplay muted loop></video>`;
  } else if (m.type === 'embed') {
    stage.innerHTML = `<iframe src="${escapeHtml(m.url)}" sandbox="allow-scripts allow-same-origin allow-popups" loading="lazy" referrerpolicy="no-referrer"></iframe>`;
  } else {
    const [glyph] = FALLBACK_GLYPH[m.type] || FALLBACK_GLYPH.other;
    stage.innerHTML = `<div class="media-fallback"><span class="fb-glyph">${icon(glyph, 76)}</span>
      <span class="fb-ext">${escapeHtml(m.fileName)}</span></div>`;
  }
  if (replay) {
    stage.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }

  $('#lbName').textContent = m.alt || m.fileName;
  const bits = [
    TYPE_META[m.type]?.label,
    m.ext && m.ext.toUpperCase(),
    m.size ? fmtSize(m.size) : null,
    m.contentType,
    `${state.lbIndex + 1} / ${state.view.length}`,
  ].filter(Boolean);
  $('#lbInfo').textContent = bits.join(' · ') + '\n' + m.url;

  $('#lbOpen').href = m.url;
  $('#lbDownload').href = /^https?:/.test(m.url) ? proxyUrl(m.url, true) : m.url;
  $('#lbDownload').setAttribute('download', m.fileName || 'media-file');
}

/* ---------------- 导出 ---------------- */
function downloadBlob(content, mime, filename) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function exportJson() {
  const payload = {
    tool: 'MediaLens 洞鉴',
    scannedAt: new Date().toISOString(),
    page: state.target,
    total: state.media.length,
    media: state.media.map(({ id, url, type, ext, fileName, host, source, size, contentType, inline }) => ({
      id, url, type, ext, fileName, host, source, size, contentType, inline,
    })),
  };
  downloadBlob(JSON.stringify(payload, null, 2), 'application/json', 'medialens-report.json');
  toast('JSON 报告已导出', 'ok');
}
function exportCsv() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['序号', '类别', '扩展名', '文件名', '体积', '来源', '主机', '地址'].join(',')];
  state.media.forEach((m, i) => {
    rows.push([i + 1, TYPE_META[m.type]?.label || m.type, m.ext, m.fileName, m.size || '', m.source, m.host, m.url].map(esc).join(','));
  });
  downloadBlob('\ufeff' + rows.join('\r\n'), 'text/csv;charset=utf-8', 'medialens-report.csv');
  toast('CSV 清单已导出', 'ok');
}

/* ---------------- 历史记录 ---------------- */
function saveHistory(url, count) {
  try {
    const hist = JSON.parse(localStorage.getItem('ml-history') || '[]');
    const entry = { url, count, at: Date.now() };
    const next = [entry, ...hist.filter((h) => h.url !== url)].slice(0, 8);
    localStorage.setItem('ml-history', JSON.stringify(next));
  } catch { /* 忽略 */ }
}

function renderHistory() {
  let hist = [];
  try { hist = JSON.parse(localStorage.getItem('ml-history') || '[]'); } catch { /* 忽略 */ }
  if (!hist.length) return;
  let row = $('#historyRow');
  if (!row) {
    row = document.createElement('div');
    row.id = 'historyRow';
    row.className = 'quick-links';
    $('#quickLinks').after(row);
  }
  row.innerHTML = '<span class="quick-label">最近：</span>';
  hist.slice(0, 5).forEach((h) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'quick-chip';
    try {
      b.innerHTML = `${icon('clock', 12)}<span>${escapeHtml(new URL(h.url).host.replace(/^www\./, ''))}</span>`;
    } catch { b.textContent = h.url.slice(0, 24); }
    b.title = `${h.url} · ${h.count} 项媒体`;
    b.addEventListener('click', () => { $('#urlInput').value = h.url; startScan(h.url); });
    row.appendChild(b);
  });
}

/* ---------------- 事件绑定 ---------------- */
$('#scanForm').addEventListener('submit', (e) => { e.preventDefault(); startScan(); });

/* 媒体搜索：输入即时过滤，支持一键清除 / Esc 清除 */
$('#searchInput').addEventListener('input', (e) => {
  state.keyword = e.target.value.trim();
  $('#searchClear').classList.toggle('show', !!e.target.value);
  applyView();
});
$('#searchClear').addEventListener('click', () => {
  const inp = $('#searchInput');
  inp.value = '';
  state.keyword = '';
  $('#searchClear').classList.remove('show');
  applyView();
  inp.focus();
});
$('#searchInput').addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.target.value && $('#lightbox').classList.contains('hidden')) {
    $('#searchClear').click();
  }
});

/* 首页网址输入框：一键清除 */
$('#urlInput').addEventListener('input', (e) => {
  $('#urlClear').classList.toggle('show', !!e.target.value);
});
$('#urlClear').addEventListener('click', () => {
  const inp = $('#urlInput');
  inp.value = '';
  $('#urlClear').classList.remove('show');
  inp.focus();
});

$('#sortSelect').addEventListener('change', (e) => { state.sort = e.target.value; applyView(); });
$('#btnCopyAll').addEventListener('click', async () => {
  await copyText(state.media.map((m) => m.url).join('\n'));
  toast(`已复制全部 ${state.media.length} 条媒体链接`, 'ok');
});
$('#btnExportJson').addEventListener('click', exportJson);
$('#btnExportCsv').addEventListener('click', exportCsv);

$('#lbClose').addEventListener('click', closeLightbox);
$('#lbPrev').addEventListener('click', () => stepLightbox(-1));
$('#lbNext').addEventListener('click', () => stepLightbox(1));
$('#lbCopyLink').addEventListener('click', async () => {
  const m = state.view[state.lbIndex];
  if (m) { await copyText(m.url); toast('链接已复制', 'ok'); }
});

/* 勾选 / 批量下载（勾选框常驻，勾选即批量） */
$('#sbSelectAllFiltered').addEventListener('change', (e) => {
  if (e.target.checked) state.view.forEach((m) => { if (/^https?:/.test(m.url)) state.selection.add(m.id); });
  else state.view.forEach((m) => state.selection.delete(m.id));
  syncCheckedClasses();
  updateSelectionBar();
});
$('#btnClearSelection').addEventListener('click', () => {
  state.selection.clear();
  syncCheckedClasses();
  updateSelectionBar();
});
$('#btnBatchDownload').addEventListener('click', batchDownload);

/* 视图切换：媒体 / 文字 / 原貌 */
$$('#viewSwitch .vs-btn').forEach((b) =>
  b.addEventListener('click', () => switchView(b.dataset.view)));

/* 原貌还原工具栏 */
$('#btnLayoutRefresh').addEventListener('click', () => {
  buildLayoutFrame();
  toast('原貌视图已重新渲染', 'ok');
});
$('#btnLayoutExport').addEventListener('click', exportLayoutSnapshot);

/* 返回顶部（含滚动进度环） */
const backTopBtn = $('#backTop');
const RING_LEN = 2 * Math.PI * 22; // r=22
function updateBackTop() {
  const doc = document.documentElement;
  const scrollable = doc.scrollHeight - window.innerHeight;
  const passed = window.scrollY > 420;
  backTopBtn.classList.toggle('show', passed);
  const p = scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0;
  $('#backTopRing').style.strokeDashoffset = String(RING_LEN * (1 - p));
}
window.addEventListener('scroll', updateBackTop, { passive: true });
window.addEventListener('resize', updateBackTop);
backTopBtn.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
updateBackTop();

/* 正文文字导出 */
$('#btnCopyText').addEventListener('click', async () => {
  const txt = buildPlainText();
  if (!txt.trim()) { toast('没有可复制的正文', 'err'); return; }
  await copyText(txt);
  toast('全文已复制到剪贴板', 'ok');
});
$('#btnExportTxt').addEventListener('click', () => {
  const txt = buildPlainText();
  if (!txt.trim()) { toast('没有可导出的正文', 'err'); return; }
  downloadBlob(txt, 'text/plain;charset=utf-8', 'medialens-正文.txt');
  toast('TXT 正文已导出', 'ok');
});
$('#btnExportMd').addEventListener('click', () => {
  const md = buildMarkdown();
  if (!md.trim()) { toast('没有可导出的正文', 'err'); return; }
  downloadBlob(md, 'text/markdown;charset=utf-8', 'medialens-正文.md');
  toast('Markdown 已导出', 'ok');
});
$('#lightbox').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeLightbox(); });
document.addEventListener('keydown', (e) => {
  if ($('#lightbox').classList.contains('hidden')) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') stepLightbox(-1);
  if (e.key === 'ArrowRight') stepLightbox(1);
});

renderExamples();
renderHistory();
