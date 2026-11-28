(() => {
  const root = document.documentElement;
  const button = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-icon');
  if (!button || !icon) return;

  const apply = (theme) => {
    root.dataset.theme = theme;
    icon.textContent = theme === 'dark' ? '[bright]' : '[dark]';
    button.setAttribute('aria-pressed', String(theme === 'dark'));
    button.setAttribute('aria-label', theme === 'dark' ? '切换到白天模式' : '切换到黑夜模式');
  };

  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');

  button.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    try {
      localStorage.setItem('theme', next);
    } catch (_) {}
  });
})();
