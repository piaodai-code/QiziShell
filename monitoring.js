function paintTab(tab) {
  document.querySelectorAll('.tab').forEach((button) => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function publishJoin() {
  const button = document.querySelector('.tab.is-active');
  if (!button) return;
  const rect = button.getBoundingClientRect();
  window.monitoring?.setJoin({ x: rect.x, width: rect.width });
}

document.querySelectorAll('.tab').forEach((button) => {
  button.addEventListener('click', () => {
    paintTab(button.dataset.tab);
    publishJoin();
    window.monitoring?.selectTab(button.dataset.tab);
  });
});

window.monitoring?.onTab((payload) => {
  if (payload?.tab) paintTab(payload.tab);
  publishJoin();
});

window.addEventListener('resize', publishJoin);
publishJoin();
