const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const VISION_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function defaultMediaDir() {
  return process.env.QIZI_PHONE_MEDIA_DIR
    || path.join(os.homedir(), '.openclaw', 'qizi', 'phone-media');
}

function isHeicLikeBuffer(buffer) {
  if (!buffer || buffer.length < 12) return false;
  if (buffer.toString('ascii', 4, 8) !== 'ftyp') return false;
  const brands = buffer.toString('ascii', 8, Math.min(buffer.length, 64)).toLowerCase();
  return /hei[cvx]|heif|mif1|msf1/.test(brands);
}

function sniffImageMime(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  if (isHeicLikeBuffer(buffer)) return 'image/heic';
  return null;
}

function safeFileName(name, fallback) {
  const base = path.basename(String(name || '')).replace(/[\r\n"]/g, '').trim();
  return base || fallback;
}

function isSafeMediaId(id) {
  return typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
}

function runProcess(command, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    proc.on('error', reject);
    proc.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `${command} exit ${code}`));
    });
  });
}

async function convertBufferToJpegWithSips(buffer, inputExt) {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const inputPath = path.join(os.tmpdir(), `qizi-phone-img-in-${stamp}.${inputExt}`);
  const outputPath = path.join(os.tmpdir(), `qizi-phone-img-out-${stamp}.jpg`);
  try {
    fs.writeFileSync(inputPath, buffer);
    await runProcess('sips', ['-s', 'format', 'jpeg', inputPath, '--out', outputPath]);
    const jpegBuffer = fs.readFileSync(outputPath);
    if (!jpegBuffer.length) throw new Error('sips produced empty output');
    return jpegBuffer;
  } finally {
    try { fs.unlinkSync(inputPath); } catch { /* ignore */ }
    try { fs.unlinkSync(outputPath); } catch { /* ignore */ }
  }
}

async function convertBufferToJpeg(buffer, effectiveMime) {
  if (process.platform !== 'darwin') {
    throw new Error('无法读取图片，请换 JPG 或 PNG 格式');
  }
  const extCandidates = [];
  if (effectiveMime.includes('heic') || effectiveMime.includes('heif') || isHeicLikeBuffer(buffer)) {
    extCandidates.push('heic', 'heif');
  }
  extCandidates.push('jpg', 'jpeg', 'png');
  const seen = new Set();
  for (const ext of extCandidates) {
    if (seen.has(ext)) continue;
    seen.add(ext);
    try {
      return await convertBufferToJpegWithSips(buffer, ext);
    } catch {
      // try the next extension hint
    }
  }
  throw new Error('无法读取图片，请换 JPG 或 PNG 格式');
}

function contentDisposition(kind, name) {
  const fallback = kind === 'image' ? 'image' : 'file';
  const fileName = safeFileName(name, fallback);
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_') || fallback;
  const encoded = encodeURIComponent(fileName);
  const type = kind === 'file' ? 'attachment' : 'inline';
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function createMediaHandler(options = {}) {
  const root = path.resolve(options.dir || defaultMediaDir());

  function tooLarge(bytes) {
    const err = new Error('超过 20MB');
    err.code = 'TOO_LARGE';
    err.size = bytes;
    return err;
  }

  async function prepareBuffer({ buffer, mimeType, fileName, kind }) {
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
    if (bytes.length > MAX_MEDIA_BYTES) throw tooLarge(bytes.length);
    const declared = String(mimeType || 'application/octet-stream').toLowerCase();
    const sniffed = sniffImageMime(bytes);
    const image = kind === 'image' || declared.startsWith('image/') || Boolean(sniffed);
    let next = bytes;
    let mime = sniffed || declared;
    let name = safeFileName(fileName, image ? '图片' : '文件');
    if (image) {
      const mismatch = Boolean(sniffed && declared.startsWith('image/') && sniffed !== declared);
      const needsJpeg = !VISION_IMAGE_MIMES.has(mime) || mismatch;
      if (needsJpeg) {
        next = await convertBufferToJpeg(bytes, mime);
        if (next.length > MAX_MEDIA_BYTES) throw tooLarge(next.length);
        mime = 'image/jpeg';
        name = name.replace(/\.(heic|heif|png|gif|webp)$/i, '.jpg');
        if (!/\.jpe?g$/i.test(name)) name = `${name}.jpg`;
      }
    }
    return {
      buffer: next,
      mimeType: mime || 'application/octet-stream',
      fileName: name,
      kind: image ? 'image' : (kind || 'file'),
    };
  }

  function writeRecord(prepared) {
    fs.mkdirSync(root, { recursive: true });
    const id = crypto.createHash('sha256').update(prepared.buffer).digest('hex');
    const filePath = path.join(root, id);
    const metaPath = path.join(root, `${id}.json`);
    if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, prepared.buffer);
    const record = {
      id,
      kind: prepared.kind,
      name: prepared.fileName,
      mimeType: prepared.mimeType,
      size: prepared.buffer.length,
      url: `/api/media/${id}`,
    };
    fs.writeFileSync(metaPath, JSON.stringify(record));
    return record;
  }

  async function saveMedia(input) {
    const prepared = await prepareBuffer(input || {});
    const record = writeRecord(prepared);
    return {
      ...record,
      contentBase64: prepared.buffer.toString('base64'),
    };
  }

  function getMedia(id) {
    if (!isSafeMediaId(id)) {
      const err = new Error('媒体编号无效');
      err.code = 'BAD_ID';
      throw err;
    }
    const filePath = path.resolve(root, id);
    const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (filePath !== path.join(root, id) || !filePath.startsWith(rootPrefix)) {
      const err = new Error('媒体编号无效');
      err.code = 'BAD_ID';
      throw err;
    }
    if (!fs.existsSync(filePath)) {
      const err = new Error('找不到这个文件');
      err.code = 'NOT_FOUND';
      throw err;
    }
    let meta = {};
    try {
      meta = JSON.parse(fs.readFileSync(path.join(root, `${id}.json`), 'utf8'));
    } catch {
      meta = {};
    }
    const kind = meta.kind === 'file' ? 'file' : 'image';
    const name = safeFileName(meta.name, kind === 'image' ? 'image' : 'file');
    const mimeType = meta.mimeType || (kind === 'image' ? 'application/octet-stream' : 'application/octet-stream');
    return {
      id,
      filePath,
      kind,
      name,
      mimeType,
      size: fs.statSync(filePath).size,
      cacheControl: 'private, max-age=86400',
      contentDisposition: contentDisposition(kind, name),
      stream() {
        return fs.createReadStream(filePath);
      },
    };
  }

  async function materializePlaceholders(list) {
    const out = [];
    for (const item of list || []) {
      if (!item || typeof item !== 'object') continue;
      if (item.dataBase64) {
        try {
          const saved = await saveMedia({
            buffer: Buffer.from(item.dataBase64, 'base64'),
            mimeType: item.mimeType,
            fileName: item.name,
            kind: item.kind || 'image',
          });
          out.push({
            id: saved.id,
            kind: saved.kind,
            name: saved.name,
            mimeType: saved.mimeType,
            size: saved.size,
            url: saved.url,
          });
        } catch (err) {
          console.warn('[phone] media save failed:', err.message);
          if (item.name) out.push({ kind: item.kind || 'file', name: item.name });
        }
        continue;
      }
      if (item.id || item.url || item.name) {
        const next = {};
        for (const key of ['id', 'kind', 'name', 'mimeType', 'size', 'url']) {
          if (item[key] != null && item[key] !== '') next[key] = item[key];
        }
        out.push(next);
      }
    }
    return out;
  }

  return {
    root,
    prepareBuffer,
    saveMedia,
    getMedia,
    materializePlaceholders,
  };
}

module.exports = {
  MAX_MEDIA_BYTES,
  createMediaHandler,
  sniffImageMime,
  isHeicLikeBuffer,
  isSafeMediaId,
  defaultMediaDir,
};
