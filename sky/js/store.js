/* Settings, list and log are kept on this device. On claude.ai the list and log also go to the page's private store. */
const Store = (() => {
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const marks = get('sky.marks', {}); let col = null, tell = () => {};
  const key = id => id.replace(/[^A-Za-z0-9]/g, '_'), queue = {}; let busy = false;
  async function flush() {                                         // one write at a time
    if (busy || !col) return; busy = true;
    try { for (let id; (id = Object.keys(queue)[0]);) { const m = queue[id]; delete queue[id]; try { await col.doc(key(id)).set({ id, ...m }); } catch { queue[id] ??= m; break; } } } finally { busy = false; }
  }
  function mark(id, change) { const m = marks[id] = { want: false, seen: '', note: '', ...marks[id], ...change, t: Date.now() }; put('sky.marks', marks); try { navigator.storage?.persist?.(); } catch { /* fine without */ } queue[id] = m; flush(); return m; }
  async function connect(onChange) {
    tell = onChange;
    try {
      const c = window.claude; if (!c?.use) return; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return;
      const me = await user.id(); if (!me) return; col = db.collection('data/users/' + me);
      const snap = await col.get(), there = {}; let news = false;
      for (const d of snap.docs) { const m = d.data(); if (!m || typeof m.id !== 'string') continue; there[m.id] = m; if (!marks[m.id] || marks[m.id].t < m.t) { marks[m.id] = { want: !!m.want, seen: String(m.seen || ''), note: String(m.note || ''), t: +m.t || 0 }; news = true; } }
      for (const id in marks) if (!there[id] || there[id].t < marks[id].t) queue[id] = marks[id];
      if (news) { put('sky.marks', marks); tell(); } flush();
    } catch { col = null; }
  }
  return { get, put, marks, mark, connect };
})();
