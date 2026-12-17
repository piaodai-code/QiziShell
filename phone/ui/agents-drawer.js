function safeAvatar(url) {
  const value = String(url || '');
  if (/^(https?:|data:image\/)/i.test(value)) return value;
  return '';
}

export function fillAvatar(el, agent) {
  el.replaceChildren();
  const url = safeAvatar(agent?.avatar);
  if (url) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = url;
    el.appendChild(img);
    return;
  }
  const name = agent?.name || agent?.id || '?';
  el.textContent = agent?.emoji || String(name).slice(0, 1);
}

export function formatStamp(ts) {
  const n = Number(ts);
  if (!n) return '';
  const date = new Date(n);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function row(agent, currentId, unread, running) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'agent-row';
  button.dataset.agent = agent.id;
  button.setAttribute('role', 'option');
  if (agent.id === currentId) button.classList.add('is-current');
  button.setAttribute('aria-selected', agent.id === currentId ? 'true' : 'false');

  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  fillAvatar(avatar, agent);

  const copy = document.createElement('span');
  copy.className = 'agent-copy';
  const name = document.createElement('span');
  name.className = 'agent-name';
  name.textContent = agent.name || agent.id || '';
  const summary = document.createElement('span');
  summary.className = 'agent-summary';
  summary.textContent = agent.lastText || '还没有消息';
  copy.append(name, summary);

  const meta = document.createElement('span');
  meta.className = 'agent-meta';
  const time = document.createElement('span');
  time.className = 'agent-time';
  time.textContent = formatStamp(agent.lastTs);
  meta.appendChild(time);
  if (running) {
    const dot = document.createElement('span');
    dot.className = 'run-dot';
    dot.title = '正在回复';
    meta.appendChild(dot);
  }
  if (unread > 0 && agent.id !== currentId) {
    const badge = document.createElement('span');
    badge.className = 'count-badge';
    badge.textContent = unread > 99 ? '99+' : String(unread);
    meta.appendChild(badge);
  }

  button.append(avatar, copy, meta);
  return button;
}

export function createAgentsDrawer({ root, list, backdrop }, { onSelect }) {
  function close() {
    root.hidden = true;
  }
  function open() {
    root.hidden = false;
  }
  backdrop.addEventListener('click', close);
  list.addEventListener('click', (event) => {
    const id = event.target.closest('[data-agent]')?.dataset.agent;
    if (id) onSelect(id);
  });
  return {
    open,
    close,
    isOpen() {
      return root.hidden !== true;
    },
    render(agents, currentId, unreadOf, runningOf) {
      const frag = document.createDocumentFragment();
      for (const agent of agents || []) {
        frag.appendChild(row(agent, currentId, unreadOf(agent.id), runningOf(agent.id)));
      }
      list.replaceChildren(frag);
    },
  };
}
