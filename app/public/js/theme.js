// Hell oder dunkel. Läuft vor dem ersten Zeichnen, damit nichts aufblitzt.
// Ohne eigene Wahl gilt die Einstellung des Geräts.
(() => {
  const KEY = 'quiztory-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const device = () => (system.matches ? 'dark' : 'light');
  let choice = null;
  const read = () => {
    try { choice = localStorage.getItem(KEY); } catch { /* Speicher gesperrt */ }
    if (choice !== 'dark' && choice !== 'light') choice = null;
  };
  function apply() {
    const theme = choice ?? device();
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#0c1a1d' : '#eef3f2';
  }
  window.toggleTheme = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    choice = next === device() ? null : next; // wieder wie das Gerät: dann auch dessen Wechsel mitmachen
    try {
      if (choice) localStorage.setItem(KEY, choice);
      else localStorage.removeItem(KEY);
    } catch { /* gilt dann nur für diese Seite */ }
    apply();
  };
  system.addEventListener('change', apply);
  addEventListener('storage', () => { read(); apply(); });
  read();
  apply();
})();
