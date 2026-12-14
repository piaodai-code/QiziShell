(function initMeetingCommon(root, moduleObj) {
  function normalizeRoundCount(value) {
    const n = Number(value);
    if (n === 1 || n === 2 || n === 3) return n;
    return 2;
  }

  function resolveAgentLabel(catalog, id, fallback) {
    const agentId = String(id || '').trim();
    const list = Array.isArray(catalog) ? catalog : [];
    const entry = agentId
      ? list.find((item) => item && (item.id === agentId || item.agentId === agentId))
      : null;
    return String(fallback || entry?.label || entry?.name || agentId || '').trim();
  }

  function formatDateYmd(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso).slice(0, 10);
    let parts = null;
    if (typeof require === 'function') {
      try {
        parts = require('./message-time').localParts(date.getTime());
      } catch {
        parts = null;
      }
    }
    if (!parts && root && root.MessageTime && typeof root.MessageTime.localParts === 'function') {
      parts = root.MessageTime.localParts(date.getTime());
    }
    if (!parts) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  }

  const api = { normalizeRoundCount, resolveAgentLabel, formatDateYmd };
  if (moduleObj && moduleObj.exports) moduleObj.exports = api;
  if (root) root.MeetingCommon = api;
}(
  typeof window !== 'undefined' ? window : globalThis,
  typeof module !== 'undefined' ? module : null,
));
