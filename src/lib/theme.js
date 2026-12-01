const THEME_STORAGE_KEY = 'masterwhats:theme';
const THEME_CHANGE_EVENT = 'masterwhats:themechange';

function syncThemeControls(enabled) {
  document.querySelectorAll('.nav-rail-btn[aria-label^="Ativar tema"]').forEach((button) => {
    button.innerHTML = enabled
      ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5h1.2v3H12V2Zm0 17h1.2v3H12v-3ZM2 11h3v2H2v-2Zm17 0h3v2h-3v-2ZM4.2 5.6l2.1-2.1 1.4 1.4L5.6 7 4.2 5.6Zm12.1 13.5 2.1-2.1 1.4 1.4-2.1 2.1-1.4-1.4ZM2.8 17l1.4-1.4 2.1 2.1-1.4 1.4L2.8 17Zm13.5-12.1 1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1Z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M20.8 15.1A8.7 8.7 0 0 1 8.9 3.2 9 9 0 1 0 20.8 15.1Z"/></svg>';
    button.setAttribute('aria-label', enabled ? 'Ativar tema claro' : 'Ativar tema escuro');
    button.setAttribute('title', enabled ? 'Ativar tema claro' : 'Ativar tema escuro');
    button.setAttribute('aria-pressed', String(enabled));
  });

  document.querySelectorAll('.sidebar-dropdown-menu .sidebar-dropdown-item').forEach((button) => {
    if (/^Ativar tema (claro|escuro)$/.test(button.textContent.trim())) {
      button.textContent = enabled ? 'Ativar tema claro' : 'Ativar tema escuro';
    }
  });
}

/** Apply a theme preference and persist it when browser storage is available. */
export function setDarkTheme(enabled) {
  const theme = enabled ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = enabled ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', enabled ? '#111b21' : '#1DAA61');
  syncThemeControls(enabled);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    console.warn('Theme preference could not be saved:', error);
  }

  document.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: { isDarkTheme: enabled } }));
}

export function toggleDarkTheme() {
  const enabled = document.documentElement.dataset.theme !== 'dark';
  setDarkTheme(enabled);
  return enabled;
}

/** Restore the saved theme before the application becomes visible. */
export function initializeTheme() {
  let theme = 'light';

  try {
    if (localStorage.getItem(THEME_STORAGE_KEY) === 'dark') theme = 'dark';
  } catch (error) {
    console.warn('Theme preference could not be loaded:', error);
  }

  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111b21' : '#1DAA61');
  syncThemeControls(theme === 'dark');
  return theme === 'dark';
}
