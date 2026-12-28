/* جسر برنامج واتساب خارجي (ويندوز). يُشغَّل من العملية الرئيسية فقط. كود التفعيل يُخزَّن مشفّرًا بجهاز المستخدم (safeStorage) ولا يوجد في ملفات البرنامج. */
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const MODES = ['off', 'open', 'cli', 'http'];
const DEF = { mode: 'off', exe: '', args: '', url: '', body: '{"phone":"{phone}","message":"{text}","code":"{code}"}', headers: '', code_enc: '', code_plain: '' };

function create(o) {
  const file = path.join(o.dir, 'wa-provider.json');
  const load = () => { try { return Object.assign({}, DEF, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { return Object.assign({}, DEF); } };
  const save = c => { fs.mkdirSync(o.dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(c)); };
  const canEnc = () => { try { return !!(o.safeStorage && o.safeStorage.isEncryptionAvailable()); } catch (e) { return false; } };
  const getCode = c => { try { if (c.code_enc && canEnc()) return o.safeStorage.decryptString(Buffer.from(c.code_enc, 'base64')); } catch (e) { } return c.code_plain || ''; };
  const okExe = p => !!p && fs.existsSync(p) && fs.statSync(p).isFile() && (process.platform === 'win32' ? /\.(exe|bat|cmd|com)$/i.test(p) : true);
  const digits = ph => { let d = String(ph || '').replace(/[^0-9]/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '20' + d.slice(1); return d; };
  const fill = (t, v, json) => String(t || '').replace(/\{(phone|text|code)\}/g, (m, k) => json ? JSON.stringify(String(v[k])).slice(1, -1) : String(v[k]));
  const splitArgs = s => { const out = [], re = /"([^"]*)"|(\S+)/g; let m; while ((m = re.exec(String(s || '')))) out.push(m[1] !== undefined ? m[1] : m[2]); return out; };

  function get() { const c = load(); return { mode: c.mode, exe: c.exe, args: c.args, url: c.url, body: c.body, headers: c.headers, hasCode: !!getCode(c), encrypted: canEnc() }; }
  function set(n) {
    const c = load();
    if (n && MODES.includes(n.mode)) c.mode = n.mode;
    if (n && typeof n.exe === 'string') c.exe = n.exe.trim();
    if (n && typeof n.args === 'string') c.args = n.args;
    if (n && typeof n.url === 'string') { const u = n.url.trim(); if (u && !/^https?:\/\//i.test(u)) return { ok: false, error: 'الرابط لازم يبدأ بـ http أو https' }; c.url = u; }
    if (n && typeof n.body === 'string') c.body = n.body;
    if (n && typeof n.headers === 'string') c.headers = n.headers;
    if (n && n.clearCode) { c.code_enc = ''; c.code_plain = ''; }
    else if (n && typeof n.code === 'string' && n.code.trim()) { const code = n.code.trim(); if (canEnc()) { c.code_enc = o.safeStorage.encryptString(code).toString('base64'); c.code_plain = ''; } else { c.code_plain = code; c.code_enc = ''; } }
    save(c); return { ok: true };
  }
  function run(exe, args, env) {
    return new Promise(res => {
      try {
        const p = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true, shell: false, env: Object.assign({}, process.env, env || {}) });
        p.once('error', e => res({ ok: false, error: e.message })); p.once('spawn', () => { p.unref(); res({ ok: true }); });
      } catch (e) { res({ ok: false, error: e.message }); }
    });
  }
  async function launch() { const c = load(); if (!okExe(c.exe)) return { ok: false, error: 'مسار البرنامج غير صحيح' }; return run(c.exe, [], {}); }
  async function send(phone, text) {
    const c = load(), d = digits(phone), code = getCode(c), v = { phone: d, text: String(text || ''), code };
    if (c.mode === 'off') return { ok: false, error: 'الإرسال الخارجي متوقف' };
    if (!d || d.length < 10) return { ok: false, error: 'رقم الهاتف غير صحيح' };
    if (c.mode === 'open') {
      try { o.clipboard.writeText(v.text); } catch (e) { }
      if (okExe(c.exe)) { const r = await run(c.exe, [], { AYS_WA_PHONE: d }); return Object.assign({ copied: true }, r); }
      return { ok: true, copied: true };
    }
    if (c.mode === 'cli') {
      if (!okExe(c.exe)) return { ok: false, error: 'مسار البرنامج غير صحيح' };
      return run(c.exe, splitArgs(c.args).map(a => fill(a, v, false)), { AYS_WA_PHONE: d, AYS_WA_CODE: code });
    }
    if (c.mode === 'http') {
      if (!/^https?:\/\//i.test(c.url)) return { ok: false, error: 'رابط الإرسال غير مضبوط' };
      try {
        const headers = { 'Content-Type': 'application/json' };
        String(c.headers || '').split(/\r?\n/).forEach(l => { const i = l.indexOf(':'); if (i > 0) headers[l.slice(0, i).trim()] = fill(l.slice(i + 1).trim(), v, false); });
        const r = await (o.fetch || fetch)(fill(c.url, v, false), { method: 'POST', headers, body: fill(c.body, v, true) });
        return r.ok ? { ok: true } : { ok: false, error: 'رد البرنامج: ' + r.status };
      } catch (e) { return { ok: false, error: e.message }; }
    }
    return { ok: false, error: 'وضع غير معروف' };
  }
  async function pick() {
    const r = await o.dialog.showOpenDialog(o.getWin ? o.getWin() : undefined, { properties: ['openFile'], filters: [{ name: 'برامج', extensions: ['exe', 'bat', 'cmd'] }, { name: 'الكل', extensions: ['*'] }] });
    return r.canceled || !r.filePaths[0] ? '' : r.filePaths[0];
  }
  return { get, set, send, launch, pick };
}
module.exports = { create };
