const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function load(file, extra = {}) {
  const events = [];
  const window = { NARI_AID_CONFIG: { googleClientId: '123-test.apps.googleusercontent.com' },
    dispatchEvent: event => events.push(event.type) };
  const context = vm.createContext({ window, Event, URLSearchParams, setTimeout, clearTimeout,
    document: { createElement: () => ({}), head: { append() {} } }, ...extra });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../site', file), 'utf8'), context);
  return { window, context, events };
}

test('journal retrieval uses current entries and handles dates and estimates', () => {
  const { window } = load('assistant.js');
  const assistant = window.NariAidLocalAssistant;
  const data = { entries: [
    { date: '2026-12-29', mood: 4, energy: 3, sleep: 8, symptoms: 'Headache', notes: 'Walked outside', period: false },
    { date: '2026-12-28', mood: 2, energy: 2, sleep: 6, symptoms: '', notes: 'Slept poorly', period: false },
  ] };
  const now = new Date(2026, 11, 30, 12);
  assert.match(assistant.answer('What was my average sleep in the last 7 days?', data, null, now).text, /7\.0 hours/);
  assert.match(assistant.answer('When did I mention walked?', data, null, now).text, /2026-12-29/);
  assert.match(assistant.answer('When is my next period?', data, null, now).text, /Set up/);
  assert.match(assistant.answer('When is my next period?', data, { next: '2027-01-20', day: 7, length: 28 }, now).text, /2027-01-20/);
  data.entries.push({ date: '2026-12-30', mood: 5, energy: 5, sleep: 10, symptoms: '', notes: 'Rested', period: false });
  assert.match(assistant.answer('What was my average sleep?', data, null, now).text, /8\.0 hours/);
});

test('Gemini only receives fixed public notes and keeps keys out of URLs', async () => {
  const calls = [];
  const { window } = load('gemini.js', { fetch: async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'General summary. Speak with a clinician.' }] } }] }) };
  } });
  const gemini = window.NariAidGemini;
  await assert.rejects(gemini.guide('sleep'), /key/);
  gemini.setKey('a'.repeat(32));
  await assert.rejects(gemini.guide('private journal text'), /topic/);
  const result = await gemini.guide('sleep');
  assert.equal(result.text, 'General summary, speak with a clinician');
  assert.match(calls[0].url, /gemini-3\.5-flash-lite/);
  assert.ok(!calls[0].url.includes('a'.repeat(32)));
  assert.equal(calls[0].options.headers['x-goog-api-key'], 'a'.repeat(32));
  gemini.setKey('');
  assert.equal(gemini.configured(), false);
});

test('Google sign-in, separate Drive consent and journal upload', async () => {
  const calls = [];
  let subject = 'person-1';
  let scope = '';
  const google = { accounts: { oauth2: { initTokenClient: config => ({
    requestAccessToken: () => {
      scope = config.scope;
      config.callback({ access_token: 'test-token', expires_in: 3600, scope });
    },
  }) } } };
  const { window } = load('google-cloud.js', { google, crypto: { randomUUID: () => 'test-boundary' },
    fetch: async (url, options = {}) => {
      calls.push({ url: String(url), options });
      if (String(url).includes('userinfo')) return { ok: true, json: async () => ({ sub: subject }) };
      if (String(url).includes('upload/')) return { ok: true, json: async () => ({ id: 'file-1', version: '1' }) };
      return { ok: true, json: async () => ({ files: [] }) };
    } });
  // Browser globals live on window in the real page.
  window.google = google;
  const cloud = window.NariAidGoogle;
  await cloud.signIn();
  assert.equal(cloud.signedIn(), true);
  assert.equal(cloud.hasDrive(), false);
  subject = 'person-2';
  await assert.rejects(cloud.authorizeDrive(), /same Google account/);
  subject = 'person-1';
  await cloud.authorizeDrive();
  assert.equal(cloud.hasDrive(), true);
  assert.equal(await cloud.findJournal(), null);
  await cloud.writeJournal({ version: 1, entries: [] }, null);
  const upload = calls.find(call => call.url.includes('upload/'));
  assert.match(upload.options.body, /appDataFolder/);
  assert.ok(upload.options.body.includes('\r\n'));
  assert.equal(upload.options.headers.Authorization, 'Bearer test-token');
  cloud.signOut();
  assert.equal(cloud.signedIn(), false);
  await assert.rejects(cloud.findJournal(), /Sign in/);
});

test('browser storage falls back to local storage when IndexedDB is unavailable', async () => {
  const values = new Map();
  const localStorage = { getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const { window } = load('journal-store.js', { localStorage });
  const store = window.NariAidStore;
  assert.equal(await store.read(), null);
  await store.write({ version: 1, entries: [] });
  assert.equal((await store.read()).version, 1);
  await store.clear();
  assert.equal(await store.read(), null);
});
