// Obsidian section of Settings, plus a footer warning when exports are waiting.
(function () {
  'use strict';

  const api = window.questpet.obsidian;
  const vaultEl = document.getElementById('obs-vault');
  const chooseBtn = document.getElementById('obs-choose');
  const warnEl = document.getElementById('obs-warning');
  const subInput = document.getElementById('obs-subfolder');
  const statusEl = document.getElementById('obs-status');
  const exportBtn = document.getElementById('obs-export');
  const footerHint = document.getElementById('footer-hint');
  const footerAlert = document.getElementById('footer-obsidian');

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  function render(st) {
    if (!st) return;
    vaultEl.textContent = st.vaultPath || 'Not chosen yet';
    vaultEl.classList.toggle('muted', !st.vaultPath);
    if (document.activeElement !== subInput) subInput.value = st.subfolder;
    exportBtn.disabled = !st.vaultPath;

    let text;
    let cls;
    if (st.state === 'unset') {
      text = st.pending
        ? `Choose a vault to export ${plural(st.pending, 'finished quest')}.`
        : 'Choose a vault to log finished quests.';
      cls = 'muted';
    } else if (st.state === 'error') {
      text = `${plural(st.pending, 'quest')} waiting. ${st.message} Retrying every minute.`;
      cls = 'bad';
    } else if (st.state === 'pending') {
      text = `${plural(st.pending, 'quest')} waiting to export.`;
      cls = 'warn';
    } else {
      text = 'Up to date.';
      cls = 'good';
    }
    statusEl.textContent = text;
    statusEl.className = `obs-status ${cls}`;

    // Footer: only when something is waiting because of a problem.
    const showAlert = st.state === 'error';
    footerAlert.hidden = !showAlert;
    footerHint.hidden = showAlert;
    if (showAlert) {
      footerAlert.textContent = `OBSIDIAN: ${st.pending} WAITING`;
      footerAlert.title = st.message;
    }
  }

  chooseBtn.addEventListener('click', async () => {
    const res = await api.chooseVault();
    if (!res) return;
    render(res.status);
    warnEl.hidden = !(res.ok && !res.looksLikeVault);
    if (res.ok && !res.looksLikeVault) {
      warnEl.textContent = "This folder has no .obsidian folder. Is it a vault? QuestPet will use it anyway.";
    }
  });

  async function saveSubfolder() {
    render(await api.setSubfolder(subInput.value));
  }
  subInput.addEventListener('change', saveSubfolder);
  subInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); subInput.blur(); } });

  exportBtn.addEventListener('click', async () => render(await api.exportNow()));

  footerAlert.addEventListener('click', () => window.QuestPetApp.showView('settings'));

  window.questpet.on('obsidian:status', render);
  api.status().then(render);
})();
