/* NariAid Pages: all personal data stays in this browser's local storage. */
(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const paths = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-8h6v8"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    book: '<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14"/>',
    chart: '<path d="M4 20V12m5 8V8m5 12V4m5 16v-9"/>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-5"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    left: '<path d="m15 5-7 7 7 7"/>',
    drop: '<path d="M12 2c-2 4-7 8-7 13a7 7 0 0 0 14 0c0-5-5-9-7-13z"/>',
    heart: '<path d="M20.8 8.8c0 4.8-8.8 10.5-8.8 10.5S3.2 13.6 3.2 8.8a4.8 4.8 0 0 1 8.8-2.7 4.8 4.8 0 0 1 8.8 2.7z"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    plus: '<path d="M12 4v16M4 12h16"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14c2 3 6 3 8 0M8.5 9h.1m6.8 0h.1"/>',
    neutral: '<circle cx="12" cy="12" r="9"/><path d="M8 15h8M8.5 9h.1m6.8 0h.1"/>',
    sad: '<circle cx="12" cy="12" r="9"/><path d="M8 16c2-3 6-3 8 0M8.5 9h.1m6.8 0h.1"/>',
  };
  const icon = (name) => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + (paths[name] || '') + '</svg>';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateKey = (date = new Date()) => {
    const d = new Date(date);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const parseDate = (s) => new Date(s + 'T12:00:00');
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateKey(d); };
  const dayDiff = (a, b) => {
    const x = parseDate(a), y = parseDate(b);
    return Math.round((Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) - Date.UTC(y.getFullYear(), y.getMonth(), y.getDate())) / 86400000);
  };
  const fmt = (s, opts = { month: 'short', day: 'numeric' }) => parseDate(s).toLocaleDateString('en-US', opts);
  const today = dateKey();
  const moods = ['Very low', 'Low', 'Okay', 'Good', 'Great'];
  const nav = [
    ['overview', 'Overview', 'home'], ['calendar', 'Cycle calendar', 'calendar'],
    ['journal', 'Health journal', 'book'], ['insights', 'Insights', 'chart'], ['ask', 'Ask Nari', 'heart'], ['privacy', 'Privacy', 'shield']
  ];
  const storageKey = 'nariaid-pages-private-v1';
  const emptyData = () => ({ version: 1, cycle: null, entries: [] });
  function exampleData() {
    const rows = [
      [-6, 3, 3, 7, 'Mild cramps', 'A quiet day at home.'],
      [-5, 4, 4, 8, '', 'Felt rested.'],
      [-4, 4, 4, 7.5, '', 'A short walk outside.'],
      [-3, 2, 2, 6, 'Headache', 'Needed a slower day.'],
      [-2, 3, 3, 7, 'Bloating', 'Energy returning.'],
      [-1, 4, 4, 8, '', 'Felt more focused.'],
      [0, 5, 4, 8, '', 'Feeling good today.']
    ];
    return { version: 1, cycle: { start: addDays(today, -13), length: 28 }, entries: rows.map(([offset,mood,energy,sleep,symptoms,notes]) => ({
      date: addDays(today, offset), mood, energy, sleep, symptoms, notes, period: false
    })) };
  }
  function validDate(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseDate(s)) && dateKey(parseDate(s)) === s;
  }
  function cleanData(raw) {
    if (!raw || raw.version !== 1 || !Array.isArray(raw.entries) || raw.entries.length > 20000) throw Error('Invalid NariAid backup.');
    let cycle = null;
    if (raw.cycle) {
      if (!validDate(raw.cycle.start) || raw.cycle.start > today || !Number.isInteger(raw.cycle.length) || raw.cycle.length < 15 || raw.cycle.length > 60) throw Error('Invalid cycle settings.');
      cycle = { start: raw.cycle.start, length: raw.cycle.length };
    }
    const seen = new Set();
    const entries = raw.entries.map((e) => {
      if (!e || !validDate(e.date) || e.date > today || seen.has(e.date) ||
        !Number.isInteger(e.mood) || e.mood < 1 || e.mood > 5 ||
        !(e.energy === null || (Number.isInteger(e.energy) && e.energy >= 1 && e.energy <= 5)) ||
        !(e.sleep === null || (Number.isFinite(e.sleep) && e.sleep >= 0 && e.sleep <= 24))) throw Error('Invalid journal entry.');
      seen.add(e.date);
      return { date: e.date, mood: e.mood, energy: e.energy, sleep: e.sleep,
        symptoms: String(e.symptoms || '').slice(0, 300), notes: String(e.notes || '').slice(0, 2000), period: e.period === true };
    });
    return { version: 1, cycle, entries };
  }
  let privateData = null;
  try { const saved = localStorage.getItem(storageKey); if (saved) privateData = cleanData(JSON.parse(saved)); } catch (_) { /* Unavailable or invalid storage: do not overwrite it automatically. */ }
  let demo = false;
  let data = privateData || emptyData();
  let page = nav.some(([id]) => location.hash === '#' + id) ? location.hash.slice(1) : 'overview';
  let month = today.slice(0, 7) + '-01';
  let selectedMood = 0;
  let chartDays = 7;
  let noticeTimer;
  let assistantMessages = [];
  let messageSequence = 0;
  const hosted = location.pathname === '/local/index.html';
  const syncKey = 'nariaid-cloud-sync-v1';
  let cloud = { status: hosted ? 'checking' : 'local', userId: '', revision: 0, enabled: false, busy: false };
  let syncTimer;
  let syncedSnapshot = '';
  function notify(message) {
    const el = $('#notice'); el.textContent = message; el.classList.add('visible');
    clearTimeout(noticeTimer); noticeTimer = setTimeout(() => el.classList.remove('visible'), 3500);
  }
  function save() {
    if (demo) return true;
    try { localStorage.setItem(storageKey, JSON.stringify(data)); privateData = data; queueCloudSave(); return true; }
    catch (_) { notify('Browser storage is unavailable. Export a backup from Privacy.'); return false; }
  }
  function go(id) {
    if (!nav.some(([key]) => key === id)) return;
    if (location.hash !== '#' + id) location.hash = id;
    else { page = id; render(); }
  }
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (!nav.some(([key]) => key === id)) return;
    if (page === 'ask' && id !== 'ask') assistantMessages = [];
    page = id; render(); window.scrollTo(0, 0); $('#main').focus({ preventScroll: true });
  });
  function cycleInfo() {
    if (!data.cycle) return null;
    const { start, length } = data.cycle;
    const elapsed = dayDiff(today, start);
    const day = ((elapsed % length) + length) % length + 1;
    const phase = phaseAt(day, length);
    return { day, length, phase, next: addDays(today, length - day + 1) };
  }
  const phaseNames = ['Menstrual', 'Follicular', 'Ovulation estimate', 'Luteal'];
  const phaseColors = ['#a54966', '#dc91a3', '#b8a8dc', '#d8bfc2'];
  function phaseAt(day, length) {
    return day <= 5 ? 0 : day < Math.max(6, length - 13) ? 1 : day <= Math.max(6, length - 11) ? 2 : 3;
  }
  function ring(info) {
    const count = info ? info.length : 28;
    const segments = Array.from({ length: count }, (_, i) => {
      const color = info ? phaseColors[phaseAt(i + 1, count)] : '#dfcfd0';
      const angle = i * 360 / count;
      const width = Math.min(17, 470 / count);
      return `<rect x="${100 - width / 2}" y="10" width="${width}" height="10" rx="2.5" fill="${color}" transform="rotate(${angle - 60} 100 100)"/>`;
    }).join('');
    const a = info ? ((info.day - 1) * 360 / count - 150) * Math.PI / 180 : 0;
    const marker = info ? `<circle cx="${100 + 84.5 * Math.cos(a)}" cy="${100 + 84.5 * Math.sin(a)}" r="5" fill="#fffdfb" stroke="#742b46" stroke-width="3"/>` : '';
    return `<div class="ring" role="img" aria-label="${info ? 'Estimated cycle day ' + info.day + ' of ' + count : 'Cycle not configured'}">
      <svg viewBox="0 0 200 200" aria-hidden="true">${segments}${marker}</svg>
      <div class="ring-text" aria-hidden="true">${info ? `<span>Day</span><strong>${info.day}</strong><span>of ${count}</span>` : '<strong>—</strong><span>No cycle yet</span>'}</div>
    </div>`;
  }
  function heading(title, intro) {
    return `<header class="page-head"><p class="date-label">${fmt(today, {weekday:'long', month:'long', day:'numeric'})}</p><h1>${title}</h1><p class="intro">${intro}</p></header>`;
  }
  function cyclePanel() {
    const info = cycleInfo();
    return `<section class="panel cycle-panel"><h2>Cycle overview</h2>
      <div class="cycle-body">${ring(info)}<div class="phase-copy">
      <h3>${info ? phaseNames[info.phase] + (info.phase === 2 ? '' : ' phase') : 'Set up your cycle'}</h3>
      <p>${info ? 'Next period estimated around ' + fmt(info.next) + '. Cycle timing can vary.' : 'Add your last period start and usual cycle length to see an estimate.'}</p>
      <button class="btn outline small" data-action="${info ? 'go-calendar' : 'cycle'}">${icon('calendar')}${info ? 'View calendar' : 'Set cycle'}</button></div></div>
      <div class="legend">${phaseNames.map((name,i) => `<span><i class="dot" style="background:${phaseColors[i]}"></i>${name}</span>`).join('')}</div>
    </section>`;
  }
  function moodPicker(selected) {
    return `<div class="moods" role="group" aria-label="Mood">${moods.map((m,i) => `<button type="button" class="mood" data-action="mood" data-value="${i+1}" aria-pressed="${selected === i+1}">${icon(i < 2 ? 'sad' : i === 2 ? 'neutral' : 'smile')}<span>${m}</span></button>`).join('')}</div>`;
  }
  function checkin() {
    const existing = data.entries.find((e) => e.date === today);
    return `<section class="panel checkin"><h2>Today’s check-in</h2><p>How are you feeling today?</p>
      ${moodPicker(selectedMood)}
      <label class="field">Any notes? <span>(optional)</span><textarea id="quick-notes" maxlength="2000" placeholder="Energy, symptoms, or anything else…">${esc(existing?.notes || '')}</textarea></label>
      <button class="btn full" data-action="quick-save" ${selectedMood ? '' : 'disabled'}>${existing ? 'Update today’s check-in' : 'Log today'}</button>
    </section>`;
  }
  function sortedEntries() { return [...data.entries].sort((a,b) => b.date.localeCompare(a.date)); }
  function activityRow(e) {
    const title = e.period ? 'Period & check-in' : e.symptoms ? 'Symptoms & check-in' : 'Health check-in';
    const sub = e.symptoms || e.notes || 'Mood: ' + moods[e.mood - 1];
    return `<li><button class="activity-row" data-action="entry" data-date="${e.date}">
      <span class="row-icon ${e.period ? '' : 'alt'}">${icon(e.period ? 'drop' : 'book')}</span>
      <span class="row-content"><span class="row-title">${title}</span><span class="row-sub">${fmt(e.date)} · ${esc(sub)}</span></span>${icon('right')}
    </button></li>`;
  }
  function activityPanel() {
    const entries = sortedEntries().slice(0, 3);
    return `<section class="panel"><div class="panel-head"><h2>Recent activity</h2>
      <button class="text-link" data-action="go-journal">View journal ${icon('arrow')}</button></div>
      ${entries.length ? `<ul class="activity-list">${entries.map(activityRow).join('')}</ul>` : '<div class="empty"><p>Your check-ins will appear here.</p><button class="btn outline small" data-action="new-entry">Add an entry</button></div>'}
    </section>`;
  }
  function chart(days) {
    const entries = new Map(data.entries.map((e) => [e.date, e]));
    const points = Array.from({length: days}, (_,i) => {
      const date = addDays(today, i - days + 1), e = entries.get(date);
      return { date, mood: e?.mood, x: 51 + i * 333 / (days - 1) };
    });
    const y = (m) => 135 - (m - 1) * 28;
    let lines = '', previous = null;
    for (const p of points) {
      if (!p.mood) { previous = null; continue; }
      if (previous) lines += `<path d="M${previous.x} ${y(previous.mood)} L${p.x} ${y(p.mood)}" fill="none" stroke="#963c5a" stroke-width="2.5"/>`;
      lines += `<circle cx="${p.x}" cy="${y(p.mood)}" r="${days > 7 ? 2.5 : 4}" fill="#fffdfb" stroke="#963c5a" stroke-width="2"/>`;
      previous = p;
    }
    const grid = [...moods].reverse().map((m,i) => `<text x="43" y="${26+i*28}" text-anchor="end">${m}</text><path d="M51 ${22+i*28}H384" stroke="#ded3d2" stroke-dasharray="4 4"/>`).join('');
    const labels = points.filter((_,i) => days <= 7 || i % 6 === 0 || i === days - 1).map((p) => `<text x="${p.x}" y="162" text-anchor="middle">${fmt(p.date)}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 400 178" role="img" aria-label="Mood over the last ${days} days. ${points.filter(p => p.mood).length} check-ins.">${grid}${lines}${labels}</svg>`;
  }
  function patternsPanel() {
    return `<section class="panel"><div class="panel-head"><h2>Weekly patterns</h2></div>
      <p class="chart-caption">Your mood over the last 7 days.</p>${chart(7)}
    </section>`;
  }
  function overview() {
    return heading('Your health overview', 'Welcome to NariAid. Track your cycle, log how you’re feeling, and explore patterns in your health and wellbeing in a private space.') +
      `<div class="top-grid">${cyclePanel()}${checkin()}</div><div class="bottom-grid">${activityPanel()}${patternsPanel()}</div>
      <p class="footnote">NariAid is for personal tracking and information. Estimates are not medical advice or contraception.</p>`;
  }
  function calendar() {
    const first = parseDate(month);
    const offset = first.getDay();
    const next = new Date(first.getFullYear(), first.getMonth() + 1, 1, 12);
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells = Array.from({length: offset}, () => '<div></div>');
    for (let i = 0; i < count; i++) {
      const d = addDays(month, i), e = data.entries.find((x) => x.date === d);
      const period = e?.period || data.cycle?.start === d;
      cells.push(`<button class="day ${period ? 'period' : ''} ${d === today ? 'today' : ''}" data-action="day" data-date="${d}" aria-label="${fmt(d, {month:'long', day:'numeric', year:'numeric'})}${period ? ', period logged' : ''}${e ? ', check-in logged' : ''}" ${d > today ? 'disabled' : ''}>${i+1}${e ? '<i class="dot" style="background:#963c5a"></i>' : ''}</button>`);
    }
    return heading('Cycle calendar', 'Review your recorded days and keep your cycle details up to date.') +
      `<div class="stack"><section class="panel"><div class="calendar-head">
      <button class="square" data-action="prev-month" aria-label="Previous month">${icon('left')}</button>
      <h2>${fmt(month, {month:'long', year:'numeric'})}</h2>
      <button class="square" data-action="next-month" aria-label="Next month" ${dateKey(next).slice(0,7) > today.slice(0,7) ? 'disabled' : ''}>${icon('right')}</button></div>
      <div class="calendar-grid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x => `<div class="weekday">${x}</div>`).join('')}${cells.join('')}</div>
      <p class="footnote">Select a past day to add or edit a check-in. <span class="dot" style="background:#963c5a"></span> Check-in · Pink background: period logged</p></section>
      <section class="panel"><div class="panel-head"><h2>Cycle settings</h2><button class="btn outline small" data-action="cycle">Edit settings</button></div>
      <p>${data.cycle ? 'Last period started ' + fmt(data.cycle.start, {month:'long', day:'numeric', year:'numeric'}) + '. Usual cycle length: ' + data.cycle.length + ' days.' : 'No cycle settings yet.'}</p></section></div>`;
  }
  function journal() {
    const entries = sortedEntries();
    return heading('Health journal', 'Your check-ins, symptoms, and notes in one place.') +
      `<section class="panel"><div class="panel-head"><h2>Journal entries</h2><button class="btn small" data-action="new-entry">${icon('plus')}Add entry</button></div>
      ${entries.length ? `<ul class="activity-list">${entries.map(activityRow).join('')}</ul>` : '<div class="empty"><p>No entries yet. Add your first check-in to start your journal.</p></div>'}</section>`;
  }
  function insights() {
    const entries = data.entries.filter(e => dayDiff(today, e.date) >= 0 && dayDiff(today, e.date) < chartDays);
    const avg = (key) => {
      const values = entries.map(e => e[key]).filter(v => v !== null);
      return values.length ? (values.reduce((sum,v) => sum + v, 0) / values.length).toFixed(1) : '—';
    };
    return heading('Your insights', 'Explore simple patterns from your own check-ins. More entries make trends easier to see.') +
      `<div class="stack"><section class="panel"><div class="panel-head"><h2>Mood patterns</h2>
      <select id="range" aria-label="Insight time range" style="width:auto"><option value="7" ${chartDays === 7 ? 'selected' : ''}>Last 7 days</option><option value="30" ${chartDays === 30 ? 'selected' : ''}>Last 30 days</option></select></div>
      <p class="chart-caption">Only days with a check-in are plotted.</p>${chart(chartDays)}</section>
      <section class="panel"><h2>Check-in summary</h2><div class="stat-grid">
      <div class="stat"><strong>${entries.length}</strong><span>Check-ins</span></div>
      <div class="stat"><strong>${avg('mood')}</strong><span>Average mood / 5</span></div>
      <div class="stat"><strong>${avg('sleep')}</strong><span>Average sleep hours</span></div>
      </div></section></div>`;
  }
  function askNari() {
    const messages = assistantMessages.map(message => `<div class="chat-message ${message.role}" data-message-id="${message.id || ''}"><strong>${message.role === 'user' ? 'You' : 'Ask Nari'}</strong><p>${esc(message.text)}</p>${message.sources?.length ? `<small>Sources · ${esc(message.sources.join(', '))}</small>` : ''}</div>`).join('');
    return heading('Ask Nari', 'Ask about patterns in your journal. Answers use your current local entries.') +
      `<section class="panel chat-panel"><div class="panel-head"><h2>Journal assistant</h2><button class="btn outline small" data-action="clear-chat" ${assistantMessages.length ? '' : 'disabled'}>Clear chat</button></div>
      <p class="chart-caption">${cloud.enabled ? 'Synced journal searches use the NariAid server.' : 'Search runs in this browser.'} Chat is cleared when you leave or reload this page. Guidance is informational.</p>
      <div class="chat-messages" role="log" aria-live="polite">${messages || '<p>Try “What was my average sleep in the last 7 days?”</p>'}</div>
      <div class="actions chat-suggestions">${['Summarize my recent check-ins', 'What is my average mood?', 'When is my next period?'].map(question => `<button class="btn outline small" data-action="ask-suggestion" data-question="${esc(question)}">${esc(question)}</button>`).join('')}</div>
      <form id="ask-form"><label class="field">Your question<input name="question" maxlength="1000" required placeholder="Ask about your journal"></label><button class="btn" type="submit">Send</button></form></section>`;
  }
  async function askQuestion(question) {
    const text = String(question || '').trim().slice(0, 1000);
    if (!text) return;
    const answer = window.NariAidLocalAssistant.answer(text, data, cycleInfo());
    const reply = { role: 'assistant', id: ++messageSequence, ...answer };
    assistantMessages.push({ role: 'user', text }, reply);
    render();
    $('#ask-form input').focus();
    // Keep unsynced and example entries in the browser.
    if (!cloud.enabled || demo || cloud.busy || JSON.stringify(data) !== syncedSnapshot ||
        /\b(next|estimate|prediction|phase|when)\b.*\b(period|cycle)\b|\b(period|cycle)\b.*\b(next|estimate|prediction|phase)\b/i.test(text)) return;
    try {
      const response = await fetch('/api/journal-search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, revision: cloud.revision }),
      });
      if (response.status === 409) {
        syncPreference(false);
        notify('Cloud journal changed. Open Privacy to review it.');
        return;
      }
      if (!response.ok) return;
      const result = await response.json();
      if (!result.answer || !cloud.enabled || JSON.stringify(data) !== syncedSnapshot) return;
      reply.text = result.answer.text; reply.sources = result.answer.sources;
      const element = document.querySelector('[data-message-id="' + reply.id + '"]');
      if (element) {
        element.querySelector('p').textContent = reply.text;
        element.querySelector('small')?.remove();
        if (reply.sources.length) {
          const source = document.createElement('small');
          source.textContent = 'Sources · ' + reply.sources.join(', ');
          element.append(source);
        }
      }
    } catch (_) { /* The local answer remains available offline. */ }
  }
  function cloudPanel() {
    if (!hosted) return `<section class="panel"><h2>Cloud journal</h2>
      <p>Sign in on the hosted NariAid app to save a journal across devices. Export a backup here, then import it in the hosted journal.</p>
      <button class="btn outline" data-action="signin">Sign in with Google</button></section>`;
    if (cloud.status === 'checking') return '<section class="panel"><h2>Cloud journal</h2><p>Checking sign-in…</p></section>';
    if (cloud.status !== 'signedin') return `<section class="panel"><h2>Cloud journal</h2>
      <p>${cloud.status === 'unavailable' ? 'Cloud storage is unavailable right now. Your local journal remains available.' : 'Sign in to save this journal to your account.'}</p>
      <button class="btn outline" data-action="signin">Sign in with Google</button></section>`;
    return `<section class="panel"><h2>Cloud journal</h2>
      <p>${cloud.enabled ? 'Cloud sync is on. Changes are saved to this browser and your account.' : 'Choose Save to cloud or Load cloud journal to enable sync on this browser.'}</p>
      <div class="actions"><button class="btn" data-action="cloud-save" ${cloud.busy || demo ? 'disabled' : ''}>Save to cloud</button>
      <button class="btn outline" data-action="cloud-load" ${cloud.busy || !cloud.revision || demo ? 'disabled' : ''}>Load cloud journal</button>
      <a class="btn outline" href="/">Full dashboard</a>
      <a class="btn outline" data-action="signout" href="/api/auth/signout?callbackUrl=%2Flocal%2Findex.html">Sign out</a></div></section>`;
  }
  function privacy() {
    return heading('Privacy & data', 'You control your journal and where its data lives.') +
      `<div class="stack"><section class="panel"><h2>Stored on this device</h2>
      <p>Personal entries are saved in this browser’s local storage. Cloud sync is optional on the hosted app. Anyone with access to this browser profile may be able to view local entries. Clearing site data can remove them.</p>
      <div class="actions"><button class="btn outline" data-action="export">Export backup</button>
      <button class="btn outline" data-action="import">Import backup</button>
      ${demo ? '<button class="btn" data-action="return-private">Return to my journal</button>' : '<button class="btn outline" data-action="erase">Erase local data</button><button class="btn outline" data-action="example">Explore example</button>'}</div></section>
      ${cloudPanel()}
      <section class="panel"><h2>About this workspace</h2><p>${demo ? 'You are exploring fictional example data. Your local journal is kept separately.' : 'Browser journal sync is separate from the full dashboard’s health logs.'}</p>
      <p class="footnote">NariAid does not diagnose or treat conditions. For urgent symptoms, contact local emergency care.</p></section></div>`;
  }
  function syncPreference(enabled) {
    cloud.enabled = enabled;
    if (!enabled) syncedSnapshot = '';
    try {
      if (enabled) localStorage.setItem(syncKey, JSON.stringify({ userId: cloud.userId, revision: cloud.revision }));
      else localStorage.removeItem(syncKey);
    } catch (_) {}
  }
  async function initializeCloud() {
    if (!hosted) return;
    try {
      const session = await fetch('/api/auth/session', { cache: 'no-store' }).then(response => response.json());
      if (!session?.user?.id) { cloud.status = 'signedout'; syncPreference(false); return; }
      const response = await fetch('/api/browser-journal', { cache: 'no-store' });
      if (!response.ok) throw Error();
      const saved = await response.json();
      cloud = { status: 'signedin', userId: session.user.id, revision: saved.revision, enabled: false, busy: false };
      let preference;
      try { preference = JSON.parse(localStorage.getItem(syncKey) || 'null'); } catch (_) {}
      if (preference?.userId === cloud.userId && preference.revision === cloud.revision &&
          saved.payload && JSON.stringify(cleanData(saved.payload)) === JSON.stringify(data)) {
        syncedSnapshot = JSON.stringify(data); syncPreference(true);
      }
      else {
        syncPreference(false);
        if (preference?.userId === cloud.userId) notify('Cloud journal changed. Open Privacy to review it.');
      }
    } catch (_) { cloud.status = 'unavailable'; cloud.enabled = false; }
    finally { if (page === 'privacy') render(); else if (hosted) renderWorkspace(); }
  }
  function queueCloudSave() {
    if (!cloud.enabled || demo) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => saveCloud(false), 800);
  }
  async function saveCloud(manual) {
    if (cloud.status !== 'signedin' || cloud.busy || demo || (!manual && !cloud.enabled)) return;
    if (manual && cloud.revision && !confirm('Replace the saved cloud journal with this browser journal and enable sync?')) return;
    cloud.busy = true;
    const snapshot = JSON.stringify(data);
    try {
      const response = await fetch('/api/browser-journal', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: cloud.revision, payload: JSON.parse(snapshot) }),
      });
      if (response.status === 409) {
        syncPreference(false);
        const current = await fetch('/api/browser-journal', { cache: 'no-store' });
        if (current.ok) cloud.revision = (await current.json()).revision;
        notify('Cloud journal changed. Review it before saving again.');
        return;
      }
      if (!response.ok) throw Error();
      cloud.revision = (await response.json()).revision;
      syncedSnapshot = snapshot;
      syncPreference(true);
      if (manual) notify('Journal saved to your account. Sync is on.');
    } catch (_) { notify('Cloud save failed. Your local journal is still saved.'); }
    finally {
      cloud.busy = false;
      if (cloud.enabled && JSON.stringify(data) !== snapshot) queueCloudSave();
      if (page === 'privacy') render();
    }
  }
  async function loadCloud() {
    if (cloud.status !== 'signedin' || cloud.busy || demo) return;
    if (!confirm('Replace this browser journal with the saved cloud journal and enable sync?')) return;
    cloud.busy = true;
    try {
      const response = await fetch('/api/browser-journal', { cache: 'no-store' });
      if (!response.ok) throw Error();
      const saved = await response.json();
      if (!saved.payload) throw Error();
      const incoming = cleanData(saved.payload);
      localStorage.setItem(storageKey, JSON.stringify(incoming));
      data = incoming; privateData = incoming; assistantMessages = [];
      syncedSnapshot = JSON.stringify(data);
      cloud.revision = saved.revision; syncPreference(true);
      notify('Cloud journal loaded. Sync is on.');
    } catch (_) { notify('Could not load the cloud journal.'); }
    finally { cloud.busy = false; if (page === 'privacy') render(); }
  }
  function renderWorkspace() {
    $('#workspace').innerHTML = demo
      ? `<strong>${icon('book')} Example workspace</strong><span class="mobile-label">Example</span><p>Fictional data for exploring.</p><button class="btn outline small" data-action="return-private">Return to journal</button>`
      : `<strong>${icon('shield')} ${cloud.enabled ? 'Synced journal' : 'Local journal'}</strong><span class="mobile-label">Local</span><p>${cloud.enabled ? 'Cloud sync enabled.' : 'Saved in this browser.'}</p>${cloud.status === 'signedin' ? '<button class="text-link" data-action="go-privacy">Cloud settings</button>' : '<button class="text-link" data-action="signin">Sign in with Google</button>'}`;
  }
  function render() {
    const current = data.entries.find(e => e.date === today);
    if (current) selectedMood = current.mood;
    $('#navigation').innerHTML = nav.map(([id,label,ic]) => `<a class="nav-link" href="#${id}" ${page === id ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`).join('');
    renderWorkspace();
    const views = { overview, calendar, journal, insights, ask: askNari, privacy };
    $('#main').innerHTML = views[page]();
    document.title = nav.find(([id]) => id === page)[1] + ' | NariAid';
  }
  const modal = $('#modal');
  function dialog(title, body) {
    modal.innerHTML = `<div class="modal-head"><h2 id="modal-title">${title}</h2><button class="square" type="button" data-action="close" aria-label="Close">${icon('close')}</button></div>${body}`;
    if (!modal.open) modal.showModal();
  }
  function cycleDialog() {
    const c = data.cycle;
    dialog('Cycle settings', `<form id="cycle-form">
      <label class="field">Last period start<input type="date" name="start" required max="${today}" value="${esc(c?.start || today)}"></label>
      <label class="field">Usual cycle length (days)<input type="number" name="length" required min="15" max="60" value="${c?.length || 28}"></label>
      <p class="footnote">This is a simple calendar estimate. Actual cycles can vary.</p>
      <button class="btn full" type="submit">Save cycle settings</button></form>`);
  }
  function entryDialog(date = today) {
    const e = data.entries.find(x => x.date === date);
    dialog(e ? 'Edit check-in' : 'Add check-in', `<form id="entry-form">
      <label class="field">Date<input type="date" name="date" max="${today}" required value="${date}"></label>
      <label class="field">Mood<select name="mood">${moods.map((m,i) => `<option value="${i+1}" ${(e?.mood || 3) === i+1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="field">Energy (1 low – 5 high)<select name="energy"><option value="">Not recorded</option>${[1,2,3,4,5].map(n => `<option value="${n}" ${e?.energy === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="field">Sleep (hours, optional)<input name="sleep" type="number" min="0" max="24" step="0.5" value="${e?.sleep ?? ''}"></label>
      <label class="field">Symptoms<input name="symptoms" maxlength="300" value="${esc(e?.symptoms || '')}" placeholder="e.g. cramps, headache"></label>
      <label class="field">Notes<textarea name="notes" maxlength="2000">${esc(e?.notes || '')}</textarea></label>
      <label class="field" style="flex-direction:row;align-items:center"><input type="checkbox" name="period" style="width:auto" ${e?.period ? 'checked' : ''}> Period day</label>
      <div class="actions"><button class="btn" type="submit">Save check-in</button>
      ${e ? `<button class="btn outline" type="button" data-action="delete-entry" data-date="${date}">Delete</button>` : ''}</div>
      <input type="hidden" name="original" value="${e ? date : ''}"></form>`);
  }
  function returnPrivate() {
    if (!demo) return;
    assistantMessages = []; data = privateData || emptyData(); demo = false;
    selectedMood = data.entries.find(e => e.date === today)?.mood || 0;
    go('overview'); render(); notify('Returned to your local journal.');
  }
  function signInDialog() {
    const configured = $('meta[name="nariaid-signin"]')?.content;
    let url;
    try {
      url = new URL(configured, location.href);
      if (!configured || (url.origin !== location.origin && url.protocol !== 'https:')) throw Error();
    } catch {
      dialog('Google sign-in', '<p>Cloud sign-in is unavailable on this deployment. Your local journal remains available.</p>');
      return;
    }
    // The hosted home page also works on older deployments that lack the journal route.
    url.searchParams.set('callbackUrl', new URL(hosted ? '/local/index.html' : '/', url.origin).href);
    dialog('Google sign-in', `<p>Sign in to save your journal to your account. ${hosted ? 'Your local journal stays here after sign-in.' : 'Export a backup first, then import it in the hosted journal to transfer your entries.'}</p>
      ${!hosted ? '<button class="btn outline full" data-action="export">Download backup</button>' : ''}
      <a class="btn full" href="${esc(url.href)}">Continue to sign-in</a>`);
  }
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action.startsWith('go-')) { go(action.slice(3)); return; }
    if (action === 'close') { modal.close(); return; }
    if (action === 'ask-suggestion') { askQuestion(el.dataset.question); return; }
    if (action === 'clear-chat') { assistantMessages = []; render(); return; }
    if (action === 'mood') {
      selectedMood = Number(el.dataset.value);
      document.querySelectorAll('.mood').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.value) === selectedMood)));
      $('[data-action="quick-save"]').disabled = false;
    }
    if (action === 'quick-save') {
      const existing = data.entries.find(e => e.date === today);
      const entry = { date: today, mood: selectedMood, energy: existing?.energy ?? null, sleep: existing?.sleep ?? null,
        symptoms: existing?.symptoms || '', notes: $('#quick-notes').value.trim(), period: existing?.period || false };
      data.entries = [...data.entries.filter(e => e.date !== today), entry];
      const ok = save(); render(); if (ok) notify(demo ? 'Example check-in saved.' : 'Check-in saved.');
    }
    if (action === 'cycle') cycleDialog();
    if (action === 'new-entry') entryDialog();
    if (action === 'entry' || action === 'day') entryDialog(el.dataset.date);
    if (action === 'prev-month' || action === 'next-month') {
      const d = parseDate(month); d.setMonth(d.getMonth() + (action === 'prev-month' ? -1 : 1)); month = dateKey(d); render();
    }
    if (action === 'delete-entry' && confirm('Delete this check-in?')) {
      data.entries = data.entries.filter(e => e.date !== el.dataset.date);
      const ok = save(); modal.close(); render(); if (ok) notify('Check-in deleted.');
    }
    if (action === 'example' && !demo) {
      assistantMessages = []; privateData = data; data = exampleData(); demo = true; selectedMood = 5;
      go('overview'); render(); notify('Showing fictional example data.');
    }
    if (action === 'return-private') returnPrivate();
    if (action === 'signin') signInDialog();
    if (action === 'cloud-save') saveCloud(true);
    if (action === 'cloud-load') loadCloud();
    if (action === 'signout') { clearTimeout(syncTimer); syncPreference(false); }
    if (action === 'erase') dialog('Erase local data', '<p>This permanently removes your private journal from this browser. Export a backup first if you want to keep it.</p><button class="btn full" data-action="confirm-erase">Erase my local data</button>');
    if (action === 'confirm-erase') {
      try { localStorage.removeItem(storageKey); } catch (_) { notify('Could not remove browser storage.'); return; }
      clearTimeout(syncTimer); syncPreference(false); assistantMessages = []; privateData = null; demo = false; data = emptyData(); selectedMood = 0; modal.close(); render(); notify('Local data erased.');
    }
    if (action === 'export') {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
      const a = document.createElement('a'); a.href = url; a.download = 'nariaid-backup-' + today + '.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    if (action === 'import') dialog('Import a backup', '<p>Choose a NariAid JSON backup. Importing replaces the current private workspace.</p><form id="import-form"><label class="field">Backup file<input type="file" name="backup" accept=".json,application/json" required></label><button class="btn full" type="submit">Import backup</button><p id="import-error" role="alert"></p></form>');
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!['cycle-form','entry-form','import-form','ask-form'].includes(form.id)) return;
    event.preventDefault();
    const f = new FormData(form);
    if (form.id === 'ask-form') { askQuestion(f.get('question')); return; }
    if (form.id === 'cycle-form') {
      data.cycle = { start: String(f.get('start')), length: Number(f.get('length')) };
      const ok = save(); modal.close(); render(); if (ok) notify('Cycle settings saved.');
    }
    if (form.id === 'entry-form') {
      const date = String(f.get('date')), original = String(f.get('original'));
      if (data.entries.some(e => e.date === date && e.date !== original) && !confirm('Replace the existing check-in on this date?')) return;
      data.entries = data.entries.filter(e => e.date !== date && e.date !== original);
      data.entries.push({date, mood:Number(f.get('mood')), energy:f.get('energy') === '' ? null : Number(f.get('energy')), sleep:f.get('sleep') === '' ? null : Number(f.get('sleep')),
        symptoms:String(f.get('symptoms')).trim(), notes:String(f.get('notes')).trim(), period:f.has('period')});
      const ok = save(); modal.close(); render(); if (ok) notify('Check-in saved.');
    }
    if (form.id === 'import-form') {
      try {
        const file = f.get('backup');
        if (!file || file.size > 5000000) throw Error('Choose a backup smaller than 5 MB.');
        const imported = cleanData(JSON.parse(await file.text()));
        if (!confirm('Replace the current private workspace with this backup?')) return;
        assistantMessages = []; data = imported; demo = false; const ok = save(); modal.close(); render(); if (ok) notify('Backup imported.');
      } catch (err) { $('#import-error').textContent = err.message || 'Could not read backup.'; }
    }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'range') { chartDays = Number(event.target.value); render(); }
  });
  const existingToday = data.entries.find(e => e.date === today);
  if (existingToday) selectedMood = existingToday.mood;
  render();
  initializeCloud();
})();
