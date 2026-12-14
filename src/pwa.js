/* ============================================================
   PWA : données locales, enregistrements, corbeille, réglages,
   mise à jour, couverture. Aucun appel réseau vers un service tiers.
   ============================================================ */
var VERSION = '1.0.0', BUILD = window.AGORA_BUILD || 'dev';
var DAY = 86400000;
function codeHash(c) { var h1 = 5381, h2 = 52711, i, j; c = 'agora|' + c + '|stephen'; for (j = 0; j < 2000; j++) for (i = 0; i < c.length; i++) { h1 = ((h1 << 5) + h1 + c.charCodeAt(i) + j) | 0; h2 = ((h2 * 33) ^ c.charCodeAt(i) ^ h1) | 0; } return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36); }
function codeHas() { try { return !!localStorage.getItem('ab_code'); } catch (e) { return false; } }
function codeOk(c) { try { return localStorage.getItem('ab_code') === codeHash(String(c || '')); } catch (e) { return false; } }
var pwa = { prefill: '', swReg: null, updateReady: false, wantReload: false, offlineReady: false, installEvt: null, imp: null, proofEdit: null, proofFilter: '', msg: '', persisted: null, dismissed: {} };
var WHY_DEFAULT = [
  'Dans la Grèce antique, l’agora, c’était la place publique. On y vendait, on y croisait ses voisins et, surtout, on y parlait. Quelqu’un se levait, les autres écoutaient, et la meilleure idée avait sa chance.',
  'Donc l’agora n’appartenait à personne. Elle appartenait à celui qui osait prendre la parole.',
  'C’est ce que je veux ici. Un endroit où l’on s’entraîne sans juge et sans scène. Un endroit où l’on apprend à structurer, à prouver, à convaincre. Un endroit où chaque voix compte, parce qu’elle a travaillé.',
  'Parler en public, ce n’est pas un don réservé à quelques-uns. C’est un métier qui s’apprend, comme on construit une maison : pierre après pierre, étape après étape.',
  '**Voilà pourquoi Agora. Parce que chacun mérite sa place sur la place.**'
];
var errLog = [];
window.addEventListener('error', function (e) { errLog.push(String(e.message || e)); });
window.addEventListener('unhandledrejection', function (e) { errLog.push('promesse: ' + String(e.reason && e.reason.message || e.reason)); });
window.AGORA_ERRORS = errLog;

/* ---------- petits outils ---------- */
function byIdEl(id) { return document.getElementById(id); }
function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function fmtDay(t) { try { return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }
function fmtBytes(n) { n = +n || 0; if (n < 1024) return n + ' o'; if (n < 1048576) return Math.round(n / 1024) + ' Ko'; return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' Mo'; }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function mdLite(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
function copyText(t, btn) {
  function done() { if (btn) { var o = btn.getAttribute('data-l') || btn.textContent; btn.setAttribute('data-l', o); btn.textContent = 'Copié'; setTimeout(function () { btn.textContent = o; }, 1600); } }
  function fb() {
    var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('Copie impossible : sélectionne le texte à la main.'); }
    document.body.removeChild(ta);
  }
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fb); else fb(); } catch (e) { fb(); }
}
function saveFile(name, blob) {
  var a = document.createElement('a'); var u = URL.createObjectURL(blob);
  a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
}
function extFor(mime) { mime = String(mime || ''); if (/mp4|m4a|aac/.test(mime)) return 'm4a'; if (/webm/.test(mime)) return 'webm'; if (/ogg/.test(mime)) return 'ogg'; if (/wav/.test(mime)) return 'wav'; if (/mpeg|mp3/.test(mime)) return 'mp3'; return 'audio'; }
function safeName(s) { return String(s || 'agora').replace(/[^\wÀ-ſ -]+/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'agora'; }

/* ---------- IndexedDB : enregistrements, sauvegardes, corbeille ---------- */
var idbP = null;
function idb() {
  if (idbP) return idbP;
  idbP = new Promise(function (res, rej) {
    try {
      var r = indexedDB.open('agora_b_db', 1);
      r.onupgradeneeded = function () { var d = r.result; ['rec', 'bak', 'trash'].forEach(function (n) { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
      r.onblocked = function () { rej(new Error('blocked')); };
    } catch (e) { rej(e); }
  });
  return idbP;
}
function idbDo(store, mode, fn) {
  return idb().then(function (d) {
    return new Promise(function (res, rej) {
      var t = d.transaction(store, mode), out = fn(t.objectStore(store));
      t.oncomplete = function () { res(out && typeof out === 'object' && 'result' in out ? out.result : out); };
      t.onerror = t.onabort = function () { rej(t.error); };
    });
  });
}
function idbAll(store) { return idbDo(store, 'readonly', function (s) { return s.getAll(); }).then(function (r) { return r || []; }); }
function idbGet(store, id) { return idbDo(store, 'readonly', function (s) { return s.get(id); }); }
function idbPut(store, v) { return idbDo(store, 'readwrite', function (s) { return s.put(v); }); }
function idbDel(store, id) { return idbDo(store, 'readwrite', function (s) { return s.delete(id); }); }

/* ---------- enregistreur ---------- */
var wake = null;
function pwaWake(on) {
  try {
    if (on && navigator.wakeLock && !wake) navigator.wakeLock.request('screen').then(function (w) { wake = w; w.addEventListener('release', function () { wake = null; }); }, function () {});
    else if (!on && wake) { wake.release(); wake = null; }
  } catch (e) {}
}
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState !== 'visible') return;
  if (st.rec && mr && mr.state === 'inactive') { stopRec(); toast('Enregistrement interrompu : l’appli a été quittée. Ce qui a été capté est gardé.', true); }
  else if (st.rec) pwaWake(true);
});
function pwaRecorder(stream) {
  pwaWake(true);
  var types = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  try { for (var i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) return new MediaRecorder(stream, { mimeType: types[i] }); } catch (e) {}
  return new MediaRecorder(stream);
}
function pwaSaveRec(blob, dur) {
  pwaWake(false);
  var id = uid(); st.audioId = id;
  var rec = { id: id, name: String(st.sujet || 'Enregistrement').slice(0, 60), date: Date.now(), dur: Math.round(dur || st.recSec || st.audioLen || 0), type: st.type, sujet: st.sujet, mime: blob.type || '', size: blob.size, blob: blob, del: 0 };
  return idbPut('rec', rec).then(function () { persistAsk(true); refreshLib(); }).catch(function () { st.audioId = null; toast('Enregistrement non gardé : stockage indisponible sur ce navigateur.', true); });
}
function persistAsk(quiet) {
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (ok) { pwa.persisted = ok; lsSet('ab_persist', ok ? '1' : '0'); if (!quiet) toast(ok ? 'Stockage protégé' : 'Le navigateur n’a pas accordé la protection'); if (view.tab === 'settings') render(); });
  } catch (e) {}
}
function libItemHtml(r) {
  return '<div class="ritem" data-id="' + esc(r.id) + '"><div class="rname"><b>' + esc(r.name) + '</b><span class="small muted">' + esc(fmtDay(r.date)) + ' · ' + fmt(r.dur || 0) + ' · ' + fmtBytes(r.size) + ' · ' + extFor(r.mime) + '</span></div>' +
    '<div class="row"><button class="chip" data-act="rec-play" data-v="' + esc(r.id) + '">Écouter</button><button class="chip" data-act="rec-ren" data-v="' + esc(r.id) + '">Renommer</button><button class="chip" data-act="rec-dl" data-v="' + esc(r.id) + '">Télécharger</button><button class="chip" data-act="rec-del" data-v="' + esc(r.id) + '">Supprimer</button></div><div class="rplay"></div></div>';
}
function refreshLib() {
  var box = byIdEl('recLib'); if (!box) return;
  idbAll('rec').then(function (list) {
    list = list.filter(function (r) { return !r.del; }).sort(function (a, b) { return b.date - a.date; });
    var h = '<div class="eyebrow">Mes enregistrements</div><p class="muted small" style="margin:0">Gardés uniquement sur ce téléphone. Garde l’appli ouverte et l’écran allumé pendant l’enregistrement : un appel ou un changement d’appli peut l’interrompre.</p>';
    if (st.blob && !st.audioId) h += '<button class="btn small ghost" data-act="rec-keep">Garder l’audio prêt dans l’appli</button>';
    h += list.length ? list.slice(0, 40).map(libItemHtml).join('') : '<p class="muted small" style="margin:0">Aucun enregistrement gardé. Ceux que tu fais ici apparaissent dans cette liste.</p>';
    box.innerHTML = h;
  }).catch(function () { box.innerHTML = '<div class="eyebrow">Mes enregistrements</div><p class="muted small" style="margin:0">Le stockage local est indisponible (navigation privée ?). L’analyse fonctionne, mais l’audio n’est pas gardé.</p>'; });
}
function playInto(holder, id) {
  idbGet('rec', id).then(function (r) {
    if (!r || !holder) return;
    holder.innerHTML = '';
    var a = document.createElement('audio'); a.controls = true; a.preload = 'metadata'; a.src = URL.createObjectURL(r.blob); a.style.width = '100%';
    holder.appendChild(a);
  }).catch(function () { toast('Lecture impossible.'); });
}

/* ---------- corbeille 24 h ---------- */
function trashPut(kind, label, payload) { return idbPut('trash', { id: uid(), kind: kind, label: String(label || '').slice(0, 80), at: Date.now(), payload: payload }); }
function trashPurge() {
  var lim = Date.now() - DAY;
  idbAll('trash').then(function (l) { l.filter(function (t) { return t.at < lim; }).forEach(function (t) { idbDel('trash', t.id); }); }).catch(function () {});
  idbAll('rec').then(function (l) { l.filter(function (r) { return r.del && r.del < lim; }).forEach(function (r) { idbDel('rec', r.id); }); }).catch(function () {});
}
function trashRestore(id) {
  idbGet('trash', id).then(function (t) {
    if (!t) return;
    var p = t.payload;
    if (t.kind === 'proof') S.proofs.unshift(p);
    else if (t.kind === 'session') { S.sessions.push(p); S.sessions.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); }
    else if (t.kind === 'lesson') { if (p.done) S.done[p.id] = true; if (p.quiz != null) S.quiz[p.id] = p.quiz; }
    persist(); return idbDel('trash', id);
  }).then(function () { toast('Élément restauré'); render(); }).catch(function () {});
}
function trashRestoreRec(id) {
  idbGet('rec', id).then(function (r) { if (!r) return; r.del = 0; return idbPut('rec', r); }).then(function () { toast('Enregistrement restauré'); render(); }).catch(function () {});
}

/* ---------- validation / import / export ---------- */
function str(x, n) { return typeof x === 'string' ? x.slice(0, n || 400) : ''; }
function isId(x) { return typeof x === 'string' && /^[\w.-]{1,40}$/.test(x); }
function cleanState(o) {
  if (!o || typeof o !== 'object') throw new Error('Données illisibles');
  var c = {}, a = function (x) { return Array.isArray(x) ? x : []; };
  c.goals = a(o.goals).filter(function (g) { return g && isId(g.id) && typeof g.t === 'string'; }).slice(0, 100).map(function (g) { return { id: g.id, t: str(g.t, 80), done: !!g.done }; });
  c.sessions = a(o.sessions).filter(function (s) { return s && isId(s.id) && typeof s.date === 'string' && typeof s.sujet === 'string'; }).slice(0, 300).map(function (s) {
    if (s.ex && typeof s.ex === 'object') { var e = s.ex; s.ex = { theme: str(e.theme, 120), cat: str(e.cat, 20), T: +e.T || 5, search: +e.search || 0, struct: +e.struct || 0, speak: +e.speak || 0, actual: +e.actual || 0, notes: str(e.notes, 4000), chk: Array.isArray(e.chk) ? e.chk.filter(function (i) { return i >= 0 && i < 4; }).slice(0, 4) : [], xpd: Array.isArray(e.xpd) ? e.xpd.filter(function (i) { return i >= 0 && i < 4; }).slice(0, 4) : [] }; } else delete s.ex;
    s.date = str(s.date, 10); s.sujet = str(s.sujet, 300); if (s.transcript != null) s.transcript = str(s.transcript, 30000); if (s.note != null) s.note = str(s.note, 4000);
    if (s.audioId != null && !isId(s.audioId)) s.audioId = null;
    s.objs = Array.isArray(s.objs) ? s.objs.slice(0, 8).filter(function (o) { return o && typeof o.text === 'string'; }).map(function (o) { return { t: Math.max(0, Math.min(36000, +o.t || 0)), text: str(o.text, 200), kind: str(o.kind, 8), m: str(o.m, 40) }; }) : undefined;
    if (s.stance != null) s.stance = s.stance === 'POUR' || s.stance === 'CONTRE' ? s.stance : undefined; return s;
  });
  c.proofs = a(o.proofs).filter(function (p) { return p && isId(p.id) && typeof p.fait === 'string'; }).slice(0, 1000).map(function (p) {
    return { id: p.id, sujet: str(p.sujet, 120), fait: str(p.fait, 1200), url: str(p.url, 400), tags: str(p.tags, 120), date: str(p.date, 10) || today() };
  });
  c.prep = a(o.prep).filter(function (p) { return p && isId(p.id) && (p.kind === 'debat' || p.kind === 'discours') && p.data && typeof p.data === 'object' && typeof p.topic === 'string'; }).slice(0, 25);
  c.done = {}; if (o.done && typeof o.done === 'object') Object.keys(o.done).slice(0, 500).forEach(function (k) { if (isId(k) && byId(D.lessons, k) && o.done[k]) c.done[k] = true; });
  c.quiz = {}; if (o.quiz && typeof o.quiz === 'object') Object.keys(o.quiz).slice(0, 500).forEach(function (k) { var n = +o.quiz[k]; if (isId(k) && byId(D.lessons, k) && isFinite(n) && n >= 0 && n <= 100) c.quiz[k] = n; });
  c.type = typeof o.type === 'string' && o.type.length < 40 ? o.type : null;
  c.erist = { best: o.erist && isFinite(+o.erist.best) ? Math.max(0, Math.min(99, +o.erist.best)) : 0 };
  c.xp = isFinite(+o.xp) ? Math.max(0, Math.min(1e6, Math.round(+o.xp))) : 0;
  c.days = a(o.days).filter(function (d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d); }).slice(-400);
  c.badges = a(o.badges).filter(function (b) { return typeof b === 'string' && b.length < 60; }).slice(0, 100);
  c.why = typeof o.why === 'string' && o.why.trim() ? o.why.slice(0, 6000) : null;
  c.angles = typeof o.angles === 'string' ? o.angles.slice(0, 6000) : '';
  c.set = { sr: !!(o.set && o.set.sr) };
  c.since = isFinite(+o.since) ? +o.since : 0; c.lastExport = 0;
  return c;
}
function cleanRec(r) {
  if (!r || !isId(r.id) || typeof r.data !== 'string' || r.data.indexOf('data:') !== 0) return null;
  return { id: r.id, name: str(r.name, 60) || 'Enregistrement', date: +r.date || Date.now(), dur: +r.dur || 0, type: str(r.type, 30), sujet: str(r.sujet, 300), mime: str(r.mime, 60), size: +r.size || 0, data: r.data, del: 0 };
}
function parseImport(o) {
  if (!o || typeof o !== 'object') throw new Error('Fichier non reconnu');
  var res = { state: null, recs: [] };
  if (o.app === 'agora' && o.state) res.state = cleanState(o.state);
  else if (o.sessions || o.done || o.proofs || o.goals || o.xp != null || o.prep) res.state = cleanState(o); /* ancien export de l’artifact */
  if (Array.isArray(o.recordings)) res.recs = o.recordings.map(cleanRec).filter(Boolean);
  if (!res.state && !res.recs.length) throw new Error('Ce fichier ne contient ni données Agora ni enregistrements');
  return res;
}
function sig(s) { return [s.date, s.sujet, s.dur, s.type].join('|'); }
function mergeState(inc) {
  var added = { sessions: 0, proofs: 0, goals: 0, lessons: 0, prep: 0 };
  var ids = {}; S.sessions.forEach(function (s) { ids[s.id] = 1; ids[sig(s)] = 1; });
  inc.sessions.forEach(function (s) { if (!ids[s.id] && !ids[sig(s)]) { S.sessions.push(s); added.sessions++; } });
  S.sessions.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); S.sessions = S.sessions.slice(0, 300);
  var pk = {}; S.proofs.forEach(function (p) { pk[p.id] = 1; pk[norm(p.sujet + p.fait + p.url)] = 1; });
  inc.proofs.forEach(function (p) { var k = norm(p.sujet + p.fait + p.url); if (!pk[p.id] && !pk[k]) { S.proofs.push(p); pk[p.id] = 1; pk[k] = 1; added.proofs++; } });
  var gk = {}; S.goals.forEach(function (g) { gk[g.id] = 1; gk[norm(g.t)] = 1; });
  inc.goals.forEach(function (g) { if (!gk[g.id] && !gk[norm(g.t)]) { S.goals.push(g); added.goals++; } });
  var pi = {}; S.prep.forEach(function (p) { pi[p.id] = 1; });
  inc.prep.forEach(function (p) { if (!pi[p.id]) { S.prep.push(p); added.prep++; } }); S.prep = S.prep.slice(0, 25);
  Object.keys(inc.done).forEach(function (k) { if (!S.done[k]) { S.done[k] = true; added.lessons++; } });
  Object.keys(inc.quiz).forEach(function (k) { if (S.quiz[k] == null || inc.quiz[k] > S.quiz[k]) S.quiz[k] = inc.quiz[k]; });
  S.xp = Math.max(S.xp, inc.xp); S.erist.best = Math.max(S.erist.best || 0, inc.erist.best);
  var dd = {}; S.days.concat(inc.days).forEach(function (d) { dd[d] = 1; }); S.days = Object.keys(dd).sort().slice(-120);
  var bb = {}; (S.badges || []).concat(inc.badges).forEach(function (b) { bb[b] = 1; }); S.badges = Object.keys(bb);
  if (!S.type && inc.type) S.type = inc.type;
  
  if (!S.angles && inc.angles) S.angles = inc.angles;
  if (inc.since && (!S.since || inc.since < S.since)) S.since = inc.since;
  return added;
}
function backupNow(reason) {
  var snap = JSON.stringify(S); lsSet('ab_backup_prev', snap);
  return idbPut('bak', { id: 'b' + Date.now(), at: Date.now(), reason: reason, json: snap }).then(function () {
    return idbAll('bak').then(function (l) { l.sort(function (a, b) { return b.at - a.at; }); l.slice(5).forEach(function (b) { idbDel('bak', b.id); }); });
  }).catch(function () {});
}
function importRecs(recs) {
  var n = 0;
  return Promise.all(recs.map(function (r) {
    return idbGet('rec', r.id).then(function (ex) {
      if (ex) return;
      return fetch(r.data).then(function (x) { return x.blob(); }).then(function (b) { var o = { id: r.id, name: r.name, date: r.date, dur: r.dur, type: r.type, sujet: r.sujet, mime: r.mime || b.type, size: b.size, blob: b, del: 0 }; n++; return idbPut('rec', o); });
    });
  })).then(function () { return n; });
}
function exportState() {
  var o = { app: 'agora', format: 2, version: VERSION, exportedAt: new Date().toISOString(), state: S };
  saveFile('agora-donnees-' + today() + '.json', new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' }));
  S.lastExport = Date.now(); persist(); toast('Sauvegarde créée (sans enregistrements audio)');
}
function exportRecs() {
  idbAll('rec').then(function (l) {
    l = l.filter(function (r) { return !r.del; });
    if (!l.length) { toast('Aucun enregistrement à exporter.'); return; }
    var parts = ['{"app":"agora","format":2,"kind":"recordings","exportedAt":"' + new Date().toISOString() + '","recordings":['];
    return Promise.all(l.map(function (r) {
      return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res({ id: r.id, name: r.name, date: r.date, dur: r.dur, type: r.type, sujet: r.sujet, mime: r.mime, size: r.size, data: fr.result }); }; fr.onerror = function () { res(null); }; fr.readAsDataURL(r.blob); });
    })).then(function (all) {
      all = all.filter(Boolean); parts.push(all.map(function (x) { return JSON.stringify(x); }).join(',')); parts.push(']}');
      saveFile('agora-enregistrements-' + today() + '.json', new Blob(parts, { type: 'application/json' })); toast('Fichier des enregistrements créé');
    });
  }).catch(function () { toast('Export des enregistrements impossible.'); });
}
function onImportFile(f) {
  if (!f) return;
  if (f.size > 120 * 1048576) { pwa.msg = 'Fichier trop gros (plus de 120 Mo).'; render(); return; }
  var fr = new FileReader();
  fr.onload = function () {
    try { pwa.imp = { name: f.name, p: parseImport(JSON.parse(fr.result)) }; pwa.msg = ''; }
    catch (e) { pwa.imp = null; pwa.msg = 'Import refusé : ' + (e && e.message || 'fichier invalide') + '. Rien n’a été modifié.'; }
    render();
  };
  fr.onerror = function () { pwa.msg = 'Fichier illisible.'; render(); };
  fr.readAsText(f);
}
function doMerge() {
  var p = pwa.imp && pwa.imp.p; if (!p) return;
  backupNow('avant import').then(function () {
    var added = p.state ? mergeState(p.state) : null;
    if (added) persist();
    return (p.recs.length ? importRecs(p.recs) : Promise.resolve(0)).then(function (n) {
      pwa.imp = null;
      pwa.msg = 'Import terminé' + (added ? ' : ' + added.sessions + ' séance(s), ' + added.proofs + ' preuve(s), ' + added.lessons + ' leçon(s) ajoutée(s)' : '') + (n ? ', ' + n + ' enregistrement(s)' : '') + '. Une copie de sécurité a été faite avant.';
      render();
    });
  }).catch(function () { pwa.msg = 'Import interrompu. Tes données n’ont pas été modifiées.'; render(); });
}
function rollbackImport() {
  idbAll('bak').then(function (l) {
    l.sort(function (a, b) { return b.at - a.at; });
    var raw = l.length ? l[0].json : lsGet('ab_backup_prev');
    if (!raw) { pwa.msg = 'Aucune copie de sécurité disponible.'; render(); return; }
    var cur = JSON.stringify(S);
    var c = cleanState(JSON.parse(raw)); c.lastExport = S.lastExport;
    Object.keys(c).forEach(function (k) { S[k] = c[k]; });
    lsSet('ab_backup_prev', cur); persist(); pwa.msg = 'Retour à la copie de sécurité effectué.'; render();
  }).catch(function () { pwa.msg = 'Retour impossible.'; render(); });
}

/* ---------- rappel de sauvegarde, installation, mise à jour ---------- */
function hasData() { return S.sessions.length || S.proofs.length || S.goals.length || S.xp > 0 || Object.keys(S.done).length; }
function needBackup() {
  if (!hasData()) return false;
  var base = S.lastExport || S.since || 0; if (!base) return false;
  if (lsGet('ab_bk_dismiss') === today()) return false;
  return Date.now() - base > 14 * DAY;
}
function isStandalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent); }
function homeBanners() {
  var h = '';
  if (ex.phase === 'search' || ex.phase === 'struct' || ex.phase === 'speak') {
    var xr = Math.max(0, Math.ceil((ex.endAt - Date.now()) / 1000));
    h += '<button class="card tap banner" data-act="ex-resume"><div class="eyebrow">Recherche express en cours</div><h3>' + esc(ex.theme) + '</h3><p class="muted small" style="margin:4px 0 0">' + (ex.phase === 'search' ? 'Phase 1 · recherche · reste ' + fmt(xr) : ex.phase === 'struct' ? 'Phase 2 · structurer · reste ' + fmt(xr) : 'Phase 3 · à toi d’expliquer') + '. Touche pour reprendre.</p></button>';
  }
  if (pwa.updateReady) h += '<div class="card banner"><b>Nouvelle version prête</b><p class="muted small" style="margin:4px 0 8px">Ton travail est conservé.</p><button class="btn small" data-act="update-now">Mettre à jour</button></div>';
  if (needBackup()) h += '<div class="card banner"><b>Pense à sauvegarder</b><p class="muted small" style="margin:4px 0 8px">Ta dernière sauvegarde date de plus de 14 jours' + (S.lastExport ? ' (' + esc(fmtDay(S.lastExport)) + ')' : ' ou n’a jamais été faite') + '.</p><div class="row"><button class="btn small" data-act="export-data">Sauvegarder maintenant</button><button class="btn small ghost" data-act="bk-later">Plus tard</button></div></div>';
  if (!isStandalone() && lsGet('ab_inst_dismiss') !== '1') {
    if (pwa.installEvt) h += '<div class="card banner"><b>Installer Agora</b><p class="muted small" style="margin:4px 0 8px">Pour l’ouvrir comme une application, même hors ligne.</p><div class="row"><button class="btn small" data-act="install">Installer</button><button class="btn small ghost" data-act="inst-hide">Masquer</button></div></div>';
    else if (isIOS()) h += '<div class="card banner"><b>Installer Agora sur l’iPhone</b><p class="muted small" style="margin:4px 0 8px">Dans Safari : bouton Partager, puis « Sur l’écran d’accueil ».</p><button class="btn small ghost" data-act="inst-hide">Masquer</button></div>';
  }
  return h;
}
function homeDaily() {
  var n = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / DAY), exT = D.exerciseTypes[n % D.exerciseTypes.length], isEx = exT.id === 'express';
  var sj = isEx ? D.themeAll[(n * 7) % D.themeAll.length].t : exT.sujets[n % exT.sujets.length];
  var o = D.orators[n % D.orators.length], wk = Date.now() - 7 * DAY;
  var wkN = S.sessions.filter(function (s) { return new Date(s.date).getTime() > wk; }).length;
  var h = '<button class="mini" data-act="daily-go" data-v="' + esc(exT.id) + '|' + (isEx ? (n * 7) % D.themeAll.length : n % exT.sujets.length) + '"><div class="eyebrow">Défi du jour</div><b>' + esc(exT.nom) + '</b><small>' + esc(sj) + '</small></button>';
  h += '<button class="mini" data-act="orator" data-v="' + esc(o.id) + '"><div class="eyebrow">Orateur du jour</div><b>' + esc(o.nom) + '</b><small>' + esc(o.discours.titre) + '</small></button>';
  var wkH = '<div class="card"><div class="eyebrow">Cette semaine</div><div class="row" style="justify-content:space-around;margin-top:8px"><div class="pil"><b>' + wkN + '</b><span class="small muted">séance' + (wkN > 1 ? 's' : '') + '</span></div><div class="pil"><b>' + streak() + '</b><span class="small muted">jour' + (streak() > 1 ? 's' : '') + ' de suite</span></div><div class="pil"><b>' + S.xp + '</b><span class="small muted">points</span></div></div></div>';
  homeDaily.wk = wkH;
  h = '<div class="two">' + h + '</div>';
  return h;
}
function homeWeek() { return homeDaily.wk || ''; }
function whyHtml() {
  var paras = WHY_DEFAULT;
  return '<div class="card prose"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3>Pourquoi Agora ?</h3></div>' + paras.map(function (p, i) { return '<p' + (i === paras.length - 1 ? ' style="margin:0"' : '') + '>' + mdLite(p.trim()) + '</p>'; }).join('') + '</div>';
}

/* ---------- retour de coach manuel (aucune IA branchée) ---------- */
function coachPrompt(s) {
  var meas = {
    exercice: s.type, sujet: s.sujet, duree_visee_s: s.dur,
    voix: s.sig ? { variation_hauteur_demi_tons: s.sig.pitch && s.sig.pitch.sdSemitones, pauses: s.sig.pauses.count, blancs: s.sig.pauses.blank, fins_montantes_pct: Math.round(s.sig.endings.risingShare * 100), syll_par_s: s.sig.rhythm.syllPerSec } : null,
    texte: s.txt ? { mots: s.txt.words, mots_par_min: s.txt.wpm, tics: s.txt.fillers.total, plan_annonce: s.txt.planAnnounced } : null
  };
  return 'Tu es coach en art oratoire, exigeant et bienveillant. Voici la transcription d’un exercice de prise de parole (en français) et des mesures automatiques. Ne suppose rien sur la voix au-delà des mesures et n’invente aucun chiffre. Réponds en trois parties courtes : un point fort précis, la priorité n°1 à corriger, un exercice de 5 minutes.\n\nMesures : ' + JSON.stringify(meas) + '\n\nTranscription :\n' + (s.transcript || '(aucune)');
}
function coachBox(s) {
  var h = '';
  if (s.audioId) h += '<div class="card stack" id="resAudio" data-aid="' + esc(s.audioId) + '"><h3>Ton enregistrement</h3><div class="rplay"></div></div>';
  h += '<div class="card stack" id="aiBox"><h3>Retour de coach (facultatif)</h3><p class="muted small" style="margin:0">Cette appli n’envoie rien à une IA et ne consomme rien. Si tu veux un avis extérieur, copie le message ci-dessous, colle-le dans l’assistant de ton choix, puis note ici ce que tu en retiens.</p>';
  if (s.ai) h += aiHtml(s.ai);
  h += '<button class="btn ghost small" data-act="coach-copy" data-v="' + esc(s.id) + '">Copier le message pour un coach</button><textarea id="coachNote" placeholder="Ton retour, tes notes de coach…" maxlength="4000">' + esc(s.note || '') + '</textarea><button class="btn small" data-act="coach-save" data-v="' + esc(s.id) + '">Enregistrer la note</button></div>';
  return h;
}

/* ---------- PREUVES (bibliothèque locale) ---------- */
function vProofs() {
  var pe = pwa.proofEdit ? byId(S.proofs, pwa.proofEdit) : null;
  var h = '<div class="top"><h1>Preuves</h1></div><div class="stack">';
  h += '<div class="callout info">Cette appli ne cherche pas sur internet. Tu gardes ici tes faits, chiffres et citations, avec leur source et la date de vérification. Ajoute-les à la main ou importe un fichier.</div>';
  h += '<div class="card stack"><h3>Ma bibliothèque <span class="muted small">(' + S.proofs.length + ')</span></h3><input type="search" id="pSearch" placeholder="Chercher un mot, un sujet, une source…" value="' + esc(pwa.proofFilter) + '" autocomplete="off"><div id="pList" class="stack"></div></div>';
  h += '<div class="card stack"><h3>' + (pe ? 'Modifier la preuve' : 'Ajouter une preuve') + '</h3>';
  h += '<input type="text" id="pSujet" placeholder="Sujet (ex. luxe durable)" maxlength="120" value="' + esc(pe ? pe.sujet : (pwa.prefill || '')) + '"><textarea id="pFait" placeholder="Fait, chiffre ou citation" style="min-height:80px" maxlength="1200">' + esc(pe ? pe.fait : '') + '</textarea><input type="text" id="pUrl" placeholder="Source (lien ou référence)" maxlength="400" value="' + esc(pe ? pe.url : '') + '"><input type="text" id="pTags" placeholder="Mots-clés, séparés par des virgules" maxlength="120" value="' + esc(pe ? pe.tags || '' : '') + '"><label class="small muted">Vérifié le<input type="date" id="pDate" value="' + esc(pe ? pe.date : today()) + '"></label>';
  h += '<div class="row"><button class="btn small" data-act="proof-add">' + (pe ? 'Enregistrer les changements' : 'Enregistrer') + '</button>' + (pe ? '<button class="btn small ghost" data-act="proof-cancel">Annuler</button>' : '') + '</div></div>';
  h += '<div class="card stack"><h3>Importer des preuves</h3><p class="muted small" style="margin:0">Fichier .txt, .md, .csv ou .json. Une preuve par ligne, au format <code>Sujet | Fait | Source</code>. Les PDF ne sont pas lus : copie le texte utile dans un .txt.</p><label class="btn ghost small" style="cursor:pointer;align-self:flex-start">Choisir un fichier<input type="file" id="proofFile" accept=".txt,.md,.csv,.json,text/plain,application/json" hidden></label><div class="small" id="proofMsg">' + esc(pwa.msg && view.tab === 'proofs' ? pwa.msg : '') + '</div></div>';
  h += '<div class="card stack"><h3>Brief de recherche</h3><p class="muted small" style="margin:0">Génère un message à coller dans l’assistant de ton choix (avec recherche web), puis rapporte ici les références vérifiées.</p><input type="text" id="topicIn" placeholder="Ex. : le luxe durable en Europe" value="' + esc(proofTopic) + '" maxlength="120"><div class="row"><button class="btn" data-act="brief">Générer le brief</button><button class="btn ghost" data-act="angles-copy">Copier : pistes d’arguments</button></div><div id="briefOut"></div></div>';
  h += '<div class="card stack"><h3>Pistes d’arguments (notes)</h3><textarea id="anglesNote" placeholder="Colle ou écris ici les angles à creuser…" maxlength="6000">' + esc(S.angles || '') + '</textarea><button class="btn small" data-act="angles-save">Enregistrer les notes</button></div>';
  return h + '</div>';
}
function proofItemHtml(p) {
  var link = /^https?:\/\//i.test(p.url) ? '<a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">' + esc(p.url) + '</a>' : esc(p.url || 'sans source');
  return '<div class="metric" style="align-items:flex-start"><span style="min-width:0;overflow-wrap:anywhere"><b>' + esc(p.sujet || 'Sans sujet') + '</b><br>' + esc(p.fait) + '<br><span class="small muted">' + link + ' · vérifié le ' + esc(p.date) + '</span>' + (p.tags ? '<br>' + p.tags.split(',').map(function (t) { return t.trim() ? '<span class="pill">' + esc(t.trim()) + '</span>' : ''; }).join(' ') : '') + '</span><span class="col"><button class="chip" data-act="proof-edit" data-v="' + esc(p.id) + '">Modifier</button><button class="chip" data-act="proof-del" data-v="' + esc(p.id) + '" aria-label="Supprimer">Supprimer</button></span></div>';
}
function fillProofList() {
  var box = byIdEl('pList'); if (!box) return;
  var words = norm(pwa.proofFilter).split(/\s+/).filter(Boolean);
  var l = S.proofs.filter(function (p) { var t = norm([p.sujet, p.fait, p.url, p.tags].join(' ')); return words.every(function (w) { return t.indexOf(w) >= 0; }); });
  box.innerHTML = l.length ? l.map(proofItemHtml).join('') : '<p class="muted small" style="margin:0">' + (S.proofs.length ? 'Aucun résultat pour cette recherche.' : 'Aucune preuve pour l’instant. Ajoute un fait, sa source et la date où tu l’as vérifié.') + '</p>';
}
function importProofsText(name, text) {
  var out = [];
  if (/\.json$/i.test(name)) {
    var j = JSON.parse(text);
    if (j && j.app === 'agora' && j.state) j = j.state.proofs; else if (j && j.proofs) j = j.proofs;
    if (!Array.isArray(j)) throw new Error('JSON sans liste de preuves');
    j.forEach(function (p) { if (p && typeof p.fait === 'string') out.push({ sujet: str(p.sujet, 120), fait: str(p.fait, 1200), url: str(p.url || p.source, 400), tags: str(p.tags, 120), date: str(p.date, 10) }); });
  } else {
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim(); if (!line || line.length < 4) return;
      var sep = line.indexOf('|') >= 0 ? '|' : line.indexOf('\t') >= 0 ? '\t' : line.indexOf(';') >= 0 ? ';' : null;
      var p = sep ? line.split(sep).map(function (x) { return x.trim(); }) : [name.replace(/\.\w+$/, ''), line, ''];
      if (p.length === 2) p = [p[0], p[1], ''];
      if (p[1]) out.push({ sujet: str(p[0], 120), fait: str(p[1], 1200), url: str(p[2], 400), tags: str(p[3], 120), date: '' });
    });
  }
  return out.slice(0, 500);
}

/* ---------- RÉGLAGES ---------- */
function themePref() { return lsGet('ab_theme') || 'dark'; }
function applyTheme(p) { var r = document.documentElement; if (p === 'light' || p === 'dark') r.setAttribute('data-theme', p); else r.removeAttribute('data-theme'); try { var m = document.querySelector('meta[name=theme-color]'); } catch (e) {} }
function vSettings() {
  var tp = themePref();
  var h = '<div class="top"><div><div class="eyebrow">Agora · by Stephen</div><h1>Réglages</h1></div><button class="btn small ghost" data-act="back">Fermer</button></div><div class="stack">';
  if (pwa.msg && view.tab === 'settings') h += '<div class="callout" role="status">' + esc(pwa.msg) + '</div>';
  h += '<div class="card stack"><h3>Tes données</h3><p class="muted small" style="margin:0">Tout est gardé sur ton appareil, rien n’est envoyé sur internet. Dernière sauvegarde : <b>' + (S.lastExport ? esc(fmtDay(S.lastExport)) : 'jamais') + '</b>.</p>';
  h += '<div class="row"><button class="btn small" data-act="export-data">Sauvegarder mes données</button><button class="btn small ghost" data-act="export-recs">Sauvegarder les enregistrements</button></div>';
  h += '<p class="muted small" style="margin:0">La sauvegarde des données est légère (sans audio). Les enregistrements ont leur propre fichier, plus lourd.</p><hr class="hr">';
  h += '<label class="btn ghost small" style="cursor:pointer;align-self:flex-start">Ajouter depuis un fichier<input type="file" id="impFile" accept=".json,application/json" hidden></label>';
  h += '<p class="muted small" style="margin:0">Fusionne un fichier de sauvegarde (ou l’ancien export de l’artifact) avec ce que tu as déjà, sans doublons. Rien n’est supprimé.</p>';
  if (pwa.imp) {
    var p = pwa.imp.p, s = p.state;
    h += '<div class="callout info"><b>' + esc(pwa.imp.name) + '</b><br>' + (s ? s.sessions.length + ' séance(s), ' + s.proofs.length + ' preuve(s), ' + Object.keys(s.done).length + ' leçon(s) terminée(s), ' + s.xp + ' pts' : 'aucune donnée de progression') + (p.recs.length ? '<br>' + p.recs.length + ' enregistrement(s)' : '') + '<div class="row" style="margin-top:8px"><button class="btn small" data-act="imp-merge">Fusionner</button><button class="btn small ghost" data-act="imp-cancel">Annuler</button></div></div>';
  }
  h += '<button class="btn small ghost" style="align-self:flex-start" data-act="imp-rollback">Revenir à la copie de sécurité d’avant import</button>';
  h += '<hr class="hr"><div class="small" id="stoInfo">Calcul de l’espace utilisé…</div><div class="row"><button class="btn small ghost" data-act="persist-ask">Protéger le stockage</button></div><p class="muted small" style="margin:0">Sur iPhone, installe l’appli sur l’écran d’accueil : Safari peut effacer les données d’un site rarement ouvert, pas celles d’une appli installée.</p></div>';
  h += '<div class="card stack"><h3>Corbeille (24 h)</h3><p class="muted small" style="margin:0">Ce que tu supprimes (enregistrement, preuve, séance, progression d’une leçon) reste ici 24 h avant d’être effacé pour de bon.</p><div id="trashList" class="stack"></div></div>';
  h += '<div class="card stack"><h3>Apparence</h3><div class="row">' + [['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']].map(function (x) { return '<button class="chip' + (tp === x[0] ? ' on' : '') + '" data-act="theme-set" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
  h += '<div class="card stack"><h3>Voix et transcription</h3><p class="muted small" style="margin:0">L’analyse de ta voix (hauteur, volume, pauses, rythme) est faite <b>sur ton téléphone</b> : l’audio ne quitte pas l’appareil. Pour analyser tes mots, tu écris ou colles la transcription.</p><label class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:10px"><input type="checkbox" data-act="sr-toggle"' + (S.set && S.set.sr ? ' checked' : '') + (SR_API ? '' : ' disabled') + ' style="margin-top:4px"><span class="small"><b>Transcription automatique (en ligne)</b><br><span class="muted">Optionnelle. Elle utilise le service de reconnaissance vocale de ton navigateur, qui envoie le son à des serveurs distants. ' + (SR_API ? 'Désactivée par défaut.' : 'Non disponible sur ce navigateur.') + '</span></span></label></div>';
  h += '<div class="card stack"><h3>Application</h3>';
  h += m('Version', 'v' + VERSION + ' · ' + esc(BUILD)) + m('Hors ligne', pwa.offlineReady ? 'prêt' : (('serviceWorker' in navigator) ? 'préparation…' : 'non disponible'), pwa.offlineReady ? 'tag-ok' : '') + m('Installée', isStandalone() ? 'oui' : 'non');
  h += '<div class="row">' + (pwa.updateReady ? '<button class="btn small" data-act="update-now">Mettre à jour maintenant</button>' : '<button class="btn small ghost" data-act="update-check">Rechercher une mise à jour</button>') + (pwa.installEvt && !isStandalone() ? '<button class="btn small" data-act="install">Installer</button>' : '') + '</div>';
  h += '<p class="muted small" style="margin:0">Mes données ne sont jamais touchées par une mise à jour.</p></div>';
  var cin = function (id, ph) { return '<input id="' + id + '" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="' + ph + '" style="font-size:16px;letter-spacing:.3em;text-align:center">'; };
  h += '<div class="card stack"><h3>Remettre à zéro</h3><p class="muted small" style="margin:0">Efface sur cet appareil toute ta progression : séances, points, leçons faites, objectifs, preuves, préparations et enregistrements. Ton accès et ton thème restent. Il faut ton code personnel pour valider.</p>' + (pwa.msgCode ? '<p class="small" style="margin:0;color:var(--gold)">' + pwa.msgCode + '</p>' : '') + (pwa.resetAsk ? '<p class="small" style="margin:0"><b>Code bon. Tout effacer ? Cette action est définitive.</b></p><div class="row"><button class="btn small" data-act="reset-yes">Oui, tout effacer</button><button class="btn small ghost" data-act="reset-no">Non, garder</button></div>' : (codeHas() ? cin('cdIn', 'Ton code') + '<button class="btn small ghost" data-act="reset-ask">Valider avec mon code</button>' : '<p class="small" style="margin:0">Crée d’abord ton code personnel (4 à 8 chiffres). Retiens-le : il est propre à toi et n’est pas récupérable.</p>' + cin('cdNew', 'Nouveau code') + cin('cdNew2', 'Répète le code') + '<button class="btn small" data-act="code-set">Enregistrer mon code</button>')) + '</div>';
  h += '<div class="card stack"><h3>À propos</h3><p class="small" style="margin:0">Agora, l’art oratoire · <i>by Stephen</i>. Usage personnel : pas de compte, pas de paiement, aucune clé, aucun suivi. Polices : Dancing Script, DM Sans et Fraunces (licence OFL), hébergées dans l’appli.</p></div>';
  return h + '</div>';
}
function fillSettings() {
  avisCard();
  var s = byIdEl('stoInfo');
  if (s) {
    var txt = function (u, q, rs, rc) { s.innerHTML = 'Espace utilisé : <b>' + fmtBytes(u) + '</b>' + (q ? ' sur ' + fmtBytes(q) + ' disponibles' : '') + ' · enregistrements : <b>' + rc + '</b> (' + fmtBytes(rs) + ') · protection : <b>' + (pwa.persisted === true || lsGet('ab_persist') === '1' ? 'oui' : pwa.persisted === false ? 'non accordée' : 'inconnue') + '</b>'; };
    idbAll('rec').then(function (l) { l = l.filter(function (r) { return !r.del; }); var rs = l.reduce(function (a, r) { return a + (r.size || 0); }, 0); if (navigator.storage && navigator.storage.estimate) return navigator.storage.estimate().then(function (e) { txt(e.usage, e.quota, rs, l.length); }); txt(rs, 0, rs, l.length); }).catch(function () { s.textContent = 'Espace utilisé : indisponible sur ce navigateur.'; });
  }
  var t = byIdEl('trashList');
  if (t) Promise.all([idbAll('trash'), idbAll('rec')]).then(function (r) {
    var items = r[0].map(function (x) { return { id: x.id, at: x.at, label: ({ proof: 'Preuve', session: 'Séance', lesson: 'Leçon' }[x.kind] || 'Élément') + ' · ' + x.label, act: 'trash-restore' }; })
      .concat(r[1].filter(function (x) { return x.del; }).map(function (x) { return { id: x.id, at: x.del, label: 'Enregistrement · ' + x.name, act: 'trash-restore-rec' }; }));
    items.sort(function (a, b) { return b.at - a.at; });
    t.innerHTML = items.length ? items.map(function (x) { var left = Math.max(0, Math.ceil((x.at + DAY - Date.now()) / 3600000)); return '<div class="metric"><span style="min-width:0;overflow-wrap:anywhere">' + esc(x.label) + '<br><span class="small muted">encore ' + left + ' h</span></span><button class="chip" data-act="' + x.act + '" data-v="' + esc(x.id) + '">Restaurer</button></div>'; }).join('') : '<p class="muted small" style="margin:0">La corbeille est vide.</p>';
  }).catch(function () { t.innerHTML = '<p class="muted small" style="margin:0">Corbeille indisponible.</p>'; });
}


/* ---------- coque visuelle : barre du haut épinglée + bulle d'exercice en cours ---------- */
function isDarkNow() { var t = themePref(); if (t === 'dark') return true; if (t === 'light') return false; try { return window.matchMedia('(prefers-color-scheme:dark)').matches; } catch (e) { return true; } }
function shellTitle() {
  if (view.tab === 'studio' && !view.sub && st.screen === 'list' && st.exGroup) { var g0 = (D.exerciseGroups || []).filter(function (g) { return g.id === st.exGroup; })[0]; if (g0) return g0.nom; }
  if (view.tab === 'orators' && view.sub && view.sub !== 'type') { var o0 = byId(D.orators, view.sub); if (o0) return o0.nom; }
  if (view.tab === 'settings') return 'Réglages';
  for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === view.tab) return view.tab === 'home' ? 'Agora' : TABS[i][1];
  return 'Agora';
}
function pwaShell() {
  var el = document.getElementById('top0');
  if (!el) { el = document.createElement('div'); el.id = 'top0'; document.body.insertBefore(el, document.body.firstChild); document.body.classList.add('hastop'); }
  var home = view.tab === 'home' && !view.sub;
  el.className = home ? 'ishome' : '';
  el.innerHTML = (home ? '<span class="tlogo">' + LOGO + '</span><b class="tt tbrand">Agora<small>by Stephen</small></b>' : '<button class="tb" data-act="topback" aria-label="Retour">‹</button><b class="tt">' + esc(shellTitle()) + '</b>') +
    '<span class="tw" aria-hidden="true">' + Array.from({length:14},function(_,i){return '<i style="animation-delay:'+((i*80)%900)+'ms;--h:'+(6+Math.round(Math.abs(Math.sin(i*.7))*18))+'px"></i>';}).join('') + '</span>' +
    (home ? '<button class="tb" data-act="settings" aria-label="Réglages">⚙</button>' : '') + '<button class="tb" data-act="theme-toggle" aria-label="Changer le thème">' + (isDarkNow() ? '☀' : '☾') + '</button>';
  shellBubble();
  shellBanner();
  shellFx(); setTimeout(shellFx, 60);
}

var BAN = {
  studio: ['Ton atelier', 'Ici tu t’entraînes : parle à voix haute, filme-toi ou choisis un exercice. Chaque séance dure 1 à 3 minutes.'],
  course: ['Apprendre', '12 modules, du souffle à la persuasion. Lis une leçon, puis mets-la en pratique tout de suite.'],
  orators: ['S’inspirer', 'Des discours qui ont marqué l’histoire, à lire au prompteur pour sentir comment ils sont construits.'],
  prep: ['Avant de parler', 'Donne ton thème : l’appli te propose une trame claire avec les angles à remplir.'],
  proofs: ['Tes sources', 'Garde ici tes faits, chiffres et citations, avec leur source et leur date de vérification.'],
  settings: ['Réglages', 'Tes données, ton apparence et l’application.']
};
function shellBanner() {
  var app = document.getElementById('app'); if (!app) return;
  var o = app.querySelector('.pgh0'); if (o) o.remove();
  var b = BAN[view.tab];
  if (view.tab === 'orators' && view.sub && view.sub !== 'type') { var o1 = byId(D.orators, view.sub); if (o1) b = [o1.epoque + ' · ' + o1.lieu, 'Lis ce discours au prompteur, puis repère la technique qui le rend mémorable.']; else return; } else if (!b || view.sub) return;
  if (view.tab === 'studio' && st.screen === 'list' && st.exGroup) { var g1 = (D.exerciseGroups || []).filter(function (g) { return g.id === st.exGroup; })[0]; if (g1) b = ['Catégorie', g1.d + ' Touche un exercice pour le lancer.']; }
  var d = document.createElement('div'); d.className = 'pgh0'; d.innerHTML = '<div class="eyebrow">' + esc(b[0]) + '</div><p>' + esc(b[1]) + '</p>';
  app.insertBefore(d, app.firstChild); shellScroll();
}
var _enterKey = '';
function shellEnter() { try { var k = [view.tab, st.screen, st.exGroup, view.sub, st.type, st.mode === undefined ? '' : ''].join('|'); if (k !== _enterKey) { _enterKey = k; var a = document.getElementById('app'); if (a) { a.classList.remove('enter'); void a.offsetWidth; a.classList.add('enter'); setTimeout(function () { a.classList.remove('enter'); }, 450); } } } catch (e) {} }
function shellScroll() { var d = document.querySelector('#app .pgh0'); if (d) d.classList.remove('sm'); }
window.addEventListener('scroll', function () { try { shellScroll(); } catch (e) {} }, { passive: true });

function shellFx() {
  document.querySelectorAll('.exgcs').forEach(function (el) {
    var top = window.innerHeight * .45, er = el.getBoundingClientRect();
    [].forEach.call(el.children, function (k) {
      var mid = er.top + k.offsetTop + k.offsetHeight / 2, d = Math.max(-2, Math.min(2, (mid - top) / (k.offsetHeight + 12))), a = Math.min(1, Math.abs(d));
      k.style.transform = 'translateX(' + (a * 14).toFixed(1) + 'px) scale(' + (1 - a * .06).toFixed(3) + ')'; k.style.opacity = (1 - a * .5).toFixed(2); k.classList.toggle('cur', a < .5);
    });
  });
  document.querySelectorAll('.exlist').forEach(cfFx);
}
function cfFx(el) {
  if (!el._i && el.children.length) { el._i = 1; var k0 = el.children[0].getBoundingClientRect(), e0 = el.getBoundingClientRect(); el.scrollLeft += (k0.left + k0.width / 2) - (e0.left + e0.width / 2); }
  var c0 = el.scrollLeft + el.clientWidth / 2;
  [].forEach.call(el.children, function (k) {
    var c = k.offsetLeft + k.offsetWidth / 2, d = Math.max(-2, Math.min(2, (c - c0) / k.offsetWidth)), a = Math.min(1, Math.abs(d));
    k.style.transform = 'perspective(900px) translateZ(' + (-a * 70) + 'px) rotateY(' + (-d * 34).toFixed(1) + 'deg) scale(' + (1 - a * .1).toFixed(3) + ')'; k.style.opacity = (1 - a * .4).toFixed(2); k.style.zIndex = String(10 - Math.round(a * 5)); k.classList.toggle('cur', a < .5);
  });
}
window.addEventListener('scroll', function () { try { requestAnimationFrame(shellFx); } catch (e) {} }, { passive: true });
document.addEventListener('scroll', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('exlist')) requestAnimationFrame(function () { cfFx(t); }); }, true);
window.addEventListener('resize', function () { try { shellFx(); } catch (e) {} });
function exLive() { return typeof ex !== 'undefined' && ex.phase && ex.phase !== 'setup' && !(view.tab === 'studio' && st.type === 'express' && !view.sub); }
function shellBubble() {
  var b = document.getElementById('bub0');
  if (!exLive()) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'bub0'; b.setAttribute('data-act', 'ex-resume'); b.type = 'button'; document.body.appendChild(b); }
  var lab = ex.phase === 'search' ? 'Recherche' : ex.phase === 'struct' ? 'Structurer' : 'Expliquer';
  var rem = (ex.phase === 'search' || ex.phase === 'struct') ? Math.max(0, Math.ceil((ex.endAt - Date.now()) / 1000)) : null;
  b.innerHTML = '<span class="bd"></span><span><b>' + lab + '</b><small>' + (rem === null ? 'Reprendre' : fmt(rem) + ' · Reprendre') + '</small></span>';
}
setInterval(function () { try { if (document.getElementById('bub0') || exLive()) shellBubble(); } catch (e) {} }, 1000);
function shellBack() {
  var b = document.querySelector('#app .top [data-act="back"], #app .back');
  if (b) { b.click(); return; }
  go('home');
}

/* ---------- après chaque affichage ---------- */
function pwaAfterRender() {
  shellEnter(); setTimeout(function () { try { shellFx(); } catch (e) {} }, 30);
  try { document.body.classList.toggle('sess', view.tab === 'studio' && !view.sub && st.screen === 'ex' && st.type !== 'express'); } catch (e) {}
  try { pwaShell(); } catch (e) { errLog.push('shell: ' + (e && e.message)); }
  if (pwa.updPending && !st.rec && !st.timerOn && !st.busy) updShow();
  try {
    if (view.tab === 'studio') { if (!view.sub) refreshLib(); else { var ra = byIdEl('resAudio'); if (ra) playInto(ra.querySelector('.rplay'), ra.getAttribute('data-aid')); } }
    if (view.tab === 'proofs') {
      fillProofList();
      var ps = byIdEl('pSearch'); if (ps) ps.oninput = function () { pwa.proofFilter = ps.value; fillProofList(); };
      var pf = byIdEl('proofFile'); if (pf) pf.onchange = function () {
        var f = pf.files && pf.files[0]; if (!f) return; var fr = new FileReader();
        fr.onload = function () {
          try {
            var list = importProofsText(f.name, String(fr.result)), pk = {}; S.proofs.forEach(function (p) { pk[norm(p.sujet + p.fait + p.url)] = 1; });
            var n = 0; list.forEach(function (p) { var k = norm(p.sujet + p.fait + p.url); if (!pk[k]) { pk[k] = 1; S.proofs.push({ id: uid() + n, sujet: p.sujet, fait: p.fait, url: p.url, tags: p.tags, date: p.date || today() }); n++; } });
            persist(); pwa.msg = n + ' preuve(s) importée(s)' + (list.length - n ? ', ' + (list.length - n) + ' déjà présente(s)' : '') + '.'; render();
          } catch (e) { var pm = byIdEl('proofMsg'); if (pm) pm.textContent = 'Import refusé : ' + (e && e.message || 'fichier invalide'); }
        };
        fr.readAsText(f);
      };
    }
    if (view.tab === 'settings') {
      fillSettings();
      var imf = byIdEl('impFile'); if (imf) imf.onchange = function () { onImportFile(imf.files && imf.files[0]); };
    }
  } catch (e) { errLog.push('afterRender: ' + (e && e.message)); }
}

/* ---------- actions ---------- */
function pwaAct(act, v, el, ev) {
  switch (act) {
    case 'code-set': var c1 = (byIdEl('cdNew') || {}).value || '', c2 = (byIdEl('cdNew2') || {}).value || '';
      if (!/^\d{4,8}$/.test(c1)) pwa.msgCode = 'Le code doit faire 4 à 8 chiffres.'; else if (c1 !== c2) pwa.msgCode = 'Les deux codes ne sont pas identiques.'; else { try { localStorage.setItem('ab_code', codeHash(c1)); } catch (e) {} pwa.msgCode = 'Code enregistré. Garde-le précieusement.'; }
      render(); return true;
    case 'reset-ask': if (codeOk((byIdEl('cdIn') || {}).value)) { pwa.resetAsk = true; pwa.msgCode = ''; } else pwa.msgCode = 'Code incorrect.'; render(); return true;
    case 'reset-no': pwa.resetAsk = false; pwa.msgCode = ''; render(); return true;
    case 'reset-yes':
      if (!pwa.resetAsk) return true;
      try { var keep = { ab_em: 1, ab_tok: 1, ab_ok: 1, ab_theme: 1, ab_dev: 1, ab_code: 1, ab_codeask: 1 }; Object.keys(localStorage).forEach(function (k) { if (!keep[k] && /^(ab_|agt_)/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
      try { indexedDB.deleteDatabase('agora_b_db'); } catch (e) {}
      pwa.resetAsk = false; setTimeout(function () { location.reload(); }, 300); return true;
    case 'settings': pwa.msg = ''; go('settings'); return true;
    case 'topback': shellBack(); return true;
    case 'theme-toggle': var nt = isDarkNow() ? 'light' : 'dark'; lsSet('ab_theme', nt); applyTheme(nt); pwaShell(); return true;
    case 'theme-set': lsSet('ab_theme', v); applyTheme(v); render(); return true;
    case 'sr-toggle': S.set = S.set || {}; S.set.sr = !!el.checked; persist(); return true;
    case 'install': if (pwa.installEvt) { pwa.installEvt.prompt(); pwa.installEvt.userChoice.then(function () { pwa.installEvt = null; render(); }); } return true;
    case 'inst-hide': lsSet('ab_inst_dismiss', '1'); render(); return true;
    case 'bk-later': lsSet('ab_bk_dismiss', today()); render(); return true;
    case 'avis-send': avisSend(); return true;
    case 'update-check': swCheck(); return true;
    case 'update-now': swApply(); return true;
    case 'export-data': exportState(); if (view.tab === 'home' || view.tab === 'settings') setTimeout(render, 50); return true;
    case 'export-recs': exportRecs(); return true;
    case 'imp-merge': doMerge(); return true;
    case 'imp-cancel': pwa.imp = null; render(); return true;
    case 'imp-rollback': rollbackImport(); return true;
    case 'persist-ask': persistAsk(false); return true;
    case 'rec-play': playInto(el.closest('.ritem').querySelector('.rplay'), v); return true;
    case 'rec-ren':
      var nm = el.closest('.ritem').querySelector('.rname'); var cur = nm.querySelector('b').textContent;
      nm.textContent = ''; var inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 60; inp.value = cur; inp.className = 'rn';
      var ok = document.createElement('button'); ok.className = 'chip'; ok.textContent = 'OK'; ok.setAttribute('data-act', 'rec-ren-ok'); ok.setAttribute('data-v', v);
      nm.appendChild(inp); nm.appendChild(ok); inp.focus(); return true;
    case 'rec-ren-ok':
      var ni = el.closest('.rname').querySelector('input').value.trim().slice(0, 60);
      idbGet('rec', v).then(function (r) { if (!r || !ni) return; r.name = ni; return idbPut('rec', r); }).then(refreshLib); return true;
    case 'rec-dl': idbGet('rec', v).then(function (r) { if (r) saveFile(safeName(r.name) + '.' + extFor(r.mime), r.blob); }); return true;
    case 'rec-del': idbGet('rec', v).then(function (r) { if (!r) return; r.del = Date.now(); return idbPut('rec', r); }).then(function () { toast('Placé dans la corbeille (24 h)'); refreshLib(); }); return true;
    case 'rec-keep': if (st.blob) pwaSaveRec(st.blob, st.audioLen); return true;
    case 'trash-restore': trashRestore(v); return true;
    case 'trash-restore-rec': trashRestoreRec(v); return true;
    case 'proof-add':
      var su = byIdEl('pSujet').value.trim(), fa = byIdEl('pFait').value.trim(), ur = byIdEl('pUrl').value.trim(), tg = byIdEl('pTags').value.trim(), dt = byIdEl('pDate').value || today();
      if (!fa) { toast('Écris le fait ou le chiffre à garder.'); return true; }
      if (pwa.proofEdit) { var pe = byId(S.proofs, pwa.proofEdit); if (pe) { pe.sujet = su; pe.fait = fa; pe.url = ur; pe.tags = tg; pe.date = dt; } pwa.proofEdit = null; }
      else S.proofs.unshift({ id: uid(), sujet: su, fait: fa, url: ur, tags: tg, date: dt });
      pwa.prefill = ''; persist(); toast('Preuve enregistrée'); render(); return true;
    case 'proof-edit': pwa.proofEdit = v; render(); window.scrollTo(0, document.body.scrollHeight); return true;
    case 'proof-cancel': pwa.proofEdit = null; render(); return true;
    case 'proof-del':
      var pd = byId(S.proofs, v); if (pd) { trashPut('proof', pd.sujet || pd.fait.slice(0, 40), pd); S.proofs = S.proofs.filter(function (x) { return x.id !== v; }); persist(); toast('Placée dans la corbeille (24 h)'); render(); } return true;
    case 'sess-del':
      var sd = byId(S.sessions, v); if (sd) { trashPut('session', sd.date + ' · ' + sd.sujet, sd); S.sessions = S.sessions.filter(function (x) { return x.id !== v; }); persist(); toast('Séance placée dans la corbeille (24 h)'); view = { tab: 'home', sub: null }; render(); } return true;
    case 'lesson-reset': trashPut('lesson', v, { id: v, done: !!S.done[v], quiz: S.quiz[v] != null ? S.quiz[v] : null }); delete S.done[v]; delete S.quiz[v]; quizState = null; persist(); toast('Progression de la leçon mise de côté (24 h)'); render(); return true;
    case 'coach-copy': var cs = byId(S.sessions, v); if (cs) copyText(coachPrompt(cs), el); return true;
    case 'coach-save': var cs2 = byId(S.sessions, v); if (cs2) { cs2.note = byIdEl('coachNote').value.slice(0, 4000); persist(); toast('Note enregistrée'); } return true;
    case 'angles-copy':
      var ti = byIdEl('topicIn'); proofTopic = ti ? ti.value.trim() : ''; if (!proofTopic) { toast('Écris d’abord un sujet.'); return true; }
      copyText('Sujet de discours : « ' + proofTopic + ' ». Propose 4 angles d’argumentation en français. Pour chacun : l’angle, et le type de preuve à aller chercher avec l’endroit où la trouver. N’invente aucun chiffre ni aucune source.', el); return true;
    case 'angles-save': S.angles = byIdEl('anglesNote').value.slice(0, 6000); persist(); toast('Notes enregistrées'); return true;
    case 'daily-go': var dv = v.split('|'), dt2 = byId(D.exerciseTypes, dv[0]); if (dt2 && dt2.id === 'express') { if (ex.phase === 'setup') { var th = D.themeAll[+dv[1] % D.themeAll.length]; ex.theme = th.t; ex.themeCat = th.c; exSave(); } st.screen = 'ex'; st.type = 'express'; st.sujet = ex.theme; if (ex.phase === 'speak') exEnterSpeak(); go('studio'); } else if (dt2) { st.screen = 'ex'; st.type = dt2.id; if (D.durations.indexOf(st.dur) < 0) st.dur = 60; st.sujet = dt2.sujets[+dv[1] % dt2.sujets.length]; go('studio'); } return true;
  }
  return false;
}

/* ---------- service worker, installation, accès ---------- */
function swInit() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(function (reg) {
    pwa.swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) { pwa.updateReady = true; updShow(); }
    try { if (navigator.onLine !== false) reg.update().catch(function () {}); } catch (e) {}
    reg.addEventListener('updatefound', function () {
      var w = reg.installing; if (!w) return;
      w.addEventListener('statechange', function () {
        if (w.state === 'installed' && navigator.serviceWorker.controller) { pwa.updateReady = true; updShow(); if (view.tab === 'home' || view.tab === 'settings') render(); }
      });
    });
  }).catch(function () {});
  navigator.serviceWorker.ready.then(function () { pwa.offlineReady = true; if (view.tab === 'settings') render(); });
  navigator.serviceWorker.addEventListener('controllerchange', function () { if (pwa.wantReload) { pwa.wantReload = false; location.reload(); } });
}
function swCheck() {
  if (!pwa.swReg) { pwa.msg = 'Mises à jour non disponibles sur ce navigateur.'; render(); return; }
  pwa.swReg.update().then(function () {
    setTimeout(function () { pwa.msg = pwa.updateReady || pwa.swReg.waiting ? 'Une nouvelle version est prête.' : 'Tu as déjà la dernière version.'; if (pwa.swReg.waiting) pwa.updateReady = true; render(); }, 1200);
  }).catch(function () { pwa.msg = 'Vérification impossible (hors ligne ?).'; render(); });
}
function updShow() {
  if (!pwa.updateReady || pwa.updDismissed || byIdEl('updScreen')) return;
  if (st.rec || st.timerOn || st.busy) { pwa.updPending = true; return; }
  pwa.updPending = false;
  var d = document.createElement('div'); d.id = 'updScreen'; d.className = 'updscreen'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'updT');
  d.innerHTML = '<div class="updbox"><svg class="updico" viewBox="0 0 64 64" width="84" height="84" aria-hidden="true"><path d="M52 32a20 20 0 1 1-6-14.2" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M48 8v12H36" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    + '<h1 id="updT">Mise à jour disponible</h1><p>Une nouvelle version d’Agora est prête.<br>Tes données restent sur ton téléphone, rien n’est perdu.</p>'
    + '<button class="updgo" id="updGo" type="button">Mettre à jour maintenant</button><button class="updlater" id="updLater" type="button">Plus tard</button><div class="updby">Agora · by Stephen</div></div>';
  document.body.appendChild(d);
  byIdEl('updGo').onclick = function () { this.disabled = true; this.textContent = 'Mise à jour…'; swApply(); };
  byIdEl('updLater').onclick = function () { pwa.updDismissed = true; var e = byIdEl('updScreen'); if (e && e.parentNode) e.parentNode.removeChild(e); };
  try { byIdEl('updGo').focus(); } catch (e) {}
}
function swApply() {
  var w = pwa.swReg && pwa.swReg.waiting; if (!w) { location.reload(); return; }
  pwa.wantReload = true; w.postMessage({ type: 'SKIP_WAITING' });
}
function showLock(msg) {
  var d = document.createElement('div'); d.className = 'lock'; d.setAttribute('role', 'alertdialog');
  var b = document.createElement('div'); b.className = 'lockbox';
  var h = document.createElement('h2'); h.textContent = 'Une erreur est survenue'; var p = document.createElement('p'); p.textContent = 'Veuillez vous reconnecter. Si le problème persiste, prévenez votre administrateur.';
  var q = document.createElement('p'); q.className = 'small'; q.textContent = 'Agora test · by Stephen';
  b.appendChild(h); b.appendChild(p); b.appendChild(q); d.appendChild(b); document.body.appendChild(d);
}

/* ---------- accès sur demande (serveur Google Sheet) ---------- */
var SRV = 'https://script.google.com/macros/s/AKfycbygZZYH-S2Ip1UM__LQB7IVFLzE67hJ4eNiQKwSxmW0inNk8V-Z-V5pdmPN0fMTqSHp/exec';
function srv(body) {
  return fetch(SRV, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
}
function devId() { var d = lsGet('ab_dev'); if (!d) { d = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); lsSet('ab_dev', d); } return d; }
function gateEl() { var g = byIdEl('gate'); if (!g) { g = document.createElement('div'); g.id = 'gate'; g.className = 'lock gate'; g.setAttribute('role', 'dialog'); document.body.appendChild(g); } return g; }
function whoName() { var n = String(lsGet('ab_pre') || '').trim().split(/\s+/)[0]; return n ? ', ' + n.replace(/[<>&"']/g, '') : ''; }
var gateTimer = null;
function gatePoll(on) { if (gateTimer) { clearInterval(gateTimer); gateTimer = null; } if (on && lsGet('ab_tok')) gateTimer = setInterval(gateCheck, 8000); }
function gateClose() { gatePoll(false); var g = byIdEl('gate'); if (g && g.parentNode) g.parentNode.removeChild(g); }
function gateMsg(titre, texte, bouton) {
  var g = gateEl(); g.innerHTML = '';
  var b = document.createElement('div'); b.className = 'lockbox';
  var h = document.createElement('h2'); h.textContent = titre; var p = document.createElement('p'); p.textContent = texte;
  b.appendChild(h); b.appendChild(p);
  (bouton ? (Array.isArray(bouton[0]) ? bouton : [bouton]) : []).forEach(function (x) { var bt = document.createElement('button'); bt.className = 'btn' + (b.querySelector('.btn') ? ' ghost' : ''); bt.type = 'button'; bt.style.marginTop = '10px'; bt.textContent = x[0]; bt.onclick = x[1]; b.appendChild(bt); });
  var q = document.createElement('p'); q.className = 'small'; q.textContent = 'Agora test · by Stephen'; b.appendChild(q); g.appendChild(b);
}
function gateWipe() {
  try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ab_') === 0 || k === LS) localStorage.removeItem(k); }); } catch (e) {}
  try { indexedDB.deleteDatabase('agora_b_db'); } catch (e) {}
}
var GF = {
  demande: { t: 'Demander mon accès', d: 'Agora test est en accès sur invitation. Stephen valide ta demande puis t’envoie un code d’activation par e-mail.',
    f: [['Nom', 'gNom', 'text', 'family-name'], ['Prénoms', 'gPre', 'text', 'given-name'], ['Âge', 'gAge', 'number', ''], ['Téléphone', 'gTel', 'tel', 'tel'], ['E-mail', 'gMail', 'email', 'email']], go: 'Envoyer ma demande' },
  code: { t: 'J’ai un code', d: 'Entre ton e-mail, le code reçu (il ne marche qu’une fois) et crée ton mot de passe. Il lie ce compte à cet appareil.',
    f: [['E-mail', 'gMail', 'email', 'email'], ['Code d’activation', 'gCode', 'text', 'off'], ['Crée ton mot de passe (6 caractères min.)', 'gPw', 'password', 'new-password']], go: 'Activer mon compte' },
  login: { t: 'Me reconnecter', d: 'Pour retrouver ton compte sur l’appareil déjà activé.',
    f: [['E-mail', 'gMail', 'email', 'email'], ['Mot de passe', 'gPw', 'password', 'current-password']], go: 'Me connecter' }
};
function gateForm(mode) {
  mode = mode || lsGet('ab_gm') || 'demande'; var F = GF[mode];
  var g = gateEl(); g.innerHTML = '';
  var b = document.createElement('div'); b.className = 'lockbox gbox';
  var tabs = ''; [['demande', 'Demander l’accès'], ['code', 'J’ai un code'], ['login', 'Me reconnecter']].forEach(function (x) { tabs += '<button type="button" class="gtab' + (x[0] === mode ? ' on' : '') + '" data-gm="' + x[0] + '">' + x[1] + '</button>'; });
  var inputs = F.f.map(function (f) { return '<label>' + f[0] + '<input id="' + f[1] + '" type="' + f[2] + '"' + (f[2] === 'number' ? ' inputmode="numeric" min="10" max="99"' : f[2] === 'tel' ? ' inputmode="tel"' : '') + (f[3] ? ' autocomplete="' + f[3] + '"' : '') + ' maxlength="80"' + (f[1] === 'gTel' || f[1] === 'gAge' ? '' : ' required') + ' autocapitalize="off"></label>'; }).join('');
  b.innerHTML = '<div class="gtabs">' + tabs + '</div><h2>' + F.t + '</h2><p>' + F.d + '</p><form id="gForm">' + inputs + '<button class="btn" type="submit" id="gGo">' + F.go + '</button><p class="small" id="gErr" role="alert"></p></form><p class="small">Un seul appareil par compte · Agora test · by Stephen</p>';
  g.appendChild(b);
  var pw = byIdEl('gPw');
  if (pw) { var sl = document.createElement('label'); sl.className = 'gshow'; sl.innerHTML = '<input type="checkbox" id="gShow"> Afficher le mot de passe'; pw.parentNode.parentNode.insertBefore(sl, byIdEl('gGo')); byIdEl('gShow').onchange = function () { pw.type = this.checked ? 'text' : 'password'; }; }
  var rq = lsGet('ab_em'); if (rq && byIdEl('gMail') && mode !== 'demande') byIdEl('gMail').value = rq;
  b.querySelectorAll('.gtab').forEach(function (t) { t.onclick = function () { lsSet('ab_gm', t.getAttribute('data-gm')); gateForm(t.getAttribute('data-gm')); }; });
  byIdEl('gForm').onsubmit = function (ev) { ev.preventDefault(); gateSubmit(mode); };
}
function gateSubmit(mode) {
  var err = byIdEl('gErr'), btn = byIdEl('gGo'), em = byIdEl('gMail').value.trim().toLowerCase(), lab = btn.textContent;
  if (!/^\S+@\S+\.\S+$/.test(em)) { err.textContent = 'Adresse e-mail invalide.'; return; }
  var body;
  if (mode === 'demande') body = { action: 'demande', nom: byIdEl('gNom').value.trim(), prenoms: byIdEl('gPre').value.trim(), age: byIdEl('gAge').value, tel: byIdEl('gTel').value.trim(), email: em };
  else if (mode === 'code') body = { action: 'activer', email: em, code: byIdEl('gCode').value.trim(), mdp: byIdEl('gPw').value, appareil: devId() };
  else body = { action: 'connexion', email: em, mdp: byIdEl('gPw').value, appareil: devId() };
  btn.disabled = true; btn.textContent = 'Un instant…'; err.textContent = '';
  srv(body).then(function (r) {
    btn.disabled = false; btn.textContent = lab;
    if (!r || !r.ok) { err.textContent = (r && r.erreur) || 'Refusé.'; return; }
    lsSet('ab_em', em);
    if (mode === 'demande') { gateWait(r.etat); return; }
    gateResult(r);
  }).catch(function () { btn.disabled = false; btn.textContent = lab; err.textContent = 'Connexion impossible. Vérifie ton réseau et réessaie.'; });
}
function gateWait(etat) {
  var txt = etat === 'validé' ? 'Ta demande est déjà validée : regarde ton e-mail, puis choisis « J’ai un code ».' : 'Ta demande est envoyée. Dès que Stephen l’aura validée, tu recevras un code d’activation par e-mail. Reviens alors ici et choisis « J’ai un code ».';
  gateMsg('Demande envoyée', txt, [['J’ai un code d’activation', function () { gateForm('code'); }], ['Me reconnecter', function () { gateForm('login'); }]]);
}
function gateResult(r) {
  if (r && r.prenoms) lsSet('ab_pre', r.prenoms);
  if (r.etat === 'validé' && r.jeton) { lsSet('ab_tok', r.jeton); lsSet('ab_ok', '1'); gateClose(); try { avisCard(); } catch (e) {} return; }
  if (r.etat === 'validé') { gateClose(); return; }
  if (r.etat === 'bloqué' || r.etat === 'expiré' || r.etat === 'autre appareil') { gatePoll(true); return gateMsg('Une erreur est survenue', 'Veuillez vous reconnecter. Si le problème persiste, prévenez votre administrateur.', ['Me reconnecter', function () { gateForm('login'); }]); }
  gateForm('demande');
}
function gateCheck() {
  var em = lsGet('ab_em'), tok = lsGet('ab_tok');
  if (byIdEl('gForm')) { if (em && tok) srv({ action: 'etat', email: em, jeton: tok, appareil: devId() }).then(function (r) { if (r && r.ok && r.etat === 'validé') { lsSet('ab_ok', '1'); gateClose(); } }).catch(function () {}); return; } /* formulaire ouvert : on ne le réécrit jamais pendant la saisie */
  if (!em || !tok) { gateForm(); return; }
  if (navigator.onLine === false && lsGet('ab_ok') === '1') return;
  srv({ action: 'etat', email: em, jeton: tok, appareil: devId() }).then(function (r) {
    if (!r || !r.ok) { if (lsGet('ab_ok') === '1') return; gateMsg('Connexion impossible', 'Réessaie dans un instant.'); return; }
    if (r.etat === 'validé') { lsSet('ab_ok', '1'); if (r.prenoms && lsGet('ab_pre') !== r.prenoms) { lsSet('ab_pre', r.prenoms); try { render(); } catch (e) {} } gateClose(); return; }
    if (r.etat === 'supprimé' || r.etat === 'inconnu') { gateWipe(); gateForm('demande'); return; }
    if (r.etat === 'session') { lsSet('ab_tok', ''); gateForm('login'); return; }
    gateResult(r);
  }).catch(function () { if (lsGet('ab_ok') === '1') return; gateMsg('Connexion impossible', 'Vérifie ton réseau puis recharge la page.'); });
}
function gateInit() {
  if (!lsGet('ab_em') || !lsGet('ab_tok')) gateForm();
  else if (lsGet('ab_ok') !== '1') gateMsg('Vérification…', 'Un instant.');
  gateCheck();
  setInterval(function () { if (document.visibilityState !== 'hidden' && lsGet('ab_tok')) gateCheck(); }, 15000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { try { if (pwa.swReg && navigator.onLine !== false) pwa.swReg.update().catch(function () {}); } catch (e) {} pwa.updDismissed = false; if (lsGet('ab_tok')) gateCheck(); } });
}

/* ---------- suivi des fonctions utilisées (envoyé à Stephen, testeur connecté seulement) ---------- */
var TRK = { q: [], last: '', n: {
  'écran:home': 'Écran Accueil', 'écran:studio': 'Écran Studio', 'écran:course': 'Écran Cours', 'écran:orators': 'Écran Orateurs', 'écran:prep': 'Écran Préparer', 'écran:proofs': 'Écran Preuves', 'écran:settings': 'Écran Réglages',
  'rec-toggle': 'Enregistrement vocal', 'analyse': 'Analyse d’un discours', 'lesson': 'Leçon ouverte', 'orator': 'Orateur ouvert', 'o-try': 'Imiter un orateur', 'quiz-ans': 'Quiz : réponse', 'quiz-next': 'Quiz : suivant',
  'type-open': 'Entraînement par type', 'type-ans': 'Entraînement : réponse', 'erist-open': 'Éristique ouverte', 'erist-quiz': 'Éristique : quiz', 'goal-add': 'Objectif ajouté', 'sess-del': 'Séance supprimée', 'open-session': 'Séance rouverte',
  'again': 'Refaire un exercice', 'st-new': 'Nouvelle séance (studio)', 'export-data': 'Export des données', 'avis-send': 'Avis envoyé' } };
function trkPush(k) { if (!TRK.n[k]) return; TRK.q.push({ t: Date.now(), e: TRK.n[k] }); if (TRK.q.length > 300) TRK.q.shift(); }
function trkScreen() { var k = 'écran:' + (view && view.tab || 'home'); if (k !== TRK.last) { TRK.last = k; trkPush(k); } }
function trkFlush() {
  var em = lsGet('ab_em'), tok = lsGet('ab_tok'); if (!em || !tok || lsGet('ab_ok') !== '1' || !TRK.q.length || navigator.onLine === false) return;
  var ev = TRK.q.splice(0, TRK.q.length);
  try { fetch(SRV, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'usage', email: em, jeton: tok, events: ev }) }).then(function (r) { return r.json(); }).then(function (r) { if (!r || !r.ok) TRK.q = ev.concat(TRK.q); }).catch(function () { TRK.q = ev.concat(TRK.q); }); } catch (e) {}
}
function trkInit() {
  document.addEventListener('click', function (ev) { var el = ev.target.closest && ev.target.closest('[data-act]'); if (!el) return; trkPush(el.getAttribute('data-act')); setTimeout(trkScreen, 80); }, true);
  setTimeout(trkScreen, 1500); setInterval(trkFlush, 30000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') trkFlush(); });
}
function avisCard() {
  var s = byIdEl('stoInfo'), c = s && s.closest ? s.closest('.card') : null;
  if (!c || byIdEl('avisCard') || !lsGet('ab_tok')) return;
  var d = document.createElement('div'); d.className = 'card'; d.id = 'avisCard';
  d.innerHTML = '<h3>Donner mon avis</h3><p class="small">Ce qui est confus, ce qui manque, ce qui te plaît : écris-le ici, Stephen le reçoit directement.</p>'
    + '<textarea id="avisTxt" maxlength="1500" placeholder="Ton avis sur Agora…"></textarea><div style="margin-top:10px"><button class="btn" data-act="avis-send" type="button">Envoyer mon avis</button> <span class="small" id="avisMsg"></span></div>';
  c.parentNode.insertBefore(d, c.nextSibling);
}
function avisSend() {
  var t = byIdEl('avisTxt'), m = byIdEl('avisMsg'); if (!t || !t.value.trim()) return;
  m.textContent = 'Envoi…';
  srv({ action: 'avis', email: lsGet('ab_em'), jeton: lsGet('ab_tok'), ecran: (view && view.tab) || '', texte: t.value.trim() })
    .then(function (r) { if (r && r.ok) { t.value = ''; m.textContent = 'Merci, avis envoyé.'; } else m.textContent = 'Envoi refusé.'; })
    .catch(function () { m.textContent = 'Connexion impossible, réessaie.'; });
}
function pwaBoot() {
  applyTheme(themePref());
  if (!S.since) { S.since = Date.now(); persist(); }
  try { if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(function (p) { pwa.persisted = p; }); } catch (e) {}
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pwa.installEvt = e; if (view.tab === 'home' || view.tab === 'settings') render(); });
  window.addEventListener('appinstalled', function () { pwa.installEvt = null; render(); });
  trashPurge(); setInterval(trashPurge, 3600000);
  swInit();
  gateInit(); trkInit();
  var cv = byIdEl('cover');
  if (cv) {
    var seen = false; try { seen = sessionStorage.getItem('ab_cover') === '1'; } catch (e) {}
    var closeCover = function () { try { sessionStorage.setItem('ab_cover', '1'); } catch (e) {} cv.classList.add('out'); setTimeout(function () { if (cv.parentNode) cv.parentNode.removeChild(cv); }, 520); };
    if (seen) cv.parentNode.removeChild(cv);
    else { var go1 = byIdEl('coverGo'); if (go1) { go1.onclick = closeCover; } }
  }
  try {
    if (navigator.onLine !== false) fetch('acces.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && (j.actif === false || (j.jusqu_au && Date.now() > new Date(j.jusqu_au + 'T23:59:59').getTime()))) showLock(j.message || (j.actif !== false ? 'La période de test est terminée.' : '')); }).catch(function () {});
  } catch (e) {}
}

;(function(){
  try{
    var RATES=[0.5,0.75,1,1.25,1.5,2];
    if(!document.getElementById('spstyle')){var s=document.createElement('style');s.id='spstyle';s.textContent='.spbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0;font-size:14px}.spbar span{opacity:.7;margin-right:2px}.spbar button{min-width:44px;min-height:36px;padding:4px 10px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer;opacity:.75}.spbar button.on{opacity:1;background:#1f4fd8;border-color:#1f4fd8;color:#fff}';document.head.appendChild(s);}
    var saved=1;try{saved=parseFloat(localStorage.getItem('ab_rate'))||1;}catch(e){}
    function add(m){
      if(m.dataset.sp)return;m.dataset.sp='1';
      var bar=document.createElement('div');bar.className='spbar';
      bar.innerHTML='<span>Vitesse</span>'+RATES.map(function(r){return '<button type="button" data-r="'+r+'">'+r+'×</button>';}).join('');
      function mark(){var cur=m.playbackRate;[].forEach.call(bar.querySelectorAll('button'),function(b){b.classList.toggle('on',Math.abs(parseFloat(b.dataset.r)-cur)<0.01);});}
      bar.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b)return;e.stopPropagation();var r=parseFloat(b.dataset.r);m.playbackRate=r;m.defaultPlaybackRate=r;try{localStorage.setItem('ab_rate',String(r));}catch(x){}mark();});
      m.defaultPlaybackRate=saved;m.playbackRate=saved;
      m.addEventListener('loadedmetadata',function(){m.playbackRate=saved;mark();});
      m.addEventListener('ratechange',mark);mark();
      var host=(m.closest&&m.closest('.vwrap'))||m;if(host.parentNode)host.parentNode.insertBefore(bar,host.nextSibling);
    }
    function scan(){[].forEach.call(document.querySelectorAll('audio[controls],video[controls]'),add);}
    new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});scan();
  }catch(e){}
})();

(function(){['gesturestart','gesturechange','gestureend'].forEach(function(n){document.addEventListener(n,function(e){e.preventDefault()},{passive:false})});var lt=0;document.addEventListener('touchend',function(e){var n=Date.now();if(n-lt<350&&e.target.closest&&!e.target.closest('input,textarea,select'))e.preventDefault();lt=n},{passive:false});document.addEventListener('touchmove',function(e){if(e.touches&&e.touches.length>1)e.preventDefault()},{passive:false})})();

/* ---------- Échauffement (routines guidées, comme v55) ---------- */
var WARM = {
  'w-visage': ['Échauffement du visage', 'Visage, bâillement, lèvres, langue et souffle : six gestes pour réveiller ta bouche.', [['Réveiller le visage', 'Fronce tout le visage, puis ouvre grand les yeux et la bouche. Alterne.', 16], ['Le bâillement', 'Bâille en grand, mâchoire relâchée. Laisse sortir le son.', 16], ['Sourire et « ou »', 'Sourire large sur « i », lèvres en avant sur « ou ». Lentement.', 18], ['Les lèvres qui vibrent', 'Fais vibrer les lèvres : brrr, sans forcer.', 12], ['La langue', 'Trace un grand cercle avec la langue, dans la bouche, des deux côtés.', 18], ['Souffle long', 'Inspire 4 secondes, expire 6 secondes sur « ssss ».', 20]]],
  'w-machoire': ['Mâchoire et lèvres', 'Relâcher la mâchoire et assouplir les lèvres avant de parler.', [['Relâcher la mâchoire', 'Pose les doigts sous les pommettes, masse en cercles.', 14], ['Mâchoire sur le côté', 'Fais glisser la mâchoire à gauche, à droite, sans dents serrées.', 16], ['Le bâillement', 'Bâille en grand, trois fois.', 14], ['Les lèvres qui vibrent', 'Brrr pendant dix secondes.', 12]]],
  'w-souffle': ['Souffle', 'Respirer par le ventre et tenir l’air pour parler longtemps.', [['Respiration ventre', 'Une main sur le ventre : il se gonfle à l’inspiration.', 20], ['Expiration sur « s »', 'Inspire 4 s, souffle 8 s sur « ssss », régulier.', 24], ['Un son long', 'Inspire, puis tiens un « a » doux, le plus longtemps possible.', 20]]],
  'w-voix': ['Voix posée', 'Une voix posée commence par un souffle calme.', [['Respiration ventre', 'Une main sur le ventre : il se gonfle à l’inspiration.', 20], ['Expiration sur « s »', 'Inspire 4 s, souffle 8 s sur « ssss », régulier.', 24], ['Un son long', 'Inspire, puis tiens un « a » doux, le plus longtemps possible.', 20]]]
};
(function () {
  try {
    var ids = Object.keys(WARM);
    ids.forEach(function (k) { if (!D.exerciseTypes.some(function (x) { return x.id === k; })) D.exerciseTypes.push({ id: k, nom: WARM[k][0], modele: 'Guidé', aide: WARM[k][1], sujets: [''], warm: true }); });
    if (D.exerciseGroups && !D.exerciseGroups.some(function (g) { return g.id === 'echauffement'; })) D.exerciseGroups.unshift({ id: 'echauffement', nom: 'Échauffement', d: 'Visage, mâchoire, souffle et voix : prépare ton corps avant de parler.', ids: ids });
  } catch (e) {}
})();
var warm = { k: null, i: 0, left: 0, on: false, t: null };
function warmStop() { if (warm.t) { clearInterval(warm.t); warm.t = null; } warm.on = false; }
function vWarm() {
  var W = WARM[st.type]; if (!W) return '';
  if (warm.k !== st.type) { warmStop(); warm.k = st.type; warm.i = 0; warm.left = W[2][0][2]; }
  var steps = W[2], s = steps[warm.i], done = warm.i >= steps.length;
  var h = '<div class="top" style="display:none"></div><div class="stack ses0"><div class="sesbar"><button class="back sesx" data-act="warm-close" aria-label="Fermer">✕</button><div class="dash0" aria-hidden="true">' + steps.map(function (x, n) { return '<i class="' + (n <= warm.i ? 'on' : '') + '"></i>'; }).join('') + '</div></div><div class="sesrow"><span class="eyebrow">Échauffement</span><span class="eyebrow">' + Math.min(warm.i + 1, steps.length) + ' / ' + steps.length + '</span></div>';
  if (done) return h + '<h1 class="sesh">Bien chaud !</h1><p class="sesd">Ta bouche et ton souffle sont prêts. Tu peux enchaîner avec un exercice.</p><button class="btn" data-act="warm-close">Choisir un exercice</button></div>';
  return h + '<div class="warmc" id="warmc"><div class="warmring' + (warm.on ? ' on' : '') + '"><b id="warmleft">' + warm.left + '</b><small>s</small></div></div><h1 class="sesh">' + esc(s[0]) + '</h1><p class="sesd">' + esc(s[1]) + '</p><button class="btn" data-act="warm-go">' + (warm.on ? 'Pause' : 'Démarrer') + '</button><button class="btn ghost" data-act="warm-next">' + (warm.i + 1 >= steps.length ? 'Terminer' : 'Suivant ›') + '</button></div>';
}
function warmAct(a) {
  var W = WARM[st.type]; if (!W && a !== 'warm-close') return;
  if (a === 'warm-close') { warmStop(); warm.k = null; st.screen = 'list'; render(); window.scrollTo(0, 0); return; }
  if (a === 'warm-next') { warmStop(); warm.i++; warm.left = warm.i < W[2].length ? W[2][warm.i][2] : 0; if (warm.i >= W[2].length) { try { touchDay(); addXp(5); persist(); } catch (e) {} } render(); return; }
  if (a === 'warm-go') {
    if (warm.on) { warmStop(); render(); return; }
    warm.on = true; warm.t = setInterval(function () {
      warm.left--; var el = document.getElementById('warmleft'); if (el) el.textContent = Math.max(0, warm.left);
      if (warm.left <= 0) { warmStop(); if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {} warmAct('warm-next'); }
    }, 1000); render();
  }
}

/* Résultat : liens rapides vers les sections */
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-jump]'); if (!a) return;
  e.preventDefault(); var el = document.getElementById(a.getAttribute('data-jump'));
  if (el) { var y = el.getBoundingClientRect().top + window.scrollY - 76; window.scrollTo({ top: y, behavior: 'smooth' }); }
});

/* ---------- Écran d'enregistrement (comme v55) : anneau, texte à lire, STOP ---------- */
(function () {
  var C = 2 * Math.PI * 66;
  function lines() {
    try { var L = exTexts(); if (L && (st.mode || 'free') === 'read') { var tx = L[(st.ti || 0) % L.length]; if (tx && tx.x) return tx.x; } } catch (e) {}
    return st.sujet ? [st.sujet] : [];
  }
  function title() { try { var t = byId(D.exerciseTypes, st.type); return (t && (t.nom || t.name)) || 'Enregistrement'; } catch (e) { return 'Enregistrement'; } }
  function paint() {
    var live = !!(st.rec && st.timerOn && !st.vid && view && view.tab === 'studio'), el = document.getElementById('recov');
    if (!live) { if (el) { el.remove(); document.body.classList.remove('recing'); } return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'recov';
      el.innerHTML = '<div class="rv-eb">' + esc(title()) + '</div><div class="rv-stage"><canvas id="rvC" width="640" height="640" aria-hidden="true"></canvas><svg class="rv-rg" viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="66" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="2"/><circle id="rvArc" cx="70" cy="70" r="66" fill="none" stroke="#ffd79a" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="' + (2*Math.PI*66).toFixed(1) + '" stroke-dashoffset="0" transform="rotate(-90 70 70)"/></svg><div class="rv-in"><b id="rvT">0:00</b><span>Je t’écoute</span></div></div><div class="rv-tx">' + lines().map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div><button class="rv-stop" data-act="rec-toggle" type="button" aria-label="Terminer"><i></i></button><div class="rv-lb">Touche pour terminer</div>';
      document.body.appendChild(el); document.body.classList.add('recing');
    }
    var left = Math.max(0, st.dur - st.recSec), t = document.getElementById('rvT'); if (t) t.textContent = fmt(Math.ceil(left));
    var a = document.getElementById('rvArc'); if (a) a.setAttribute('stroke-dashoffset', (C * Math.min(1, st.recSec / st.dur)).toFixed(1));
  }
  var sm = 0, raf = 0;
  function fx() {
    var e = document.getElementById('recov'); if (!e) { raf = 0; return; }
    sm = sm * .75 + Math.max(.06, window.__agLv || 0) * .25;
    var c = document.getElementById('rvC'); if (c) draw(c, performance.now() / 1000, sm);
    raf = requestAnimationFrame(fx);
  }
  function draw(c, t, lv) {
    var x = c.getContext('2d'), W = 640, cx = 320, cy = 320, base = 118 + lv * 42, i, k, a;
    x.clearRect(0, 0, W, W);
    var g = x.createRadialGradient(cx, cy, base * .4, cx, cy, 318); g.addColorStop(0, 'rgba(226,73,47,' + (.45 + lv * .35).toFixed(2) + ')'); g.addColorStop(.55, 'rgba(226,73,47,.12)'); g.addColorStop(1, 'rgba(226,73,47,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
    for (k = 0; k < 3; k++) {
      x.beginPath();
      for (i = 0; i <= 120; i++) {
        a = i / 120 * Math.PI * 2;
        var rr = base * (1.18 + k * .13) * (1 + .06 * Math.sin(4 * a + t * (.9 + k * .4) + k * 2) * (.5 + lv * 2.2));
        var px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; if (i) x.lineTo(px, py); else x.moveTo(px, py);
      }
      x.closePath(); x.strokeStyle = k % 2 ? 'rgba(233,185,73,' + (.32 - k * .07) + ')' : 'rgba(226,73,47,' + (.45 - k * .1) + ')'; x.lineWidth = 2; x.stroke();
    }
    x.beginPath();
    for (i = 0; i <= 100; i++) {
      a = i / 100 * Math.PI * 2;
      var r = base * (1 + .1 * Math.sin(3 * a + t * 1.7) * (.45 + lv * 1.7) + .06 * Math.sin(5 * a - t * 1.15) * (.4 + lv * 1.5) + .04 * Math.sin(8 * a + t * 2.3) * lv * 2);
      var qx = cx + Math.cos(a) * r, qy = cy + Math.sin(a) * r; if (i) x.lineTo(qx, qy); else x.moveTo(qx, qy);
    }
    x.closePath();
    var og = x.createRadialGradient(cx - 30, cy - 38, base * .1, cx, cy, base * 1.15); og.addColorStop(0, '#ffc27a'); og.addColorStop(.45, '#e2492f'); og.addColorStop(1, '#4a0c05');
    x.fillStyle = og; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(255,225,190,.3)'; x.stroke();
  }
  var wasLive = false, anT = 0;
  function liveNow() { return !!(st.rec && st.timerOn && !st.vid && view && view.tab === 'studio'); }
  function anShow() {
    if (document.getElementById('anov') || !st.blob || st.rec) return;
    var el = document.createElement('div'); el.id = 'anov';
    el.innerHTML = '<div class="an-ic"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="none" stroke="#6fbf93" stroke-width="3"/><path d="M14 25l7 7 13-15" fill="none" stroke="#6fbf93" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h2>Bien joué !</h2><p>Ton enregistrement est prêt' + (st.audioLen ? ' (' + fmt(st.audioLen) + ')' : '') + '. Lance l’analyse pour voir ta voix, tes mots et quoi travailler en premier.</p><button type="button" class="an-go" data-act="analyse" data-an="go">Analyser ma prise de parole</button><button type="button" class="an-sec" data-an="listen">Réécouter</button><button type="button" class="an-sec" data-an="later">Plus tard</button>';
    document.body.appendChild(el);
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-an]'); if (!b) return; var k = b.getAttribute('data-an');
      if (k === 'listen') { try { if (el._a) { el._a.pause(); el._a = null; b.textContent = 'Réécouter'; } else { el._a = new Audio(URL.createObjectURL(st.blob)); el._a.onended = function () { el._a = null; b.textContent = 'Réécouter'; }; el._a.play(); b.textContent = 'Arrêter'; } } catch (e) {} return; }
      try { if (el._a) el._a.pause(); } catch (e) {} el.remove();
    });
  }
  setInterval(function () {
    try {
      paint();
      var l = liveNow(); if (l && !raf) raf = requestAnimationFrame(fx);
      if (wasLive && !l) { anT = 12; }
      wasLive = l;
      if (anT > 0) { anT--; if (st.blob && !st.rec) { anT = 0; setTimeout(anShow, 250); } }
      if (document.body.classList.contains('sess') === false && view && view.tab !== 'studio') { var o = document.getElementById('anov'); if (o) o.remove(); }
    } catch (e) {}
  }, 250);
})();

/* Compte à rebours « Prépare-toi » avant l'enregistrement (comme v55) */
var cdBusy = false;
function recCount(go) {
  if (cdBusy) return; cdBusy = true;
  var n = 3, el = document.createElement('div'); el.id = 'cdov';
  var ttl = ''; try { var t0 = byId(D.exerciseTypes, st.type); ttl = (t0 && (t0.nom || t0.name)) || ''; } catch (e) {}
  function draw() { el.innerHTML = '<button class="rv-x" type="button" aria-label="Annuler" data-cd="x">✕</button><div class="rv-eb">' + esc(ttl) + '</div><div class="rv-ring cd"><svg viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="62" fill="none" stroke="#e2492f" stroke-width="4"/></svg><div class="rv-in"><b>' + n + '</b><span>Prépare-toi</span></div></div><div class="rv-dots" aria-hidden="true"></div>'; }
  draw(); document.body.appendChild(el);
  var iv = setInterval(function () { n--; if (n <= 0) { clearInterval(iv); el.remove(); cdBusy = false; go(); } else draw(); }, 1000);
  el.addEventListener('click', function (e) { if (e.target.closest('[data-cd=x]')) { clearInterval(iv); el.remove(); cdBusy = false; } });
}

/* Roue défilante en boucle (comme v55) */
function drUpdate(el) { var c0 = el.scrollTop + el.clientHeight / 2; [].forEach.call(el.children, function (k) { var c = k.offsetTop + k.offsetHeight / 2, d = Math.max(-3, Math.min(3, (c - c0) / k.offsetHeight)), a = Math.min(1, Math.abs(d)); k.style.transform = 'perspective(500px) rotateX(' + (d * 30).toFixed(1) + 'deg) scale(' + (1 - a * .08).toFixed(3) + ')'; k.style.opacity = (1 - Math.min(.75, Math.abs(d) * .32)).toFixed(2); k.classList.toggle('cur', a < .5); }); }
function drInit(el) { var n = +el.dataset.n; if (!n || el.children.length < n * 2) return; var k = el.children[n + (+el.dataset.start || 0)]; el.style.scrollSnapType = 'none'; el.scrollTop = k.offsetTop + k.offsetHeight / 2 - el.clientHeight / 2; requestAnimationFrame(function () { el.style.scrollSnapType = ''; drUpdate(el); }); }
function drSettle(el) {
  var n = +el.dataset.n; if (!n || el.children.length < n * 2) return;
  var c0 = el.scrollTop + el.clientHeight / 2, a = el.children[n], b = el.children[2 * n], W = b.offsetTop - a.offsetTop;
  if (c0 < a.offsetTop || c0 >= b.offsetTop) { el.scrollTop += c0 < a.offsetTop ? W : -W; c0 = el.scrollTop + el.clientHeight / 2; drUpdate(el); }
  var bi = 0, bd = 1e9; [].forEach.call(el.children, function (k, i) { var d = Math.abs(k.offsetTop + k.offsetHeight / 2 - c0); if (d < bd) { bd = d; bi = i; } });
  var idx = bi % n; if (idx !== (+el.dataset.start || 0)) { el.dataset.start = idx; var bt = document.createElement('button'); bt.setAttribute('data-act', el.dataset.actSet || 'st-textset'); bt.setAttribute('data-v', idx); bt.style.display = 'none'; document.body.appendChild(bt); bt.click(); bt.remove(); }
}
document.addEventListener('scroll', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('drum')) { requestAnimationFrame(function () { drUpdate(t); }); clearTimeout(t._t); t._t = setTimeout(function () { drSettle(t); }, 140); } }, true);
new MutationObserver(function () { [].forEach.call(document.querySelectorAll('.drum:not([data-ini])'), function (e) { e.setAttribute('data-ini', '1'); drInit(e); }); }).observe(document.documentElement, { childList: true, subtree: true });


/* ---------- code personnel proposé au premier lancement ---------- */
(function () {
  function asked() { try { return !!localStorage.getItem('ab_codeask'); } catch (e) { return true; } }
  function show() {
    if (codeHas() || asked() || document.getElementById('codeov')) return;
    if (document.getElementById('gate') || document.querySelector('#app .gate')) return;
    var e = document.createElement('div'); e.id = 'codeov';
    e.style.cssText = 'position:fixed;inset:0;z-index:400;display:grid;place-items:center;padding:24px;background:rgba(10,4,3,.94)';
    e.innerHTML = '<div class="card stack" style="max-width:380px;width:100%;text-align:center"><h3>Ton code personnel</h3><p class="small muted" style="margin:0">Choisis un code de 4 à 8 chiffres. Il te servira à remettre ta progression à zéro, et à rien d’autre. Il reste sur cet appareil.</p><input id="coA" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Nouveau code" style="font-size:16px;letter-spacing:.3em;text-align:center"><input id="coB" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Répète le code" style="font-size:16px;letter-spacing:.3em;text-align:center"><p id="coM" class="small" style="margin:0;color:var(--gold);min-height:1em"></p><button class="btn" id="coGo" type="button">Enregistrer mon code</button><button class="btn small ghost" id="coLater" type="button">Plus tard</button></div>';
    document.body.appendChild(e);
    document.getElementById('coLater').onclick = function () { try { localStorage.setItem('ab_codeask', '1'); } catch (x) {} e.remove(); };
    document.getElementById('coGo').onclick = function () {
      var a = document.getElementById('coA').value, b = document.getElementById('coB').value, m = document.getElementById('coM');
      if (!/^\d{4,8}$/.test(a)) { m.textContent = 'Le code doit faire 4 à 8 chiffres.'; return; }
      if (a !== b) { m.textContent = 'Les deux codes ne sont pas identiques.'; return; }
      try { localStorage.setItem('ab_code', codeHash(a)); localStorage.setItem('ab_codeask', '1'); } catch (x) {}
      e.remove();
    };
  }
  setInterval(show, 1500);
})();
