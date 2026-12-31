/* Google Identity Services and optional Drive app-data storage. Tokens stay in memory. */
(() => {
  'use strict';
  const clientId = window.NARI_AID_CONFIG?.googleClientId || '';
  const identityScopes = 'openid email profile';
  const driveScope = 'https://www.googleapis.com/auth/drive.appdata';
  const filename = 'nariaid-journal-v1.json';
  const drive = 'https://www.googleapis.com/drive/v3/files';
  const upload = 'https://www.googleapis.com/upload/drive/v3/files';
  let session = null;
  let expiryTimer;
  let pending = false;
  const notify = () => window.dispatchEvent(new Event('nariaid-google-change'));
  const ready = () => Boolean(clientId && window.google?.accounts?.oauth2);
  const signedIn = () => Boolean(session && Date.now() < session.expiresAt);
  const hasDrive = () => signedIn() && session.drive;
  function signOut() {
    clearTimeout(expiryTimer);
    session = null;
    notify();
  }
  function request(scopes, prompt, expectedSubject) {
    if (!ready()) return Promise.reject(Error(clientId ? 'Google sign-in is still loading, so try again shortly' : 'Google sign-in has not been configured for this site'));
    if (pending) return Promise.reject(Error('A Google sign-in request is already open'));
    pending = true;
    return new Promise((resolve, reject) => {
      const fail = (message) => { pending = false; reject(Error(message)); };
      try {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: scopes,
          include_granted_scopes: true,
          callback: async (response) => {
            try {
              if (response.error || !response.access_token) throw Error('Google sign-in was declined or failed');
              if (expectedSubject && !String(response.scope || '').split(' ').includes(driveScope)) {
                throw Error('Drive permission was not granted');
              }
              const result = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: 'Bearer ' + response.access_token }, cache: 'no-store', credentials: 'omit',
              });
              if (!result.ok) throw Error('Could not verify your Google account');
              const user = await result.json();
              if (!user.sub || (expectedSubject && user.sub !== expectedSubject)) {
                throw Error('Choose the same Google account to enable Drive sync');
              }
              const seconds = Number(response.expires_in);
              if (!Number.isFinite(seconds) || seconds <= 0) throw Error('Google returned an invalid session');
              clearTimeout(expiryTimer);
              session = { token: response.access_token, subject: user.sub, drive: expectedSubject ? true : String(response.scope || '').split(' ').includes(driveScope),
                expiresAt: Date.now() + Math.max(1, seconds - 30) * 1000 };
              expiryTimer = setTimeout(signOut, Math.max(1, seconds - 30) * 1000);
              pending = false;
              notify();
              resolve();
            } catch (error) { fail(error.message || 'Google sign-in failed'); }
          },
          error_callback: () => fail('The Google sign-in window was closed or blocked, so please try again'),
        });
        // Called directly from a click so the browser can open the Google popup.
        client.requestAccessToken({ prompt });
      } catch (_) { fail('Could not open Google sign-in, so please try again'); }
    });
  }
  function token() {
    if (!hasDrive()) throw Error('Sign in and enable Drive sync again');
    return session.token;
  }
  async function api(url, options = {}) {
    const response = await fetch(url, { ...options, cache: 'no-store', credentials: 'omit',
      headers: { ...options.headers, Authorization: 'Bearer ' + token() } });
    if (response.status === 401) { signOut(); throw Error('Your Google session expired, so sign in again'); }
    if (!response.ok) throw Error(response.status === 403 ? 'Drive access is unavailable, so check the Google Drive API and permissions' : 'Google Drive request failed, so try again');
    return response;
  }
  async function findJournal() {
    const params = new URLSearchParams({ spaces: 'appDataFolder', q: "name = '" + filename + "'",
      fields: 'nextPageToken,files(id,name,version,modifiedTime)', pageSize: '100' });
    const files = [];
    do {
      const result = await (await api(drive + '?' + params)).json();
      files.push(...(result.files || []));
      if (result.nextPageToken) params.set('pageToken', result.nextPageToken);
      else break;
    } while (files.length < 2);
    if (files.length > 1) throw Error('More than one saved journal was found in Drive, so sync has been paused');
    return files[0] || null;
  }
  async function readJournal(id) {
    const response = await api(drive + '/' + encodeURIComponent(id) + '?alt=media');
    const size = Number(response.headers.get('Content-Length'));
    if (size > 5000000) throw Error('The saved journal is too large');
    const body = await response.text();
    if (body.length > 5000000) throw Error('The saved journal is too large');
    return JSON.parse(body);
  }
  async function deleteJournal(id) {
    await api(drive + '/' + encodeURIComponent(id), { method: 'DELETE' });
  }
  async function writeJournal(data, file) {
    const fields = '?fields=id,name,version,modifiedTime';
    const body = JSON.stringify(data);
    if (body.length > 5000000) throw Error('The journal is too large to sync');
    if (file) {
      return (await api(upload + '/' + encodeURIComponent(file.id) + fields + '&uploadType=media', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body,
      })).json();
    }
    const boundary = 'nariaid_' + crypto.randomUUID();
    const metadata = JSON.stringify({ name: filename, mimeType: 'application/json', parents: ['appDataFolder'] });
    const multipart = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + metadata +
      '\r\n--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + body + '\r\n--' + boundary + '--';
    return (await api(upload + fields + '&uploadType=multipart', {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: multipart,
    })).json();
  }
  if (clientId) {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = notify;
    script.onerror = notify;
    document.head.append(script);
  }
  window.NariAidGoogle = {
    configured: () => Boolean(clientId), ready, signedIn, hasDrive, signOut,
    signIn: () => request(identityScopes, 'select_account', null),
    authorizeDrive: () => {
      if (!signedIn()) return Promise.reject(Error('Sign in with Google first'));
      return request(identityScopes + ' ' + driveScope, 'consent', session.subject);
    },
    findJournal, readJournal, writeJournal, deleteJournal,
  };
})();
