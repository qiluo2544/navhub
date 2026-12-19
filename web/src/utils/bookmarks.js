/**
 * 解析浏览器导出的收藏夹 HTML（Edge / Chrome / Firefox 通用的 Netscape Bookmark 格式）。
 * 文件夹 → 分类，书签 → 网站；嵌套文件夹用 "父 / 子" 拼成分类名。
 */

const TOKEN_RE = /<dl\b[^>]*>|<\/dl\s*>|<h3\b([^>]*)>([\s\S]*?)<\/h3>|<a\b([^>]*)>([\s\S]*?)<\/a>/gi;

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
};

function decodeEntities(value) {
  return String(value || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const num = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(num) ? String.fromCodePoint(num) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

function stripTags(value) {
  return String(value || '').replace(/<[^>]*>/g, '');
}

function attr(attrs, name) {
  const match = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs || '');
  if (!match) return '';
  return decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * @param {string} html 收藏夹 HTML 全文
 * @returns {{ categories: { name: string, sites: { name: string, url: string, description: string }[] }[], total: number }}
 */
export function parseBookmarksHtml(html) {
  const source = String(html || '');
  const groups = new Map();
  const stack = [];
  let pendingFolder = null;
  let total = 0;

  const addSite = (folder, site) => {
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(site);
    total += 1;
  };

  let match;
  TOKEN_RE.lastIndex = 0;
  while ((match = TOKEN_RE.exec(source))) {
    const token = match[0].toLowerCase();

    if (token.startsWith('<dl')) {
      if (pendingFolder) {
        stack.push(pendingFolder);
        pendingFolder = null;
      }
      continue;
    }

    if (token.startsWith('</dl')) {
      stack.pop();
      pendingFolder = null;
      continue;
    }

    // <H3> 文件夹名：紧跟在它后面的 <DL> 才是这个文件夹的内容
    if (match[2] !== undefined) {
      pendingFolder = decodeEntities(stripTags(match[2])).trim();
      continue;
    }

    // <A HREF="..."> 书签
    if (match[4] !== undefined) {
      const href = attr(match[3], 'href').trim();
      if (!/^https?:\/\//i.test(href)) continue; // 跳过 javascript: / place: 等
      const title = decodeEntities(stripTags(match[4])).trim();
      const folder = stack.length ? stack.join(' / ') : '未分类';
      addSite(folder, {
        name: title || hostOf(href) || href,
        url: href,
        description: ''
      });
      pendingFolder = null;
    }
  }

  const categories = [...groups.entries()]
    .map(([name, sites]) => ({ name: name.slice(0, 20), sites }))
    .filter((group) => group.sites.length > 0);

  return { categories, total };
}
