// Fillup vault: everything is stored in this browser's IndexedDB, encrypted with
// AES-GCM. The key is derived from the passphrase (PBKDF2) and kept in
// chrome.storage.session, which lives in memory and is cleared when the browser
// closes. With "stay unlocked" a copy that cannot be read out of the browser's
// crypto (non-extractable) is kept in IndexedDB too.
(function () {
  if (globalThis.Vault) return;

  const DB = 'fillup';
  const STORE = 'kv';
  const KEYS = 'keys';   // the "stay unlocked" key, apart from the records that backups copy
  const ITERATIONS = 600000;
  const CHECK = 'fillup-ok';

  function open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 2);
      r.onupgradeneeded = () => {
        for (const name of [STORE, KEYS]) if (!r.result.objectStoreNames.contains(name)) r.result.createObjectStore(name);
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  async function tx(mode, fn, store = STORE) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const out = fn(t.objectStore(store));
      t.oncomplete = () => { db.close(); res(out); };
      t.onerror = () => { db.close(); rej(t.error); };
      t.onabort = () => { db.close(); rej(t.error); };
    });
  }

  const kvGet = async (k) => (await tx('readonly', (s) => s.get(k))).result;
  const kvSet = (k, v) => tx('readwrite', (s) => s.put(v, k));
  const kvDel = (k) => tx('readwrite', (s) => s.delete(k));
  async function kvAll() {
    const out = await tx('readonly', (s) => ({ keys: s.getAllKeys(), vals: s.getAll() }));
    const all = {};
    out.keys.result.forEach((k, i) => { all[k] = out.vals.result[i]; });
    return all;
  }

  function toB64(buf) {
    const b = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(s) {
    const bin = atob(s);
    const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  }

  async function derive(pass, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }

  async function enc(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
    return { iv: toB64(iv), ct: toB64(ct) };
  }
  async function dec(key, rec) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(rec.iv) }, key, fromB64(rec.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  // The key normally lives only in memory (session storage) and is gone when the
  // browser closes. If the person chose "don't ask again", a non-extractable copy
  // is also kept on disk, which trades protection for convenience.
  async function rememberKey(key) {
    const raw = toB64(await crypto.subtle.exportKey('raw', key));
    await chrome.storage.session.set({ fillupKey: raw });
    await touchUse();
    if ((await chrome.storage.local.get('fillupStay')).fillupStay) await keepStay(raw);
  }
  async function keepStay(raw) {
    const key = await crypto.subtle.importKey('raw', fromB64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
    await tx('readwrite', (s) => s.put(key, 'stay'), KEYS);
  }
  async function dropStay() {
    await tx('readwrite', (s) => s.delete('stay'), KEYS);
    await chrome.storage.local.remove('fillupKey');   // where older versions kept it
  }
  // Auto-lock: after the chosen number of idle minutes the key is dropped, so the
  // passphrase is needed again. 0 means never; the default is one day (1440).
  async function autoLockMinutes() {
    const v = (await chrome.storage.local.get('fillupAutoLock')).fillupAutoLock;
    return v === undefined ? 1440 : Number(v) || 0;   // default: one day
  }
  // Kept in local storage so idle time counts across browser restarts, when
  // "stay unlocked" brings the key back.
  async function touchUse() {
    await chrome.storage.local.set({ fillupLastUse: Date.now() });
  }
  async function idleTooLong() {
    const mins = await autoLockMinutes();
    if (!mins) return false;
    const last = (await chrome.storage.local.get('fillupLastUse')).fillupLastUse;
    return !!last && Date.now() - last > mins * 60000;
  }

  async function sessionKey() {
    if (await idleTooLong()) {
      await chrome.storage.session.remove('fillupKey');
      await chrome.storage.local.remove('fillupLastUse');
      await dropStay();
      return null;
    }
    // Older versions kept the raw key in local storage: move it to a non-extractable copy.
    const legacy = (await chrome.storage.local.get('fillupKey')).fillupKey;
    if (legacy) {
      await keepStay(legacy);
      await chrome.storage.local.remove('fillupKey');
    }
    const raw = (await chrome.storage.session.get('fillupKey')).fillupKey || legacy;
    if (!raw) return (await tx('readonly', (s) => s.get('stay'), KEYS)).result || null;
    return crypto.subtle.importKey('raw', fromB64(raw), 'AES-GCM', true, ['encrypt', 'decrypt']);
  }
  async function needKey() {
    const k = await sessionKey();
    if (!k) throw new Error('locked');
    await touchUse();
    return k;
  }

  function blankProfile() {
    return {
      personal: {}, links: {}, common: {},
      education: [], experience: [], skills: [],
      custom: [], extraLinks: [], resumes: [], defaultResumeId: null,
    };
  }

  // A profile from a backup: the checked details, plus the few fields the schema does not cover. Anything else is dropped.
  function restoredProfile(val) {
    const resumes = (Array.isArray(val.resumes) ? val.resumes : [])
      .filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string')
      .map((r) => ({ id: r.id, name: r.name, size: Number(r.size) || 0 }));
    const defaultResumeId = typeof val.defaultResumeId === 'string' ? val.defaultResumeId : null;
    return Object.assign(blankProfile(), FillupSchema.cleanProfile(val).profile, { resumes, defaultResumeId, started: val.started === true });
  }

  const Vault = {
    blankProfile,

    async status() {
      const meta = await kvGet('meta');
      return { exists: !!meta, unlocked: !!meta && !!(await sessionKey()) };
    },

    async create(pass) {
      if (await kvGet('meta')) throw new Error('A vault already exists');
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await derive(pass, salt);
      await kvSet('meta', { v: 1, salt: toB64(salt), check: await enc(key, CHECK) });
      await kvSet('profile', await enc(key, blankProfile()));
      await rememberKey(key);
    },

    async unlock(pass) {
      const meta = await kvGet('meta');
      if (!meta) return false;
      const key = await derive(pass, fromB64(meta.salt));
      try {
        if ((await dec(key, meta.check)) !== CHECK) return false;
      } catch (e) {
        return false;
      }
      await rememberKey(key);
      return true;
    },

    async lock() {
      await chrome.storage.session.remove('fillupKey');
      await dropStay();
    },

    // Deletes the profile, resumes and saved answers, and the passphrase with them,
    // so setup starts again from the beginning.
    async erase() {
      await tx('readwrite', (s) => s.clear());
      await Vault.lock();
      await chrome.storage.local.remove(['fillupStay', 'fillupLastUse']);
    },

    autoLockMinutes,

    async setAutoLock(minutes) {
      await chrome.storage.local.set({ fillupAutoLock: Number(minutes) || 0 });
      await touchUse();
    },

    async stayUnlocked() {
      return !!(await chrome.storage.local.get('fillupStay')).fillupStay;
    },

    // on: keep the vault unlocked on this computer, across browser restarts.
    async setStayUnlocked(on) {
      await chrome.storage.local.set({ fillupStay: !!on });
      if (!on) { await dropStay(); return; }
      const raw = (await chrome.storage.session.get('fillupKey')).fillupKey;
      if (raw) await keepStay(raw);
    },

    async getProfile() {
      const key = await needKey();
      const rec = await kvGet('profile');
      return Object.assign(blankProfile(), rec ? await dec(key, rec) : {});
    },

    async saveProfile(profile) {
      await kvSet('profile', await enc(await needKey(), profile));
    },

    async addResume(name, type, buffer) {
      const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await kvSet('resume:' + id, await enc(await needKey(), { name, type, data: toB64(buffer) }));
      return id;
    },

    async getResume(id) {
      const rec = await kvGet('resume:' + id);
      return rec ? dec(await needKey(), rec) : null;
    },

    deleteResume(id) {
      return kvDel('resume:' + id);
    },

    // The backup holds the same encrypted records as the browser, so it can only
    // be opened with the passphrase that was in use when it was exported.
    async exportBackup() {
      return { app: 'fillup', v: 1, exported: new Date().toISOString(), records: await kvAll() };
    },

    // Everything in the backup is checked before anything here is replaced: the
    // passphrase must open it, every record must decrypt, and the profile goes
    // through the same rules as an imported profile.
    async importBackup(obj, pass) {
      const recs = obj && obj.app === 'fillup' && obj.records;
      const meta = recs && recs.meta;
      if (!meta || typeof meta.salt !== 'string' || !meta.check || !recs.profile) throw new Error('Not a Fillup backup file');
      let key;
      try {
        key = await derive(String(pass || ''), fromB64(meta.salt));
        if ((await dec(key, meta.check)) !== CHECK) throw new Error();
      } catch (e) {
        throw new Error('That passphrase does not open this backup.');
      }
      const next = { meta };
      for (const [k, v] of Object.entries(recs)) {
        if (k === 'meta') continue;
        if (k !== 'profile' && !/^resume:[a-z0-9]+$/.test(k)) throw new Error('Not a Fillup backup file');
        let val;
        try { val = await dec(key, v); } catch (e) { throw new Error('This backup is damaged or has been changed.'); }
        if (!val || typeof val !== 'object') throw new Error('This backup is damaged or has been changed.');
        // Resumes are kept as they are; only the profile's details have rules.
        next[k] = k === 'profile' ? await enc(key, restoredProfile(val)) : v;
      }
      await tx('readwrite', (s) => {
        s.clear();
        for (const [k, v] of Object.entries(next)) s.put(v, k);
      });
      await Vault.lock();
    },

    async changePassphrase(oldPass, newPass) {
      if (!(await Vault.unlock(oldPass))) return false;
      const oldKey = await needKey();
      const all = await kvAll();
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await derive(newPass, salt);
      const next = { meta: { v: 1, salt: toB64(salt), check: await enc(key, CHECK) } };
      for (const [k, v] of Object.entries(all)) {
        if (k !== 'meta') next[k] = await enc(key, await dec(oldKey, v));
      }
      await tx('readwrite', (s) => {
        s.clear();
        for (const [k, v] of Object.entries(next)) s.put(v, k);
      });
      await rememberKey(key);
      return true;
    },
  };

  globalThis.Vault = Vault;
})();
