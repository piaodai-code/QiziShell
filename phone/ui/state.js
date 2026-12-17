const UNREAD_KEY = 'qizi-phone-unread-counts';
const AGENT_KEY = 'qizi-phone-agent';

function readUnread() {
  try {
    const raw = JSON.parse(localStorage.getItem(UNREAD_KEY) || '');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const out = {};
      for (const [id, count] of Object.entries(raw)) {
        const n = Number(count);
        if (id && n > 0) out[id] = Math.floor(n);
      }
      return out;
    }
  } catch {
    // 旧数据在下面迁移
  }
  try {
    const old = JSON.parse(localStorage.getItem('qizi-phone-unread') || '[]');
    const out = {};
    if (Array.isArray(old)) {
      for (const id of old) {
        if (typeof id === 'string' && id) out[id] = 1;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function blankPage() {
  return { messages: [], hasMore: false, nextBeforeTs: null };
}

export function createChatState() {
  const unread = readUnread();
  const pages = new Map();
  const running = new Set();
  let agents = [];
  let agentId = localStorage.getItem(AGENT_KEY) || '';

  function saveUnread() {
    localStorage.setItem(UNREAD_KEY, JSON.stringify(unread));
  }

  function page(id) {
    const key = id || '';
    if (!pages.has(key)) pages.set(key, blankPage());
    return pages.get(key);
  }

  return {
    agents() {
      return agents;
    },
    setAgents(list) {
      agents = Array.isArray(list) ? list : [];
      running.clear();
      for (const agent of agents) {
        if (agent?.running && agent.id) running.add(agent.id);
      }
    },
    agentId() {
      return agentId;
    },
    setAgentId(id) {
      agentId = id || '';
      if (agentId) localStorage.setItem(AGENT_KEY, agentId);
      if (agentId && unread[agentId]) {
        delete unread[agentId];
        saveUnread();
      }
    },
    current() {
      return agents.find((agent) => agent.id === agentId) || null;
    },
    sessionKey(id = agentId) {
      return agents.find((agent) => agent.id === id)?.sessionKey || '';
    },
    messages(id = agentId) {
      return page(id).messages;
    },
    hasMore(id = agentId) {
      return page(id).hasMore === true;
    },
    nextBeforeTs(id = agentId) {
      return page(id).nextBeforeTs;
    },
    applyLatest(id, incoming, meta) {
      const bucket = page(id);
      const rows = Array.isArray(incoming) ? incoming : [];
      const ids = new Set(rows.map((item) => item.id));
      const firstTs = Number(rows[0]?.ts) || 0;
      const older = bucket.messages.filter((item) => (
        !item.streaming
        && !String(item.id).startsWith('local-')
        && !String(item.id).startsWith('live:')
        && !ids.has(item.id)
        && firstTs
        && item.ts
        && item.ts < firstTs
      ));
      const locals = bucket.messages.filter((item) => (
        String(item.id).startsWith('local-')
        && !rows.some((row) => row.who === item.who && row.text === item.text)
      ));
      bucket.messages = older.concat(rows, locals);
      if (!older.length) {
        bucket.hasMore = meta?.hasMore === true;
        bucket.nextBeforeTs = meta?.nextBeforeTs ?? null;
      }
      return bucket.messages;
    },
    prependPage(id, incoming, meta) {
      const bucket = page(id);
      const seen = new Set(bucket.messages.map((item) => item.id));
      const older = (incoming || []).filter((item) => item.id && !seen.has(item.id));
      bucket.messages = older.concat(bucket.messages);
      bucket.hasMore = meta?.hasMore === true;
      bucket.nextBeforeTs = meta?.nextBeforeTs ?? null;
      return older;
    },
    appendMessage(id, message) {
      page(id).messages.push(message);
      return message;
    },
    findMessage(id, messageId) {
      return page(id).messages.find((item) => item.id === messageId) || null;
    },
    bumpUnread(id) {
      if (!id || id === agentId) return;
      unread[id] = (unread[id] || 0) + 1;
      saveUnread();
    },
    unreadOf(id) {
      return unread[id] || 0;
    },
    otherUnread() {
      return Object.entries(unread).reduce((sum, [id, count]) => (
        id === agentId ? sum : sum + count
      ), 0);
    },
    setRunning(id, on) {
      if (!id) return;
      if (on) running.add(id);
      else running.delete(id);
      const agent = agents.find((item) => item.id === id);
      if (agent) agent.running = on === true;
    },
    isRunning(id) {
      return running.has(id);
    },
    agentBySessionKey(sessionKey) {
      if (!sessionKey) return null;
      return agents.find((agent) => agent.sessionKey === sessionKey) || null;
    },
    syncRunningSessions(sessionKeys) {
      const active = new Set(Array.isArray(sessionKeys) ? sessionKeys : []);
      running.clear();
      for (const agent of agents) {
        const on = Boolean(agent?.sessionKey && active.has(agent.sessionKey));
        if (agent) agent.running = on;
        if (on && agent?.id) running.add(agent.id);
      }
    },
    clearStreaming(id = agentId) {
      let cleared = false;
      for (const message of page(id).messages) {
        if (message.streaming) {
          message.streaming = false;
          cleared = true;
        }
      }
      return cleared;
    },
    touchAgent(id, patch) {
      const agent = agents.find((item) => item.id === id);
      if (!agent || !patch) return;
      if (patch.lastText != null) agent.lastText = patch.lastText;
      if (patch.lastTs != null) agent.lastTs = patch.lastTs;
    },
  };
}
