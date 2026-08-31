/**
 * MediaLens 洞鉴 · 网页媒体识别与源文件提取引擎
 * ------------------------------------------------
 * 输入任意网页 URL，深度解析 HTML / 内联样式 / 外部 CSS，
 * 提取图片、视频、音频、图标、字体、嵌入内容等媒体的源文件地址。
 */
const path = require('path');
const express = require('express');
const cheerio = require('cheerio');

const app = express();
const PORT = process.env.PORT || 3210;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

/** 扩展名 → 媒体类别 */
const EXT_TYPE = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp', 'svg', 'jfif', 'tiff', 'tif', 'heic', 'heif', 'apng'],
  video: ['mp4', 'webm', 'mov', 'm4v', 'avi', 'mkv', 'ogv', 'flv', 'wmv', '3gp', 'ts', 'm3u8'],
  audio: ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'flac', 'aac', 'wma', 'opus', 'mid', 'amr'],
  icon: ['ico', 'icns'],
  font: ['woff', 'woff2', 'ttf', 'otf', 'eot'],
  file: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'rar', '7z', 'csv', 'txt', 'epub', 'apk', 'dmg', 'exe'],
};

const EXT_INDEX = {};
Object.entries(EXT_TYPE).forEach(([type, list]) => list.forEach((e) => (EXT_INDEX[e] = type)));

function extOf(url) {
  const raw = (() => {
    try {
      return new URL(url).pathname + new URL(url).search;
    } catch {
      return url;
    }
  })();
  // 常规：路径以 .ext 结尾
  let m = raw.match(/\.([a-z0-9]{1,5})$/i);
  if (m) return m[1].toLowerCase();
  // 国内 CDN 裁剪格式：xxx.png@3840w / xxx.jpg_.webp!c 等
  m = raw.match(/\.([a-z0-9]{2,5})(?=[@_!.?])/i);
  if (m && m[1].length <= 5) return m[1].toLowerCase();
  return '';
}

function classify(url, hint) {
  const ext = extOf(url);
  if (EXT_INDEX[ext]) {
    // .svg 既可能是图标也可能是普通图片，img 标签里视为图片
    if (ext === 'svg' && hint === 'icon') return 'icon';
    if (ext === 'svg') return 'image';
    return EXT_INDEX[ext];
  }
  if (hint) return hint;
  return 'other';
}

/** 判断字符串是否为可用的 http(s)/data 地址 */
function isFetchable(u) {
  if (!u) return false;
  const t = u.trim();
  if (!t || t.startsWith('javascript:') || t.startsWith('about:') || t.startsWith('#')) return false;
  return /^(https?:)?\/\//i.test(t) || /^data:/i.test(t) || /^\//.test(t) || !/^[a-z]+:/i.test(t);
}

function resolveUrl(raw, base) {
  if (!raw) return null;
  let u = String(raw).trim().replace(/&amp;/gi, '&');
  if (!u || u.startsWith('javascript:') || u === '#') return null;
  try {
    if (u.startsWith('data:')) return u;
    if (u.startsWith('//')) u = 'https:' + u; // 协议相对地址优先升级为 https
    return new URL(u, base).href;
  } catch {
    return null;
  }
}

/** 解析 srcset，返回最大尺寸候选地址 */
function parseSrcset(srcset) {
  if (!srcset) return [];
  return String(srcset)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const seg = part.split(/\s+/);
      return { url: seg[0], meta: seg.slice(1).join(' ') };
    });
}

function srcsetBest(srcset) {
  const cands = parseSrcset(srcset);
  if (!cands.length) return null;
  let best = cands[0];
  for (const c of cands) {
    const w = () => parseInt((c.meta.match(/^(\d+)w$/) || [])[1] || '0', 10);
    const bw = () => parseInt((best.meta.match(/^(\d+)w$/) || [])[1] || '0', 10);
    if (w() > bw()) best = c;
  }
  return best.url;
}

/** 从 CSS 文本中抽取 url(...) 资源（忽略 data URI 以外的空值） */
function extractCssUrls(cssText) {
  const out = [];
  const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  let m;
  while ((m = re.exec(cssText))) {
    let u = m[2].trim();
    if (!u || /^data:/i.test(u)) continue;
    out.push(u);
  }
  return out;
}

/** 常见的懒加载属性（各站点私货一把梭） */
const LAZY_ATTRS = [
  'src', 'data-src', 'data-original', 'data-original-src', 'data-lazy-src',
  'data-lazy', 'data-lazyload', 'data-echo', 'data-url', 'data-image',
  'data-img', 'data-thumb', 'data-thumbnail', 'data-background-image',
  'data-srcset', 'data-actualsrc', 'data-real-src', 'data-kage-src',
];

/* ------------------------------------------------------------------ */
/* 页面抓取                                                            */
/* ------------------------------------------------------------------ */

async function fetchPage(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    });
    if (!res.ok) throw new Error(`目标服务器返回 ${res.status} ${res.statusText}`);
    const contentType = res.headers.get('content-type') || '';
    const html = await res.text();
    return { html, finalUrl: res.url || url, contentType };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Referer: url } });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* 核心解析：从 HTML 中提取全部媒体                                     */
/* ------------------------------------------------------------------ */

function extractMedia(html, baseUrl) {
  const $ = cheerio.load(html);
  const mediaMap = new Map(); // url -> record
  let order = 0;

  function add(rawUrl, hintType, sourceTag, extra = {}) {
    const url = resolveUrl(rawUrl, baseUrl);
    if (!url) return;
    if (/^data:/i.test(url)) {
      if (url.length > 400 * 1024) return; // 过大的内联数据直接丢弃
      const mimeMatch = url.match(/^data:[^;,]+\/([^;,]+)/i);
      const mime = mimeMatch ? mimeMatch[1].toLowerCase() : '';
      if (!mime || url.length < 30) return; // 空占位 data URI（如 data:,）直接跳过
      const rec = {
        id: `d${order++}`,
        url,
        type: classify('', extra.hint || hintType),
        ext: mime,
        fileName: '内联数据 ' + (extra.alt || ''),
        host: 'data:',
        source: sourceTag + ' · 内嵌 Data URI',
        alt: extra.alt || '',
        size: null,
        contentType: null,
        inline: true,
      };
      mediaMap.set(rec.id, rec);
      return;
    }
    const existing = mediaMap.get(url);
    if (existing) {
      // 同一资源多入口时保留更明确的来源描述
      if (sourceTag && !existing.source.includes(sourceTag)) existing.source += ' / ' + sourceTag;
      return;
    }
    const type = classify(url, hintType);
    const fileName = decodeURIComponent((new URL(url).pathname.split('/').pop() || '未命名').slice(0, 80)) || '未命名';
    mediaMap.set(url, {
      id: 'm' + order++,
      url,
      type,
      ext: extOf(url),
      fileName,
      host: new URL(url).host,
      source: sourceTag,
      alt: extra.alt || '',
      poster: extra.poster ? resolveUrl(extra.poster, baseUrl) : undefined,
      size: null,
      contentType: null,
      inline: false,
      order: order,
    });
  }

  /* ---- <img> 与懒加载属性 ---- */
  $('img').each((_, el) => {
    const $el = $(el);
    const alt = ($el.attr('alt') || '').trim();
    // srcset 选最优
    const best = srcsetBest($el.attr('srcset'));
    if (best) add(best, 'image', 'img@srcset', { alt });
    for (const attr of LAZY_ATTRS) {
      const v = $el.attr(attr);
      if (!v) continue;
      if (/srcset$/i.test(attr)) {
        const b = srcsetBest(v);
        if (b) add(b, 'image', `img@${attr}`, { alt });
      } else {
        add(v, 'image', `img@${attr}`, { alt });
      }
    }
    // style 里的背景图
    const st = $el.attr('style');
    if (st && st.includes('url(')) extractCssUrls(st).forEach((u) => add(u, 'image', 'img@style', { alt }));
  });

  /* ---- <picture><source> ---- */
  $('picture source').each((_, el) => {
    const b = srcsetBest($(el).attr('srcset'));
    if (b) add(b, 'image', 'picture>source@srcset');
  });

  /* ---- <video> / <audio> / <source> ---- */
  $('video, audio').each((_, el) => {
    const $el = $(el);
    const tag = el.tagName.toLowerCase();
    const poster = $el.attr('poster');
    const src = $el.attr('src');
    if (src) add(src, tag, `${tag}@src`, { poster });
    else add($el.attr('data-src'), tag, `${tag}@data-src`, { poster });
    $el.find('source').each((__, s) => {
      add($(s).attr('src'), tag, `${tag}>source@src`, { poster });
    });
    if (poster) add(poster, 'image', `${tag}@poster`);
  });

  /* ---- 独立的 <source>（极少数场景） ---- */
  $('source[src]').each((_, el) => {
    const parent = ($(el).parent().attr() && $(el).parent().get(0).tagName) || '';
    if (!/^(video|audio|picture)$/i.test(parent)) add($(el).attr('src'), '', 'source@src');
  });

  /* ---- object / embed ---- */
  $('object[data]').each((_, el) => add($(el).attr('data'), '', 'object@data'));
  $('embed[src]').each((_, el) => add($(el).attr('src'), '', 'embed@src'));

  /* ---- iframe 嵌入内容 ---- */
  $('iframe[src], iframe[data-src]').each((_, el) => {
    const $el = $(el);
    const v = $el.attr('src') || $el.attr('data-src');
    if (v && !/^(javascript:|#)/i.test(v.trim())) add(v, 'embed', 'iframe');
  });

  /* ---- 内联 style 背景图 ---- */
  $('[style*="url("]').each((_, el) => {
    if ((el.tagName || '').toLowerCase() === 'img') return; // 已处理
    extractCssUrls($(el).attr('style')).forEach((u) => add(u, 'image', 'style背景图'));
  });

  /* ---- <style> 块 ---- */
  let cssJobs = []; // 待抓取的外部 CSS
  $('style').each((_, el) => {
    extractCssUrls($(el).text()).forEach((u) => {
      const resolved = resolveUrl(u, baseUrl);
      if (resolved) add(resolved, guessHintFromExt(resolved), '<style>样式表');
    });
  });

  /* ---- meta 开放图谱 / 推特卡片图 ---- */
  const META_SEL = [
    'meta[property="og:image"]',
    'meta[property="og:image:url"]',
    'meta[property="og:image:secure_url"]',
    'meta[name="twitter:image"]',
    'meta[name="twitter:image:src"]',
    'meta[itemprop="image"]',
    'meta[property="vp:image"]',
  ].join(',');
  $(META_SEL).each((_, el) => add($(el).attr('content'), 'image', 'meta分享卡片'));

  /* ---- link 图标 / 预加载 ---- */
  $('link[href]').each((_, el) => {
    const $el = $(el);
    const rel = ($el.attr('rel') || '').toLowerCase();
    const href = $el.attr('href');
    if (!href) return;
    if (/icon/.test(rel)) add(href, 'icon', `link@${rel}`);
    else if (/preload|prefetch/.test(rel) && /\.(png|jpe?g|webp|gif|mp4|webm|woff2?)($|\?)/i.test(href))
      add(href, '', `link@${rel}`);
  });

  /* ---- 正文中的直链文件（a href 指向媒体文件） ---- */
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    const ext = extOf(href);
    if (ext && ['image', 'video', 'audio'].includes(EXT_INDEX[ext])) add(href, EXT_INDEX[ext], '正文直链 a@href');
  });

  /* ---- 收集外部 CSS，稍后深挖 ---- */
  $('link[rel="stylesheet"][href], link[rel*="stylesheet"][href]').each((_, el) => {
    const href = resolveUrl($(el).attr('href'), baseUrl);
    if (href && /^https?:/.test(href)) cssJobs.push(href);
  });

  /* ---- 页面信息 ---- */
  const pageInfo = {
    title:
      $('meta[property="og:title"]').attr('content') ||
      ($('title').first().text() || '').trim(),
    description:
      $('meta[property="og:description"]').attr('content') ||
      $('meta[name="description"]').attr('content') ||
      '',
    siteName: $('meta[property="og:site_name"]').attr('content') || '',
    favicon:
      resolveUrl($('link[rel*="icon"]').first().attr('href') || '/favicon.ico', baseUrl),
    counts: {
      imgTags: $('img').length,
      videoTags: $('video').length,
      audioTags: $('audio').length,
      iframeTags: $('iframe').length,
      svgInline: $('svg').length,
    },
  };

  return { records: [...mediaMap.values()], cssJobs, pageInfo, $doc: $ };
}

function guessHintFromExt(url) {
  const e = extOf(url);
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(e)) return 'image';
  if (['mp4', 'webm'].includes(e)) return 'video';
  return '';
}

/** 深入扫描外部 CSS 文件中的媒体引用 */
async function harvestCss(cssJobs, baseUrl, addRecord) {
  const jobs = [...new Set(cssJobs)].slice(0, 6); // 最多 6 个 CSS，防失控
  const results = await Promise.allSettled(jobs.map((u) => fetchText(u)));
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled' || !r.value) return;
    const urls = extractCssUrls(r.value).slice(0, 400);
    for (const raw of urls) {
      const resolved = (() => {
        try {
          return new URL(raw, jobs[i]).href;
        } catch {
          return null;
        }
      })();
      if (resolved) addRecord(resolved, guessHintFromExt(resolved) || 'image', 'CSS样式文件');
    }
  });
}

/* ------------------------------------------------------------------ */
/* 可选：深度探测真实类型与体积                                         */
/* ------------------------------------------------------------------ */

async function probeMedia(records, budget = 30) {
  const targets = records.filter((r) => !r.inline && /^https?:/.test(r.url)).slice(0, budget);
  let done = 0;
  async function probe(rec) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const origin = new URL(rec.url).origin;
      const res = await fetch(rec.url, {
        method: 'GET',
        signal: ctrl.signal,
        headers: { 'User-Agent': UA, Referer: origin, Range: 'bytes=0-0' },
      });
      done++;
      const ct = (res.headers.get('content-type') || '').split(';')[0];
      const cr = res.headers.get('content-range'); // bytes 0-0/12345
      const cl = res.headers.get('content-length');
      // 只取头信息，主动丢弃剩余响应体
      if (res.body) res.body.cancel().catch(() => {});
      let size = null;
      if (cr) size = parseInt(cr.split('/')[1], 10);
      else if (cl && parseInt(cl, 10) > 1) size = parseInt(cl, 10);
      if (ct) rec.contentType = ct;
      if (size && Number.isFinite(size)) rec.size = size;
      // 用真实 content-type 修正分类
      if (ct) {
        if (/^image\//.test(ct)) rec.type = rec.type === 'icon' ? 'icon' : 'image';
        else if (/^video\//.test(ct) || rec.ext === 'm3u8') rec.type = 'video';
        else if (/^audio\//.test(ct)) rec.type = 'audio';
        else if (/font/.test(ct)) rec.type = 'font';
      }
    } catch {
      /* 探测失败静默降级 */
    } finally {
      clearTimeout(timer);
    }
  }
  // 并发池 8
  const queue = [...targets];
  await Promise.all(
    Array.from({ length: Math.min(8, queue.length) }, async () => {
      while (queue.length) {
        const rec = queue.shift();
        await probe(rec);
      }
    })
  );
  return done;
}

/* ------------------------------------------------------------------ */
/* 正文文字提取：结构化段落，供前端精致排版                             */
/* ------------------------------------------------------------------ */

const TEXT_TAGS = { p: 'p', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h5', h6: 'h6' };

function extractText($) {
  const blocks = [];
  let charCount = 0;

  // 剔除干扰节点
  $(
    'script, style, noscript, template, svg, canvas, iframe, form, button, select,' +
    'nav, aside, footer, [aria-hidden="true"], [role="navigation"], [style*="display:none"], [hidden]'
  ).remove();

  const clean = (s) => (s || '')
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  function push(tag, text, extra = {}) {
    text = clean(text);
    if (!text || text.length < 2) return;               // 过滤碎片
    if (charCount > 400_000) return;                    // 总量保护
    if (blocks.length >= 6000) return;
    // 相邻去重
    if (blocks.length && blocks[blocks.length - 1].text === text) return;
    blocks.push({ tag, text, ...extra });
    charCount += [...text].length;
  }

  const consumed = new Set(); // 整块收编（quote/code/li）后，其子孙不再重复提取
  function isConsumed(el) {
    let n = el;
    while (n) {
      if (consumed.has(n)) return true;
      n = n.parent;
    }
    return false;
  }

  $('body *').each(function walk() {
    if (blocks.length >= 6000) return false;
    const el = this;
    const tag = (el.tagName || '').toLowerCase();
    if (!/^(p|h[1-6]|li|blockquote|pre|figcaption|dt|dd|td|th|span|div|section|article|main)$/.test(tag)) return;
    if (isConsumed(el)) return;
    const $el = $(el);
    // 仅取"叶子级"文本：剔除仍会单独遍历的块级子节点后剩下的直接文本
    const directText = clean(
      $el.clone()
        .children('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div,section,article,ul,ol,table,dl')
        .remove().end().text()
    );
    if (!directText || directText.length < 2) return;

    if (TEXT_TAGS[tag]) {
      push(TEXT_TAGS[tag], directText, tag.startsWith('h') ? { level: +tag[1] } : {});
    } else if (tag === 'li') {
      push('li', directText); consumed.add(el);
    } else if (tag === 'blockquote') {
      push('quote', clean($el.text())); consumed.add(el);
    } else if (tag === 'pre') {
      push('code', clean($el.text())); consumed.add(el);
    } else if (tag === 'figcaption') {
      push('caption', directText);
    } else if (tag === 'td' || tag === 'th') {
      push('cell', directText);
    } else {
      // 容器型元素：只在其"不再向下分解"时收编散装正文
      const hasBlockChild = el.children && [...el.children].some((c) =>
        /^(p|h[1-6]|li|blockquote|pre|div|section|article|ul|ol|table|dl)$/i.test(c.tagName || ''));
      if (!hasBlockChild) push('p', directText);
    }
  });

  return { blocks, charCount };
}

/* ------------------------------------------------------------------ */
/* 原貌还原：定位正文主容器，剔除导航页脚，保留原始布局                  */
/* ------------------------------------------------------------------ */

/** 外围/广告区块特征词（带分隔边界，避免误伤 gradient、download 等词） */
const CHROME_RE =
  /(^|[\s\-_—:])(ads?|advert|advertisement|banner|promo|promotion|sponsor|sidebar|side-bar|widget|comment|comments|related|recommend|recommendation|share|sharing|social|breadcrumb|breadcrumbs|copyright|beian|icp|newsletter|subscribe|pagination|popup|modal|left-col|left-column|right-col|right-column)([\s\-_—:]|$)/i;

function scoreNode(el, $) {
  const $el = $(el);
  const text = ($el.text() || '').replace(/\s+/g, '');
  if (text.length < 80) return 0;
  const linkText = ($el.find('a').text() || '').replace(/\s+/g, '').length;
  const density = linkText / Math.max(1, text.length);
  let score = text.length * (1 - Math.min(density, 0.9)); // 链接密集区降权
  score += Math.min($el.find('p').length, 120) * 28;      // 段落越多越像正文
  score += Math.min($el.find('img').length, 40) * 8;
  const sig = `${(el.attribs && el.attribs.id) || ''} ${(el.attribs && el.attribs.class) || ''}`;
  if (/article|content|post|entry|detail|main|text|summary/i.test(sig)) score *= 1.4;
  if (CHROME_RE.test(sig)) score *= 0.35;
  return score;
}

function extractLayout($, baseUrl, stylesLinks) {
  /* 1. 打分选主容器 */
  let best = null;
  let bestScore = 0;
  $('article, main, [role="main"], div, section').each((_, el) => {
    if (!el.children || !el.children.length) return;
    const s = scoreNode(el, $);
    if (s > bestScore) { bestScore = s; best = el; }
  });
  if (!best || bestScore < 150) best = $('body').get(0) || $.root().get(0);
  const $box = $(best);

  /* 2. 结构净化：剔除导航、页脚、表单与嵌入框架 */
  $box
    .find('script, style, noscript, template, iframe, frame, form, input, button,' +
          'select, textarea, nav, aside, footer, [role="navigation"], [role="banner"],' +
          '[role="contentinfo"], [aria-hidden="true"]')
    .remove();
  $box.find('[class],[id]').each((_, el) => {
    const sig = `${(el.attribs && el.attribs.class) || ''} ${(el.attribs && el.attribs.id) || ''}`;
    if (CHROME_RE.test(sig)) $(el).remove();
  });

  /* 3. 属性消毒：去事件处理器等危险属性，保留 class/id/style 以维持原布局 */
  $box.find('*').each((_, el) => {
    if (!el.attribs) return;
    for (const k of Object.keys(el.attribs)) {
      if (/^(on[a-z]+|srcdoc)$/i.test(k)) delete el.attribs[k];
    }
  });

  /* 4. 菜单树剪枝：容器内高链接密度、几乎无段落的分支视为目录/菜单 */
  $box.find('*').each((_, el) => {
    const $el = $(el);
    const text = ($el.text() || '').replace(/\s+/g, '');
    if (!text || text.length > 500) return;
    const linkText = ($el.find('a').text() || '').replace(/\s+/g, '').length;
    const density = linkText / Math.max(1, text.length);
    const pCount = $el.find('p').length;
    const imgCount = $el.find('img').length;
    if (density > 0.55 && pCount <= 1 && imgCount <= 1 && !$el.find('video,audio,table').length) {
      $(el).remove();
    }
  });

  /* 5. 空叶节点收敛 */
  for (let round = 0; round < 3; round++) {
    let removed = false;
    $box.find('*').each((_, el) => {
      const tag = (el.tagName || '').toLowerCase();
      if (['img', 'video', 'audio', 'source', 'br', 'hr', 'svg', 'canvas', 'picture'].includes(tag)) return;
      const $el = $(el);
      if (!$el.children().length && !($el.text() || '').trim() && !$el.attr('src') && !$el.attr('poster')) {
        $(el).remove();
        removed = true;
      }
    });
    if (!removed) break;
  }

  /* 6. 片段内相对地址绝对化（图片/链接/媒体） */
  const abs = (raw) => resolveUrl(raw, baseUrl);
  $box.find('img[src], img[data-src]').each((_, el) => {
    const $el = $(el);
    const v = abs($el.attr('src')) || abs($el.attr('data-src'));
    if (v) { $el.attr('src', v); $el.removeAttr('data-src'); }
  });
  ['img', 'source'].forEach((tag) => {
    $box.find(`${tag}[srcset]`).each((_, el) => {
      const parts = parseSrcset($(el).attr('srcset'))
        .map((c) => `${abs(c.url) || c.url}${c.meta ? ' ' + c.meta : ''}`)
        .join(', ');
      if (parts) $(el).attr('srcset', parts);
    });
  });
  $box.find('a[href]').each((_, el) => {
    const v = abs($(el).attr('href'));
    if (v) $(el).attr('href', v);
  });
  $box.find('video[poster], audio[poster]').each((_, el) => {
    const v = abs($(el).attr('poster'));
    if (v) $(el).attr('poster', v);
  });
  $box.find('[style*="url("]').each((_, el) => {
    const fixed = ($(el).attr('style') || '').replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => {
      const r = abs(u);
      return r ? `url(${q}${r}${q})` : m;
    });
    $(el).attr('style', fixed);
  });
  $box.find('video[src], audio[src], source[src]').each((_, el) => {
    const v = abs($(el).attr('src'));
    if (v) $(el).attr('src', v);
  });

  /* 7. 序列化并限量 */
  let htmlOut = $.html(best) || '';
  htmlOut = htmlOut.replace(/<!--[\s\S]*?-->/g, ''); // 剔除注释
  if (htmlOut.length > 900_000) htmlOut = htmlOut.slice(0, 900_000);
  return { html: htmlOut, styles: [...new Set(stylesLinks || [])].slice(0, 10), score: Math.round(bestScore) };
}

app.post('/api/scan', async (req, res) => {
  const raw = (req.body && req.body.url) || '';
  const deepScan = !!(req.body && req.body.deepScan);
  const scanCss = !(req.body && req.body.skipCss);

  let target;
  try {
    target = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : 'https://' + raw.trim());
  } catch {
    return res.status(400).json({ ok: false, error: '网址格式不正确，请检查后重试' });
  }

  try {
    const { html, finalUrl } = await fetchPage(target.href);
    const base = finalUrl;
    const { records, cssJobs, pageInfo, $doc } = extractMedia(html, base);

    /* 先留存原始样式（文字提取会移除 style 节点），供原貌还原视图使用 */
    let inlineCss = '';
    $doc('style').each((_, el) => {
      if (inlineCss.length < 300_000) inlineCss += '\n' + $doc(el).text();
    });

    const textContent = extractText($doc);
    const layout = extractLayout($doc, base, cssJobs);
    layout.inlineStyles = inlineCss.slice(0, 300_000);

    const collected = [...records];
    const push = (u, hint, src) => {
      const resolved = resolveUrl(u, base);
      if (!resolved || /^data:/i.test(resolved)) return;
      if (collected.some((r) => r.url === resolved)) {
        const ex = collected.find((r) => r.url === resolved);
        if (!ex.source.includes(src)) ex.source += ' / ' + src;
        return;
      }
      const type = classify(resolved, hint);
      collected.push({
        id: 'c' + collected.length,
        url: resolved,
        type,
        ext: extOf(resolved),
        fileName: decodeURIComponent((new URL(resolved).pathname.split('/').pop() || '').slice(0, 80)) || '未命名',
        host: new URL(resolved).host,
        source: src,
        alt: '',
        size: null,
        contentType: null,
        inline: false,
      });
    };

    if (scanCss && cssJobs.length) await harvestCss(cssJobs, base, push);

    let probed = 0;
    if (deepScan) probed = await probeMedia(collected);

    const stats = { total: collected.length, byType: {}, totalSize: 0, sizedCount: 0, probed };
    for (const r of collected) {
      stats.byType[r.type] = (stats.byType[r.type] || 0) + 1;
      if (r.size) {
        stats.totalSize += r.size;
        stats.sizedCount++;
      }
    }

    res.json({ ok: true, target: base, pageInfo, stats, media: collected, textContent, layout });
  } catch (err) {
    const msg =
      err.name === 'AbortError'
        ? '抓取超时：目标站点响应过慢或拒绝访问'
        : err.message.includes('fetch failed')
          ? '无法连接目标站点（网络受限、域名无效或站点宕机）'
          : err.message;
    res.status(502).json({ ok: false, error: msg });
  }
});

/** 媒体代理：预览 + 下载（绕过防盗链） */
async function proxyHandler(req, res) {
  const target = req.query.url;
  const asDownload = req.query.download === '1';
  if (!target || !/^https?:\/\//i.test(target)) return res.status(400).end('bad url');

  let u;
  try {
    u = new URL(target);
  } catch {
    return res.status(400).end('bad url');
  }

  const range = req.headers.range;
  const headers = {
    'User-Agent': UA,
    Referer: u.origin + '/',
    Accept: '*/*',
  };
  if (range) headers.Range = range;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const upstream = await fetch(u.href, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers,
    });
    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).end('upstream error');
    }
    const pass = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag'];
    pass.forEach((h) => upstream.headers.get(h) && res.set(h, upstream.headers.get(h)));
    if (asDownload) {
      const name = decodeURIComponent(u.pathname.split('/').pop() || 'media-file') || 'media-file';
      res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
    }
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=3600');

    if (upstream.body) {
      const reader = upstream.body.getReader();
      req.on('close', () => ctrl.abort());
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!res.write(value)) {
          await new Promise((r) => res.once('drain', r));
        }
      }
      res.end();
    } else {
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) res.status(502).end('proxy failed');
    else res.end();
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/proxy', proxyHandler);

/* ------------------------------------------------------------------ */
/* 批量打包下载：并发抓取 → 内存合成 ZIP（STORE）→ 流式下发             */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); return b; };
const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };

function sanitizeZipName(name, used) {
  let n = String(name || '').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() || 'file';
  if (n.length > 80) n = n.slice(-80);
  const dot = n.lastIndexOf('.');
  const base = dot > 0 ? n.slice(0, dot) : n;
  const ext = dot > 0 ? n.slice(dot) : '';
  let candidate = n, i = 1;
  while (used.has(candidate.toLowerCase())) candidate = `${base}(${i++})${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

app.post('/api/batch', async (req, res) => {
  const rawItems = Array.isArray(req.body && req.body.items) ? req.body.items : [];
  if (!rawItems.length) return res.status(400).json({ ok: false, error: '未选择任何文件' });
  if (rawItems.length > 150) return res.status(400).json({ ok: false, error: '单次最多打包 150 个文件' });

  const used = new Set();
  const plan = [];
  rawItems.forEach((it) => {
    const url = it && it.url;
    if (!/^https?:\/\//i.test(String(url))) return;
    plan.push({ url: String(url), name: sanitizeZipName((it.name || '').trim(), used) });
  });
  if (!plan.length) return res.status(400).json({ ok: false, error: '所选链接均不可下载' });

  const MAX_TOTAL = 400 * 1024 * 1024, MAX_ONE = 120 * 1024 * 1024;
  let budget = MAX_TOTAL;
  const failures = [];

  async function grab(job) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const origin = new URL(job.url).origin;
      const r = await fetch(job.url, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: { 'User-Agent': UA, Referer: origin + '/', Accept: '*/*' },
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const declared = parseInt(r.headers.get('content-length') || '0', 10);
      if (declared > MAX_ONE) throw new Error('单文件超过 120MB 限额');
      if (declared > budget) throw new Error('超出本次打包总额度');
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX_ONE || buf.length > budget) throw new Error('体积超限');
      budget -= buf.length;
      job.buf = buf;
    } catch (e) {
      job.err = e.name === 'AbortError' ? '抓取超时' : e.message || '抓取失败';
    } finally {
      clearTimeout(timer);
    }
  }

  const queue = [...plan];
  await Promise.all(
    Array.from({ length: Math.min(6, queue.length) }, async () => {
      while (queue.length) await grab(queue.shift());
    })
  );

  const packed = plan.filter((j) => j.buf);
  plan.forEach((j) => { if (!j.buf) failures.push(`${j.name} ← ${j.url}（${j.err}）`); });
  if (failures.length) {
    packed.push({
      name: '_下载失败清单.txt',
      buf: Buffer.from(
        `MediaLens 洞鉴 · 本次批量下载中有 ${failures.length} 个文件未能抓取：\n\n` +
        failures.join('\n') +
        '\n\n提示：部分站点对服务端请求有防盗链/鉴权限制，可尝试逐个通过「原链」在浏览器中直接下载。',
        'utf8'
      ),
    });
  }
  if (!packed.length) {
    return res.status(502).json({ ok: false, error: '所有文件均抓取失败，可能被目标站点防盗链拦截' });
  }

  /* 组装 ZIP（STORE 不压缩——媒体文件本身已压缩，省时省 CPU） */
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of packed) {
    const nameBuf = Buffer.from(f.name, 'utf8');
    const crc = crc32(f.buf);
    const sz = f.buf.length;
    const lh = Buffer.concat([
      u32(0x04034b50), u16(20), u16(0x0800), u16(0),
      u16(dosTime), u16(dosDate), u32(crc), u32(sz), u32(sz),
      u16(nameBuf.length), u16(0), nameBuf,
    ]);
    parts.push(lh, f.buf);
    central.push(Buffer.concat([
      u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0),
      u16(dosTime), u16(dosDate), u32(crc), u32(sz), u32(sz),
      u16(nameBuf.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nameBuf,
    ]));
    offset += lh.length + sz;
  }
  const cdBuf = Buffer.concat(central);
  parts.push(cdBuf, Buffer.concat([
    u32(0x06054b50), u16(0), u16(0),
    u16(packed.length), u16(packed.length), u32(cdBuf.length), u32(offset), u16(0),
  ]));

  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const zipName =
    ((req.body && req.body.name) || 'medialens-media')
      .toString().replace(/[^\w\u4e00-\u9fa5.-]+/g, '_').slice(0, 50) + '.zip';

  res.set({
    'Content-Type': 'application/zip',
    'Content-Length': String(totalLen),
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(zipName)}`,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'X-Failed-Count, Content-Disposition',
    'X-Failed-Count': String(failures.length),
  });

  let closed = false;
  req.on('close', () => { closed = true; });
  for (const p of parts) {
    if (closed) break;
    if (!res.write(p)) await new Promise((r) => res.once('drain', r));
  }
  res.end();
});

app.listen(PORT, () => {
  console.log('');
  console.log('  ◆ MediaLens 洞鉴 已启动');
  console.log(`  ➜  http://localhost:${PORT}`);
  console.log('');
});
