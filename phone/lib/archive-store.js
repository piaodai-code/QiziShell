const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function defaultDbPath() {
  return process.env.QIZI_PHONE_ARCHIVE_DB
    || path.join(os.homedir(), '.openclaw', 'qizi', 'phone-archive.sqlite');
}

function messageRole(message) {
  if (!message || typeof message !== 'object') return '';
  return String(message.role || message.who || '').toLowerCase();
}

function compactRole(message) {
  return messageRole(message).replace(/[_-]/g, '');
}

function isToolMessage(message) {
  const role = compactRole(message);
  return role === 'tool' || role === 'toolresult' || role === 'function';
}

function visibleTextBlock(block) {
  if (!block || block.type !== 'text' || typeof block.text !== 'string') return '';
  const phase = String(block.textSignature?.phase ?? block.phase ?? '').toLowerCase();
  if (phase === 'commentary' || phase === 'thinking' || phase === 'reasoning') return '';
  return block.text;
}

function visibleMessageText(message) {
  if (!message) return '';
  if (typeof message === 'string') return message;
  if (typeof message.content === 'string') return message.content;
  if (!Array.isArray(message.content)) return '';
  return message.content.map((block) => (
    typeof block === 'string' ? block : visibleTextBlock(block)
  )).filter(Boolean).join('\n').trim();
}

function looksLikeToolDump(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length < 40) return false;
  if (raw.includes('<<<EXTERNAL_UNTRUSTED_CONTENT')) return true;
  if (!raw.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const source = parsed.externalContent?.source;
    if (source === 'web_search' || source === 'web_fetch') return true;
    if ('query' in parsed && Array.isArray(parsed.results)) return true;
    if ('url' in parsed && 'fetchedAt' in parsed && ('extractMode' in parsed || typeof parsed.text === 'string')) return true;
  } catch {
    return false;
  }
  return false;
}

function modelName(message) {
  const model = message?.model;
  if (typeof model === 'string') return model.trim().toLowerCase();
  if (model && typeof model === 'object') {
    return String(model.id || model.name || model.model || '').trim().toLowerCase();
  }
  return '';
}

function messageTs(message) {
  const raw = message?.timestamp ?? message?.createdAt ?? message?.ts;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw < 1e12 ? Math.round(raw * 1000) : Math.round(raw);
  if (raw instanceof Date) return raw.getTime();
  const parsed = Date.parse(String(raw || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function serverIdOf(message) {
  if (typeof message?.serverId === 'string' && message.serverId.trim()) return message.serverId.trim();
  if (typeof message?.id === 'string' && message.id.trim() && message.role) return message.id.trim();
  if (typeof message?.messageId === 'string' && message.messageId.trim()) return message.messageId.trim();
  const meta = message?.__openclaw;
  if (typeof meta?.id === 'string' && meta.id.trim()) return meta.id.trim();
  if (typeof meta?.seq === 'number' && Number.isSafeInteger(meta.seq)) return `seq:${meta.seq}`;
  return '';
}

const OPENCLAW_IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif|avif)(?:[?#].*)?$/i;

function isImageOpenClawMedia(item) {
  if (!item || typeof item !== 'object') return false;
  const kind = String(item.kind || '').trim().toLowerCase();
  if (kind === 'image') return true;
  const mime = String(item.contentType || item.mimeType || '').trim().toLowerCase();
  if (mime.startsWith('image/')) return true;
  const nameOrUrl = String(item.fileName || item.name || item.url || '').trim();
  return OPENCLAW_IMAGE_EXT_RE.test(nameOrUrl);
}

function gatewayMediaProxyUrl(rawUrl, fileName) {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  if (url.startsWith('/api/media/') || /^https?:\/\//i.test(url)) return url;
  if (url.startsWith('media://')) {
    const params = new URLSearchParams({ source: url });
    if (fileName) params.set('name', fileName);
    return `/api/media/gateway?${params.toString()}`;
  }
  return '';
}

function mediaPlaceholders(message) {
  const media = [];
  let inlineImageCount = 0;
  if (Array.isArray(message?.content)) {
    for (const block of message.content) {
      if (block?.type === 'image' && block.source?.data) {
        inlineImageCount += 1;
        media.push({
          kind: 'image',
          name: block.name || '图片',
          mimeType: block.source.media_type || 'image/png',
          dataBase64: String(block.source.data).replace(/\s+/g, ''),
        });
      } else if (block?.type === 'image_url' && block.image_url?.url) {
        const url = String(block.image_url.url);
        if (url.startsWith('data:')) {
          const match = /^data:([^;]+);base64,(.+)$/i.exec(url);
          if (match) {
            inlineImageCount += 1;
            media.push({
              kind: 'image',
              name: '图片',
              mimeType: match[1],
              dataBase64: match[2].replace(/\s+/g, ''),
            });
          }
        } else {
          inlineImageCount += 1;
          media.push({ kind: 'image', name: '图片', url, mimeType: '' });
        }
      }
    }
  }
  const paths = Array.isArray(message?.MediaPaths)
    ? message.MediaPaths
    : (message?.MediaPath ? [message.MediaPath] : []);
  for (const filePath of paths) {
    media.push({ kind: 'file', name: path.basename(String(filePath || '')) || '文件' });
  }
  if (Array.isArray(message?.media)) {
    for (const item of message.media) {
      if (!item || typeof item !== 'object') continue;
      media.push(item);
    }
  }
  const ocMedia = Array.isArray(message?.__openclaw?.media) ? message.__openclaw.media : [];
  if (ocMedia.length > 0) {
    const slots = Array.isArray(message?.__openclaw?.mediaImageLayout?.slots)
      ? message.__openclaw.mediaImageLayout.slots
      : [];
    const offloadedIndexes = new Set(
      slots
        .filter((slot) => slot?.kind === 'offloaded' && typeof slot.factIndex === 'number')
        .map((slot) => slot.factIndex),
    );
    ocMedia.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const kind = isImageOpenClawMedia(item) ? 'image' : 'file';
      if (kind === 'image' && inlineImageCount > 0 && !offloadedIndexes.has(idx)) return;
      const name = String(
        item.fileName
        || item.name
        || path.basename(String(item.url || ''))
        || (kind === 'image' ? '图片' : '文件'),
      ).trim();
      const mimeType = String(item.contentType || item.mimeType || '').trim();
      const rawSize = Number(item.sizeBytes ?? item.size);
      const size = Number.isFinite(rawSize) && rawSize > 0 ? rawSize : undefined;
      const url = gatewayMediaProxyUrl(item.url, name);
      if (!url && !name) return;
      media.push({
        kind,
        name,
        ...(mimeType ? { mimeType } : {}),
        ...(size != null ? { size } : {}),
        ...(url ? { url } : {}),
      });
    });
  }
  return media;
}

function whoOf(message) {
  const role = messageRole(message);
  if (role === 'user' || role === 'me') return 'me';
  if (role === 'assistant' || role === 'them') return 'them';
  return '';
}

function normalizeGatewayMessages(list, options = {}) {
  const sourceDefault = options.source || 'gateway';
  if (!Array.isArray(list)) return [];
  const rows = [];
  for (const message of list) {
    if (!message || typeof message !== 'object' || isToolMessage(message)) continue;
    const who = whoOf(message);
    if (!who) continue;
    const text = visibleMessageText(message).trim();
    const media = mediaPlaceholders(message);
    if (who !== 'me' && looksLikeToolDump(text)) continue;
    if (!text && media.length === 0) continue;
    const model = modelName(message);
    rows.push({
      serverId: serverIdOf(message),
      runId: message.runId == null ? '' : String(message.runId),
      role: messageRole(message),
      who,
      text,
      media,
      ts: messageTs(message),
      source: model === 'automation-result' ? 'automation' : (message.source || sourceDefault),
    });
  }
  return rows;
}

function persistedMedia(list) {
  return (Array.isArray(list) ? list : []).map((item) => {
    if (!item || typeof item !== 'object') return null;
    const next = {};
    for (const key of ['id', 'kind', 'name', 'mimeType', 'size', 'url']) {
      if (item[key] != null && item[key] !== '') next[key] = item[key];
    }
    if (!next.kind) next.kind = next.url ? 'image' : 'file';
    if (!next.id && !next.url && !next.name) return null;
    return next;
  }).filter(Boolean);
}

function contentKey(item) {
  const minute = Math.floor(Number(item.ts || 0) / 60000);
  const mediaKey = persistedMedia(item.media).map((entry) => (
    entry.id || entry.url || entry.name || ''
  )).join('\n');
  return crypto.createHash('sha256')
    .update(`${item.who}\0${String(item.text || '').trim()}\0${mediaKey}\0${minute}`)
    .digest('hex')
    .slice(0, 32);
}

function preferredId(item) {
  if (item.serverId) return `srv:${item.serverId}`;
  if (item.runId) return `run:${item.runId}:${item.role || item.who || ''}`;
  if (item.id) return String(item.id);
  return contentKey(item);
}

function parseMedia(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function summaryText(text, media) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean) return clean.length > 120 ? `${clean.slice(0, 117)}…` : clean;
  if (media.some((item) => item.kind === 'image')) return '[图片]';
  if (media.length) return '[文件]';
  return '';
}

function presentRow(row) {
  const media = parseMedia(row.media_json);
  return {
    id: row.id,
    sessionKey: row.session_key,
    agentId: row.agent_id,
    who: row.who,
    text: row.text,
    media,
    ts: row.ts,
    source: row.source,
    summary: summaryText(row.text, media),
  };
}

function createArchiveStore(options = {}) {
  const dbPath = options.dbPath || defaultDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      session_key TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      who TEXT NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      media_json TEXT NOT NULL DEFAULT '[]',
      ts INTEGER NOT NULL,
      source TEXT NOT NULL DEFAULT 'gateway'
    );
    CREATE INDEX IF NOT EXISTS messages_session_ts ON messages (session_key, ts DESC, id DESC);
  `);

  const selectById = db.prepare('SELECT * FROM messages WHERE id = ?');
  const findLiveUserTwin = db.prepare(`
    SELECT * FROM messages
    WHERE session_key = ?
      AND who = 'me'
      AND id NOT LIKE 'srv:%'
      AND TRIM(text) = TRIM(?)
      AND ABS(ts - ?) <= 15000
    ORDER BY ABS(ts - ?) ASC
    LIMIT 1
  `);
  const deleteById = db.prepare('DELETE FROM messages WHERE id = ?');
  const insertRow = db.prepare(`
    INSERT INTO messages (id, session_key, agent_id, who, text, media_json, ts, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateContent = db.prepare(`
    UPDATE messages SET text = ?, media_json = ?, source = ? WHERE id = ?
  `);
  const retarget = db.prepare(`
    UPDATE messages SET id = ?, text = ?, media_json = ?, source = ? WHERE id = ?
  `);

  function chooseMergedMedia(oldMedia, newMedia) {
    if (!oldMedia.length) return newMedia;
    if (!newMedia.length) return oldMedia;
    if (newMedia.length > oldMedia.length) return newMedia;
    if (oldMedia.length > newMedia.length) return oldMedia;
    const oldHasLocal = oldMedia.some((entry) => entry?.id);
    const newHasLocal = newMedia.some((entry) => entry?.id);
    if (oldHasLocal && !newHasLocal) return oldMedia;
    const oldHasUrl = oldMedia.some((entry) => entry?.url);
    const newHasUrl = newMedia.some((entry) => entry?.url);
    if (!oldHasUrl && newHasUrl) return newMedia;
    return oldMedia;
  }

  function merge(existing, item) {
    const oldText = existing.text || '';
    const newText = String(item.text || '');
    const text = newText.length >= oldText.length ? newText : oldText;
    const oldMedia = parseMedia(existing.media_json);
    const newMedia = persistedMedia(item.media);
    const media = chooseMergedMedia(oldMedia, newMedia);
    const grew = text !== oldText || media.length > oldMedia.length || (!oldMedia.some((m) => m?.url) && media.some((m) => m?.url));
    return {
      text,
      mediaJson: JSON.stringify(media),
      source: grew ? (item.source || existing.source || 'gateway') : (existing.source || 'gateway'),
    };
  }

  function writeMerged(existing, item, nextId) {
    const merged = merge(existing, item);
    if (nextId && nextId !== existing.id) {
      if (!selectById.get(nextId)) {
        retarget.run(nextId, merged.text, merged.mediaJson, merged.source, existing.id);
        return;
      }
    }
    updateContent.run(merged.text, merged.mediaJson, merged.source, existing.id);
  }

  function upsertMessages(sessionKey, agentId, normalizedList) {
    const key = String(sessionKey || '').trim();
    const agent = String(agentId || '').trim();
    const list = Array.isArray(normalizedList) ? normalizedList : [];
    if (!key || !agent || list.length === 0) return 0;
    db.exec('BEGIN');
    try {
      let written = 0;
      for (const item of list) {
        if (!item || (item.who !== 'me' && item.who !== 'them')) continue;
        const id = preferredId(item);
        const hashId = contentKey(item);
        const tsVal = Number.isFinite(Number(item.ts)) ? Number(item.ts) : 0;
        const isSrvUser = item.who === 'me' && id.startsWith('srv:');
        const existing = selectById.get(id);
        if (existing) {
          let mergedItem = item;
          if (isSrvUser && tsVal > 0) {
            const orphan = findLiveUserTwin.get(key, String(item.text || ''), tsVal, tsVal);
            if (orphan && orphan.id !== existing.id) {
              const orphanMedia = parseMedia(orphan.media_json);
              if (orphanMedia.length > 0) {
                mergedItem = {
                  ...item,
                  media: chooseMergedMedia(orphanMedia, persistedMedia(item.media)),
                };
              }
              deleteById.run(orphan.id);
            }
          }
          writeMerged(existing, mergedItem, '');
          written += 1;
          continue;
        }
        if (hashId !== id) {
          const twin = selectById.get(hashId);
          if (twin && twin.session_key === key) {
            writeMerged(twin, item, id);
            written += 1;
            continue;
          }
        }
        if (isSrvUser && tsVal > 0) {
          const liveTwin = findLiveUserTwin.get(key, String(item.text || ''), tsVal, tsVal);
          if (liveTwin) {
            writeMerged(liveTwin, item, id);
            written += 1;
            continue;
          }
        }
        insertRow.run(
          id,
          key,
          agent,
          item.who,
          String(item.text || ''),
          JSON.stringify(persistedMedia(item.media)),
          tsVal,
          item.source || 'gateway',
        );
        written += 1;
      }
      db.exec('COMMIT');
      return written;
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch { /* already closed */ }
      throw err;
    }
  }

  function listPage(sessionKey, page = {}) {
    const key = String(sessionKey || '').trim();
    const requested = Number(page.limit);
    const limit = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), 200) : 60;
    const before = page.beforeTs == null || page.beforeTs === '' ? null : Number(page.beforeTs);
    const ranked = before == null || !Number.isFinite(before)
      ? db.prepare(`
          SELECT * FROM messages WHERE session_key = ?
          ORDER BY ts DESC, id DESC LIMIT ?
        `).all(key, limit + 1)
      : db.prepare(`
          SELECT * FROM messages WHERE session_key = ? AND ts < ?
          ORDER BY ts DESC, id DESC LIMIT ?
        `).all(key, before, limit + 1);
    let chosen = ranked.slice(0, limit);
    if (ranked.length > limit && chosen.length && ranked[limit].ts === chosen[chosen.length - 1].ts) {
      const boundary = chosen[chosen.length - 1].ts;
      const newer = chosen.filter((row) => row.ts !== boundary);
      const tied = db.prepare(`
        SELECT * FROM messages WHERE session_key = ? AND ts = ?
        ORDER BY id DESC
      `).all(key, boundary);
      chosen = newer.concat(tied);
    }
    const oldest = chosen.length ? chosen[chosen.length - 1].ts : null;
    const moreRow = oldest == null
      ? undefined
      : db.prepare(`
          SELECT id FROM messages WHERE session_key = ? AND ts < ? LIMIT 1
        `).get(key, oldest);
    chosen.reverse();
    return {
      messages: chosen.map(presentRow),
      hasMore: Boolean(moreRow),
      nextBeforeTs: chosen.length ? chosen[0].ts : null,
    };
  }

  function getLatestBySession(sessionKeys) {
    const out = {};
    const query = db.prepare(`
      SELECT * FROM messages WHERE session_key = ?
      ORDER BY ts DESC, id DESC LIMIT 1
    `);
    for (const sessionKey of sessionKeys || []) {
      const key = String(sessionKey || '').trim();
      if (!key) continue;
      const row = query.get(key);
      out[key] = row ? { text: presentRow(row).summary, ts: row.ts, who: row.who } : null;
    }
    return out;
  }

  function countMessages(sessionKey) {
    const row = db.prepare('SELECT COUNT(*) AS n FROM messages WHERE session_key = ?').get(String(sessionKey || ''));
    return Number(row?.n || 0);
  }

  function close() {
    db.close();
  }

  return {
    dbPath,
    upsertMessages,
    listPage,
    getLatestBySession,
    countMessages,
    close,
  };
}

module.exports = {
  createArchiveStore,
  normalizeGatewayMessages,
  visibleMessageText,
  looksLikeToolDump,
  messageRole,
  isToolMessage,
  persistedMedia,
  defaultDbPath,
};
