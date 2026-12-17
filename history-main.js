const path = require('path');
const {
  extractMessageSentTimeFromRaw,
  stripLeadingEnvelopeTimestamp,
  stripSenderUntrustedMetadata,
} = require('./message-time');

function createHistoryFeature({
  loadShellSettings,
  dedupeForwardHistoryMessages,
  chatHistoryTextMaxChars,
}) {
  const CHAT_HISTORY_TEXT_MAX_CHARS = chatHistoryTextMaxChars;
  function parseImageMarkersFromText(text) {
    const imageRegex = /\[image:(data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+)\]/g;
    const images = [];
    const plainText = String(text || '')
      .replace(imageRegex, (_m, dataUrl) => {
        images.push(dataUrl);
        return '';
      })
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { text: plainText, images };
  }

  function isVisibleAssistantTextBlock(block) {
    if (!block || typeof block !== 'object') return true;
    if (block.type !== 'text') return false;
    const phase = block.textSignature?.phase ?? block.phase;
    if (!phase) return true;
    const p = String(phase).toLowerCase();
    return p !== 'commentary' && p !== 'thinking' && p !== 'reasoning';
  }

  const OPENCLAW_IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif|avif)(?:[?#].*)?$/i;

  function openClawMediaList(message) {
    return Array.isArray(message?.__openclaw?.media) ? message.__openclaw.media : [];
  }

  function isImageOpenClawMedia(item) {
    if (!item || typeof item !== 'object') return false;
    const kind = String(item.kind || '').trim().toLowerCase();
    if (kind === 'image') return true;
    const mime = String(item.contentType || item.mimeType || '').trim().toLowerCase();
    if (mime.startsWith('image/')) return true;
    const nameOrUrl = String(item.fileName || item.name || item.url || '').trim();
    return OPENCLAW_IMAGE_EXT_RE.test(nameOrUrl);
  }

  function openClawMediaClientUrl(rawUrl, message) {
    const url = String(rawUrl || '').trim();
    if (!url) return '';
    if (url.startsWith('data:image/')) return url;
    if (url.startsWith('media://')) {
      const params = new URLSearchParams({ source: url });
      const msgId = typeof message?.__openclaw?.id === 'string' ? message.__openclaw.id.trim() : '';
      if (msgId) params.set('messageId', msgId);
      return `qizi-media://openclaw/?${params.toString()}`;
    }
    return '';
  }

  function appendOpenClawImages(images, message) {
    const mediaList = openClawMediaList(message);
    if (!mediaList.length) return images;
    const slots = Array.isArray(message?.__openclaw?.mediaImageLayout?.slots)
      ? message.__openclaw.mediaImageLayout.slots
      : [];
    const offloadedIndexes = new Set(
      slots
        .filter((slot) => slot?.kind === 'offloaded' && typeof slot.factIndex === 'number')
        .map((slot) => slot.factIndex),
    );
    const hasInline = images.length > 0;
    const out = [...images];
    mediaList.forEach((item, idx) => {
      if (!isImageOpenClawMedia(item)) return;
      if (hasInline && !offloadedIndexes.has(idx)) return;
      const resolved = openClawMediaClientUrl(item.url, message);
      if (resolved && !out.includes(resolved)) out.push(resolved);
    });
    return out;
  }

  function extractMessageParts(message) {
    if (!message) return { text: '', images: [] };
    if (typeof message === 'string') {
      const parsed = parseImageMarkersFromText(message);
      return { text: parsed.text, images: parsed.images };
    }
    if (typeof message.content === 'string') {
      const parsed = parseImageMarkersFromText(message.content);
      return { text: parsed.text, images: appendOpenClawImages(parsed.images, message) };
    }
    if (Array.isArray(message.content)) {
      const images = [];
      const textParts = [];
      for (const block of message.content) {
        if (typeof block === 'string') {
          textParts.push(block);
          continue;
        }
        if (block?.type === 'text' && typeof block.text === 'string') {
          if (isVisibleAssistantTextBlock(block)) textParts.push(block.text);
          continue;
        }
        if (block?.type === 'image' && block.source?.data) {
          const mime = block.source.media_type || block.mimeType || 'image/png';
          images.push(`data:${mime};base64,${block.source.data}`);
          continue;
        }
        if (block?.type === 'image_url' && block.image_url?.url) {
          images.push(block.image_url.url);
        }
      }
      const joined = textParts.filter(Boolean).join('\n').trim();
      const parsed = parseImageMarkersFromText(joined);
      return {
        text: parsed.text,
        images: appendOpenClawImages([...images, ...parsed.images], message),
      };
    }
    return { text: '', images: appendOpenClawImages([], message) };
  }

  function extractMessageText(message) {
    return extractMessageParts(message).text;
  }

  function extractOpenClawFileMeta(message) {
    if (!message || typeof message !== 'object') return [];
    const paths = Array.isArray(message.MediaPaths)
      ? message.MediaPaths
      : (message.MediaPath ? [message.MediaPath] : []);
    const types = Array.isArray(message.MediaTypes)
      ? message.MediaTypes
      : (message.MediaType ? [message.MediaType] : []);
    const out = paths.map((filePath, index) => ({
      name: path.basename(String(filePath)),
      mimeType: types[index] || 'application/octet-stream',
    }));
    const seenNames = new Set(out.map((item) => item.name));
    for (const item of openClawMediaList(message)) {
      if (isImageOpenClawMedia(item)) continue;
      const name = String(item.fileName || item.name || path.basename(String(item.url || '')) || '文件').trim();
      if (!name || seenNames.has(name)) continue;
      seenNames.add(name);
      const mimeType = String(item.contentType || item.mimeType || 'application/octet-stream').trim();
      const rawSize = Number(item.sizeBytes ?? item.size);
      const size = Number.isFinite(rawSize) && rawSize > 0 ? rawSize : undefined;
      out.push({
        name,
        mimeType,
        ...(size != null ? { size } : {}),
      });
    }
    return out;
  }

  function normalizeHistoryRole(role) {
    if (typeof role !== 'string') return '';
    return role.trim().toLowerCase().replace(/-/g, '_');
  }

  function isToolHistoryRole(role) {
    const flat = normalizeHistoryRole(role).replace(/_/g, '');
    return flat === 'tool' || flat === 'toolresult' || flat === 'function';
  }

  function isToolHistoryMessage(message) {
    if (!message || typeof message !== 'object') return false;
    const role = normalizeHistoryRole(message.role ?? message.who);
    if (isToolHistoryRole(role)) return true;
    if (role === 'user' || role === 'assistant' || role === 'me' || role === 'them') {
      return false;
    }
    if (message.toolCallId || message.tool_call_id) return true;
    if (message.toolName || message.tool_name) return true;
    return false;
  }

  function looksLikeLeakedToolPayloadText(text) {
    const raw = String(text || '').trim();
    if (!raw || raw.length < 40) return false;
    if (raw.includes('<<<EXTERNAL_UNTRUSTED_CONTENT')) return true;
    if (!raw.startsWith('{')) return false;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
      const ext = parsed.externalContent;
      if (ext && typeof ext === 'object') {
        const source = ext.source;
        if (source === 'web_search' || source === 'web_fetch') return true;
      }
      if ('query' in parsed && Array.isArray(parsed.results) && ('provider' in parsed || 'tookMs' in parsed)) {
        return true;
      }
      if ('url' in parsed && 'fetchedAt' in parsed && ('extractMode' in parsed || typeof parsed.text === 'string')) {
        return true;
      }
    } catch {
      // not JSON tool payload
    }
    return false;
  }

  const EXEC_COMPLETION_NOTICE_RE = /^exec (completed|failed) \([a-z0-9_-]{1,64},\s*(?:code -?\d+|signal [^)]+)\)/i;

  function isExecCompletionNoticeText(text) {
    const raw = String(text || '').trim();
    if (!raw) return false;
    const visible = stripLeadingEnvelopeTimestamp(stripSenderUntrustedMetadata(raw)).trim();
    return EXEC_COMPLETION_NOTICE_RE.test(visible) || EXEC_COMPLETION_NOTICE_RE.test(raw);
  }

  function isConciseMessagesEnabled() {
    return loadShellSettings().conciseMessages !== false;
  }

  function deliveryMirrorModelName(model) {
    if (typeof model === 'string') return model.trim().toLowerCase();
    if (model && typeof model === 'object') {
      return String(model.id || model.name || model.model || '').trim().toLowerCase();
    }
    return '';
  }

  /** 官方识别：provider=openclaw 且 model 为 delivery-mirror / gateway-injected，或带 openclawDeliveryMirror。channel-final 是已投递正文的镜像，要留下。 */
  function deliveryMirrorKind(message) {
    if (!message || typeof message !== 'object') return '';
    const mirror = message.openclawDeliveryMirror || message.openclaw_delivery_mirror;
    const kind = mirror && typeof mirror === 'object' ? String(mirror.kind || '').trim() : '';
    const provider = String(message.provider || '').trim().toLowerCase();
    const model = deliveryMirrorModelName(message.model);
    const marked = Boolean(mirror)
      || (provider === 'openclaw' && (model === 'delivery-mirror' || model === 'gateway-injected'));
    if (!marked) return '';
    if (kind) return kind;
    return model === 'gateway-injected' ? 'gateway-injected' : 'delivery-mirror';
  }

  function deliveryMirrorSourceId(message) {
    const mirror = message?.openclawDeliveryMirror || message?.openclaw_delivery_mirror;
    if (!mirror || typeof mirror !== 'object') return '';
    return String(
      mirror.sourceAssistantMessageId
      || mirror.source_assistant_message_id
      || mirror.sourceMessageId
      || ''
    ).trim();
  }

  /** 精简模式下、画进窗口之前丢掉的行。automation-result 是任务汇报，要留下。 */
  function shouldOmitConciseClientMessage(message) {
    if (!message || typeof message !== 'object') return false;
    const role = normalizeHistoryRole(message.role ?? message.who);
    if (role === 'custom') return true;
    const provider = String(message.provider || '').trim().toLowerCase();
    const model = deliveryMirrorModelName(message.model);
    if (provider === 'openclaw' && model === 'automation-result') return false;
    if (provider === 'openclaw' && model === 'gateway-injected') {
      const text = extractMessageText(message);
      // 交接卡是注入进新会话的，模型下一轮要读到，主窗口也要看得见。
      if (text.includes('【新会话交接摘要】')) return false;
      // chat.inject 的单步进度，例如 [5/10] ✅ 剪辑完成。
      if (/^\[\d+\/\d+\]\s/.test(text)) return false;
      return true;
    }
    const kind = deliveryMirrorKind(message);
    if (!kind) return false;
    if (kind === 'channel-final') {
      // 有 sourceAssistantMessageId：能指到一条原件，是已投递正文的镜像 → 保留
      // 没有 sourceAssistantMessageId：没有原件可指，就是独立的一行本地通知 → 挡掉
      if (deliveryMirrorSourceId(message)) return false;
      return true;
    }
    return true;
  }

  function shouldOmitConciseClientEvent(payload) {
    if (!payload || typeof payload !== 'object') return false;
    return shouldOmitConciseClientMessage(payload) || shouldOmitConciseClientMessage(payload.message);
  }

  function isDeliveryMirrorNotice(message) {
    return shouldOmitConciseClientMessage(message);
  }

  function isDeliveryMirrorEvent(payload) {
    return shouldOmitConciseClientEvent(payload);
  }

  function compactStreamText(value) {
    return String(value || '').replace(/\s+/g, '');
  }

  function extractAssistantStreamText(message) {
    if (!message) return '';
    if (typeof message === 'string') return message;
    if (typeof message.content === 'string') return message.content;
    if (!Array.isArray(message.content)) return extractMessageText(message);
    let out = '';
    for (const block of message.content) {
      const piece = typeof block === 'string'
        ? block
        : (block?.type === 'text' && typeof block.text === 'string' && isVisibleAssistantTextBlock(block) ? block.text : '');
      if (!piece) continue;
      if (!out) {
        out = piece;
        continue;
      }
      const left = out[out.length - 1];
      const right = piece[0];
      if (left === '\n' || right === '\n' || /\s/.test(left) || /\s/.test(right)) out += piece;
      else out += piece;
    }
    return out;
  }

  function nextConciseText(shown, snapshot, deltaText) {
    const base = String(shown || '');
    const snap = String(snapshot || '').trim();
    const delta = String(deltaText || '');
    if ((snap && looksLikeLeakedToolPayloadText(snap))
      || (delta && looksLikeLeakedToolPayloadText(delta))) {
      return base;
    }
    const baseC = compactStreamText(base);
    const snapC = compactStreamText(snap);
    if (!baseC) {
      if (delta.trim()) return delta;
      return snap;
    }
    if (snapC && snapC.startsWith(baseC)) return snap;
    if (delta) {
      const deltaC = compactStreamText(delta);
      if (deltaC && baseC.endsWith(deltaC)) return base;
      return base + delta;
    }
    if (snapC && (baseC.endsWith(snapC) || (snapC.length >= 12 && baseC.includes(snapC)))) return base;
    if (snap) return `${base}\n\n${snap}`;
    return base;
  }

  function commitConciseFinal(shown, finalText) {
    const base = String(shown || '');
    const snap = String(finalText || '').trim();
    if (!snap || looksLikeLeakedToolPayloadText(snap)) return base;
    const baseC = compactStreamText(base);
    const snapC = compactStreamText(snap);
    if (!baseC) return snap;
    if (snapC.startsWith(baseC)) return snap;
    if (baseC.endsWith(snapC) || (snapC.length >= 12 && baseC.includes(snapC))) return base;
    return `${base}\n\n${snap}`;
  }

  function conciseTurnPreview(rawMessages) {
    const list = Array.isArray(rawMessages) ? rawMessages : [];
    let start = 0;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const role = normalizeHistoryRole(list[i]?.role ?? list[i]?.who);
      if (role === 'user' || role === 'me') {
        start = i + 1;
        break;
      }
    }
    const parts = [];
    let stopText = '';
    for (let i = start; i < list.length; i += 1) {
      const message = list[i];
      const role = normalizeHistoryRole(message?.role ?? message?.who);
      if (role !== 'assistant' && role !== 'them') continue;
      if (isDeliveryMirrorNotice(message)) continue;
      const text = extractMessageText(message).trim();
      if (!text || looksLikeLeakedToolPayloadText(text)) continue;
      const reason = assistantStopReason(message);
      if (reason === 'stop') {
        stopText = text;
        continue;
      }
      if (!reason || reason === 'toolUse') {
        if (parts[parts.length - 1] !== text) parts.push(text);
      }
    }
    if (stopText) return { text: stopText, done: true };
    return { text: parts.join('\n\n'), done: false };
  }

  function assistantStopReason(message) {
    const reason = message?.stopReason;
    return typeof reason === 'string' ? reason : '';
  }

  /** 精简模式只留正式回复：stopReason 为 stop 且有正文。没有该字段的旧消息保持原样。 */
  function shouldHideConciseAssistant(message) {
    if (!isConciseMessagesEnabled()) return false;
    const role = normalizeHistoryRole(message?.role ?? message?.who);
    if (role !== 'assistant' && role !== 'them') return false;
    const reason = assistantStopReason(message);
    if (!reason) return false;
    if (reason !== 'stop') return true;
    return !extractMessageText(message).trim();
  }

  function shouldHideHistoryMessage(message) {
    if (isToolHistoryMessage(message)) return true;
    const role = normalizeHistoryRole(message?.role ?? message?.who);
    if (role === 'system' && message?.__openclaw?.kind === 'reset') return true;
    if (isExecCompletionNoticeText(extractMessageText(message))) return true;
    if (role === 'assistant' || role === 'them' || !role) {
      if (looksLikeLeakedToolPayloadText(extractMessageText(message))) return true;
    }
    if (isConciseMessagesEnabled() && (role === 'assistant' || role === 'them') && isDeliveryMirrorNotice(message)) {
      return true;
    }
    return shouldHideConciseAssistant(message);
  }

  function convertHistoryMessages(serverMessages) {
    if (!Array.isArray(serverMessages)) return [];
    return serverMessages
      .filter((m) => !shouldHideHistoryMessage(m))
      .map((m) => {
        const role = m?.role || m?.who;
        const { text, images } = extractMessageParts(m);
        const files = extractOpenClawFileMeta(m);
        let resolvedText = text;
        if (role === 'user') {
          resolvedText = stripLeadingEnvelopeTimestamp(stripSenderUntrustedMetadata(resolvedText));
        }
        if (!resolvedText && m?.errorMessage) {
          resolvedText = `[错误] ${m.errorMessage}`;
        }
        if (!resolvedText && images.length === 0 && files.length === 0) return null;
        const sent = extractMessageSentTimeFromRaw(m);
        const displayTime = sent.time
          ? sent.time.match(/\d{2}:\d{2}/)?.[0] || sent.time
          : '';
        const serverId = rawChatHistoryIdentity(m);
        return {
          who: role === 'user' ? 'me' : 'them',
          text: resolvedText,
          images: images.length > 0 ? images : undefined,
          files: files.length > 0 ? files : undefined,
          time: displayTime,
          sentTime: sent.time || undefined,
          sentAtMs: sent.sentAtMs ?? undefined,
          serverId: serverId || undefined,
          stopReason: assistantStopReason(m) || undefined,
          streaming: false,
        };
      })
      .filter(Boolean);
  }

  // Gateway 单次 chat.history 最多 1000 条，响应还有约 512KB 的页上限。
  // 不跟 hasMore 时，主界面就只剩最新一页，更早的消息只能去历史窗口。
  const CHAT_HISTORY_PAGE_LIMIT = 1000;
  const CHAT_HISTORY_PAGE_GUARD = 400;
  /** @type {Map<string, { sessionId: string, totalMessages: number | null, raw: object[] }>} */
  const chatHistoryAssemblies = new Map();
  const CHAT_HISTORY_ASSEMBLY_MAX = 6;
  /** @type {Map<string, { epoch: number, promise: Promise<object[]> }>} */
  const chatHistoryAssemblyInflight = new Map();
  /** @type {Map<string, number>} */
  const chatHistoryEpoch = new Map();

  function invalidateDisplayChatHistory(sessionKey) {
    const key = String(sessionKey || '').trim();
    if (!key) return;
    chatHistoryAssemblies.delete(key);
    chatHistoryEpoch.set(key, (chatHistoryEpoch.get(key) || 0) + 1);
    chatHistoryAssemblyInflight.delete(key);
  }

  function rawChatHistoryIdentity(message) {
    if (!message || typeof message !== 'object') return '';
    const meta = message.__openclaw;
    if (!meta || typeof meta !== 'object') return '';
    if (typeof meta.id === 'string' && meta.id) return `id:${meta.id}`;
    if (typeof meta.seq === 'number' && Number.isSafeInteger(meta.seq)) return `seq:${meta.seq}`;
    return '';
  }

  function takeUnseenHistoryMessages(messages, seen) {
    const pageCounts = new Map();
    const fresh = [];
    for (const message of messages) {
      const key = rawChatHistoryIdentity(message);
      if (!key) {
        fresh.push(message);
        continue;
      }
      const count = (pageCounts.get(key) || 0) + 1;
      pageCounts.set(key, count);
      if (count > (seen.get(key) || 0)) fresh.push(message);
    }
    for (const [key, count] of pageCounts) {
      seen.set(key, Math.max(count, seen.get(key) || 0));
    }
    return fresh;
  }

  function spliceCachedHistoryWithTail(cachedRaw, tailMessages) {
    const anchor = tailMessages.map(rawChatHistoryIdentity).find(Boolean);
    if (!anchor) return null;
    const index = cachedRaw.findIndex((message) => rawChatHistoryIdentity(message) === anchor);
    if (index < 0) return null;
    return cachedRaw.slice(0, index).concat(tailMessages);
  }

  function requestDisplayHistoryPage(client, sessionKey, offset) {
    return client.request('chat.history', {
      sessionKey,
      limit: CHAT_HISTORY_PAGE_LIMIT,
      offset,
      maxChars: CHAT_HISTORY_TEXT_MAX_CHARS,
    });
  }

  function rememberAssembledHistory(sessionKey, sessionId, totalMessages, raw, epoch) {
    if ((chatHistoryEpoch.get(sessionKey) || 0) !== epoch) return;
    if (chatHistoryAssemblies.has(sessionKey)) chatHistoryAssemblies.delete(sessionKey);
    chatHistoryAssemblies.set(sessionKey, { sessionId, totalMessages, raw });
    while (chatHistoryAssemblies.size > CHAT_HISTORY_ASSEMBLY_MAX) {
      const oldest = chatHistoryAssemblies.keys().next().value;
      if (!oldest || oldest === sessionKey) break;
      chatHistoryAssemblies.delete(oldest);
    }
  }

  async function assembleDisplayChatHistory(client, sessionKey, epoch) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if ((chatHistoryEpoch.get(sessionKey) || 0) !== epoch) {
        return loadDisplayChatHistory(client, sessionKey);
      }
      const tail = await requestDisplayHistoryPage(client, sessionKey, 0);
      if ((chatHistoryEpoch.get(sessionKey) || 0) !== epoch) {
        return loadDisplayChatHistory(client, sessionKey);
      }
      const tailMessages = Array.isArray(tail?.messages) ? tail.messages : [];
      const sessionId = typeof tail?.sessionId === 'string' ? tail.sessionId : '';
      const totalMessages = typeof tail?.totalMessages === 'number' ? tail.totalMessages : null;
      if (!tail?.hasMore) {
        rememberAssembledHistory(sessionKey, sessionId, totalMessages, tailMessages, epoch);
        return tailMessages;
      }

      const cached = chatHistoryAssemblies.get(sessionKey);
      if (cached) {
        chatHistoryAssemblies.delete(sessionKey);
        chatHistoryAssemblies.set(sessionKey, cached);
      }
      const totalsAllowReuse = totalMessages == null
        || cached?.totalMessages == null
        || totalMessages >= cached.totalMessages;
      if (cached && cached.sessionId === sessionId && totalsAllowReuse && Array.isArray(cached.raw)) {
        const spliced = spliceCachedHistoryWithTail(cached.raw, tailMessages);
        if (spliced) {
          rememberAssembledHistory(sessionKey, sessionId, totalMessages, spliced, epoch);
          return spliced;
        }
      }

      const pages = [];
      const seen = new Map();
      let offset = 0;
      let page = tail;
      let restarted = false;
      for (let guard = 0; guard < CHAT_HISTORY_PAGE_GUARD; guard += 1) {
        if ((chatHistoryEpoch.get(sessionKey) || 0) !== epoch) {
          return loadDisplayChatHistory(client, sessionKey);
        }
        if (guard > 0) page = await requestDisplayHistoryPage(client, sessionKey, offset);
        const pageSessionId = typeof page?.sessionId === 'string' ? page.sessionId : '';
        const pageTotal = typeof page?.totalMessages === 'number' ? page.totalMessages : null;
        if ((sessionId && pageSessionId && pageSessionId !== sessionId)
          || (totalMessages != null && pageTotal != null && pageTotal !== totalMessages)) {
          chatHistoryAssemblies.delete(sessionKey);
          restarted = true;
          break;
        }
        const messages = Array.isArray(page?.messages) ? page.messages : [];
        pages.push(takeUnseenHistoryMessages(messages, seen));
        const stalled = page?.hasMore === true
          && (typeof page.nextOffset !== 'number' || page.nextOffset <= offset);
        if (!page?.hasMore || stalled) {
          const raw = pages.reverse().flat();
          rememberAssembledHistory(sessionKey, pageSessionId || sessionId, pageTotal ?? totalMessages, raw, epoch);
          return raw;
        }
        offset = page.nextOffset;
      }
      if (restarted) continue;
      if ((chatHistoryEpoch.get(sessionKey) || 0) !== epoch) {
        return loadDisplayChatHistory(client, sessionKey);
      }
      return pages.reverse().flat();
    }
    if ((chatHistoryEpoch.get(sessionKey) || 0) !== epoch) {
      return loadDisplayChatHistory(client, sessionKey);
    }
    const fallback = await requestDisplayHistoryPage(client, sessionKey, 0);
    return Array.isArray(fallback?.messages) ? fallback.messages : [];
  }

  function loadDisplayChatHistory(client, sessionKey) {
    const epoch = chatHistoryEpoch.get(sessionKey) || 0;
    const existing = chatHistoryAssemblyInflight.get(sessionKey);
    if (existing && existing.epoch === epoch) return existing.promise;
    const promise = assembleDisplayChatHistory(client, sessionKey, epoch).finally(() => {
      const current = chatHistoryAssemblyInflight.get(sessionKey);
      if (current && current.promise === promise) {
        chatHistoryAssemblyInflight.delete(sessionKey);
      }
    });
    chatHistoryAssemblyInflight.set(sessionKey, { epoch, promise });
    return promise;
  }

  function presentChatHistory(rawMessages) {
    const messages = dedupeForwardHistoryMessages(convertHistoryMessages(rawMessages || []));
    if (!isConciseMessagesEnabled()) return messages;
    const preview = conciseTurnPreview(rawMessages);
    if (preview.done || !preview.text) return messages;
    messages.push({
      who: 'them',
      text: preview.text,
      streaming: true,
      external: true,
      conciseLive: true,
      time: '',
    });
    return messages;
  }

  return {
    parseImageMarkersFromText,
    isVisibleAssistantTextBlock,
    extractMessageParts,
    extractMessageText,
    extractOpenClawFileMeta,
    normalizeHistoryRole,
    isToolHistoryRole,
    isToolHistoryMessage,
    looksLikeLeakedToolPayloadText,
    isExecCompletionNoticeText,
    isConciseMessagesEnabled,
    deliveryMirrorModelName,
    deliveryMirrorKind,
    deliveryMirrorSourceId,
    shouldOmitConciseClientMessage,
    shouldOmitConciseClientEvent,
    isDeliveryMirrorNotice,
    isDeliveryMirrorEvent,
    compactStreamText,
    extractAssistantStreamText,
    nextConciseText,
    commitConciseFinal,
    conciseTurnPreview,
    assistantStopReason,
    shouldHideConciseAssistant,
    shouldHideHistoryMessage,
    convertHistoryMessages,
    CHAT_HISTORY_PAGE_LIMIT,
    invalidateDisplayChatHistory,
    rawChatHistoryIdentity,
    requestDisplayHistoryPage,
    assembleDisplayChatHistory,
    loadDisplayChatHistory,
    presentChatHistory,
  };
}

module.exports = { createHistoryFeature };
