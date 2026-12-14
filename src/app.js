var LOGO='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100.0" cy="22.0" r="11" fill="#C9A24B"/><circle cx="142.2" cy="34.4" r="11" fill="#C2391F"/><circle cx="171.0" cy="67.6" r="11" fill="#C2391F"/><circle cx="177.2" cy="111.1" r="11" fill="#C2391F"/><circle cx="158.9" cy="151.1" r="11" fill="#C2391F"/><circle cx="122.0" cy="174.8" r="11" fill="#C2391F"/><circle cx="78.0" cy="174.8" r="11" fill="#C2391F"/><circle cx="41.1" cy="151.1" r="11" fill="#C2391F"/><circle cx="22.8" cy="111.1" r="11" fill="#C2391F"/><circle cx="29.0" cy="67.6" r="11" fill="#C2391F"/><circle cx="57.8" cy="34.4" r="11" fill="#C2391F"/><circle cx="100" cy="100" r="27" fill="#C2391F"/></svg>';
(function () {
'use strict';
var D = window.AO_DATA, A = window.AO_ANALYSIS;
var root = document.getElementById('app');
var tabbar = document.getElementById('tabbar');
var LS = 'ab_state_v1';
var STANDALONE = !(window.claude && typeof window.claude.use === 'function');
var CAN_MIC = STANDALONE && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) && (location.protocol === 'https:' || location.hostname === 'localhost' || location.protocol === 'http:' && location.hostname === '127.0.0.1');
var SR_API = window.SpeechRecognition || window.webkitSpeechRecognition;

/* ---------- utilitaires ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function fmt(sec) { sec = Math.round(sec); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
function durLabel(s) { return s < 60 ? s + ' s' : (s / 60) + ' min'; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function byId(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; return null; }
function today() { return new Date().toISOString().slice(0, 10); }

/* ---------- état + stockage ---------- */
var S = { gimp: [], goals: [], sessions: [], done: {}, quiz: {}, type: null, proofs: [], prep: [], erist: { best: 0 }, xp: 0, days: [], badges: [], why: null, angles: '', set: { sr: false }, since: 0, lastExport: 0 };
var cap = { db: null, sample: null, downloads: null, uid: null }; /* PWA : aucune IA, aucun service distant */
Object.freeze(cap); /* verrouillé : aucun appel IA possible depuis l’appli */
var saveTimer = null;
function loadLocal() { try { var r = localStorage.getItem(LS); if (r) merge(JSON.parse(r)); } catch (e) {} }
function merge(o) { for (var k in S) if (o && o[k] != null && typeof o[k] === typeof S[k]) S[k] = o[k]; }
function persist() {
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
  }, 800);
}
function touchDay() { var t = today(); if (S.days.indexOf(t) < 0) { S.days.push(t); S.days = S.days.slice(-120); } }
function streak() {
  var n = 0, d = new Date();
  for (;;) { var k = d.toISOString().slice(0, 10); if (S.days.indexOf(k) >= 0) { n++; d.setDate(d.getDate() - 1); } else if (n === 0 && k === today()) { d.setDate(d.getDate() - 1); } else break; }
  return n;
}
/*@@LEVELS@@*/
/*@@EXPRESS@@*/
/*@@OBJ@@*/
/*@@PWA@@*/

/* ---------- navigation ---------- */
var TABS = [
  ['home', 'Accueil', '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ['studio', 'Studio', '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>'],
  ['course', 'Cours', '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6M20 4v14h-6"/>'],
  ['orators', 'Orateurs', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'],
  ['prep', 'Préparer', '<path d="M12 3v18M5 7h14M5 7l-2 7a3 3 0 0 0 6 0zM19 7l-2 7a3 3 0 0 0 6 0z"/>'],
  ['proofs', 'Preuves', '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>']
];
var view = { tab: 'home', sub: null };
function go(tab, sub) { if (tab !== 'studio') AGAMB.stop(); view = { tab: tab, sub: sub || null }; render(); window.scrollTo(0, 0); }
function drawTabs() {
  tabbar.innerHTML = TABS.map(function (t) {
    return '<button data-act="tab" data-v="' + t[0] + '" class="' + (view.tab === t[0] ? 'on' : '') + '" aria-label="' + t[1] + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + t[2] + '</svg>' + t[1] + '</button>';
  }).join('');
}
function gestImport() {
  var list = gestHist(), last = null;
  list.slice().reverse().forEach(function (h) {
    if (!h.exo || !h.an || S.gimp.indexOf(h.id) >= 0) return;
    S.gimp.push(h.id); S.gimp = S.gimp.slice(-60);
    var rec = { id: 'g' + h.id, date: String(h.date).slice(0, 10), sujet: h.exo.sujet || h.exo.nom || 'Exercice filmé', stance: h.exo.stance || undefined, type: h.exo.type, dur: h.exo.dur || h.duree, sig: h.an.sig || null, txt: h.an.txt || null, transcript: h.an.text || '', pil: h.an.pil || {}, gest: { id: h.id, score: h.score, prio: h.prio || [] }, audioId: null };
    if (!byId(D.exerciseTypes, rec.type)) rec.type = 'mot';
    S.sessions.unshift(rec); S.sessions = S.sessions.slice(0, 200); touchDay(); addXp(15 + (rec.sig ? 10 : 0) + (rec.txt ? 5 : 0)); last = rec.id;
  });
  if (last) persist();
  return last;
}
function render() {
  try {
    gestImport();
  } catch (e) {}
  drawTabs();
  var f = { home: vHome, studio: vStudio, course: vCourse, orators: vOrators, prep: vPrep, proofs: vProofs, settings: vSettings }[view.tab] || vHome;
  try { root.innerHTML = f(); } catch (e) { errLog.push('render: ' + (e && e.message)); root.innerHTML = '<div class="stack"><div class="card"><h3>Un écran n’a pas pu s’afficher</h3><p class="muted small">Tes données sont intactes.</p><button class="btn" data-act="tab" data-v="home">Retour à l’accueil</button></div></div>'; }
  if (view.tab === 'studio') studioAfterRender();
  pwaAfterRender();
}

/* ---------- conseils ---------- */
function nextLesson() { for (var i = 0; i < D.lessons.length; i++) if (!S.done[D.lessons[i].id]) return D.lessons[i]; return null; }
function recommend() {
  var last = S.sessions[0];
  if (!last) return { t: 'Fais ton premier enregistrement', d: 'Une minute sur une idée de ton choix suffit pour établir ta base.', go: ['studio'] };
  var a = last.sig, t = last.txt;
  if (t && t.fillers && t.fillers.per100 > 3) return { t: 'Réduis les tics', d: 'Dernière séance : ' + t.fillers.total + ' tics (' + t.fillers.per100 + ' pour 100 mots). Refais le même texte en les remplaçant par un silence.', go: ['course', 'c18'] };
  if (a && a.pauses && a.pauses.blank > 0) return { t: 'Travaille tes pauses', d: 'Tu as eu ' + a.pauses.blank + ' blanc(s) de plus de 2 s. Prépare tes transitions.', go: ['course', 'c18'] };
  if (a && a.pitch && a.pitch.sdSemitones < 2) return { t: 'Mets de la musique dans ta voix', d: 'Écart de hauteur : ' + a.pitch.sdSemitones + ' demi-tons (repère de l’appli : 2 à 4).', go: ['course', 'c19'] };
  if (a && a.endings && a.endings.risingShare > 0.4) return { t: 'Stabilise tes fins de phrase', d: 'Beaucoup de fins montantes : tes affirmations sonnent comme des questions.', go: ['course', 'c19'] };
  if (t && !t.planAnnounced) return { t: 'Annonce ton plan', d: 'Ouvre par « trois points : … » pour guider le public.', go: ['course', 'c5'] };
  var nx = nextLesson();
  if (nx) return { t: 'Continue le cours', d: 'Prochaine leçon : ' + nx.titre + '.', go: ['course', nx.id] };
  return { t: 'Passe à un format plus long', d: 'Ta dernière séance est correcte : essaie 2 minutes ou un discours.', go: ['studio'] };
}
function adviceList(sig, txt) {
  var out = [];
  if (txt && txt.ok) {
    if (txt.fillers.per100 > 3) out.push(['Tics', txt.fillers.total + ' tics détectés (' + txt.fillers.top.map(function (x) { return x[0] + ' ×' + x[1]; }).join(', ') + '). Remplace-les par un silence.']);
    if (txt.hedges.per100 > 3) out.push(['Atténuations', txt.hedges.total + ' formules qui adoucissent (« je pense que », « un peu »…). Garde-les pour les nuances utiles.']);
    if (txt.vague.total > 2) out.push(['Mots vagues', 'Remplace « ' + txt.vague.top.map(function (x) { return x[0]; }).join(' », « ') + ' » par un mot précis ou un chiffre.']);
    if (!txt.planAnnounced) out.push(['Plan', 'Aucune annonce de plan repérée. Essaie « trois raisons : … ».']);
    if (txt.evidence.total === 0) out.push(['Preuves', 'Pas de chiffre ni de source repérés. Ajoute un fait vérifiable.']);
    if (txt.closers > 0) out.push(['Conclusion', 'Ta fin s’éteint (« voilà », « c’est tout »…). Termine sur une phrase courte et ferme.']);
    if (txt.wpm && (txt.wpm < 110 || txt.wpm > 160)) out.push(['Débit', txt.wpm + ' mots/min (repère : 110 à 160).']);
  }
  if (sig && sig.ok) {
    if (sig.pauses.blank > 0) out.push(['Blancs', sig.pauses.blank + ' silence(s) de 2 s ou plus. Prépare tes transitions.']);
    if (sig.pitch && sig.pitch.sdSemitones < 2) out.push(['Voix plate', 'Écart de hauteur ' + sig.pitch.sdSemitones + ' demi-tons. Marque les mots clés par la hauteur ou le volume.']);
    if (sig.pitch && sig.pitch.sdSemitones > 4) out.push(['Voix très marquée', 'Écart ' + sig.pitch.sdSemitones + ' demi-tons : veille à garder des passages calmes.']);
    if (sig.endings.risingShare > 0.4) out.push(['Fins montantes', Math.round(sig.endings.risingShare * 100) + ' % de tes fins de phrase montent : tes affirmations sonnent comme des questions.']);
    if (sig.endings.fadingShare > 0.5) out.push(['Fins qui s’éteignent', 'Le volume baisse en fin de phrase. Soutiens jusqu’au dernier mot.']);
  }
  if (!out.length) out.push(['Bien joué', 'Rien d’alarmant selon les repères de l’appli. Passe à un exercice plus long ou plus difficile.']);
  return out.slice(0, 5);
}

/* ---------- GESTUELLE : exercice caméra (page gestuelle/), historique partagé par le même site ---------- */
function gestHist() { try { return JSON.parse(localStorage.getItem(location.pathname.replace(/[^\/]*$/, '') + 'agt_hist') || '[]'); } catch (e) { return []; } }
function gestCardHtml() {
  var g = gestHist()[0]; if (!g) return '';
  return '<div class="card"><div class="eyebrow">Dernière Gestuelle · ' + esc(String(g.date).slice(0, 10)) + '</div><h3>' + g.score + ' / 100</h3>' + (g.prio && g.prio.length ? '<p class="muted small" style="margin:0 0 8px">À corriger : ' + g.prio.map(esc).join(' · ') + '</p>' : '') + '<button class="btn small ghost" data-act="gest-open">Refaire un essai</button></div>';
}
function setExType(v) { if (st.rec || st.timerOn) return; (D.exerciseGroups || []).forEach(function (g) { if (g.ids.indexOf(v) >= 0 && g.id !== 'discours') st.exGroup = g.id; }); var wasAmb = AGAMB.on(); st.type = v; if (wasAmb) AGAMB.start(v); st.screen = 'ex'; st.exOpen = false; if (v === 'express') { if (ex.phase === 'speak') exEnterSpeak(); } else if (D.durations.indexOf(st.dur) < 0) st.dur = 60; newSubject(); st.ended = false; st.recSec = 0; }
var CATS = [
  ['studio', 'Parler', 'T’enregistrer et analyser ta voix et tes mots', ''],
  ['gest', 'Gestuelle', 'Te filmer : mains, posture, regard, contradictions', ''],
  ['ex:argumenter', 'Argumenter', 'Défendre une idée avec méthode', ''],
  ['course', 'Apprendre', 'Les leçons, pas à pas', ''],
  ['prep', 'Préparer', 'Écrire et structurer un discours', '']
];
function catsHtml() {
  var IC = {
    studio: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    gest: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    'ex:argumenter': '<path d="M12 4v16M6 20h12M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
    course: '<path d="M3 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H3zM21 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z"/>',
    prep: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/>'
  };
  return '<div class="qa">' + CATS.map(function (c) {
    var act = c[0] === 'gest' ? 'gest-open' : c[0].indexOf('ex:') === 0 ? 'ex-go' : 'tab', v = c[0] === 'gest' ? '' : c[0].indexOf('ex:') === 0 ? c[0].slice(3) : c[0];
    return '<button class="qb cat" data-act="' + act + '" data-v="' + v + '" aria-label="' + esc(c[1]) + '"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + IC[c[0]] + '</svg></i><span>' + c[1] + '</span></button>';
  }).join('') + '</div>';
}
function acc(t, sub, body) { return '<details class="acc"><summary><span><b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i class="chv"></i></summary><div class="accb">' + body + '</div></details>'; }
var EX_GROUPS = [['S’échauffer', ['mot', 'qr']], ['Structurer', ['argumenter', 'connecteurs', 'recit']], ['Convaincre', ['debat']], ['Aller plus loin', ['discours', 'lecture', 'express']]];
function exItemBtn(x) { var on = x.id === st.type; return '<button class="exitem' + (on ? ' on' : '') + '" data-act="st-type" data-v="' + x.id + '"' + (on ? ' aria-pressed="true"' : '') + '><b>' + esc(x.nom) + (on ? ' <em>✓</em>' : '') + '</b></button>'; }
function exGroupsHtml() {
  var all = exOrdered(), used = {}, h = '';
  EX_GROUPS.forEach(function (g) {
    var items = g[1].map(function (id) { return byId(all, id); }).filter(Boolean); items.forEach(function (x) { used[x.id] = 1; });
    if (items.length) h += '<div class="exgrp"><div class="eyebrow">' + g[0] + '</div>' + items.map(exItemBtn).join('') + '</div>';
  });
  var rest = all.filter(function (x) { return !used[x.id]; });
  if (rest.length) h += '<div class="exgrp"><div class="eyebrow">Autres</div>' + rest.map(exItemBtn).join('') + '</div>';
  return h + '<div id="exDetail"></div>';
}
function nextExFor(adv) {
  var t = adv && adv[0] ? adv[0][0] : '';
  if (/Tics|Atténuations|vagues/i.test(t)) return ['mot', 'Parler à partir d’un mot', 'Improvise 1 minute en remplaçant chaque tic par un silence.'];
  if (/Plan|Preuves|Conclusion/i.test(t)) return ['argumenter', 'Argumenter une idée', 'Annonce ton plan, donne une preuve, termine par une phrase ferme.'];
  if (/Blancs/i.test(t)) return ['qr', 'Répondre à une question', 'Entraîne-toi à enchaîner sans silence long.'];
  if (/Voix|Fins|Débit/i.test(t)) return ['lecture', 'Discours à jouer', 'Lis un discours en travaillant la voix : hauteur, volume, rythme.'];
  return ['discours', 'Discours complet', 'Passe à un format plus long pour consolider.'];
}
/* ---------- ACCUEIL ---------- */
function vHome() {
  var r = recommend(), last = S.sessions[0];
  var doneN = D.lessons.filter(function (l) { return S.done[l.id]; }).length, total = D.lessons.length;
  var h = '<div class="hg0"><div class="eyebrow" style="color:var(--muted)">' + esc(new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })) + '</div><h1 class="hl">Bonjour' + whoName().replace(/^, (.*)$/, ', <em>$1</em>') + '</h1></div><div class="brand"><span class="logo">'+LOGO+'</span><div><b>Agora</b><span>L’art oratoire · <i>by Stephen</i></span></div><button class="gear" data-act="settings" aria-label="Réglages"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button></div><div class="top"><div><h1>Bonjour' + whoName() + '</h1></div><div class="pill">' + streak() + ' j · ' + S.xp + ' pts</div></div>';
  h += '<div class="stack">';
  h += homeBanners();
  h += '<button class="hero3" data-act="reco" data-v="' + esc(JSON.stringify(r.go)) + '"><div class="xw hw3" aria-hidden="true">' + (function () { var o = '', hs = [10,31,46,50,42,25,16,36,48,49,38,19,22,40,50,47,33,13,28,44,50,44,28,13,34,47,49,40,22,20,38,49,48]; hs.forEach(function (v, n) { o += '<i style="animation-delay:' + (n % 13) * 70 + 'ms;--h:' + v + 'px"></i>'; }); return o; })() + '</div><div class="eyebrow">' + (S.sessions.length ? 'Ta séance du jour' : 'Commence ici') + '</div><h2>' + esc(r.t) + '</h2><p>' + esc(r.d) + '</p><span class="go3"><i></i>Commencer</span></button>';
  h += '<div class="st3"><div><b>' + streak() + ' j</b><span>Série</span></div><div><b>' + S.xp + '</b><span>Points</span></div><div><b>' + esc(rankInfo().r.n) + '</b><span>Rang</span><u style="width:' + rankInfo().pct + '%"></u></div></div>';
  h += catsHtml();
  h += homeDaily();
  h += '<div class="sec">Ta progression</div><div class="accs">';
  h += acc('Cette semaine', 'Ta semaine en chiffres', homeWeek());
  h += acc('Rang', 'Ton niveau', vRank());
  h += acc('Analyse gestuelle', 'Ta dernière caméra', gestCardHtml());
  h += acc('Cours', doneN + ' / ' + total + ' leçons', '<div class="card"><div class="row" style="justify-content:space-between"><h3>Cours</h3><span class="muted small">' + doneN + ' / ' + total + '</span></div><div class="bar" style="margin-top:8px"><i style="width:' + Math.round(100 * doneN / total) + '%"></i></div></div>');
  if (last) {
    h += acc('Dernière séance', esc(last.date), '<div class="card"><div class="eyebrow">Dernière séance · ' + esc(last.date) + '</div><h3>' + esc(last.sujet) + '</h3>' + pillarsHtml(last.pil) + '<div class="row" style="margin-top:10px"><button class="btn small ghost" data-act="open-session" data-v="' + esc(last.id) + '">Revoir</button></div></div>');
  }
  h += acc('Objectifs', 'Ce que tu vises', goalsHtml());
  h += acc('Récompenses', 'Tes badges', vBadges());
  h += acc('Historique', 'Tes séances', histCard());
  h += '</div>';
  h += whyHtml();
  h += '</div>';
  return h;
}
var hFil = 'all';
function histCard() {
  var L = S.sessions, kinds = {}, chips = [['all', 'Tout'], ['k:audio', '🎙 Audio'], ['k:video', '🎥 Vidéo']];
  L.forEach(function (s) { kinds[s.type] = 1; });
  Object.keys(kinds).forEach(function (t) { var d = byId(D.exerciseTypes, t); if (d) chips.push(['t:' + t, d.nom || d.name || d.label || t]); });
  var F = L.filter(function (s) { return hFil === 'all' || (hFil === 'k:audio' && !s.gest) || (hFil === 'k:video' && s.gest) || hFil === 't:' + s.type; });
  var h = '<div class="card" id="hist"><h3>Historique</h3>';
  if (L.length > 1) h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px">' + chips.map(function (c) { return '<button class="btn small ' + (hFil === c[0] ? '' : 'ghost') + '" data-act="hfil" data-v="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>';
  if (!F.length) return h + '<p class="muted">' + (L.length ? 'Rien dans ce filtre.' : 'Aucune séance pour l’instant.') + '</p></div>';
  h += F.slice(0, 30).map(function (s) {
    var d = byId(D.exerciseTypes, s.type), pl = s.pil || {};
    return '<button class="metric" style="width:100%;background:none;border:0;border-bottom:1px solid var(--line);text-align:left;cursor:pointer" data-act="open-session" data-v="' + esc(s.id) + '"><span>' + (s.gest ? '🎥 ' : '🎙 ') + esc(s.date) + ' · ' + esc(s.sujet) + (d ? ' <small class="muted">(' + esc(d.nom || d.name || d.label || s.type) + ')</small>' : '') + '</span><b class="muted small">' + (s.gest ? s.gest.score + '/100' : (pl.logos != null ? pl.logos : '–') + '/' + (pl.ethos != null ? pl.ethos : '–') + '/' + (pl.pathos != null ? pl.pathos : '–')) + '</b></button>';
  }).join('') + '<p class="muted small" style="margin:8px 0 0">Audio : Logos / Ethos / Pathos · Vidéo : score gestuel.</p></div>';
  return h;
}
function goalsHtml() {
  var h = '<div class="card"><h3>Objectifs</h3>';
  h += S.goals.length ? S.goals.map(function (g) {
    return '<label class="metric" style="align-items:center"><span><input type="checkbox" data-act="goal-toggle" data-v="' + g.id + '"' + (g.done ? ' checked' : '') + '> ' + (g.done ? '<s>' + esc(g.t) + '</s>' : esc(g.t)) + '</span><button class="chip" data-act="goal-del" data-v="' + g.id + '" aria-label="Supprimer">×</button></label>';
  }).join('') : '<p class="muted small">Ex. : « Zéro blanc de plus de 2 s » ou « 5 séances cette semaine ».</p>';
  h += '<div class="row" style="margin-top:8px;flex-wrap:nowrap"><input type="text" id="goalIn" placeholder="Nouvel objectif" maxlength="80"><button class="btn small" data-act="goal-add">Ajouter</button></div></div>';
  return h;
}
function pilEvHtml(s) {
  var ev = A.evidenceLines(s.txt), p = s.pil || {}, h = '';
  if (ev) h += '<div class="ev"><div><b style="color:#7fb0ff">Logos</b> <span>· ' + esc(ev.logos) + '</span></div><div><b style="color:var(--gold)">Ethos</b> <span>· ' + esc(ev.ethos) + '</span></div><div><b style="color:#ff8f85">Pathos</b> <span>· ' + esc(ev.pathos) + '</span></div></div>';
  h += '<p class="note2">Ces indices comptent ce que tu as réellement dit, d’après le texte transcrit : raisonnement (connecteurs, exemples, chiffres), crédibilité (ton expérience, tes sources), émotion (mots d’émotion, récit, questions). « Non observé » veut dire que rien n’a été trouvé : il n’y a pas de note par défaut. Une transcription incomplète donne un résultat incomplet. Ils ne mesurent pas l’effet sur un public.</p>';
  if ((p.partial || []).length) h += '<p class="small tag-warn">Pas de jugement : ' + esc(p.partial.join(', ')) + '.</p>';
  return h;
}
function pillarsHtml(p) {
  if (!p) return '';
  function c(cl, l, v) { return '<div class="' + cl + '"><b>' + (v == null ? '<span class="nobs">—</span>' : v) + '</b><span>' + l + '</span></div>'; }
  return '<div class="pil3">' + c('l', 'Logos', p.logos) + c('e', 'Ethos', p.ethos) + c('p', 'Pathos', p.pathos) + '</div>';
}

/* ---------- STUDIO ---------- */
var st = { vid: (function () { try { return localStorage.getItem('ab_vid') === '1'; } catch (e) { return false; } })(), type: 'argumenter', dur: 60, sujet: null, rec: null, blob: null, audio: null, transcript: '', status: '', busy: false, result: null, recSec: 0, recMs: 0, recog: null, lastSpan: null, steps: false };
function newSubject() {
  if (st.type === 'lecture') return;
  if (st.type === 'express') { st.sujet = ex.theme; return; }
  if (st.type === 'mot') { st.sujet = pick(D.wordBank); return; }
  var t = byId(D.exerciseTypes, st.type); st.sujet = pick(t.sujets); if (st.type === 'debat') st.stance = pick(['POUR', 'CONTRE']);
}
function gestHero() {
  return '<div class="seg0" role="tablist"><button class="on" type="button" role="tab" aria-selected="true">🎙 Ma voix</button><button type="button" role="tab" aria-selected="false" data-act="gest-open">🎥 Caméra</button></div><button class="exhero mini" data-act="gest-open"><div class="exbadge">Nouveau</div><h2>Analyse de la gestuelle</h2><p>Filme-toi : l’appli analyse tes gestes, ta posture, ton regard et ta voix.</p></button>';
}
function exResume() {
  if (st.type === 'express' || ex.phase === 'setup') return '';
  return '<button class="card tap" data-act="ex-resume" data-v="express"><div class="eyebrow">Recherche express en cours</div><h3>Reprendre sur « ' + esc(ex.theme) + ' »</h3></button>';
}
function exListHtml() {
  var G = D.exerciseGroups || [], all = exOrdered();
  function get(id) { return all.filter(function (x) { return x.id === id; })[0]; }
  var cur = G.filter(function (g) { return g.id === st.exGroup; })[0];
  if (!G.length) { var f = '<div class="exlist">'; all.forEach(function (x) { f += '<button class="excard" data-act="st-type" data-v="' + x.id + '"><span class="excn">' + esc(x.nom) + '</span><span class="excg">›</span></button>'; }); return f + '</div>'; }
  if (!cur) {
    var h = '<div class="exgcs">';
    G.forEach(function (g, gi) { var n = g.ids.filter(get).length; var pills = g.ids.map(get).filter(Boolean).map(function (x) { return '<em>' + esc(x.nom) + '</em>'; }).join(''); if (g.id === 'discours') pills = '<em>Ouvrir la bibliothèque</em>'; else if (g.id === 'banque') pills = '<em>Ouvrir</em>'; h += '<button class="exgc pgp g' + (gi % 3) + (g.id === 'charisme' ? ' exgc-top top' : '') + '" data-act="st-group" data-v="' + g.id + '"><span class="exnum pgn">' + (gi < 9 ? '0' : '') + (gi + 1) + '</span><span class="pgb"><b>' + esc(g.nom) + '</b><span>' + esc(g.d) + '</span><span class="pgc">' + pills + '</span></span><i class="pga">›</i></button>'; });
    return h + '</div>';
  }
  var o = '<button class="back grpback" data-act="st-group" data-v="">‹ Toutes les catégories</button><div class="exlist">';
  cur.ids.forEach(function (id, xi) {
    var x = get(id); if (!x) return;
    var lv = null; try { lv = exLevel(x.id); } catch (e) {}
    var d = lv ? (lv.next ? 'Encore ' + lv.left + ' séance' + (lv.left > 1 ? 's' : '') + ' pour «\u00a0' + TIER_NAMES[lv.lvl + 1] + '\u00a0»' : 'Niveau maximum') : (x.id === 'discours' ? '3 min et +' : '1 min');
    var pill = lv ? '<span class="lvp l' + lv.lvl + '">' + esc(lv.name) + '</span> ' : '';
    o += '<button class="excard cfc h' + (xi % 4) + '" data-act="st-type" data-v="' + x.id + '"><span class="exnum cfn">' + (xi < 9 ? '0' : '') + (xi + 1) + '</span><b class="excn">' + esc(x.nom) + '</b>' + (d ? '<span class="excd cfd">' + d + '</span>' : '') + '<small class="excg">' + pill + 'Commencer ›</small></button>';
  });
  return o + '</div><p class="cfhint">Fais défiler les cartes</p>';
}
function exTexts() { return (D.exerciseTexts && D.exerciseTexts[st.type]) || null; }
function txStat(tx) {
  var words = 0, pauses = 0, cum = [], t = 0;
  tx.x.forEach(function (l) {
    var p = (l.match(/\[[^\]]*\]/g) || []).length; pauses += p;
    var w = l.replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter(Boolean).length; words += w;
    t += w / 2.1 + p * 2.5 + (w ? 0.6 : 0); cum.push(t);
  });
  return { words: words, pauses: pauses, sec: Math.round(t), cum: cum };
}
function txFit(tx) { if (tx.d) return tx.d === st.dur || (st.dur === 300 && tx.d === 120); var s = txStat(tx); return s.sec <= st.dur * 1.05 && s.sec >= st.dur * 0.4; }
function txIdx(L) { var f = []; L.forEach(function (t, i) { if (txFit(t)) f.push(i); }); return f; }
function exTextHtml() {
  var L = exTexts(); if (!L) return '';
  var mode = st.mode || 'read'; var ti = (st.ti || 0) % L.length; var tx = L[ti];
  var h = '<div class="vsw"><button class="' + (mode === 'read' ? 'on' : '') + '" data-act="st-mode" data-v="read">Lire un texte écrit</button><button class="' + (mode === 'free' ? 'on' : '') + '" data-act="st-mode" data-v="free">Improviser</button></div>';
  if (mode !== 'read') return h;
  var s = txStat(tx), fits = txIdx(L), over = s.sec > st.dur * 1.05, under = s.sec < st.dur * 0.4;
  var verdict = tx.d ? (txFit(tx) ? 'Écrit pour ' + durLabel(tx.d) + ' : prêt à lire tel quel.' : 'Écrit pour ' + durLabel(tx.d) + '. Choisis cette durée ou passe au texte suivant.') : over ? 'Trop long pour ' + durLabel(st.dur) + ' : lis jusqu’au trait doré, ou choisis une durée plus longue.' : under ? 'Court pour ' + durLabel(st.dur) + ' : lis-le deux fois en changeant le ton, ou passe au texte suivant.' : 'Adapté à ' + durLabel(st.dur) + '.';
  var nn = L.length, items = L.map(function (x, i) { return '<div class="dri" data-i="' + i + '"><b>' + esc(x.t) + '</b><small>' + txStat(x).words + ' mots</small></div>'; });
  h += '<div class="eyebrow" style="margin-top:6px">Choisis ton texte</div><div class="drumw"><div class="drum" data-n="' + nn + '" data-start="' + ti + '">' + items.concat(items, items).join('') + '</div></div><p class="wfit">' + (over ? 'Trop long pour ' + durLabel(st.dur) + ' : lis jusqu’au trait doré.' : 'Tient dans ' + durLabel(st.dur) + ' (≈ ' + fmt(s.sec) + ').') + '</p>';
  h += '<details class="acc plus0"><summary><span><b>Lire le texte avant de parler</b><small>' + s.words + ' mots · ≈ ' + fmt(s.sec) + '</small></span><i class="chv"></i></summary><div class="accb">';
  h += '<div class="extx"><div class="eyebrow">Texte ' + (ti + 1) + ' / ' + L.length + (fits.length ? ' · ' + fits.length + ' adaptés à ' + durLabel(st.dur) : '') + '</div><h2>' + esc(tx.t) + '</h2>';
  h += '<div class="exmeta"><span>' + s.words + ' mots</span><span>≈ ' + fmt(s.sec) + ' à voix posée</span>' + (s.pauses ? '<span>' + s.pauses + ' silence' + (s.pauses > 1 ? 's' : '') + ' à tenir</span>' : '') + '</div>';
  h += '<div class="exverd' + (over || under ? ' warn' : ' ok') + '">' + verdict + '</div>';
  var cut = -1; if (over) { for (var k = 0; k < s.cum.length; k++) { if (s.cum[k] >= st.dur) { cut = k; break; } } }
  h += tx.x.map(function (l, i) { return '<p class="extl">' + esc(l) + '</p>' + (i === cut ? '<div class="excut">Fin de ton temps (' + durLabel(st.dur) + ')</div>' : ''); }).join('');
  h += '<p class="small muted" style="margin:6px 0 0">Comment le lire : debout, à voix haute, une respiration à chaque point ; ce qui est entre crochets n’est pas dit, c’est un geste ou un silence à tenir.</p></div>';
  h += '<div class="row"><button class="btn ghost small" data-act="st-text" data-v="-1">‹ Précédent</button><button class="btn ghost small" data-act="st-text" data-v="r">Au hasard</button><button class="btn ghost small" data-act="st-text" data-v="1">Suivant ›</button></div>';
  return h + '</div></details>';
}

function bkGet(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
function bkSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function bkFavs() { return bkGet('ab_carnet_fav', []); }
function vBank() {
  var tab = st.bk || 'bank', favs = bkFavs(), T = D.exerciseTexts || {};
  var h = '<div class="top tcol"><button class="back" data-act="st-screen" data-v="list" aria-label="Retour">‹ Retour</button><h1>Banque et carnet</h1></div><div class="stack">';
  h += '<div class="vsw"><button class="' + (tab === 'bank' ? 'on' : '') + '" data-act="bk-tab" data-v="bank">Banque de textes</button><button class="' + (tab === 'note' ? 'on' : '') + '" data-act="bk-tab" data-v="note">Mon carnet</button></div>';
  if (tab === 'bank') {
    h += '<p class="muted small" style="margin:0">Tous les textes prêts à lire, rangés par exercice. Touche ★ pour en garder dans ton carnet, ou « S’entraîner » pour les lire dans le Studio.</p>';
    Object.keys(T).forEach(function (id) {
      var t = byId(D.exerciseTypes, id); if (!t || !T[id].length) return;
      h += '<details class="card bkd"><summary><b>' + esc(t.nom) + '</b> <span class="muted small">' + T[id].length + ' textes</span></summary><div class="stack" style="margin-top:8px">';
      T[id].forEach(function (x, i) {
        var key = id + ':' + i, on = favs.indexOf(key) > -1;
        h += '<div class="extx"><div class="row" style="justify-content:space-between"><b>' + esc(x.t) + '</b><button class="chip' + (on ? ' on' : '') + '" data-act="bk-fav" data-v="' + key + '" aria-label="Garder dans le carnet">' + (on ? '★' : '☆') + '</button></div>' + x.x.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '<button class="btn ghost small" data-act="bk-use" data-v="' + key + '">S’entraîner avec ce texte</button></div>';
      });
      h += '</div></details>';
    });
    return h + '</div>';
  }
  var notes = bkGet('ab_carnet_notes', ''), words = bkGet('ab_carnet_words', []);
  h += '<div class="card stack"><div class="eyebrow">Textes gardés (' + favs.length + ')</div>';
  if (!favs.length) h += '<p class="muted small" style="margin:0">Aucun pour l’instant. Dans la banque, touche ☆ à côté d’un texte.</p>';
  favs.forEach(function (key) {
    var p = key.split(':'), x = T[p[0]] && T[p[0]][+p[1]]; if (!x) return;
    h += '<div class="extx"><div class="row" style="justify-content:space-between"><b>' + esc(x.t) + '</b><button class="chip on" data-act="bk-fav" data-v="' + key + '">★</button></div>' + x.x.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '<button class="btn ghost small" data-act="bk-use" data-v="' + key + '">S’entraîner</button></div>';
  });
  h += '</div><div class="card stack"><div class="eyebrow">Carnet de mots</div><p class="muted small" style="margin:0">Un mot nouveau par jour, avec une phrase à toi pour l’employer.</p><div class="row"><input id="bkw" type="text" placeholder="Un mot" style="flex:1;font-size:16px"><button class="btn small" data-act="bk-word">Ajouter</button></div>';
  words.slice().reverse().forEach(function (w) { h += '<div class="metric"><span><b>' + esc(w) + '</b></span></div>'; });
  h += '</div><div class="card stack"><div class="eyebrow">Mes notes et phrases</div><textarea id="bkn" rows="6" style="font-size:16px" placeholder="Phrases à retenir, formules à toi, idées de discours…">' + esc(notes) + '</textarea><button class="btn small" data-act="bk-save">Enregistrer</button></div>';
  return h + '</div>';
}
function vStudio() {
  if (view.sub && view.sub.result) return vResult(view.sub.result);
  if (!st.screen) st.screen = 'list';
  if (st.screen === 'bank') return vBank();
  if (st.screen === 'list') { var top0 = '<div class="top" style="display:none"></div>';
    var intro0 = st.exGroup ? '' : gestHero() + '<div class="card vcard0"><div class="eyebrow">Sans caméra, juste ta voix</div><h2>Ta voix, <i>mesurée.</i></h2><p class="muted">Une minute à voix haute : rythme, pauses, mots parasites.</p><button class="btn" data-act="st-screen" data-v="ex">Commencer · 1 min</button></div><div><div class="eyebrow">Exercices</div><p class="muted" style="margin:4px 0 0">Fais défiler les catégories vers le haut ou le bas, touche celle qui te parle.</p></div>';
    return top0 + '<div class="stack">' + exResume() + intro0 + exListHtml() + '</div>'; }
  if (typeof WARM !== 'undefined' && WARM[st.type]) return vWarm();
  if (!st.sujet) newSubject();
  var t = byId(D.exerciseTypes, st.type);
  var curEx = byId(exOrdered(), st.type);
  if (st.screen === 'opts') {
    var info0 = exLevelHtml(st.type) + (st.type === 'discours' ? '<div class="small">' + D.speechSteps.map(function (s, i) { return '<div class="metric"><span>' + (i + 1) + '. <b>' + esc(s.nom) + '</b> — ' + esc(s.objectif) + '</span></div>'; }).join('') + '</div>' : '');
    var o = '<div class="top tcol"><button class="back" data-act="st-screen" data-v="ex" aria-label="Retour">‹ Retour</button><h1>Options</h1></div><div class="stack"><div class="card stack">' + (st.vid ? '<div class="eyebrow">Objections</div><p class="muted small" style="margin:0">Les objections ne sont pas encore disponibles avec la vidéo. Passe en « Audio seul » pour t’entraîner à y répondre.</p>' : objPanelHtml()) + '</div>';
    if (info0) o += '<div class="card stack">' + info0 + '</div>';
    if (!st.vid) o += '<div class="card stack" id="recLib"></div>';
    if (!st.vid) o += '<div class="card stack"><div class="eyebrow">Transcription (pour analyser les mots)</div><textarea id="trIn" placeholder="' + (SR_API && CAN_MIC && S.set && S.set.sr ? 'Elle se remplit pendant l’enregistrement. Tu peux la corriger.' : 'Écris ou colle ici le texte de ce que tu as dit. Sans texte, seule la voix est analysée.') + '">' + esc(st.transcript) + '</textarea></div>';
    return o + '</div>';
  }
  var grp0 = (D.exerciseGroups || []).filter(function (g) { return g.ids.indexOf(st.type) >= 0; })[0];
  var ambB = '<button class="card tap ambbtn' + (AGAMB.on() ? ' on' : '') + '" data-act="amb-toggle" aria-pressed="' + (AGAMB.on() ? 'true' : 'false') + '"><span>' + (AGAMB.on() ? '🎵' : '🔇') + '</span><b>Ambiance sonore · ' + AGAMB.name(st.type) + '</b><span class="muted small">' + (AGAMB.on() ? 'Activée, coupée quand tu enregistres' : 'Pour te mettre dans l’état d’esprit') + '</span></button>';
  var wv0 = '<div class="hw sw0" aria-hidden="true">' + new Array(37).join('<i></i>') + '</div>';
  var h = '<div class="top" style="display:none"></div><div class="stack ses0"><div class="sesbar"><button class="back sesx" data-act="st-screen" data-v="list" aria-label="Fermer">✕</button><div class="dash0" aria-hidden="true"><i class="on"></i><i></i><i></i></div></div><div class="sesrow"><span class="eyebrow">' + esc(grp0 ? grp0.nom : 'Exercice') + '</span><button class="chg0" data-act="st-screen" data-v="list">Changer ›</button></div>' + wv0 + '<h1 class="sesh">' + esc(curEx ? curEx.nom : 'Choisir') + '</h1><p class="sesd">' + (function () { try { var lv = exLevel(st.type); return '<span class="lvp l' + lv.lvl + '">' + esc(lv.name) + '</span> ' + (lv.next ? 'Encore ' + lv.left + ' séance' + (lv.left > 1 ? 's' : '') + ' pour «\u00a0' + TIER_NAMES[lv.lvl + 1] + '\u00a0». ' : ''); } catch (e) { return ''; } })() + esc(t.aide || '') + '</p>';
  if (st.type === 'lecture') return h + '<div class="card stack"><div class="eyebrow">Avec la caméra</div><p class="muted small" style="margin:0">Lis un discours prêt à l’emploi au prompteur en te filmant : gestes, posture, regard et voix sont analysés.</p><button class="btn" data-act="gest-lec">🎥 Lire un discours avec la caméra</button></div>' + AGDISC.pickerHTML() + '</div>';
  h += '<div class="card stack ses1"><div class="eyebrow">Choisis ton thème</div>';
  if (st.type !== 'express') h += '<div class="row">' + D.durations.map(function (d) { return '<button class="chip' + (d === st.dur ? ' on' : '') + '" data-act="st-dur" data-v="' + d + '">' + durLabel(d) + '</button>'; }).join('') + '</div>';
  if (st.type !== 'express' && exTexts()) h += exTextHtml();
  var _sl = (t && t.sujets) || [];
  if (st.type !== 'express' && st.type !== 'mot' && _sl.length > 1 && !(exTexts() && (st.mode || 'read') === 'read')) {
    var _si = _sl.indexOf(st.sujet); if (_si < 0) { _si = 0; st.sujet = _sl[0]; }
    var _it = _sl.map(function (x, i) { return '<div class="dri" data-i="' + i + '"><b>' + esc(x) + '</b></div>'; });
    h += '<div class="eyebrow" style="margin-top:6px">' + (st.type === 'debat' ? 'Choisis ton sujet' : 'Choisis ton thème') + '</div><div class="drumw"><div class="drum" data-act-set="st-subj" data-n="' + _sl.length + '" data-start="' + _si + '">' + _it.concat(_it, _it).join('') + '</div></div>';
    if (st.type === 'debat' && st.stance) h += '<p style="margin:6px 0 0">Tu défends : <span class="pill stance ' + (st.stance === 'POUR' ? 'pour' : 'contre') + '">' + st.stance + '</span> <button class="btn small ghost" data-act="st-camp">Changer de camp</button></p>';
  } else
  if (st.type !== 'express' && !(exTexts() && (st.mode || 'read') === 'read')) h += '<div><div class="eyebrow">' + (st.type === 'mot' ? 'Ton mot' : 'Sujet') + '</div><h2>' + esc(st.sujet) + '</h2>' + (st.type === 'debat' && st.stance ? '<p style="margin:6px 0 0">Tu défends : <span class="pill stance ' + (st.stance === 'POUR' ? 'pour' : 'contre') + '">' + st.stance + '</span></p>' : '') + '<div class="row" style="margin-top:6px"><button class="btn small ghost" data-act="st-new">' + (st.type === 'mot' ? 'Tirer au sort un autre mot' : st.type === 'debat' ? 'Autre sujet et autre camp' : 'Autre sujet') + '</button></div></div>';
  h += '</div>';
  if (st.type === 'express') { h += exPhaseHtml(); if (ex.phase !== 'speak') return h + '</div>'; }
  h += '<div class="card stack" id="recCard">' + recHtml() + '</div>';
  h += '<details class="acc plus0"><summary><span><b>Plus d’options</b></span><i>⌄</i></summary><div class="accb">' + ambB + '<div class="callout"><b>' + esc(t.modele) + '</b> — ' + esc(t.aide) + '</div>' + (t.exemple ? '<details class="callout"><summary><b>Voir un modèle</b></summary><p style="margin:8px 0 0;white-space:pre-line">' + esc(t.exemple) + '</p></details>' : '') + '<button class="card tap optrow" data-act="st-screen" data-v="opts"><b>Options</b><span class="muted small">Objectif, aide, transcription</span><span class="excg">›</span></button></div></details>';
  if (!st.vid) h += '<button class="btn" id="goAnalyse" data-act="analyse"' + ((st.blob || st.transcript.trim()) ? '' : ' disabled') + '>Analyser</button><div id="stStatus" class="muted small">' + esc(st.status) + '</div>';
  h += '</div>';
  return h;
}
function remainLabel() { var r = st.timerOn ? Math.max(0, st.dur - st.recSec) : (st.ended ? 0 : st.dur); return fmt(Math.ceil(r)); }
function timerHtml() {
  return '<div class="vw' + (st.rec ? ' on' : '') + '" id="vw" aria-hidden="true">' + new Array(41).join('<i></i>') + '</div><div class="timer' + (st.ended ? ' ended' : '') + '" id="tmr" aria-live="off">' + remainLabel() + '</div><div class="bar"><i id="tmrBar" style="width:' + Math.min(100, Math.round(100 * (st.recSec || 0) / st.dur)) + '%"></i></div><div class="small muted" id="tmrMsg" style="text-align:center">' + (st.ended ? 'Temps écoulé.' : 'Durée choisie : ' + durLabel(st.dur)) + '</div>';
}
function vidSwitchHtml() { return '<div class="vsw"><button class="' + (!st.vid ? 'on' : '') + '" data-act="vid-set" data-v="0">🎙 Audio seul</button><button class="' + (st.vid ? 'on' : '') + '" data-act="vid-set" data-v="1">🎥 Avec vidéo</button></div>'; }
function gestExoOpts() {
  var e = st.type === 'express', nom = (byId(D.exerciseTypes, st.type) || {}).nom || st.type;
  return { type: st.type, nom: nom, sujet: (e ? ex.theme : st.sujet) || '', stance: st.type === 'debat' && st.stance ? st.stance : '', dur: e ? exPlan(ex.T).speak : st.dur };
}
function gestLaunch(o) {
  o = o || {}; o.exos = D.exerciseTypes.filter(function (x) { return x.id !== 'express' && x.id !== 'lecture'; }).map(function (x) { return { id: x.id, nom: x.nom }; });
  o.subject = function (type) { var t = byId(D.exerciseTypes, type) || {}; return { sujet: type === 'mot' ? pick(D.wordBank) : pick(t.sujets || ['']), stance: type === 'debat' ? pick(['POUR', 'CONTRE']) : '' }; };
  o.demo = /[?&]gdemo=1/.test(location.search); o.ns = location.pathname.replace(/[^\/]*$/, '');
  o.onDone = function (h) { var id = gestImport(); if (id) view = { tab: 'studio', sub: { result: id } }; };
  o.onClose = function () { render(); };
  if (window.AGGEST) window.AGGEST.open(o);
}
function recHtml() {
  var h = '<div class="eyebrow">Étape 3 · Parle</div>' + vidSwitchHtml();
  if (st.vid) return h + '<button class="btn" data-act="gest-exo">Filmer cet exercice</button><p class="muted small" style="margin:0">Même sujet, même durée. En plus de ta voix et de tes mots, l’appli regarde tes mains, ta posture et ton regard, puis te montre sur la vidéo les moments à corriger. Le résultat revient ici.</p>';
  h += timerHtml();
  if (CAN_MIC) {
    h += '<button class="rec' + (st.rec ? ' live' : '') + '" data-act="rec-toggle" aria-label="' + (st.rec ? 'Arrêter' : 'Enregistrer') + '">' + (st.rec ? 'Stop' : 'Parler') + '</button>';
    h += '<p class="muted small" style="text-align:center;margin:0">Appuie sur REC, parle, l’enregistrement s’arrête à la fin du temps.</p>';
  } else {
    h += '<button class="btn" data-act="chrono-toggle">' + (st.timerOn ? 'Arrêter le chrono' : 'Démarrer le chrono') + '</button>';
    h += '<p class="muted small" style="margin:0">' + esc(D.recordTips.artifact) + ' Lance le chrono ici, puis le Dictaphone : un bip sonne quand le temps est écoulé.</p>';
  }
  h += '<div class="row"><label class="btn ghost small" style="cursor:pointer">Importer un enregistrement<input type="file" id="fileIn" accept="audio/*,video/*,.m4a,.mp3,.wav,.aac,.ogg,.webm,.caf" hidden></label>';
  if (st.blob) h += '<span class="pill">Audio prêt · ' + (st.audioLen ? fmt(st.audioLen) : '') + '</span>';
  h += '</div>';
  return h;
}
var beepCtx = null;
function beep0() { try { var C = window.AudioContext || window.webkitAudioContext; if (C) { beepCtx = beepCtx || new C(); if (beepCtx.resume) beepCtx.resume(); } } catch (e) {} }
function beep() {
  try {
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return; beepCtx = beepCtx || new C(); if (beepCtx.resume) beepCtx.resume();
    [0, 0.25, 0.5].forEach(function (d, i) {
      var o = beepCtx.createOscillator(), g = beepCtx.createGain(); o.frequency.value = i === 2 ? 880 : 660; o.connect(g); g.connect(beepCtx.destination);
      var t = beepCtx.currentTime + d; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.start(t); o.stop(t + 0.22);
    });
  } catch (e) {}
  try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {}
}
function startTimer() {
  clearInterval(tick); st.timerOn = true; st.ended = false; st.recSec = 0; st.recMs = Date.now();
  tick = setInterval(function () {
    st.recSec = (Date.now() - st.recMs) / 1000;
    var e = document.getElementById('tmr'); if (e) e.textContent = fmt(Math.ceil(Math.max(0, st.dur - st.recSec)));
    var b = document.getElementById('tmrBar'); if (b) b.style.width = Math.min(100, Math.round(100 * st.recSec / st.dur)) + '%';
    if (st.recSec >= st.dur) { endTimer(true); }
  }, 200);
}
function endTimer(timeUp) {
  clearInterval(tick); tick = null; st.timerOn = false;
  if (timeUp) { st.ended = true; st.recSec = st.dur; beep(); }
  if (st.rec) stopRec(); else refreshRec();
}
function studioAfterRender() {
  exAfterRender();
  var f = document.getElementById('fileIn'); if (f) f.onchange = function () { if (f.files && f.files[0]) { st.objSpans = null; setBlob(f.files[0]); } };
  var t = document.getElementById('trIn'); if (t) t.oninput = function () { st.transcript = t.value; var b = document.getElementById('goAnalyse'); if (b) b.disabled = !(st.blob || st.transcript.trim()); };
}
function setStatus(s) { if (st.discSelf && /impossible|trop court|Aucune voix|Il me faut/i.test(s)) { toast('Analyse impossible : enregistrement trop court ou sans voix.'); st.discSelf = null; } st.status = s; var e = document.getElementById('stStatus'); if (e) e.textContent = s; }
function setBlob(b) {
  st.blob = b; st.audioLen = 0; setStatus('Lecture du fichier…');
  var r = new FileReader();
  r.onload = function () {
    decode(r.result).then(function (buf) { st.pcm = buf; st.audioLen = buf.length / 16000; setStatus('Fichier prêt (' + fmt(st.audioLen) + ').'); refreshRec(); })
      .catch(function () { st.blob = null; st.pcm = null; setStatus('Ce format audio n’est pas lisible ici. Exporte en M4A, MP3 ou WAV.'); refreshRec(); });
  };
  r.onerror = function () { setStatus('Fichier illisible.'); };
  r.readAsArrayBuffer(b);
}
function refreshRec() { var c = document.getElementById('recCard'); if (c) { c.innerHTML = recHtml(); studioAfterRender(); } var b = document.getElementById('goAnalyse'); if (b) b.disabled = !(st.blob || st.transcript.trim()); }
function decode(ab) {
  var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  var ctx = new Ctx(1, 1, 16000);
  return new Promise(function (res, rej) {
    var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej);
  }).then(function (buf) {
    var ch = buf.getChannelData(0);
    if (buf.numberOfChannels > 1) { var o = new Float32Array(ch.length), c2 = buf.getChannelData(1); for (var i = 0; i < ch.length; i++) o[i] = (ch[i] + c2[i]) / 2; return o; }
    return new Float32Array(ch);
  });
}
var mr = null, chunks = [], stream = null, tick = null;
function startRec() {
  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (s) {
    stream = s; chunks = []; st.transcript = ''; st.blob = null; st.pcm = null; st.audioId = null;
    mr = pwaRecorder(s);
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = function () { s.getTracks().forEach(function (t) { t.stop(); }); var bb = new Blob(chunks, { type: mr.mimeType || 'audio/webm' }); setBlob(bb); pwaSaveRec(bb); };
    mr.start(); st.rec = true; st.objLog = null; objStart(); startTimer();
    try { vwStart(s); } catch (e) {}
    if (SR_API && S.set && S.set.sr) {
      try {
        var rc = new SR_API(); rc.lang = 'fr-FR'; rc.continuous = true; rc.interimResults = false;
        rc.onresult = function (ev) { if (objMute()) return; var t = ''; for (var i = ev.resultIndex; i < ev.results.length; i++) t += ev.results[i][0].transcript + ' '; st.transcript = (st.transcript + ' ' + t).trim(); objOnText(t); var ta = document.getElementById('trIn'); if (ta) ta.value = st.transcript; };
        rc.onend = function () { if (st.rec) { try { rc.start(); } catch (e) {} } };
        rc.start(); st.recog = rc;
      } catch (e) { st.recog = null; }
    }
    refreshRec();
  }).catch(function () { setStatus('Micro refusé ou indisponible. Importe un enregistrement à la place.'); });
}
function vwStart(s) {
  var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  var ctx = new AC(), an = ctx.createAnalyser(); an.fftSize = 128; ctx.createMediaStreamSource(s).connect(an);
  var buf = new Uint8Array(an.frequencyBinCount), hist = [];
  (function loop() {
    if (!st.rec) { try { ctx.close(); } catch (e) {} return; }
    an.getByteFrequencyData(buf); var sum = 0, n = 24; for (var i = 2; i < n; i++) sum += buf[i]; var lv = Math.min(1, sum / (n - 2) / 140);
    hist.push(lv); if (hist.length > 40) hist.shift(); window.__agLv = lv;
    var bars = document.querySelectorAll('#vw i'); for (var b = 0; b < bars.length; b++) { var v = hist[hist.length - bars.length + b] || 0; bars[b].style.height = (4 + Math.round(v * 56)) + 'px'; }
    var tb = document.querySelectorAll('#top0 .tw i'); document.querySelectorAll('#top0 .tw').forEach(function (e) { e.classList.add('live'); });
    for (var t = 0; t < tb.length; t++) { var w = hist[hist.length - tb.length + t] || 0; tb[t].style.height = (4 + Math.round(w * 18)) + 'px'; }
    requestAnimationFrame(loop);
  })();
}
function stopRec() { st.objLog = objStop(); st.rec = false; clearInterval(tick); tick = null; st.timerOn = false; try { if (st.recog) st.recog.stop(); } catch (e) {} st.recog = null; try { mr.stop(); } catch (e) {} refreshRec(); }

function doAnalyse() {
  if (st.busy) return; st.busy = true;
  var b = document.getElementById('goAnalyse'); if (b) b.disabled = true;
  var txt = st.transcript.trim();
  function finish(sig) {
    var dur = sig && sig.ok ? sig.spanSec || sig.durationSec : (st.recSec || null);
    var t = txt ? A.analyzeText(txt, dur) : null;
    if (t && !t.ok) t = null;
    if (!sig && !t) { setStatus('Il me faut un audio ou un texte.'); st.busy = false; return; }
    if (sig && !sig.ok) {
      setStatus(sig.reason === 'trop_court' ? 'Enregistrement trop court (moins de quelques secondes).' : 'Aucune voix détectée dans le fichier.');
      if (!t) { st.busy = false; if (b) b.disabled = false; return; }
      sig = null;
    }
    var pil = A.pillars(sig, t);
    var exd = st.type === 'express' ? exSessionData(sig) : null;
    var rec = { id: uid(), ex: exd || undefined, audioId: st.audioId || null, date: today(), sujet: st.sujet, stance: st.type === 'debat' ? st.stance : undefined, objs: st.objLog && st.objLog.length ? st.objLog.slice(0, 8) : undefined, type: st.type, dur: st.dur, sig: sig ? slim(sig) : null, txt: t, transcript: txt, pil: pil, disc: st.discSelf || undefined };
    var lvBefore = exLevel(st.type).lvl;
    S.sessions.unshift(rec); S.sessions = S.sessions.slice(0, 200);
    var lvAfter = exLevel(st.type);
    touchDay(); addXp(10 + exBonus(rec) + (sig ? 10 : 0) + (t ? 5 : 0) + (st.type === 'connecteurs' && t && t.steps ? t.steps.count * 3 : 0)); autoGoals();
    if (lvAfter.lvl > lvBefore) toast('Niveau ' + lvAfter.lvl + ' : ' + lvAfter.name + ' · ' + byId(D.exerciseTypes, st.type).nom, true);
    persist();
    st.busy = false; st.blob = null; st.pcm = null; st.objSpans = null; st.audioId = null; if (rec.ex) exReset(); st.transcript = ''; st.recSec = 0; st.ended = false; st.timerOn = false; st.status = ''; st.discSelf = null;
    view = { tab: 'studio', sub: { result: rec.id } }; render(); window.scrollTo(0, 0);
  }
  if (st.pcm) {
    setStatus('Analyse en cours…');
    A.analyzeSignal(objCut(st.pcm, st.objSpans), { onProgress: function (p) { setStatus('Analyse en cours… ' + Math.round(p * 100) + ' %'); } }).then(finish).catch(function () { setStatus('Analyse impossible sur ce fichier.'); st.busy = false; });
  } else finish(null);
}

window.AGDISC_HOST = {
  analyse: function (p, done) {
    var r = new FileReader();
    r.onerror = function () { done(false); };
    r.onload = function () {
      decode(r.result).then(function (pcm) {
        if (pcm.length < 16000 * 3) { toast('Enregistrement trop court pour être analysé.'); done(false); return; }
        st.busy = false; st.type = 'lecture'; st.sujet = p.d.t; st.transcript = (p.transcript || '').trim(); st.stance = undefined; st.screen = 'ex'; st.blob = p.blob; st.pcm = pcm; st.audioLen = pcm.length / 16000; st.recSec = Math.round(pcm.length / 16000); st.objLog = null; st.objSpans = null; st.audioId = null;
        st.discSelf = { id: p.d.id, t: p.d.t, but: p.d.but, ctl: p.d.controle, checks: p.self.checks, feel: p.self.feel };
        toast('Analyse de ta voix en cours…'); done(true); doAnalyse();
      }).catch(function () { toast('Ce son n’est pas lisible ici.'); done(false); });
    };
    r.readAsArrayBuffer(p.blob);
  }
};
function discResultHtml(s) {
  var d = s.disc; if (!d) return '';
  var FE = ['', 'Très tendu', 'Tendu', 'Ça va', 'À l’aise', 'Très à l’aise'], n = d.checks.filter(Boolean).length;
  var h = '<div class="card stack"><div class="eyebrow">Discours à jouer</div><h3>' + esc(d.t) + '</h3><p class="muted small" style="margin:0">' + esc(d.but) + '</p>';
  h += '<div class="eyebrow" style="margin-top:6px">1 · Ton auto-évaluation</div>';
  h += d.ctl.map(function (c, i) { return m(esc(c), d.checks[i] ? '✓ réussi' : '✗ à retravailler', d.checks[i] ? 'tag-ok' : 'tag-warn'); }).join('');
  h += m('Ressenti', esc(FE[d.feel] || '—')) + m('Critères réussis', n + ' / ' + d.ctl.length);
  h += '<div class="eyebrow" style="margin-top:6px">2 · L’évaluation de ta voix</div><p class="muted small" style="margin:0">' + (s.txt ? 'Analyse de ta voix et de ce que tu as dit (transcription automatique, qui peut se tromper sur certains mots). Compare avec ce que tu as coché.' : 'Pas de transcription cette fois (reconnaissance vocale indisponible ou refusée) : seule ta voix est analysée. Compare avec ce que tu as coché.') + '</p></div>';
  return h;
}
function slim(sig) { var s = JSON.parse(JSON.stringify(sig)); s.pauses.list = s.pauses.list.slice(0, 12); return s; }
function autoGoals() { /* les objectifs sont cochés à la main */ }

/* ---------- RÉSULTATS ---------- */
function smoothSeries(v, kind) {
  var a = [], i, j, k, last = -1, N = v.length;
  for (i = 0; i < N; i++) { var x = v[i]; a.push(x == null || (kind === 'env' && x === 0) ? null : x); }
  var first = a.findIndex(function (x) { return x != null; }); if (first < 0) return v;
  for (i = 0; i < N; i++) {
    if (a[i] != null) { last = i; continue; }
    if (last < 0) { a[i] = a[first]; continue; }
    for (j = i; j < N && a[j] == null; j++);
    if (j >= N) { a[i] = a[last]; continue; }
    a[i] = a[last] + (a[j] - a[last]) * (i - last) / (j - last);
  }
  var step = Math.max(1, Math.round(N / 140)), o = [];
  for (i = 0; i < N; i += step) { var sum = 0, c = 0; for (k = i; k < Math.min(N, i + step); k++) { sum += a[k]; c++; } o.push(sum / c); }
  var r = o.map(function (x, q) { var l = o[Math.max(0, q - 1)], rr = o[Math.min(o.length - 1, q + 1)]; return (l + 2 * x + rr) / 4; });
  return r;
}
function chart(vals, kind) {
  vals = smoothSeries(vals, kind);
  var n = vals.length; if (n < 2) return '';
  var W = 300, H = 100, min = Infinity, max = -Infinity, i;
  for (i = 0; i < n; i++) if (vals[i] != null) { min = Math.min(min, vals[i]); max = Math.max(max, vals[i]); }
  if (!isFinite(min)) return '';
  if (kind === 'pitch') { min = Math.min(min, -4); max = Math.max(max, 4); } else { min = 0; max = 1; }
  var pts = [], d = '';
  for (i = 0; i < n; i++) {
    if (vals[i] == null || (kind === 'env' && vals[i] === 0)) { pts.push(null); continue; }
    pts.push([i / (n - 1) * W, H - (vals[i] - min) / (max - min || 1) * H]);
  }
  var runs = [], cur = null;
  pts.forEach(function (p) { if (!p) { cur = null; return; } if (!cur) { cur = []; runs.push(cur); } cur.push(p); });
  var base = kind === 'pitch' ? H - (0 - min) / (max - min) * H : H, col = kind === 'pitch' ? '#e2492f' : '#6aa4ff', gid = 'g' + kind, line = '', area = '';
  runs.forEach(function (r) {
    var dd = 'M' + r.map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join('L');
    line += dd; area += dd + 'L' + r[r.length - 1][0].toFixed(1) + ' ' + base.toFixed(1) + 'L' + r[0][0].toFixed(1) + ' ' + base.toFixed(1) + 'Z';
  });
  var zero = kind === 'pitch' ? '<line x1="0" x2="' + W + '" y1="' + base + '" y2="' + base + '" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 4"/>' : '';
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".45"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>' + zero + '<path d="' + area + '" fill="url(#' + gid + ')"/><path d="' + line + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
}
function chartBox(vals, kind, sec) { var c = chart(vals, kind); return c ? '<div class="chartbox">' + c + '<div class="ct"><span>0:00</span><span>' + fmt(sec / 2) + '</span><span>' + fmt(sec) + '</span></div></div>' : ''; }
function tl(l, v, u, cls, extra) { return '<div class="tl2 ' + (cls || '') + '"><label>' + l + '</label><b' + (u == null ? '' : '') + '>' + v + (u ? '<small>' + u + '</small>' : '') + '</b>' + (extra || '') + '</div>'; }
function scale(v, lo, hi, a, b, c) { var p = Math.max(2, Math.min(98, (v - lo) / (hi - lo) * 100)); return '<div class="sc"><i style="left:' + p + '%"></i></div><div class="scl"><span>' + a + '</span><span>' + b + '</span><span>' + c + '</span></div>'; }
function secH(id, t, em, small) { return '<div id="' + id + '" class="sec"><h3>' + t + ' <em>' + em + '</em></h3>' + (small ? '<small>' + small + '</small>' : '') + '</div>'; }
function m(label, val, cls) { return '<div class="metric"><span>' + label + '</span><b class="' + (cls || '') + '">' + val + '</b></div>'; }
function clairHtml(s) {
  var a = s.sig, t = s.txt, it = [];
  function add(ic, lab, word, tone, txt) { it.push('<div class="cl ' + tone + '"><span class="clic">' + ic + '</span><div><small>' + lab + '</small><b>' + word + '</b><p>' + txt + '</p></div></div>'); }
  var wpm = t && t.wpm ? t.wpm : (a && a.rhythm ? Math.round(a.rhythm.syllPerSec * 60 / 1.6) : 0);
  if (wpm) add('⏱', 'Rythme', wpm < 110 ? 'Un peu lent' : wpm > 165 ? 'Un peu rapide' : 'Bon rythme', wpm < 110 || wpm > 165 ? 'mid' : 'ok', wpm < 110 ? 'Tu parles à environ ' + wpm + ' mots par minute. Accélère légèrement pour garder l’attention.' : wpm > 165 ? 'Environ ' + wpm + ' mots par minute : on risque de te perdre. Ralentis aux idées importantes.' : 'Environ ' + wpm + ' mots par minute : facile à suivre.');
  if (a && a.pitch) { var sd = a.pitch.sdSemitones; add('〰', 'Voix', sd < 2 ? 'Plutôt plate' : sd > 4 ? 'Très expressive' : 'Vivante', sd < 2 ? 'bad' : 'ok', sd < 2 ? 'Ta voix bouge peu. Monte et descends davantage pour marquer les idées.' : sd > 4 ? 'Ta voix varie beaucoup : c’est expressif, garde le contrôle.' : 'Ta voix monte et descend naturellement : c’est ce qui garde l’attention.'); }
  if (a && a.pauses) { var bl = a.pauses.blank; add('⏸', 'Pauses', bl ? bl + ' blanc' + (bl > 1 ? 's' : '') : 'Bien placées', bl > 2 ? 'bad' : bl ? 'mid' : 'ok', bl ? 'Un blanc est un silence trop long. Remplace-le par une pause courte et une respiration.' : 'Tes silences sont courts et maîtrisés : ils laissent le temps de comprendre.'); }
  if (t && t.fillers) { var f = t.fillers.total; add('✋', 'Mots parasites', f ? f + ' relevé' + (f > 1 ? 's' : '') : 'Aucun', t.fillers.per100 > 3 ? 'bad' : f ? 'mid' : 'ok', f ? 'Ce sont les « euh », « donc », « voilà ». Remplace-les par un silence.' : 'Ton discours est propre, sans remplissage.'); }
  if (a && a.endings) { var fd = Math.round(a.endings.fadingShare * 100); add('↘', 'Fins de phrase', fd > 50 ? 'Elles retombent' : 'Bien tenues', fd > 50 ? 'mid' : 'ok', fd > 50 ? 'Ta voix s’éteint à la fin de ' + fd + ' % des phrases. Garde de l’énergie jusqu’au dernier mot.' : 'Tu gardes de l’énergie jusqu’au bout des phrases.'); }
  if (!it.length) return '';
  var good = it.filter(function (x) { return x.indexOf('cl ok') > -1; }).length;
  var head = good === it.length ? 'Très bonne prise de parole' : good >= Math.ceil(it.length / 2) ? 'Une bonne base, quelques points à améliorer' : 'Des points clairs à travailler';
  return '<div id="rs-clair" class="card clair"><div class="eyebrow">En clair</div><h3>' + head + '</h3><p class="cap">' + good + ' point' + (good > 1 ? 's' : '') + ' réussi' + (good > 1 ? 's' : '') + ' sur ' + it.length + '. Vert : bien. Doré : à surveiller. Rouge : à travailler.</p><div class="cls">' + it.join('') + '</div></div>';
}
function vResult(id) {
  var s = byId(S.sessions, id);
  if (!s) return '<p>Séance introuvable.</p><button class="btn" data-act="back">Retour</button>';
  var a = s.sig, t = s.txt, h = '<div class="top"><div><div class="eyebrow">' + esc(s.date) + ' · ' + esc(durLabel(s.dur)) + '</div><h1>Résultat</h1></div><button class="btn small ghost" data-act="back">Fermer</button></div><div class="stack">' + (window.AGREF_howBtn ? AGREF_howBtn(s.type) : '');
  h += '<div class="jump"><a href="#" data-jump="rs-prio">À travailler</a>' + (a ? '<a href="#" data-jump="rs-voix">Voix</a><a href="#" data-jump="rs-courbes">Courbes</a>' : '') + (t ? '<a href="#" data-jump="rs-mots">Mots</a><a href="#" data-jump="rs-tx">Transcription</a>' : '') + '<a href="#" data-jump="aiBox">Coach</a></div>';
  h += '<div class="card hero red res0"><div class="eyebrow">Ta prise de parole</div><div class="sj">' + esc(s.sujet) + '</div>' + pillarsHtml(s.pil) + pilEvHtml(s) + '</div>';
  h += clairHtml(s);
  h += discResultHtml(s);
  if (s.gest) h += '<div class="card"><div class="eyebrow">Gestuelle</div><h3>' + s.gest.score + ' / 100</h3>' + (s.gest.prio && s.gest.prio.length ? '<p class="muted small" style="margin:0 0 8px">À corriger : ' + s.gest.prio.map(esc).join(' · ') + '</p>' : '') + '<button class="btn" data-act="gest-view" data-v="' + s.gest.id + '">Voir la vidéo et les moments à corriger</button></div>';
  h += exResultHtml(s);
  h += objResultHtml(s);
  h += '<div id="rs-prio" class="card hi"><div class="eyebrow">À travailler en premier</div><div class="prio">' + adviceList(a, t).slice(0, 3).map(function (x, i) { return '<div class="it"><div class="n">' + (i + 1) + '</div><div><b>' + esc(x[0]) + '</b><p>' + esc(x[1]) + '</p></div></div>'; }).join('') + '</div>' + (function () { var n = nextExFor(adviceList(a, t)); return '<div class="recx"><b>Exercice conseillé : ' + esc(n[1]) + '</b><p>' + esc(n[2]) + '</p><button class="btn" data-act="ex-go" data-v="' + n[0] + '">Faire cet exercice</button></div>'; })() + '</div>';
  if (a) {
    var T = [];
    T.push(tl('Durée (parole)', fmt(a.spanSec), '', '', '<div class="cap">' + a.speechSec + ' s de voix</div>'));
    if (a.pitch) {
      T.push(tl('Hauteur médiane', a.pitch.medianHz, 'Hz'));
      T.push(tl('Variation de hauteur', a.pitch.sdSemitones, 'demi-tons', a.pitch.sdSemitones < 2 ? 'warn wide' : 'ok wide', scale(a.pitch.sdSemitones, 0, 6, 'plat &lt; 2', 'vivant 2–4', 'très marqué &gt; 4')));
      T.push(tl('Étendue (p10–p90)', a.pitch.rangeSemitones, 'demi-tons'));
    }
    T.push(tl('Variation de volume', a.volume.sdDb, 'dB'));
    T.push(tl('Débit syllabique', a.rhythm.syllPerSec, 'syll/s'));
    T.push(tl('Plus longue pause', a.pauses.longest, 's'));
    var pc = a.pauses, pt = Math.max(1, pc.short + pc.long + pc.blank);
    T.push(tl('Pauses', pc.count, '', pc.blank ? 'warn wide' : 'wide', '<div class="stkb"><i style="flex:' + pc.short + ';background:#6fbf93"></i><i style="flex:' + pc.long + ';background:#e9b949"></i><i style="flex:' + pc.blank + ';background:#e2492f"></i></div><div class="stkl"><span><i style="background:#6fbf93"></i>courtes ' + pc.short + '</span><span><i style="background:#e9b949"></i>longues ' + pc.long + '</span><span><i style="background:#e2492f"></i>blancs ' + pc.blank + '</span></div>'));
    T.push(tl('Fins montantes', Math.round(a.endings.risingShare * 100), '%', '', '<div class="rmini"><i style="width:' + Math.round(a.endings.risingShare * 100) + '%;background:#6fbf93"></i></div>'));
    T.push(tl('Fins qui s’éteignent', Math.round(a.endings.fadingShare * 100), '%', '', '<div class="rmini"><i style="width:' + Math.round(a.endings.fadingShare * 100) + '%;background:#e9b949"></i></div>'));
    h += secH('rs-voix', 'Ta', 'voix', 'mesurée sur l’enregistrement') + '<div class="card"><div class="tiles">' + T.join('') + '</div><p class="note2">Repères de l’appli (pas des normes scientifiques) : variation de hauteur &lt; 2 plat, 2–4 vivant, &gt; 4 très marqué.</p></div>';
    h += secH('rs-courbes', 'Courbes de', 'voix') + '<div class="card"><div class="lbl" style="margin-top:0">Courbe de hauteur</div><p class="cap">Écart à ta hauteur médiane, en demi-tons, sur toute la durée.</p>' + chartBox(a.series.pitch, 'pitch', a.spanSec) + '<div class="lbl">Énergie de la voix</div>' + chartBox(a.series.env, 'env', a.spanSec) + '</div>';
  }
  if (t) {
    var M = [];
    M.push(tl('Mots', t.words, '', t.wpm && (t.wpm < 110 || t.wpm > 160) ? 'warn' : '', t.wpm ? '<div class="cap">' + t.wpm + ' mots/min</div>' : ''));
    M.push(tl('Tics', t.fillers.total + (t.fillers.top.length ? '' : ''), '', t.fillers.per100 > 3 ? 'bad' : 'ok', t.fillers.top.length ? '<div class="cap">' + t.fillers.top.map(function (x) { return esc(x[0]) + ' ×' + x[1]; }).join(', ') + '</div>' : ''));
    M.push(tl('Atténuations', t.hedges.total)); M.push(tl('Mots vagues', t.vague.total)); M.push(tl('Connecteurs logiques', t.connectors.total)); M.push(tl('Preuves (chiffres, sources)', t.evidence.total)); M.push(tl('Marqueurs de récit', t.story.total));
    M.push(tl('Annonce du plan', t.planAnnounced ? 'oui' : 'non', '', t.planAnnounced ? 'ok' : 'warn')); M.push(tl('Questions posées', t.questions)); M.push(tl('Je / vous-nous', t.address.je + ' / ' + t.address.vous));
    if (t.repeats && t.repeats.length) M.push('<div class="tl2 wide"><label>Mots répétés</label><b style="font-size:19px">' + esc(t.repeats.join(' · ')) + '</b></div>');
    h += secH('rs-mots', 'Tes', 'mots', t.words + ' mots') + '<div class="card"><div class="tiles">' + M.join('') + '</div></div>';
    if (s.type === 'connecteurs') h += stepsHtml(t);
    h += secH('rs-tx', 'Ta', 'transcription') + '<div class="card"><div class="lg"><span class="tic">tic</span><span class="att">atténuation</span><span class="vag">mot vague</span></div><p class="tx">' + A.markTics(s.transcript).map(function (p) { return p.k ? '<mark class="' + p.k + '">' + esc(p.t) + '</mark>' : esc(p.t); }).join('') + '</p></div>';
  }
  h += coachBox(s);
  h += '<div class="row"><button class="btn" data-act="again">Refaire</button><button class="btn ghost" data-act="back">Terminer</button><button class="btn ghost small" data-act="sess-del" data-v="' + s.id + '">Supprimer la séance</button></div></div>';
  return h;
}
function aiHtml(ai) {
  return '<div class="callout"><p><b>Point fort.</b> ' + esc(ai.fort) + '</p><p><b>À corriger d’abord.</b> ' + esc(ai.priorite) + '</p><p style="margin:0"><b>Exercice.</b> ' + esc(ai.exercice) + '</p></div>';
}
/* ---------- COURS ---------- */
var quizState = null;
function vCourse() {
  if (view.sub === 'erist') return vErist();
  if (view.sub === 'erist-quiz') return vEristQuiz();
  if (view.sub) return vLesson(view.sub);
  var dn0 = D.lessons.filter(function (l) { return S.done[l.id]; }).length;
  var h = '<div class="top" style="display:none"><h1>Cours</h1></div><div class="card crs0"><div class="row" style="justify-content:space-between"><span class="muted">Progression</span><b>' + dn0 + ' / ' + D.lessons.length + '</b></div><div class="bar" style="margin-top:10px"><i style="width:' + Math.max(2, Math.round(100 * dn0 / D.lessons.length)) + '%"></i></div></div>';
  h += '<button class="card tap crs1" data-act="erist-open"><div><b>Éristique : les 38 fiches</b><p class="muted small">Reconnaître et contrer les ruses d’un débat, avec quiz.</p></div><i>›</i></button>';
  h += '<div class="call" style="margin-bottom:14px">Les chapitres 1 à 15 reprennent ton Tome I. Les chapitres 16 à 48, les leçons « Argumenter » et les bonus suivent le plan de ton livre ; ils sont rédigés par l’appli à partir des sources citées et seront à remplacer par tes Tomes II et III.</div><div class="stack">';
  var CX = [170, 251.6, 163.2, 81.6, 156.4], first = true, curSet = false;
  D.modules.forEach(function (mo) {
    var ls = D.lessons.filter(function (l) { return l.m === mo.id; }); if (!ls.length) return;
    var dn = ls.filter(function (l) { return S.done[l.id]; }).length;
    var H = 24 + 112 * ls.length + 20, d = 'M' + CX[0] + ' 52', nodes = '';
    ls.forEach(function (l, i) {
      var cx = CX[i % 5], y = 52 + 112 * i;
      if (i) { var px = CX[(i - 1) % 5]; d += ' C' + px + ' ' + (y - 56) + ' ' + cx + ' ' + (y - 56) + ' ' + cx + ' ' + y; }
      var done = !!S.done[l.id], cur = !done && !curSet; if (cur) curSet = true;
      nodes += '<button class="pn ' + (done ? 'done' : cur ? 'cur' : '') + '" style="left:' + (cx - 28) + 'px;top:' + (24 + 112 * i) + 'px" data-act="lesson" data-v="' + l.id + '" data-slopen="' + l.id + '"><span class="pc">' + (done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>' : esc(l.n)) + '</span><span class="pl ' + (cx >= 170 ? 'l' : 'r') + '"><small>' + (done ? 'Terminé' : 'Leçon') + ' · ' + l.min + ' min</small><b>' + esc(l.titre) + '</b></span></button>';
    });
    h += '<details class="mod"' + (first ? ' open' : '') + '><summary><span><span class="eyebrow">' + esc(mo.tome) + '</span><br><b style="font:600 19px var(--serif)">' + esc(mo.titre) + '</b></span><span class="muted">' + dn + ' / ' + ls.length + '</span></summary><p class="muted small" style="margin:0 0 6px">' + esc(mo.sous) + '</p><div class="path" style="height:' + H + 'px"><svg width="340" height="' + H + '"><path d="' + d + '" fill="none" stroke="var(--edge)" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round"/></svg>' + nodes + '</div>';
    if (mo.id === 'er') h += '<div class="row" style="margin-top:10px"><button class="btn small ghost" data-act="erist-open">Les 38 fiches</button><button class="btn small ghost" data-act="erist-quiz">Quiz global</button></div>';
    h += '</details>'; first = false;
  });
  return h + '</div>';
}
function box(cls, label, body) { return '<div class="box ' + cls + '"><b>' + label + '</b><div>' + body + '</div></div>'; }
function vLesson(id) {
  var l = byId(D.lessons, id); if (!l) return '';
  var idx = D.lessons.indexOf(l), prev = D.lessons[idx - 1], next = D.lessons[idx + 1];
  var h = '<div class="top"><button class="btn small ghost" data-act="course-back">← Cours</button><span class="row"><button class="btn small" data-slopen="' + l.id + '">▶ Diaporama</button><span class="pill">' + l.min + ' min</span></span></div><div class="stack">';
  h += '<div><div class="eyebrow">' + (l.src === 'schop' ? 'Éristique ' : l.m === 'cx' ? 'Atelier ' : 'Chapitre ') + esc(l.n) + (l.src === 'livre' ? ' · ton Tome I' : l.src === 'schop' ? ' · d’après Schopenhauer, reformulé par l’appli' : ' · rédigé par l’appli') + '</div><h1>' + esc(l.titre) + '</h1></div>';
  if (l.accroche) h += '<p class="lead">' + esc(l.accroche) + '</p>';
  h += '<div class="card prose">' + l.sections.map(function (sec) { return '<h3>' + esc(sec.h) + '</h3>' + sec.p.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join(''); }).join('') + '</div>';
  if (l.retenir) h += box('b-ret', 'À retenir', '<ul>' + l.retenir.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>');
  if (l.erreur) h += box('b-err', 'Erreur fréquente', esc(l.erreur));
  if (l.methode) h += box('b-met', 'Méthode rapide', esc(l.methode));
  if (l.exercice) h += box('b-exo', 'Exercice', esc(l.exercice) + '<div style="margin-top:8px"><button class="btn small" data-act="go-studio">Aller au Studio</button></div>');
  h += '<div class="card" id="quizBox">' + quizHtml(l) + '</div>';
  if (l.sources && l.sources.length) h += '<div class="small muted">Sources : ' + l.sources.map(function (s) { return s.u ? '<a href="' + esc(s.u) + '" target="_blank" rel="noopener">' + esc(s.t) + '</a>' : esc(s.t); }).join(' · ') + '</div>';
  if (S.done[l.id] || S.quiz[l.id] != null) h += '<div class="row"><button class="btn small ghost" data-act="lesson-reset" data-v="' + l.id + '">Refaire cette leçon (progression gardée 24 h dans la corbeille)</button></div>';
  h += '<div class="row" style="justify-content:space-between">' + (prev ? '<button class="btn small ghost" data-act="lesson" data-v="' + prev.id + '">← ' + esc(prev.titre).slice(0, 28) + '</button>' : '<span></span>') + (next ? '<button class="btn small ghost" data-act="lesson" data-v="' + next.id + '">' + esc(next.titre).slice(0, 28) + ' →</button>' : '') + '</div>';
  return h + '</div>';
}
function quizHtml(l) {
  if (!quizState || quizState.id !== l.id) quizState = { id: l.id, i: 0, score: 0, ans: null };
  var q = l.quiz[quizState.i];
  if (!q) {
    return '<h3>Quiz terminé</h3><p>Score : ' + quizState.score + ' / ' + l.quiz.length + '</p><button class="btn small" data-act="quiz-reset">Refaire</button>';
  }
  var h = '<div class="eyebrow">Question ' + (quizState.i + 1) + ' / ' + l.quiz.length + '</div><h3>' + esc(q.q) + '</h3>';
  q.o.forEach(function (o, i) {
    var c = '';
    if (quizState.ans != null) c = i === q.a ? ' good' : (i === quizState.ans ? ' badc' : '');
    h += '<button class="opt' + c + '" data-act="quiz-ans" data-v="' + i + '"' + (quizState.ans != null ? ' disabled' : '') + '>' + esc(o) + '</button>';
  });
  if (quizState.ans != null) h += '<p class="small" style="margin-top:10px">' + esc(q.e) + '</p><button class="btn small" data-act="quiz-next">Suivant</button>';
  return h;
}
function quizAnswer(i) {
  var l = byId(D.lessons, quizState.id), q = l.quiz[quizState.i];
  if (quizState.ans != null) return; quizState.ans = i; if (i === q.a) quizState.score++;
  document.getElementById('quizBox').innerHTML = quizHtml(l);
}
function quizNext() {
  var l = byId(D.lessons, quizState.id); quizState.i++; quizState.ans = null;
  if (quizState.i >= l.quiz.length) {
    if (!S.done[l.id]) { var md0 = modulesDone().length; S.done[l.id] = today(); touchDay(); addXp(15); if (modulesDone().length > md0) { addXp(30); toast('Module validé !', true); } persist(); }
    S.quiz[l.id] = Math.max(S.quiz[l.id] || 0, quizState.score); persist();
  }
  document.getElementById('quizBox').innerHTML = quizHtml(l);
}

/* ---------- ORATEURS ---------- */
var oFilter = 'Tous', typeQ = null;
function vOrators() {
  if (view.sub === 'type') return vType();
  if (view.sub) return vOrator(view.sub);
  var tags = ['Tous'], i;
  D.orators.forEach(function (o) { o.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
  tags = ['Tous'].concat(tags.slice(1).sort(function (a, b) { return a.localeCompare(b, 'fr'); }));
  var h = '<div class="top"><h1>Orateurs</h1></div><div class="stack">';
  var A2 = S.type ? D.archetypes[S.type] : null;
  h += '<button class="card tap" data-act="type-open"><div class="eyebrow">Ton type d’orateur</div><h3>' + (A2 ? esc(A2.nom) : 'Découvrir mon type') + '</h3><p class="muted small" style="margin:6px 0 0">' + (A2 ? esc(A2.formule) + ' · refaire le test' : '8 questions. Modèle propre à l’appli, pas une typologie scientifique.') + '</p></button>';
  h += '<div class="hscroll">' + tags.map(function (t) { return '<button class="chip' + (oFilter === t ? ' on' : '') + '" data-act="o-filter" data-v="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>';
  D.orators.filter(function (o) { return oFilter === 'Tous' || o.tags.indexOf(oFilter) >= 0; }).forEach(function (o) {
    h += '<button class="card tap orc" data-act="orator" data-v="' + o.id + '"><span class="av" aria-hidden="true">' + esc(o.nom.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('')) + '</span><div class="orb"><div class="eyebrow">' + esc(o.epoque) + ' · ' + esc(o.lieu) + '</div><h3>' + esc(o.nom) + '</h3><p class="muted small" style="margin:4px 0 0">' + esc(o.discours.titre) + ' · ' + esc(D.archetypes[o.archetype].nom) + '</p></div><i class="orch">›</i></button>';
  });
  h += '<div class="small muted">Les « techniques » et l’archétype associé à chaque orateur sont une lecture pédagogique de l’appli.</div></div>';
  return h;
}
function vOrator(id) {
  var o = byId(D.orators, id); if (!o) return '';
  var ar = D.archetypes[o.archetype];
  var h = '<div class="top" style="display:none"><button class="btn small ghost" data-act="orators-back">← Orateurs</button></div><div class="stack">';
  h += '<div class="otags">' + [].concat(o.tags || []).slice(0, 2).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>';
  h += '<div class="card"><div class="eyebrow">' + esc(o.genre) + '</div><h3>' + esc(o.discours.titre) + '</h3><p class="muted small">' + esc(o.discours.date) + ' · ' + esc(o.discours.cadre) + '</p><p>' + esc(o.contexte) + '</p><p class="muted small" style="margin:0">' + esc(o.parcours) + '</p></div>';
  if (o.oeuvres) h += '<div class="card"><h3>Ses livres</h3>' + o.oeuvres.map(function (w) { return '<p style="margin:0 0 8px"><b>' + esc(w.titre) + '</b> <span class="muted small">(' + esc(w.date) + ')</span>' + (w.note ? '<br><span class="small">' + esc(w.note) + '</span>' : '') + '</p>'; }).join('') + '</div>';
  if (o.id === 'schopenhauer') h += '<button class="btn" data-act="lesson" data-v="e0">Suivre le cours sur ses 38 stratagèmes</button>';
  h += '<div class="card"><h3>Ce qu’on peut en apprendre</h3>' + o.techniques.map(function (t) { return '<p><b>' + esc(t.nom) + '.</b> ' + esc(t.texte) + '</p>'; }).join('') + '<p class="muted small" style="margin:0">Archétype rapproché : ' + esc(ar.nom) + '</p></div>';
  h += '<div class="card"><div class="eyebrow">Essaie</div><h3>' + esc(o.essai.label) + '</h3><p>' + esc(o.essai.consigne) + '</p><button class="btn small" data-act="o-try" data-v="' + o.id + '">Aller au Studio</button></div>';
  h += '<div class="small muted">Sources : ' + o.sources.map(function (s) { return '<a href="' + esc(s.u) + '" target="_blank" rel="noopener">' + esc(s.t) + '</a>'; }).join(' · ') + '</div></div>';
  return h;
}
function vType() {
  if (!typeQ) typeQ = { i: 0, sc: { L: 0, E: 0, P: 0 }, done: false };
  var Q = D.typeQuiz;
  if (typeQ.done) {
    var ar = D.archetypes[S.type];
    var sim = D.orators.filter(function (o) { return o.archetype === S.type; });
    return '<div class="top"><button class="btn small ghost" data-act="orators-back">← Orateurs</button></div><div class="stack"><div class="eyebrow">Ton type</div><h1>' + esc(ar.nom) + '</h1><p class="muted">' + esc(ar.formule) + '</p><div class="card"><p>' + esc(ar.texte) + '</p><p><b>Force.</b> ' + esc(ar.force) + '</p><p><b>Risque.</b> ' + esc(ar.risque) + '</p><p style="margin:0"><b>À travailler.</b> ' + esc(ar.travail) + '</p></div>' + (sim.length ? '<div class="card"><h3>Orateurs proches</h3>' + sim.map(function (o) { return '<button class="metric" style="width:100%;background:none;border:0;border-bottom:1px solid var(--line);text-align:left;cursor:pointer" data-act="orator" data-v="' + o.id + '"><span>' + esc(o.nom) + '</span><span class="muted small">' + esc(o.discours.titre) + '</span></button>'; }).join('') + '</div>' : '') + '<p class="muted small">Résultat issu d’un modèle propre à l’appli (trois axes : logos, ethos, pathos), pas d’un test validé scientifiquement.</p><button class="btn ghost" data-act="type-open">Refaire le test</button></div>';
  }
  var q = Q[typeQ.i];
  return '<div class="top"><button class="btn small ghost" data-act="orators-back">← Orateurs</button><span class="pill">' + (typeQ.i + 1) + ' / ' + Q.length + '</span></div><div class="stack"><h2>' + esc(q.q) + '</h2>' + q.o.map(function (o, i) { return '<button class="opt" data-act="type-ans" data-v="' + i + '">' + esc(o.t) + '</button>'; }).join('') + '</div>';
}

/* ---------- PREUVES ---------- */
var proofTopic = '';
function briefText(t) {
  return 'Je prépare un discours sur : « ' + t + ' ».\nFais une recherche web et donne-moi :\n1. 5 faits ou chiffres récents, chacun avec date, source exacte et lien.\n2. Les arguments les plus solides POUR et CONTRE, avec la meilleure preuve de chaque côté.\n3. 2 exemples concrets ou études de cas vérifiables.\n4. 1 citation ou 1 orateur qui a traité ce sujet (avec la source).\n5. Ce qui est contesté ou incertain.\nIndique clairement ce que tu n’as pas pu vérifier. Format : liste courte, utilisable à l’oral.';
}

/*@@PREP@@*/
/*@@ERIST@@*/

/* ---------- événements ---------- */
document.addEventListener('click', function (ev) {
  var el = ev.target.closest('[data-act]'); if (!el) return;
  var act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
  if (exAct(act, v, el) || objAct(act, v, el) || pwaAct(act, v, el, ev) || prepAct(act, v, el) || eristAct(act, v)) return;
  switch (act) {
    case 'tab':
    case 'tab_': if (v === 'studio' && !st.rec) { st.screen = 'list'; if (window.AGDISC && AGDISC.reset) AGDISC.reset(); } go(v); break;
    case 'vid-set': st.vid = v === '1'; try { localStorage.setItem('ab_vid', st.vid ? '1' : '0'); } catch (e) {} render(); break;
    case 'gest-exo': AGAMB.stop(); gestLaunch({ exo: gestExoOpts() }); break;
    case 'ex-go': view = { tab: 'studio', sub: null }; setExType(v); render(); window.scrollTo(0, 0); break;
    case 'gest-open': AGAMB.stop(); gestLaunch({}); break;
    case 'gest-lec': gestLaunch({ exo: { type: 'lecture', nom: 'Discours à jouer', sujet: '', stance: '', dur: 0 } }); break;
    case 'gest-view': gestLaunch({ open: v }); break;
    case 'reco': var g = JSON.parse(v); go(g[0], g[1]); break;
    case 'goal-add': var gi = document.getElementById('goalIn'); if (gi && gi.value.trim()) { S.goals.push({ id: uid(), t: gi.value.trim(), done: false }); persist(); render(); } break;
    case 'goal-toggle': S.goals.forEach(function (x) { if (x.id === v) { x.done = !x.done; if (x.done) addXp(20); } }); persist(); render(); break;
    case 'goal-del': S.goals = S.goals.filter(function (x) { return x.id !== v; }); persist(); render(); break;
    case 'hfil': hFil = v || 'all'; render(); break;
    case 'open-session': view = { tab: 'studio', sub: { result: v } }; render(); window.scrollTo(0, 0); break;
    case 'st-screen': if (st.rec || st.timerOn) break; st.screen = v; render(); window.scrollTo(0, 0); break;
    case 'warm-close': case 'warm-next': case 'warm-go': warmAct(act); break;
    case 'st-type': setExType(v); render(); window.scrollTo(0, 0); break;
    case 'st-group': if (v === 'banque') { st.screen = 'bank'; render(); window.scrollTo(0, 0); break; } st.exGroup = v || null; render(); window.scrollTo(0, 0); break;
    case 'st-mode': st.mode = v; render(); break;
    case 'st-subj': var _t2 = byId(D.exerciseTypes, st.type); st.sujet = _t2.sujets[+v]; render(); break;
    case 'st-camp': st.stance = st.stance === 'POUR' ? 'CONTRE' : 'POUR'; render(); break;
    case 'st-textset': st.ti = +v; render(); break;
    case 'st-text': var _L = exTexts() || []; if (_L.length) { var _f = txIdx(_L); var _p = _f.length > 1 ? _f : _L.map(function (x, i) { return i; }); var _c = _p.indexOf((st.ti || 0) % _L.length); if (v === 'r') st.ti = _p[Math.floor(Math.random() * _p.length)]; else st.ti = _p[((_c < 0 ? 0 : _c) + (+v) + _p.length) % _p.length]; } render(); break;
    case 'bk-tab': st.bk = v; render(); break;
    case 'bk-fav': var _f = bkFavs(), _i = _f.indexOf(v); if (_i > -1) _f.splice(_i, 1); else _f.push(v); bkSet('ab_carnet_fav', _f); render(); break;
    case 'bk-use': var _p = v.split(':'); st.type = _p[0]; st.mode = 'read'; st.ti = +_p[1]; st.sujet = null; st.screen = 'ex'; render(); window.scrollTo(0, 0); break;
    case 'bk-word': var _w = (document.getElementById('bkw') || {}).value; if (_w && _w.trim()) { var _ws = bkGet('ab_carnet_words', []); _ws.push(_w.trim()); bkSet('ab_carnet_words', _ws); render(); } break;
    case 'bk-save': bkSet('ab_carnet_notes', (document.getElementById('bkn') || {}).value || ''); render(); break;
    case 'st-dur': if (st.rec || st.timerOn) break; st.dur = +v; st.ended = false; st.recSec = 0; (function () { var L = exTexts(); if (L) { var f = txIdx(L); if (f.length && f.indexOf((st.ti || 0) % L.length) < 0) st.ti = f[0]; } })(); render(); break;
    case 'st-new': newSubject(); render(); break;
    case 'amb-toggle': if (AGAMB.on()) AGAMB.stop(); else AGAMB.start(st.type); render(); break;
    case 'rec-toggle': AGAMB.stop(); if (!st.rec) objPrime(); st.rec ? endTimer(false) : recCount(startRec); break;
    case 'chrono-toggle': if (st.timerOn) endTimer(false); else { beep0(); startTimer(); refreshRec(); } break;
    case 'analyse': AGAMB.stop(); doAnalyse(); break;
    case 'back': view = { tab: view.tab === 'studio' || view.tab === 'settings' ? 'home' : view.tab, sub: null }; render(); break;
    case 'again': view = { tab: 'studio', sub: null }; render(); break;
    case 'lesson': quizState = null; go('course', v); break;
    case 'course-back': go('course'); break;
    case 'go-studio': go('studio'); break;
    case 'quiz-ans': quizAnswer(+v); break;
    case 'quiz-next': quizNext(); break;
    case 'quiz-reset': quizState = null; document.getElementById('quizBox').innerHTML = quizHtml(byId(D.lessons, view.sub)); break;
    case 'o-filter': oFilter = v; render(); break;
    case 'orator': go('orators', v); break;
    case 'orators-back': go('orators'); break;
    case 'type-open': typeQ = null; go('orators', 'type'); break;
    case 'type-ans': var qq = D.typeQuiz[typeQ.i], ch = qq.o[+v]; for (var k in ch.s) typeQ.sc[k] += ch.s[k]; typeQ.i++; if (typeQ.i >= D.typeQuiz.length) { typeQ.done = true; S.type = D.archetypeFor(typeQ.sc); addXp(10); persist(); } render(); break;
    case 'o-try': var o = byId(D.orators, v); st.screen = 'ex'; st.type = o.essai.type; st.dur = o.essai.duree; st.sujet = o.essai.label + ' — ' + o.essai.consigne; go('studio'); break;
    case 'brief': var ti = document.getElementById('topicIn'); proofTopic = ti.value.trim(); if (!proofTopic) break; var bt = briefText(proofTopic); document.getElementById('briefOut').innerHTML = '<pre class="brief" id="briefPre">' + esc(bt) + '</pre><button class="btn small ghost" style="margin-top:8px" data-act="copy">Copier</button>'; break;
    case 'copy': var pre = document.getElementById('briefPre'); try { navigator.clipboard.writeText(pre.textContent).then(function () { el.textContent = 'Copié'; }, function () { selectNode(pre); }); } catch (e) { selectNode(pre); } break;
  }
});
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'goalIn') { var b = document.querySelector('[data-act="goal-add"]'); if (b) b.click(); } });
function selectNode(n) { var r = document.createRange(); r.selectNodeContents(n); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }

/* ---------- démarrage ---------- */
loadLocal(); exLoad(); pwaBoot(); render();
})();
