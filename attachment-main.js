const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { nativeImage } = require('electron');

const CHAT_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

function createAttachmentFeature() {
  const VISION_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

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
    if (buffer.toString('ascii', 0, 3) === 'GIF') {
      return 'image/gif';
    }
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
      return 'image/webp';
    }
    if (isHeicLikeBuffer(buffer)) {
      return 'image/heic';
    }
    return null;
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
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const inputPath = path.join(os.tmpdir(), `qizi-img-in-${id}.${inputExt}`);
    const outputPath = path.join(os.tmpdir(), `qizi-img-out-${id}.jpg`);
    try {
      fs.writeFileSync(inputPath, buffer);
      await runProcess('sips', ['-s', 'format', 'jpeg', inputPath, '--out', outputPath]);
      const jpegBuffer = fs.readFileSync(outputPath);
      if (!jpegBuffer.length) {
        throw new Error('sips produced empty output');
      }
      return jpegBuffer;
    } finally {
      try { fs.unlinkSync(inputPath); } catch { /* ignore */ }
      try { fs.unlinkSync(outputPath); } catch { /* ignore */ }
    }
  }

  async function convertBufferToJpeg(buffer, effectiveMime) {
    const heic = effectiveMime.includes('heic') || effectiveMime.includes('heif') || isHeicLikeBuffer(buffer);
    if (!heic) {
      const img = nativeImage.createFromBuffer(buffer);
      if (!img.isEmpty()) {
        return img.toJPEG(92);
      }
    }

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
        // try next extension hint for mislabeled files
      }
    }

    throw new Error('无法读取图片，请换 JPG 或 PNG 格式');
  }

  function splitDataUrl(dataUrl) {
    const raw = String(dataUrl || '');
    const comma = raw.indexOf(',');
    if (!raw.startsWith('data:') || comma < 0) return null;
    const header = raw.slice(5, comma);
    if (!/;base64/i.test(header) && header.toLowerCase() !== 'base64') return null;
    const declaredMime = header.replace(/;?\s*base64/ig, '').replace(/;+\s*$/g, '').toLowerCase();
    const base64 = raw.slice(comma + 1).replace(/\s+/g, '');
    if (!base64) return null;
    return { declaredMime: declaredMime || 'application/octet-stream', base64 };
  }

  async function normalizeImageDataUrl(dataUrl) {
    const parsed = splitDataUrl(dataUrl);
    if (!parsed) return null;
    const { declaredMime } = parsed;
    const base64 = parsed.base64;

    const buffer = Buffer.from(base64, 'base64');
    const sniffedMime = sniffImageMime(buffer);
    const effectiveMime = sniffedMime || declaredMime;
    const mimeMismatch = Boolean(sniffedMime && sniffedMime !== declaredMime);
    const needsConversion = !VISION_IMAGE_MIMES.has(effectiveMime) || mimeMismatch;

    if (!needsConversion) {
      return { mimeType: effectiveMime, base64 };
    }

    const jpegBuffer = await convertBufferToJpeg(buffer, effectiveMime);
    return {
      mimeType: 'image/jpeg',
      base64: jpegBuffer.toString('base64'),
    };
  }

  async function dataUrlToAttachment(dataUrl, index) {
    const normalized = await normalizeImageDataUrl(dataUrl);
    if (!normalized) return null;
    const ext = normalized.mimeType.split('/')[1] || 'jpg';
    return {
      type: 'image',
      mimeType: normalized.mimeType,
      fileName: `image-${index + 1}.${ext}`,
      content: normalized.base64,
    };
  }

  async function pendingFileToAttachment(fileEntry, index) {
    const dataUrl = fileEntry?.dataUrl;
    const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl || '');
    if (!match) return null;
    let mimeType = (fileEntry?.mimeType || match[1] || '').toLowerCase();
    let base64 = match[2].replace(/\s+/g, '');
    const sizeBytes = Buffer.byteLength(base64, 'base64');
    if (sizeBytes > CHAT_ATTACHMENT_MAX_BYTES) {
      throw new Error(`${fileEntry?.name || '文件'} 超过 20MB 上限`);
    }

    const buffer = Buffer.from(base64, 'base64');
    const sniffed = sniffImageMime(buffer);
    const isImage = mimeType.startsWith('image/') || Boolean(sniffed);
    if (isImage) {
      const normalized = await normalizeImageDataUrl(dataUrl);
      if (!normalized) return null;
      mimeType = normalized.mimeType;
      base64 = normalized.base64;
    }

    const fileName = fileEntry?.name || `file-${index + 1}`;
    return {
      type: isImage ? 'image' : 'file',
      mimeType,
      fileName,
      content: base64,
    };
  }

  async function buildChatAttachments(images = [], files = []) {
    const attachments = [];
    for (let idx = 0; idx < images.length; idx += 1) {
      const attachment = await dataUrlToAttachment(images[idx], idx);
      if (attachment) attachments.push(attachment);
    }
    for (let idx = 0; idx < files.length; idx += 1) {
      const attachment = await pendingFileToAttachment(files[idx], images.length + idx);
      if (attachment) attachments.push(attachment);
    }
    return attachments;
  }

  return {
    CHAT_ATTACHMENT_MAX_BYTES,
    isHeicLikeBuffer,
    sniffImageMime,
    convertBufferToJpegWithSips,
    convertBufferToJpeg,
    normalizeImageDataUrl,
    dataUrlToAttachment,
    pendingFileToAttachment,
    buildChatAttachments,
  };
}

module.exports = { createAttachmentFeature, CHAT_ATTACHMENT_MAX_BYTES };
