/* 本地历史归档：按会话懒加载，最多留 8 本，写入前先和磁盘合并。 */
(function initHistoryArchiveClient(global) {
  const MESSAGE_ARCHIVE_CACHE_MAX = 8;

  function createHistoryArchiveClient(host) {
    const messageArchiveCache = new Map();
    const archiveLoadedKeys = new Set();
    const archiveLoadPromises = new Map();
    const archiveWriteChain = new Map();
    const archiveWritesInFlight = new Set();
    const historyPokeSignatures = new Map();

    function touchMessageArchiveCache(sessionKey) {
      if (!messageArchiveCache.has(sessionKey)) return;
      const value = messageArchiveCache.get(sessionKey);
      messageArchiveCache.delete(sessionKey);
      messageArchiveCache.set(sessionKey, value);
      while (messageArchiveCache.size > MESSAGE_ARCHIVE_CACHE_MAX) {
        let evicted = false;
        for (const oldest of messageArchiveCache.keys()) {
          if (oldest === sessionKey || archiveWritesInFlight.has(oldest)) continue;
          messageArchiveCache.delete(oldest);
          archiveLoadedKeys.delete(oldest);
          evicted = true;
          break;
        }
        if (!evicted) break;
      }
    }

    async function ensureMessageArchiveLoaded(sessionKey) {
      const key = String(sessionKey || '').trim();
      if (!host.enabled() || !key) return [];
      if (archiveLoadedKeys.has(key) && messageArchiveCache.has(key)) {
        touchMessageArchiveCache(key);
        return messageArchiveCache.get(key).slice();
      }
      const pending = archiveLoadPromises.get(key);
      if (pending) return pending;
      const job = (async () => {
        let disk = [];
        if (global.qizi?.readMessageArchive) {
          const result = await global.qizi.readMessageArchive(key);
          if (result?.ok && Array.isArray(result.messages)) disk = result.messages;
        }
        const cached = messageArchiveCache.get(key);
        const merged = cached ? host.mergeArchiveRecords(disk, cached) : disk.slice();
        messageArchiveCache.set(key, merged);
        archiveLoadedKeys.add(key);
        touchMessageArchiveCache(key);
        return merged.slice();
      })();
      archiveLoadPromises.set(key, job);
      try {
        return await job;
      } finally {
        if (archiveLoadPromises.get(key) === job) archiveLoadPromises.delete(key);
      }
    }

    function readRawStoredMessagesForSession(sessionKey) {
      if (!host.enabled()) return [];
      const key = String(sessionKey || '').trim();
      if (messageArchiveCache.has(key)) return messageArchiveCache.get(key).slice();
      try {
        const storageKey = host.messagesStorageKey(sessionKey);
        let raw = localStorage.getItem(storageKey);
        if (!raw && sessionKey === host.defaultSessionKey()) {
          raw = localStorage.getItem(host.legacyStorageKey());
        }
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.map((m) => host.normalizeUserMessageRecord({ ...m, streaming: false }));
      } catch {
        return [];
      }
    }

    function userMessageHasVisibleBody(msg) {
      if (!msg || msg.who !== 'me') return false;
      if (String(msg.text || '').trim()) return true;
      if (String(msg.quote?.text || '').trim()) return true;
      if (String(msg.forward?.text || '').trim()) return true;
      if (Array.isArray(msg.images) && msg.images.length > 0) return true;
      if (Array.isArray(msg.files) && msg.files.length > 0) return true;
      return false;
    }

    function archiveRecordFromMessage(msg) {
      if (!msg || msg.kind === 'tool') return null;
      if (msg.who !== 'me' && (msg.streaming || msg.queued) && host.isStreamingPlaceholderText(msg.text)) return null;
      const originalText = String(msg.text || '');
      const m = host.backfillMessageSentAtMs(host.normalizeUserMessageRecord({ ...msg, streaming: false, queued: false }));
      if (m.who === 'them' && host.isStreamingPlaceholderText(m.text)) return null;
      if (m.who === 'me' && !userMessageHasVisibleBody(m)) {
        if (!originalText.trim()) return null;
        m.text = originalText;
      }
      return {
        who: m.who,
        text: m.text,
        quote: m.quote || undefined,
        forward: m.forward || undefined,
        sentTime: m.sentTime || undefined,
        sentAtMs: m.sentAtMs ?? undefined,
        serverId: m.serverId || undefined,
        pendingSend: m.pendingSend === true ? true : undefined,
        images: Array.isArray(m.images) && m.images.length > 0 ? m.images : undefined,
        files: Array.isArray(m.files) && m.files.length > 0
          ? m.files.map(({ name, mimeType, size, dataUrl }) => ({
            name,
            mimeType,
            size,
            ...(dataUrl ? { dataUrl } : {}),
          }))
          : undefined,
        time: m.time,
        runId: m.runId,
        stopReason: m.stopReason || undefined,
        streaming: false,
      };
    }

    function writeMessageArchive(sessionKey, archive) {
      if (!host.enabled()) return false;
      const key = String(sessionKey || '').trim();
      if (!key) return false;
      const incoming = host.finalizeHistoryMessages((Array.isArray(archive) ? archive : []).filter(Boolean));
      const prev = archiveWriteChain.get(key) || Promise.resolve();
      const next = prev.catch(() => {}).then(async () => {
        archiveWritesInFlight.add(key);
        try {
          await ensureMessageArchiveLoaded(key);
          const existing = messageArchiveCache.get(key) || [];
          const payload = host.mergeArchiveRecords(existing, incoming);
          messageArchiveCache.set(key, payload);
          touchMessageArchiveCache(key);
          if (!global.qizi?.writeMessageArchive) return;
          const result = await global.qizi.writeMessageArchive({ sessionKey: key, messages: payload });
          if (result && result.ok === false) {
            console.warn('[qizi] 历史归档未能写入磁盘', result.error);
          }
        } finally {
          archiveWritesInFlight.delete(key);
        }
      });
      archiveWriteChain.set(key, next);
      return true;
    }

    function appendCompletedMessagesToArchive(sessionKey, candidates) {
      if (!host.enabled()) return;
      const key = String(sessionKey || '').trim();
      if (!key || !Array.isArray(candidates) || candidates.length === 0) return;
      const archive = readRawStoredMessagesForSession(key);
      let changed = false;
      for (const raw of candidates) {
        const record = archiveRecordFromMessage(raw);
        if (!record) continue;
        if (!host.isKnownInHistory(record, archive)) {
          archive.push(record);
          changed = true;
        }
      }
      if (!changed) return;
      if (!writeMessageArchive(key, archive)) {
        console.warn('[qizi] 历史归档未能保存');
      }
    }

    function appendCompletedMessageToArchive(sessionKey, msg) {
      appendCompletedMessagesToArchive(sessionKey, [msg]);
    }

    function liveMessagesBelongToSession(sessionKey) {
      const messages = host.getMessages();
      if (!sessionKey || messages.length === 0) return false;
      let tagged = 0;
      for (const msg of messages) {
        if (!msg || msg.kind === 'tool') continue;
        if (!msg.sessionKey) continue;
        tagged += 1;
        if (msg.sessionKey !== sessionKey) return false;
      }
      return tagged > 0;
    }

    async function flushMessageArchive(sessionKey) {
      const key = String(sessionKey || '').trim();
      if (!key) return;
      const pending = archiveWriteChain.get(key);
      if (pending) {
        try {
          await pending;
        } catch {
          // ignore
        }
      }
    }

    function exportHistoryArchiveForSession(sessionKey) {
      const key = String(sessionKey || '').trim();
      const stored = readRawStoredMessagesForSession(key);
      if (key === host.getSessionKey() && liveMessagesBelongToSession(key)) {
        const live = [];
        for (const msg of host.getMessages()) {
          const record = archiveRecordFromMessage(msg);
          if (record) live.push(record);
        }
        if (live.length > 0) return host.mergeArchiveRecords(stored, live);
      }
      return host.finalizeHistoryMessages(stored);
    }

    function listLocalStorageArchives() {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i += 1) {
          const storageKey = localStorage.key(i);
          if (!storageKey || (!storageKey.startsWith(host.storagePrefix()) && storageKey !== host.legacyStorageKey())) continue;
          const raw = localStorage.getItem(storageKey);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (!Array.isArray(parsed)) continue;
          const sessionKey = storageKey === host.legacyStorageKey()
            ? host.defaultSessionKey()
            : storageKey.slice(host.storagePrefix().length);
          out.push({
            storageKey,
            sessionKey,
            messages: parsed.map((m) => host.normalizeUserMessageRecord({ ...m, streaming: false })),
          });
        }
      } catch (err) {
        console.warn('[qizi] 读取本地历史归档失败', err);
      }
      return out;
    }

    async function hydrateMessageArchives() {
      if (!host.enabled() || !global.qizi?.readMessageArchive) return;
      try {
        const migratedKeys = [];
        for (const local of listLocalStorageArchives()) {
          const disk = await ensureMessageArchiveLoaded(local.sessionKey);
          const merged = host.mergeArchiveRecords(disk, local.messages);
          messageArchiveCache.set(local.sessionKey, merged);
          archiveLoadedKeys.add(local.sessionKey);
          touchMessageArchiveCache(local.sessionKey);
          if (merged.length !== disk.length) {
            const result = await global.qizi.writeMessageArchive({
              sessionKey: local.sessionKey,
              messages: merged,
            });
            if (!result?.ok) continue;
          }
          migratedKeys.push(local.storageKey);
        }
        for (const storageKey of migratedKeys) {
          localStorage.removeItem(storageKey);
        }
      } catch (err) {
        console.warn('[qizi] 迁移历史归档失败', err);
      }
    }

    function storedMessageIdentity(msg) {
      const text = String(msg?.text || '').trim();
      const quote = String(msg?.quote?.text || '').trim();
      const forward = String(msg?.forward?.text || '').trim();
      const ms = Number.isFinite(msg?.sentAtMs) ? String(msg.sentAtMs) : '';
      return `${msg?.who || ''}\0${ms}\0${text}\0${quote}\0${forward}`;
    }

    function mixArchiveHash(hash, value) {
      const text = value == null ? '' : String(value);
      let next = Math.imul(hash ^ text.length, 16777619);
      for (let i = 0; i < text.length; i += 1) {
        next = Math.imul(next ^ text.charCodeAt(i), 16777619);
      }
      return next >>> 0;
    }

    function historyArchiveSignature(records) {
      let hash = mixArchiveHash(2166136261, records.length);
      for (const record of records) {
        hash = mixArchiveHash(hash, record.who);
        hash = mixArchiveHash(hash, record.serverId);
        hash = mixArchiveHash(hash, record.sentAtMs);
        hash = mixArchiveHash(hash, record.sentTime);
        hash = mixArchiveHash(hash, record.time);
        hash = mixArchiveHash(hash, record.text);
        hash = mixArchiveHash(hash, record.quote?.authorLabel);
        hash = mixArchiveHash(hash, record.quote?.text);
        hash = mixArchiveHash(hash, record.forward?.authorLabel);
        hash = mixArchiveHash(hash, record.forward?.text);
        hash = mixArchiveHash(hash, record.pendingSend ? 1 : 0);
        hash = mixArchiveHash(hash, record.stopReason);
        hash = mixArchiveHash(hash, record.runId);
        const images = Array.isArray(record.images) ? record.images : [];
        hash = mixArchiveHash(hash, images.length);
        for (const image of images) hash = mixArchiveHash(hash, image?.dataUrl);
        const files = Array.isArray(record.files) ? record.files : [];
        hash = mixArchiveHash(hash, files.length);
        for (const file of files) {
          hash = mixArchiveHash(hash, file?.name);
          hash = mixArchiveHash(hash, file?.size);
          hash = mixArchiveHash(hash, file?.mimeType);
          hash = mixArchiveHash(hash, file?.dataUrl);
        }
      }
      return hash;
    }

    function rememberReconciledHistory(sessionKey, list) {
      const key = String(sessionKey || '').trim();
      if (!host.enabled() || !key || !Array.isArray(list) || list.length === 0) return undefined;
      const records = [];
      const seen = new Set();
      for (const raw of list) {
        const record = archiveRecordFromMessage(raw);
        if (!record) continue;
        const id = record.serverId || storedMessageIdentity(record);
        if (seen.has(id)) continue;
        seen.add(id);
        records.push(record);
      }
      if (!records.length) return Promise.resolve();
      const job = (async () => {
        await ensureMessageArchiveLoaded(key);
        const existing = messageArchiveCache.get(key) || [];
        let known = historyPokeSignatures.get(key);
        if (known == null) {
          known = historyArchiveSignature(existing);
          historyPokeSignatures.set(key, known);
        }
        const payload = host.mergeArchiveRecords(existing, records);
        const signature = historyArchiveSignature(payload);
        if (signature === known) return;
        historyPokeSignatures.set(key, signature);
        writeMessageArchive(key, payload);
        if (global.qizi?.pokeHistoryWindow) void global.qizi.pokeHistoryWindow();
        const pending = archiveWriteChain.get(key);
        if (pending) await pending;
      })();
      return job;
    }

    return {
      ensureMessageArchiveLoaded,
      readRawStoredMessagesForSession,
      writeMessageArchive,
      appendCompletedMessagesToArchive,
      appendCompletedMessageToArchive,
      flushMessageArchive,
      exportHistoryArchiveForSession,
      hydrateMessageArchives,
      rememberReconciledHistory,
    };
  }

  global.HistoryArchive = { create: createHistoryArchiveClient };
}(window));
