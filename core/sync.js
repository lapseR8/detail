// Server connector, main process only: the page's CSP blocks all network use
// and stays that way. With nothing configured every call answers
// {ok:false, code:'not-configured'} and the app works fully offline.
// Endpoints are specified in docs/BACKEND.md.
function createSync({ readConfig, writeConfig, fetchImpl }) {
  function checkUrl(raw) {
    let u;
    try { u = new URL(raw); } catch (e) { return null; }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
    if (u.username || u.password) return null;
    return u.origin + u.pathname.replace(/\/+$/, '');
  }
  async function call(method, path, body) {
    const cfg = readConfig();
    if (!cfg || !cfg.baseUrl || !cfg.token) return { ok: false, code: 'not-configured' };
    try {
      const res = await fetchImpl(cfg.baseUrl + path, {
        method, redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { authorization: 'Bearer ' + cfg.token, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      if (!res.ok) return { ok: false, code: 'http-' + res.status };
      return { ok: true, data: res.status === 204 ? null : await res.json() };
    } catch (e) { return { ok: false, code: 'unreachable' }; }
  }
  const org = id => '/v1/orgs/' + encodeURIComponent(id);
  return {
    status() { const c = readConfig(); return { configured: !!(c && c.baseUrl && c.token), baseUrl: (c && c.baseUrl) || '' }; },
    configure({ baseUrl, token } = {}) {
      if (!baseUrl) { writeConfig(null); return { ok: true }; }
      const url = checkUrl(baseUrl);
      if (!url) return { ok: false, code: 'bad-url' };
      if (typeof token !== 'string' || token.length < 16) return { ok: false, code: 'bad-token' };
      try { writeConfig({ baseUrl: url, token }); } catch (e) { return { ok: false, code: 'no-secure-storage' }; }
      return { ok: true };
    },
    publish(snap) {
      if (!snap || snap.format !== 'detail.publish' || !snap.org || !snap.org.id) return Promise.resolve({ ok: false, code: 'bad-snapshot' });
      return call('PUT', org(snap.org.id) + '/weeks/' + encodeURIComponent(snap.week), snap);
    },
    pull(orgId, cursor) { return call('GET', org(orgId) + '/requests' + (cursor ? '?after=' + encodeURIComponent(cursor) : '')); },
    decide(orgId, requestId, status) { return call('POST', org(orgId) + '/requests/' + encodeURIComponent(requestId) + '/decision', { status }); }
  };
}
module.exports = { createSync };
