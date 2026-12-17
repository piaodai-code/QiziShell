const path = require('node:path');

const ROOT_FILES = new Set([
  'index.html',
  'phone.css',
  'sw.js',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'chime.mp3',
]);

function isArchiveHistoryPage(searchParams) {
  if (!searchParams || typeof searchParams.get !== 'function') return false;
  const before = searchParams.get('before');
  return before != null && String(before).trim() !== '';
}

function resolvePhoneStatic(root, vendors, pathname) {
  const rootDir = path.resolve(root);
  let decoded = '/';
  try {
    decoded = decodeURIComponent(String(pathname || '/'));
  } catch {
    return null;
  }
  if (!decoded.startsWith('/') || decoded.includes('\0') || decoded.includes('\\')) return null;
  if (decoded === '/') return path.join(rootDir, 'index.html');

  if (decoded.startsWith('/ui/')) {
    const name = decoded.slice('/ui/'.length);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.js$/.test(name)) return null;
    const file = path.resolve(rootDir, 'ui', name);
    const uiRoot = `${path.resolve(rootDir, 'ui')}${path.sep}`;
    if (!file.startsWith(uiRoot)) return null;
    return file;
  }

  if (decoded.indexOf('/', 1) !== -1) return null;
  const base = decoded.slice(1);
  if (!base || base.includes('..')) return null;
  if (vendors && Object.prototype.hasOwnProperty.call(vendors, base)) return vendors[base];
  if (!ROOT_FILES.has(base)) return null;
  return path.join(rootDir, base);
}

module.exports = {
  ROOT_FILES,
  isArchiveHistoryPage,
  resolvePhoneStatic,
};
