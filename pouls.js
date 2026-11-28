/* Espace « Pouls » de Studiom Admin.
   Il travaille directement sur le projet Firebase de Pouls (pouls-ca330), avec sa propre connexion Google.
   Les droits viennent des règles Firestore de Pouls : seul le compte administrateur de Pouls peut lire ou modifier.
   Aucune adresse e-mail n'est écrite ici (fichier public) : l'accès est vérifié par une lecture test. */
window.PoulsAdmin = function (H) {
  'use strict';
  var $ = H.$, esc = H.esc, fmtN = H.fmtN, toast = H.toast;
  var CFG = {
    apiKey: 'AIzaSyAPVmN2z2vjta0PaKx-hm-dpH6MaiWD5Hc', authDomain: 'pouls-ca330.firebaseapp.com', projectId: 'pouls-ca330',
    storageBucket: 'pouls-ca330.firebasestorage.app', messagingSenderId: '844175368643', appId: '1:844175368643:web:bd0c32efe4ea685a5c5d76'
  };
  var SITE = 'https://pouls-ca330.web.app/', ANCIEN_ADMIN = 'https://pouls-admin.web.app/';
  var REST = 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents';
  var app = firebase.initializeApp(CFG, 'pouls'), auth = app.auth(), db = app.firestore();
  var FV = firebase.firestore.FieldValue, TS = firebase.firestore.Timestamp;
  var J = 864e5;

  // ---------- connexion ----------
  var user = null, ready = false, admin = null, loginErr = '';
  auth.onAuthStateChanged(function (u) {
    user = u; ready = true; admin = null; badges = {}; cache = {};
    if (u && !u.isAnonymous) {
      db.collection('usagers').limit(1).get()
        .then(function () { admin = true; refreshBadges(); }, function () { admin = false; })
        .then(function () { H.refresh(); });
    } else { admin = false; }
    H.refresh();
  });
  function signIn() {
    loginErr = '';
    var p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    auth.signInWithPopup(p).catch(function (e) {
      if (e && e.code === 'auth/popup-closed-by-user') return;
      loginErr = e && e.code === 'auth/unauthorized-domain'
        ? 'Ce site n\'est pas encore autorisé par Pouls. Dans la console Firebase du projet Pouls : Authentication › Paramètres › Domaines autorisés › Ajouter un domaine : studiom-admin.github.io'
        : 'Connexion impossible : ' + (e && (e.code || e.message) || 'erreur');
      H.refresh();
    });
  }
  function login() {
    var body;
    if (!ready || (user && admin === null)) body = '<p class="muted">Vérification de l\'accès à Pouls…</p>';
    else if (!user || user.isAnonymous) body = '<p class="muted">Pouls a sa propre connexion. Connecte-toi avec le compte Google administrateur de Pouls (une seule fois : elle est mémorisée).</p><button class="btn" type="button" id="p-signin">Se connecter à Pouls avec Google</button>';
    else body = '<p>Le compte <b>' + esc(user.email) + '</b> n\'a pas accès à l\'administration de Pouls.</p><button class="btn ghost" type="button" id="p-out">Changer de compte</button>';
    $('view').innerHTML = '<div class="card"><h2>Pouls</h2>' + body + (loginErr ? '<p class="small" style="color:var(--bad)">' + esc(loginErr) + '</p>' : '') + '</div>';
    if ($('p-signin')) $('p-signin').onclick = signIn;
    if ($('p-out')) $('p-out').onclick = function () { auth.signOut(); };
  }

  // ---------- onglets ----------
  var SECS = [['p-app', 'Appareils'], ['p-cours', 'Cours'], ['p-sig', 'Signalements'], ['p-env', 'Programmes reçus'], ['p-ann', 'Annonces'], ['p-sond', 'Sondages'], ['p-plus', 'Pouls+'], ['p-edit', 'QCM et contenu']];
  var badges = {};
  function sections() {
    if (!admin) return [['p-login', 'Connexion']];
    return SECS.map(function (s) { return [s[0], s[1] + (badges[s[0]] ? ' · ' + badges[s[0]] : '')]; });
  }
  function refreshBadges() {
    Promise.all([
      db.collection('signalements').orderBy('date', 'desc').limit(500).get().then(function (q) { return q.docs.filter(function (d) { return aTraiter(d.data()); }).length; }).catch(function () { return 0; }),
      count('', 'envois', [['n', 'EQUAL', 1], ['traite', 'EQUAL', false]]).catch(function () { return 0; })
    ]).then(function (r) { badges = { 'p-sig': r[0], 'p-env': r[1] }; H.tabs(); });
  }

  var alive = function () { return true; };
  function put(html) { if (alive()) $('view').innerHTML = html; return alive(); }
  function show(sec, isAlive) {
    alive = isAlive;
    if (!admin) return login();
    ({ 'p-app': vApp, 'p-cours': vCours, 'p-sig': vSig, 'p-env': vEnv, 'p-ann': vAnn, 'p-sond': vSond, 'p-plus': vPlus, 'p-edit': vEdit })[sec]();
  }
  function err(e) {
    console.error(e);
    var c = e && (e.code || e.message) || String(e);
    put('<div class="card"><h2>Erreur</h2><p class="muted small">' + esc(c) + '</p>' + (/permission/i.test(c) ? '<p class="muted small">Les règles Firestore de Pouls refusent l\'accès : vérifie que tu es connecté avec le compte administrateur de Pouls.</p>' : '') + '</div>');
  }
  function fail(e) { toast('Échec : ' + (e && (e.code || e.message) || e)); }

  // ---------- outils ----------
  var cache = {};
  var date = function (t) { return t && t.toDate ? t.toDate() : t ? new Date(t) : null; };
  var fmt = function (t) { var d = date(t); return d ? d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; };
  var jourLong = function (t) { var d = date(t); return d ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; };
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var jourCourt = function (cle) { var p = cle.split('-').map(Number); return p[2] + ' ' + MOIS[p[1] - 1]; };
  var pct = function (n, t) { return t ? Math.round(n / t * 100) : 0; };
  var docs = function (q) { return q.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; }); };
  function libelleDuree(min) {
    var p = function (n, u) { return n + ' ' + u + (n > 1 && u.slice(-1) !== 's' ? 's' : ''); };
    if (min % 525600 === 0) return p(min / 525600, 'an');
    if (min % 43200 === 0) return min / 43200 + ' mois';
    if (min % 1440 === 0) return p(min / 1440, 'jour');
    if (min % 60 === 0) return p(min / 60, 'heure');
    return p(min, 'minute');
  }
  // Compte côté serveur, sans télécharger les documents (API REST de Firestore)
  function count(parent, coll, filters) {
    return user.getIdToken().then(function (tok) {
      var val = function (x) { return typeof x === 'number' ? { integerValue: String(x) } : typeof x === 'boolean' ? { booleanValue: x } : x instanceof Date ? { timestampValue: x.toISOString() } : { stringValue: String(x) }; };
      var ff = (filters || []).map(function (f) { return { fieldFilter: { field: { fieldPath: f[0] }, op: f[1], value: val(f[2]) } }; });
      var sq = { from: [{ collectionId: coll }] };
      if (ff.length === 1) sq.where = ff[0]; else if (ff.length) sq.where = { compositeFilter: { op: 'AND', filters: ff } };
      return fetch(REST + (parent ? '/' + parent : '') + ':runAggregationQuery', {
        method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: sq, aggregations: [{ alias: 'n', count: {} }] } })
      });
    }).then(function (r) {
      return r.json().then(function (j) {
        var e = Array.isArray(j) ? j[0] && j[0].error : j.error;
        if (!r.ok || e) throw new Error(e && e.status === 'PERMISSION_DENIED' ? 'permission-denied' : (e && e.message) || 'erreur');
        var a = j[0] && j[0].result && j[0].result.aggregateFields;
        return a && a.n ? +a.n.integerValue : 0;
      });
    });
  }

  // ---------- catalogue des cours (publié sur le site des étudiants) ----------
  var ECOLES0 = [['fss-cotonou', 'FSS Cotonou'], ['fss-lome', 'FSS Lomé'], ['ujkz', 'UFR/SDS Ouagadougou'], ['unb', 'INSSA Bobo-Dioulasso'], ['ulbo', 'UFR/SDS Ouahigouya']];
  var catP = null;
  function getCat() {
    if (!catP) catP = fetch(SITE + 'content/catalogue.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { catP = null; return { chapitres: [], _ko: true }; });
    return catP;
  }
  function ecoles(cat) {
    if (cat.ecoles && cat.ecoles.length) return cat.ecoles;
    if (cat.filieres) return [{ id: 'fss-cotonou', nom: 'FSS Cotonou', filieres: cat.filieres }];
    return ECOLES0.map(function (e) { return { id: e[0], nom: e[1], filieres: [] }; });
  }
  var nomEcole = function (cat, id) { var e = ecoles(cat).find(function (x) { return x.id === id; }); return e ? e.nom : 'École non précisée'; };
  function nomAnnee(cat, eid, aid) {
    var e = ecoles(cat).find(function (x) { return x.id === eid; });
    var a = e && e.filieres && e.filieres[0] && (e.filieres[0].annees || []).find(function (x) { return x.id === aid; });
    return a ? a.nom : aid ? String(aid).replace(/^medecine-(\d+)$/, function (m, n) { return n === '1' ? '1re année' : n + 'e année'; }) : 'année ?';
  }
  function matieres(cat, eid) {
    var out = [], vus = {};
    var liste = eid === '*' ? ecoles(cat) : ecoles(cat).filter(function (e) { return e.id === eid; });
    if (!liste.length) liste = ecoles(cat).slice(0, 1);
    liste.forEach(function (e) { (e.filieres || []).forEach(function (f) { (f.annees || []).forEach(function (a) { (a.semestres || []).forEach(function (s) { (s.matieres || []).forEach(function (m) {
      if (vus[m.id]) return; vus[m.id] = 1; out.push({ id: m.id, nom: m.nom, chapitres: m.chapitres, semestre: s.id, annee: a, ecole: e.id });
    }); }); }); }); });
    return out;
  }
  var chap = function (cat, id) { return (cat.chapitres || []).find(function (c) { return c.id === id; }); };
  var matiere = function (cat, id) { return matieres(cat, '*').find(function (m) { return m.id === id; }); };
  function chapitresDe(cat, mid, eid) {
    var m = matieres(cat, eid).find(function (x) { return x.id === mid; }) || matiere(cat, mid);
    if (m && m.chapitres) return m.chapitres.map(function (id) { return chap(cat, id); }).filter(Boolean);
    return (cat.chapitres || []).filter(function (c) { return c.matiere === mid && !/-bf$/.test(c.id); });
  }
  var catWarn = function (cat) { return cat._ko ? '<p class="small" style="color:var(--lamp)">Le catalogue des cours n\'a pas pu être chargé : les chapitres s\'affichent avec leur identifiant.</p>' : ''; };

  // ---------- filtre par école ----------
  var ecoleF = 'toutes';
  var ecoleDe = function (x) { return x.ecole || 'inconnue'; };
  var inEcole = function (x) { return ecoleF === 'toutes' || ecoleDe(x) === ecoleF; };
  function ecoleBar(cat) {
    return '<div class="chips" role="group" aria-label="École"><span class="muted small">École :</span>' +
      [['toutes', 'Toutes']].concat(ecoles(cat).map(function (e) { return [e.id, e.nom]; })).map(function (x) {
        return '<button type="button" data-ecole="' + esc(x[0]) + '" aria-pressed="' + (ecoleF === x[0]) + '">' + esc(x[1]) + '</button>';
      }).join('') + '</div>';
  }
  function bindEcole() { $('view').querySelectorAll('[data-ecole]').forEach(function (b) { b.onclick = function () { ecoleF = b.dataset.ecole; H.render(); }; }); }
  function on(sel, fn) { $('view').querySelectorAll(sel).forEach(function (b) { b.onclick = function (e) { fn(b, e); }; }); }
  function sure(b, label) { if (b.dataset.sure === '1') return true; b.dataset.sure = '1'; b.textContent = label || 'Confirmer'; return false; }
  var kpis = function (list) { return '<div class="kpis">' + list.map(function (k) { return '<div class="kpi"><b>' + (typeof k[0] === 'number' ? fmtN(k[0]) : esc(k[0])) + '</b><span>' + esc(k[1]) + '</span></div>'; }).join('') + '</div>'; };
  function meterRows(rows) { // rows : [nom, n] ; part calculée sur le total
    var t = rows.reduce(function (a, r) { return a + r[1]; }, 0);
    return rows.map(function (r) { var p = pct(r[1], t); return '<div class="rep"><span>' + esc(r[0]) + '</span><div class="meter"><i style="width:' + p + '%"></i></div><span class="small muted">' + fmtN(r[1]) + ' · ' + p + ' %</span></div>'; }).join('');
  }
  function table(head, rows, max) { // tableau avec « Voir tout » au-delà de max lignes
    if (!rows.length) return '<p class="muted small">Pas encore de données.</p>';
    var id = 't' + Math.random().toString(36).slice(2, 8);
    return '<div class="tbl"><table id="' + id + '"><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="n"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r, k) { return '<tr' + (max && k >= max ? ' class="more" hidden' : '') + '>' + r.map(function (c, i) { return '<td' + (i ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>' +
      (max && rows.length > max ? '<button type="button" class="btn ghost" style="margin-top:8px" data-more="' + id + '">Voir les ' + rows.length + ' (' + (rows.length - max) + ' de plus)</button>' : '');
  }
  function bindMore() {
    on('[data-more]', function (b) {
      var open = b.dataset.open !== '1'; b.dataset.open = open ? '1' : '0';
      $(b.dataset.more).querySelectorAll('tr.more').forEach(function (tr) { tr.hidden = !open; });
      b.textContent = open ? 'Réduire' : b.textContent.replace('Réduire', 'Voir tout');
    });
  }
  var sub = function (t) { return '<div class="small muted">' + esc(t) + '</div>'; };

  // ---------- statistiques : calculs (repris de l'admin Pouls) ----------
  function usagers() {
    if (!cache.u) cache.u = db.collection('usagers').get().then(docs).catch(function (e) { cache.u = null; throw e; });
    return cache.u;
  }
  function calc(us, cat) {
    var now = Date.now(), cleJour = function (d) { return d.toISOString().slice(0, 10); };
    var age = function (u) { var d = date(u.derniereVisite); return now - (d ? d.getTime() : 0); };
    var jours = []; for (var i = 13; i >= 0; i--) jours.push({ cle: cleJour(new Date(now - i * J)), n: 0 });
    var parJour = {}; jours.forEach(function (j) { parJour[j.cle] = j; });
    var ch = {}, qc = {}, essais = 0, nouveaux7 = 0;
    us.forEach(function (u) {
      var p = date(u.premiereVisite);
      if (p) { if (now - p.getTime() < 7 * J) nouveaux7++; var j = parJour[cleJour(p)]; if (j) j.n++; }
      Object.keys(u.chapitres || {}).forEach(function (id) { ch[id] = ch[id] || { appareils: 0, ouvertures: 0 }; ch[id].appareils++; ch[id].ouvertures += u.chapitres[id] || 0; });
      Object.keys(u.qcm || {}).forEach(function (id) { var r = u.qcm[id]; if (!r || !r.total) return; qc[id] = qc[id] || { appareils: 0, somme: 0 }; qc[id].appareils++; qc[id].somme += r.score / r.total; essais += r.essais || 0; });
    });
    var info = function (id) { var c = chap(cat, id), m = c && matiere(cat, c.matiere); return { titre: c ? c.titre : id, matiere: m ? m.nom : '' }; };
    var chapitres = Object.keys(ch).map(function (id) { return Object.assign({ id: id }, ch[id], info(id)); }).sort(function (a, b) { return b.appareils - a.appareils || b.ouvertures - a.ouvertures; });
    var portee = ecoleF === 'toutes' || ecoleF === 'inconnue' ? '*' : ecoleF;
    var mats = matieres(cat, portee).map(function (m) {
      var ids = {}; chapitresDe(cat, m.id, portee).forEach(function (c) { ids[c.id] = 1; });
      return { id: m.id, nom: m.nom, appareils: us.filter(function (u) { return Object.keys(u.chapitres || {}).some(function (id) { return ids[id]; }); }).length,
        ouvertures: chapitres.filter(function (c) { return ids[c.id]; }).reduce(function (s, c) { return s + c.ouvertures; }, 0) };
    }).filter(function (m) { return m.appareils > 0; }).sort(function (a, b) { return b.appareils - a.appareils; });
    var listeQcm = Object.keys(qc).filter(function (id) { return qc[id].appareils >= 3; }).map(function (id) { return Object.assign({ id: id, appareils: qc[id].appareils, moyenne: qc[id].somme / qc[id].appareils }, info(id)); }).sort(function (a, b) { return a.moyenne - b.moyenne; });
    var rep = { ecole: {}, annee: {}, os: {}, navigateur: {}, ecran: {}, installee: {}, sombre: {}, fuseau: {}, reseau: {}, version: {} };
    var add = function (k, v) { if (v === undefined || v === null || v === '') return; rep[k][v] = (rep[k][v] || 0) + 1; };
    var avecProfil = 0, installees = 0, joursT = 0, minT = 0, anciens = 0, revenus = 0;
    us.forEach(function (u) {
      add('ecole', ecoleDe(u)); add('annee', u.annee || 'inconnue'); add('version', u.version);
      var a = u.appareil;
      if (a) {
        avecProfil++; if (a.installee) installees++;
        add('os', a.os); add('navigateur', a.navigateur); add('ecran', a.ecran); add('installee', a.installee ? 'Oui' : 'Non (dans le navigateur)');
        add('sombre', a.sombre ? 'Oui' : 'Non'); add('fuseau', a.fuseau); add('reseau', a.reseau);
      }
      joursT += u.joursActifs || 0; minT += u.minutes || 0;
      var p = date(u.premiereVisite), d = date(u.derniereVisite);
      if (p && now - p.getTime() > 7 * J) { anciens++; if (d && d.getTime() - p.getTime() > 7 * J) revenus++; }
    });
    var n = us.length || 1, minutes = Math.round(minT / n);
    return {
      rep: rep, avecProfil: avecProfil, jours: jours, chapitres: chapitres, matieres: mats, qcm: listeQcm, essais: essais, nouveaux7: nouveaux7,
      installees: avecProfil ? Math.round(installees / avecProfil * 100) + ' %' : '—',
      joursMoyens: us.length ? (joursT / n).toFixed(1).replace('.', ',') : '—',
      tempsMoyen: minutes >= 60 ? Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min' : minutes + ' min',
      retention: anciens ? Math.round(revenus / anciens * 100) + ' %' : '—',
      total: us.length,
      actifs1: us.filter(function (u) { return age(u) < J; }).length,
      actifs7: us.filter(function (u) { return age(u) < 7 * J; }).length,
      actifs30: us.filter(function (u) { return age(u) < 30 * J; }).length,
      comptes: us.filter(function (u) { return u.compte; }).length,
      comptes7: us.filter(function (u) { return u.compte && age(u) < 7 * J; }).length
    };
  }
  var REP_TITRES = [['ecole', 'École'], ['annee', 'Année d\'études'], ['os', 'Système'], ['navigateur', 'Navigateur'], ['ecran', 'Type d\'écran'], ['installee', 'Appli installée sur l\'écran d\'accueil'], ['sombre', 'Mode sombre'], ['fuseau', 'Fuseau horaire (pays)'], ['reseau', 'Qualité du réseau'], ['version', 'Version de l\'appli']];
  function repNom(cat, k, v) { return k === 'ecole' ? nomEcole(cat, v) : k === 'annee' ? (v === 'inconnue' ? 'Non précisée' : nomAnnee(cat, '', v)) : k === 'reseau' ? String(v).toUpperCase() : String(v); }
  function repRows(cat, c, k) { var m = c.rep[k]; return Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).map(function (v) { return [repNom(cat, k, v), m[v]]; }); }

  function toolbar(pdf) {
    return '<div class="row" style="margin-bottom:12px"><button type="button" class="btn ghost" id="p-reload">↻ Actualiser</button>' + (pdf ? '<button type="button" class="btn ghost" id="p-pdf">Rapport PDF</button>' : '') + '</div>';
  }
  function bindToolbar(pdf) {
    if ($('p-reload')) $('p-reload').onclick = function () { cache = {}; catP = null; refreshBadges(); H.render(); };
    if (pdf && $('p-pdf')) $('p-pdf').onclick = function () { rapportPdf(this); };
  }

  // ---------- Appareils ----------
  function vApp() {
    Promise.all([getCat(), usagers()]).then(function (r) {
      var cat = r[0], us = r[1].filter(inEcole), c = calc(us, cat);
      var maxJ = Math.max.apply(null, c.jours.map(function (j) { return j.n; }).concat([1]));
      var reps = REP_TITRES.filter(function (t) { return !(t[0] === 'ecole' && ecoleF !== 'toutes'); }).map(function (t) {
        var rows = repRows(cat, c, t[0]); return rows.length ? '<div class="card"><h2>' + esc(t[1]) + '</h2>' + meterRows(rows) + '</div>' : '';
      }).join('');
      if (!put(catWarn(cat) + ecoleBar(cat) + toolbar(true) +
        kpis([[c.total, 'appareils au total'], [c.actifs1, 'actifs (24 h)'], [c.actifs7, 'actifs (7 jours)'], [c.actifs30, 'actifs (30 jours)'], [c.nouveaux7, 'nouveaux (7 jours)'], [c.comptes, 'inscrits avec Google'], [c.comptes7, 'inscrits actifs (7 jours)'], [c.essais, 'QCM terminés'], [c.retention, 'reviennent après leur 1re semaine'], [c.joursMoyens, 'jours d\'utilisation (moyenne)'], [c.tempsMoyen, 'temps passé par appareil (moyenne)'], [c.installees, 'ont installé l\'appli']]) +
        '<div class="card" id="p-comptes"><h2>Comptes Google</h2><p class="muted small">Chargement…</p></div>' +
        courbe(us) +
        '<div class="card"><h2>Nouveaux appareils par jour (14 derniers jours)</h2><div class="pbars">' + c.jours.map(function (j) {
          return '<div class="c" title="' + jourCourt(j.cle) + ' : ' + j.n + '"><small>' + (j.n || '') + '</small><div class="b" style="height:' + (j.n / maxJ * 100) + '%"><i style="height:100%"></i></div></div>';
        }).join('') + '</div><div class="axis"><span>' + jourCourt(c.jours[0].cle) + '</span><span>' + jourCourt(c.jours[7].cle) + '</span><span>aujourd\'hui</span></div></div>' +
        '<h3 class="small muted" style="margin:18px 0 8px">Profil des appareils (' + c.avecProfil + ' sur ' + c.total + ' envoient ces informations)</h3>' + reps +
        '<div class="card danger-zone"><h2>Remettre les statistiques à zéro</h2><p class="muted small">Efface les données des ' + fmtN(r[1].length) + ' appareils (visites, temps, chapitres, scores, profils), toutes écoles confondues. Les signalements, annonces, QCM modifiés et abonnés ne sont pas touchés. Exporte d\'abord si tu veux garder une copie.</p>' +
        '<div class="row"><button type="button" class="btn" id="pz-pdf">Exporter (PDF)</button><button type="button" class="btn ghost" id="pz-json">JSON</button><button type="button" class="btn danger" id="pz-reset">Réinitialiser…</button></div>' +
        '<div id="pz-confirm" hidden style="margin-top:12px"><label class="f"><span>Tape <strong>EFFACER</strong> pour confirmer</span><input id="pz-input" autocomplete="off" autocapitalize="characters"></label><div class="row"><button type="button" class="btn danger" id="pz-go" disabled>Tout effacer définitivement</button><button type="button" class="btn ghost" id="pz-cancel">Annuler</button></div></div></div>' +
        '<p class="muted small">Un « appareil » est un téléphone ou un navigateur (compte anonyme). Aucune donnée ne contient de nom, de numéro ni de position précise.</p>')) return;
      bindEcole(); bindToolbar(true);
      comptes(cat).then(function (h) { if (alive() && $('p-comptes')) $('p-comptes').innerHTML = h; });
      $('pz-pdf').onclick = function () { rapportPdf(this, true); };
      $('pz-json').onclick = function () {
        var blob = new Blob([JSON.stringify(r[1], function (k, v) { return v && typeof v.toDate === 'function' ? v.toDate().toISOString() : v; }, 2)], { type: 'application/json' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pouls-usagers-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      };
      $('pz-reset').onclick = function () { $('pz-confirm').hidden = false; $('pz-input').focus(); };
      $('pz-cancel').onclick = function () { $('pz-confirm').hidden = true; $('pz-input').value = ''; $('pz-go').disabled = true; };
      $('pz-input').oninput = function () { $('pz-go').disabled = this.value.trim().toUpperCase() !== 'EFFACER'; };
      $('pz-go').onclick = function () {
        var b = this; b.disabled = true; b.textContent = 'Suppression…';
        db.collection('usagers').get().then(function (q) {
          var d = q.docs, p = Promise.resolve();
          for (var i = 0; i < d.length; i += 400) (function (ch) { p = p.then(function () { var bt = db.batch(); ch.forEach(function (x) { bt.delete(x.ref); }); return bt.commit(); }); })(d.slice(i, i + 400));
          return p.then(function () { return d.length; });
        }).then(function (n) { toast(n + ' appareil' + (n > 1 ? 's' : '') + ' effacé' + (n > 1 ? 's' : '')); cache = {}; H.render(); }).catch(fail);
      };
    }).catch(err);
  }
  function comptes(cat) {
    var depuis = function (h) { return new Date(Date.now() - h * 36e5); };
    var ids = ecoles(cat).map(function (e) { return [e.id, e.nom]; });
    return Promise.all([count('', 'progression'), count('', 'progression', [['maj', 'GREATER_THAN_OR_EQUAL', depuis(168)]]), count('', 'progression', [['maj', 'GREATER_THAN_OR_EQUAL', depuis(24)]])]
      .concat(ids.map(function (e) { return count('', 'progression', [['ecole', 'EQUAL', e[0]]]); }))).then(function (r) {
      var par = ids.map(function (e, i) { return [e[1], r[3 + i]]; }).filter(function (x) { return x[1] > 0; });
      return '<h2>Comptes Google</h2>' + kpis([[r[0], 'étudiants inscrits'], [r[1], 'sauvegarde cette semaine'], [r[2], 'sauvegarde aujourd\'hui (24 h)']]) +
        (par.length ? meterRows(par) : '') + '<p class="muted small">Les noms et adresses e-mail des étudiants ne sont pas affichés : seuls les chiffres comptent.</p>';
    }).catch(function (e) { return '<h2>Comptes Google</h2><p class="muted small">Indisponible pour le moment (' + esc(e.message) + ').</p>'; });
  }
  function courbe(us) {
    var S = 7 * J, now = Date.now(), sem = [], avant = 0;
    for (var i = 11; i >= 0; i--) sem.push({ fin: now - i * S, n: 0, actifs: 0 });
    us.forEach(function (u) {
      var p = date(u.premiereVisite), d = date(u.derniereVisite); p = p && p.getTime(); d = d && d.getTime();
      if (!p) return;
      if (p <= sem[0].fin - S) avant++;
      sem.forEach(function (s) { if (p > s.fin - S && p <= s.fin) s.n++; if (p <= s.fin && d && d > s.fin - S) s.actifs++; });
    });
    var cumul = avant; sem.forEach(function (s) { s.cumul = cumul += s.n; });
    var max = Math.max.apply(null, sem.map(function (s) { return s.cumul; }).concat([1]));
    var lib = function (ms) { return new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); };
    return '<div class="card"><h2>Croissance (12 dernières semaines)</h2><p class="muted small" style="margin-top:-4px">Barre claire : total d\'appareils · partie foncée : encore utilisés cette semaine-là · chiffre : nouveaux de la semaine.</p><div class="pbars">' +
      sem.map(function (s) {
        return '<div class="c" title="Semaine du ' + lib(s.fin - S + J) + ' : ' + s.n + ' nouveaux, ' + s.cumul + ' au total, ' + s.actifs + ' encore actifs"><small>+' + s.n + '</small><div class="b" style="height:' + (s.cumul / max * 100) + '%"><i style="height:' + pct(s.actifs, s.cumul) + '%"></i></div></div>';
      }).join('') + '</div><div class="axis"><span>' + lib(sem[0].fin - S) + '</span><span>cette semaine</span></div></div>';
  }

  // ---------- Cours ----------
  function vCours() {
    Promise.all([getCat(), usagers()]).then(function (r) {
      var cat = r[0], us = r[1].filter(inEcole), c = calc(us, cat);
      // Questions les plus ratées
      var fautes = {}, essais = {};
      us.forEach(function (u) {
        Object.keys(u.qcm || {}).forEach(function (id) { essais[id] = (essais[id] || 0) + ((u.qcm[id] || {}).essais || 0); });
        Object.keys(u.erreurs || {}).forEach(function (id) { var qs = u.erreurs[id] || {}; Object.keys(qs).forEach(function (i) { var k = id + '|' + i; fautes[k] = (fautes[k] || 0) + (qs[i] || 0); }); });
      });
      var ratees = Object.keys(fautes).map(function (k) { var p = k.split('|'), n = fautes[k], e = essais[p[0]] || n; return { id: p[0], i: +p[1], n: n, essais: e, taux: n / Math.max(e, 1) }; })
        .filter(function (x) { return x.essais >= 3; }).sort(function (a, b) { return b.taux - a.taux || b.n - a.n; }).slice(0, 25);
      // Matières « bientôt disponibles » demandées
      var dem = {}; us.forEach(function (u) { Object.keys(u.demandes || {}).forEach(function (id) { dem[id] = (dem[id] || 0) + 1; }); });
      var demandes = Object.keys(dem).map(function (id) { var m = matiere(cat, id); return { nom: m ? m.nom : id, ou: m ? nomEcole(cat, m.ecole) + ' · ' + (m.annee && m.annee.nom || '') : '', n: dem[id] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 30);
      var titre = function (x) { return esc(x.titre) + (x.matiere ? sub(x.matiere) : ''); };
      if (!put(catWarn(cat) + ecoleBar(cat) + toolbar(true) +
        kpis([[c.essais, 'QCM terminés'], [c.chapitres.length, 'chapitres ouverts au moins une fois'], [c.matieres.length, 'matières utilisées']]) +
        '<div class="card"><h2>Matières les plus utilisées</h2>' + table(['Matière', 'Appareils', 'Ouvertures'], c.matieres.map(function (m) { return [esc(m.nom), fmtN(m.appareils), fmtN(m.ouvertures)]; }), 5) + '</div>' +
        '<div class="card"><h2>Chapitres les plus ouverts</h2>' + table(['Chapitre', 'Appareils', 'Ouvertures'], c.chapitres.map(function (x) { return [titre(x), fmtN(x.appareils), fmtN(x.ouvertures)]; }), 5) + '</div>' +
        '<div class="card"><h2>QCM les plus difficiles</h2><p class="muted small" style="margin-top:-4px">Moyenne du dernier score de chaque appareil (au moins 3 appareils). Un score très bas peut aussi signaler une erreur dans le corrigé.</p>' + table(['Chapitre', 'Appareils', 'Moyenne'], c.qcm.slice(0, 15).map(function (x) { return [titre(x), fmtN(x.appareils), Math.round(x.moyenne * 100) + ' %']; })) + '</div>' +
        '<div class="card"><h2>Questions les plus ratées</h2><p class="muted small" style="margin-top:-4px">Part des QCM terminés où la question a été ratée (au moins 3 essais). Une question ratée par presque tout le monde est souvent mal posée ou a un corrigé faux.</p>' +
        table(['Question', 'Ratée'], ratees.map(function (l) { var ch0 = chap(cat, l.id); return ['<span data-q="' + esc(l.id) + '|' + l.i + '">Question ' + (l.i + 1) + '</span>' + sub((ch0 ? ch0.titre : l.id) + ' · question ' + (l.i + 1)), Math.round(l.taux * 100) + ' %' + sub(l.n + '/' + l.essais)]; })) + '</div>' +
        '<div class="card"><h2>Matières attendues par les étudiants</h2><p class="muted small" style="margin-top:-4px">Nombre d\'appareils qui ont touché une matière encore « bientôt disponible ». Rédige en priorité celles du haut.</p>' + table(['Matière', 'Appareils'], demandes.map(function (d) { return [esc(d.nom) + (d.ou ? sub(d.ou) : ''), fmtN(d.n)]; })) + '</div>')) return;
      bindEcole(); bindToolbar(true); bindMore();
      // Texte des questions ratées (QCM corrigé depuis l'admin, sinon fichier d'origine)
      var ids = ratees.map(function (l) { return l.id; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
      ids.forEach(function (id) {
        qcmDe(id).then(function (qs) {
          if (!alive()) return;
          $('view').querySelectorAll('[data-q^="' + CSS.escape(id) + '|"]').forEach(function (el) { var q = qs[+el.dataset.q.split('|')[1]]; if (q && q.question) el.textContent = q.question; });
        }).catch(function () {});
      });
    }).catch(err);
  }
  function qcmDe(id) {
    cache.qcm = cache.qcm || {};
    if (!cache.qcm[id]) cache.qcm[id] = db.doc('qcm/' + id).get().then(function (d) {
      var q = d.exists && d.data().questions; if (q && q.length) return q;
      return fetch(SITE + 'content/' + encodeURIComponent(id) + '/qcm.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    });
    return cache.qcm[id];
  }

  // ---------- Signalements ----------
  var TYPES = { erreur: 'Erreur de contenu', cours: 'Différent du cours', qcm: 'QCM contesté', faute: 'Faute de frappe', bug: 'Problème de l\'appli', autre: 'Autre' };
  var STATUTS = { nouveau: 'Nouveau', verifier: 'À vérifier', corrige: 'Corrigé', rejete: 'Rejeté' };
  var statut = function (s) { return s.statut || 'nouveau'; };
  var aTraiter = function (s) { return statut(s) === 'nouveau' || statut(s) === 'verifier'; };
  var sigF = 'atraiter';
  var MODELES = ['Merci ! C\'est corrigé dans l\'appli.', 'Merci ! On vérifie avec le programme de ton école.', 'Merci ! Après vérification, le cours est correct : '];
  function vSig() {
    Promise.all([getCat(), db.collection('signalements').orderBy('date', 'desc').limit(500).get()]).then(function (r) {
      var cat = r[0], tous = docs(r[1]).filter(inEcole);
      var g = { atraiter: tous.filter(aTraiter), corrige: tous.filter(function (s) { return statut(s) === 'corrige'; }), rejete: tous.filter(function (s) { return statut(s) === 'rejete'; }), tous: tous };
      var noms = { atraiter: 'À traiter', corrige: 'Corrigés', rejete: 'Rejetés', tous: 'Tous' };
      var liste = g[sigF];
      if (!put(catWarn(cat) + ecoleBar(cat) +
        '<div class="chips" role="group" aria-label="Filtre">' + Object.keys(g).map(function (k) { return '<button type="button" data-sf="' + k + '" aria-pressed="' + (sigF === k) + '">' + noms[k] + ' (' + g[k].length + ')</button>'; }).join('') + '</div>' + toolbar() +
        (liste.length ? liste.map(function (s) { return carteSig(s, cat); }).join('') : '<p class="muted" style="text-align:center">Rien ici pour l\'instant.</p>'))) return;
      bindEcole(); bindToolbar();
      on('[data-sf]', function (b) { sigF = b.dataset.sf; H.render(); });
      var note = function (id) { var t = $('view').querySelector('[data-note="' + id + '"]'); return t ? t.value : ''; };
      on('[data-st]', function (b) {
        var p = b.dataset.st.split('|'); b.disabled = true;
        db.doc('signalements/' + p[0]).update({ statut: p[1], note: note(p[0]), traiteLe: FV.serverTimestamp() }).then(function () { toast('Signalement : ' + STATUTS[p[1]].toLowerCase()); refreshBadges(); H.render(); }).catch(fail);
      });
      on('[data-sdel]', function (b) { if (!sure(b, 'Confirmer la suppression')) return; db.doc('signalements/' + b.dataset.sdel).delete().then(function () { toast('Signalement supprimé'); refreshBadges(); H.render(); }).catch(fail); });
      on('[data-tpl]', function (b) { var p = b.dataset.tpl.split('|'); var t = $('view').querySelector('[data-rep="' + p[0] + '"]'); t.value = MODELES[+p[1]]; t.focus(); });
      on('[data-send]', function (b) {
        var id = b.dataset.send, t = $('view').querySelector('[data-rep="' + id + '"]').value.trim().slice(0, 1000);
        if (!t) return; b.disabled = true;
        db.doc('signalements/' + id).update({ reponse: t, reponduLe: FV.serverTimestamp() }).then(function () { toast('Réponse envoyée à l\'étudiant'); H.render(); }).catch(fail);
      });
    }).catch(err);
  }
  function carteSig(s, cat) {
    var st = statut(s), ch0 = s.chapitre && chap(cat, s.chapitre), m = ch0 && matiere(cat, ch0.matiere), id = esc(s.id);
    var lien = s.chapitre ? '<a href="' + SITE + '#/chapitre/' + encodeURIComponent(s.chapitre) + '" target="_blank" rel="noopener" style="color:var(--brand)">' + esc(ch0 ? ch0.titre : s.chapitre) + (m ? ' <span class="small muted">· ' + esc(m.nom) + '</span>' : '') + ' ↗</a>' : '<span class="muted">Sans chapitre (' + esc(s.page) + ')</span>';
    return '<div class="card"><div class="row" style="gap:6px"><span class="tag ' + st + '">' + STATUTS[st] + '</span><span class="tag">' + esc(TYPES[s.type] || s.type) + '</span><span class="tag">' + esc(nomEcole(cat, ecoleDe(s))) + '</span><span class="small muted">' + fmt(s.date) + '</span></div>' +
      '<p style="margin:8px 0 4px;font-weight:600">' + lien + '</p>' +
      (s.question ? '<p class="small muted" style="margin:4px 0;font-style:italic">« ' + esc(s.question) + ' »</p>' : '') +
      '<p class="mtext">' + esc(s.message) + '</p><p class="small muted" style="margin:0 0 8px">Page : ' + esc(s.page) + ' · version ' + esc(s.version) + '</p>' +
      '<textarea rows="2" data-note="' + id + '" placeholder="Note interne (ce que tu as corrigé, pourquoi tu rejettes…)">' + esc(s.note || '') + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-st="' + id + '|verifier">À vérifier</button><button type="button" class="btn" data-st="' + id + '|corrige">✓ Corrigé</button><button type="button" class="btn danger" data-st="' + id + '|rejete">Rejeté</button><button type="button" class="btn ghost" data-sdel="' + id + '">Supprimer</button></div>' +
      (s.traiteLe ? '<p class="small muted" style="margin:6px 0 0">Traité le ' + fmt(s.traiteLe) + '</p>' : '') +
      (s.uid ? '<div class="reply"><p class="small muted" style="margin:0 0 6px">Réponse à l\'étudiant (affichée sur son accueil) :</p><div class="chips">' + MODELES.map(function (t, i) { return '<button type="button" data-tpl="' + id + '|' + i + '">' + esc(t.length > 34 ? t.slice(0, 34) + '…' : t) + '</button>'; }).join('') + '</div>' +
        '<textarea rows="2" maxlength="1000" data-rep="' + id + '" placeholder="Ex. : Merci, c\'est corrigé !">' + esc(s.reponse || '') + '</textarea><div class="row" style="margin-top:8px"><button type="button" class="btn" data-send="' + id + '">' + (s.reponse ? 'Modifier la réponse' : 'Envoyer la réponse') + '</button>' + (s.reponduLe ? '<span class="small muted">répondu le ' + fmt(s.reponduLe) + '</span>' : '') + '</div></div>' : '') +
      '</div>';
  }

  // ---------- Programmes reçus ----------
  var envF = 'atraiter';
  var imgOk = function (src) { return typeof src === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src); };
  function vEnv() {
    Promise.all([getCat(), db.collection('envois').orderBy('date', 'desc').limit(120).get()]).then(function (r) {
      var cat = r[0], gr = {}, ordre = [];
      docs(r[1]).forEach(function (e) { var k = e.groupe || e.id; if (!gr[k]) { gr[k] = []; ordre.push(k); } gr[k].push(e); });
      var groupes = ordre.map(function (k) { return gr[k].sort(function (a, b) { return (a.n || 0) - (b.n || 0); }); });
      var nb = function (f) { return groupes.filter(function (g) { return f(g[0]); }).length; };
      var liste = groupes.filter(function (g) { return envF === 'atraiter' ? !g[0].traite : !!g[0].traite; });
      if (!put('<div class="chips" role="group" aria-label="Filtre"><button type="button" data-ef="atraiter" aria-pressed="' + (envF === 'atraiter') + '">À traiter (' + nb(function (e) { return !e.traite; }) + ')</button><button type="button" data-ef="traites" aria-pressed="' + (envF === 'traites') + '">Traités (' + nb(function (e) { return e.traite; }) + ')</button></div>' + toolbar() +
        '<p class="muted small">Photos ou textes de sommaires et de listes d\'UE envoyés depuis « Envoyer mon programme ». Touche une photo pour l\'agrandir.</p>' +
        (liste.length ? liste.map(function (g, gi) {
          var e = g[0], imgs = g.filter(function (x) { return imgOk(x.image); });
          return '<div class="card"><div class="row" style="gap:6px"><span class="tag">' + esc(nomEcole(cat, e.ecole)) + '</span><span class="tag">' + esc(nomAnnee(cat, e.ecole, e.annee)) + '</span><span class="small muted">' + fmt(e.date) + '</span></div>' +
            '<p style="margin:8px 0 4px;font-weight:600">' + esc(e.matiere) + '</p>' + (e.message ? '<p class="mtext">' + esc(e.message) + '</p>' : '') +
            (e.texte ? '<div class="small muted">Programme recopié par l\'étudiant :</div><pre class="ptext">' + esc(e.texte) + '</pre><button type="button" class="btn ghost" data-copy="' + gi + '">Copier le texte</button>' : '') +
            (imgs.length ? '<div class="thumbs">' + imgs.map(function (x) { return '<button type="button" data-big="' + esc(x.id) + '"><img src="' + x.image + '" alt="Photo ' + esc(x.n) + '"></button>'; }).join('') + '</div>' : '') +
            (g.length < (e.total || g.length) ? '<p class="small muted">' + g.length + ' photo(s) reçue(s) sur ' + e.total + ' (les autres arrivent quand le téléphone se reconnecte).</p>' : '') +
            '<div class="row" style="margin-top:8px"><button type="button" class="btn" data-tr="' + gi + '">' + (e.traite ? 'Remettre à traiter' : '✓ Traité') + '</button><button type="button" class="btn danger" data-edel="' + gi + '">Supprimer</button></div></div>';
        }).join('') : '<p class="muted" style="text-align:center">Rien ici pour l\'instant.</p>'))) return;
      bindToolbar();
      on('[data-ef]', function (b) { envF = b.dataset.ef; H.render(); });
      on('[data-copy]', function (b) { navigator.clipboard && navigator.clipboard.writeText(liste[+b.dataset.copy][0].texte).then(function () { toast('Texte copié'); }, function () {}); });
      on('[data-big]', function (b) {
        var src = b.querySelector('img').src, v = document.createElement('div');
        v.className = 'viewer'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Photo agrandie');
        v.innerHTML = '<img alt="Photo agrandie"><span class="small">Touche pour fermer</span>'; v.querySelector('img').src = src;
        v.onclick = function () { v.remove(); }; document.body.appendChild(v);
      });
      on('[data-tr]', function (b) {
        var g = liste[+b.dataset.tr], v = !g[0].traite; b.disabled = true;
        Promise.all(g.map(function (e) { return db.doc('envois/' + e.id).update({ traite: v }); })).then(function () { refreshBadges(); H.render(); }).catch(fail);
      });
      on('[data-edel]', function (b) {
        if (!sure(b, 'Confirmer la suppression')) return;
        Promise.all(liste[+b.dataset.edel].map(function (e) { return db.doc('envois/' + e.id).delete(); })).then(function () { toast('Envoi supprimé'); refreshBadges(); H.render(); }).catch(fail);
      });
    }).catch(err);
  }

  // ---------- cibles (écoles) pour annonces et sondages ----------
  function cibles(cat) {
    return '<fieldset class="targets"><legend class="small muted">Étudiants visés</legend><label><input type="checkbox" data-all checked> Tous les étudiants</label>' +
      ecoles(cat).map(function (e) { return '<label><input type="checkbox" data-cible="' + esc(e.id) + '"> ' + esc(e.nom) + '</label>'; }).join('') + '</fieldset>';
  }
  function bindCibles() {
    var all = $('view').querySelector('[data-all]'), cs = $('view').querySelectorAll('[data-cible]');
    all.onchange = function () { if (all.checked) cs.forEach(function (c) { c.checked = false; }); else if (![].some.call(cs, function (c) { return c.checked; })) all.checked = true; };
    cs.forEach(function (c) { c.onchange = function () { all.checked = ![].some.call(cs, function (x) { return x.checked; }); }; });
    return function () { return [].filter.call(cs, function (c) { return c.checked; }).map(function (c) { return c.dataset.cible; }); };
  }
  var cibleNoms = function (cat, list) { return list && list.length ? list.map(function (id) { return nomEcole(cat, id); }).join(' + ') : 'Tous'; };

  // ---------- Annonces ----------
  var annF = 'visibles';
  function vAnn() {
    Promise.all([getCat(), db.collection('annonces').orderBy('date', 'desc').limit(50).get()]).then(function (r) {
      var cat = r[0], data = docs(r[1]), vis = data.filter(function (a) { return a.actif; }), mas = data.filter(function (a) { return !a.actif; });
      var liste = annF === 'visibles' ? vis : mas;
      if (!put('<div class="chips" role="group" aria-label="Vue"><button type="button" data-af="nouvelle" aria-pressed="' + (annF === 'nouvelle') + '">＋ Nouvelle publication</button><button type="button" data-af="visibles" aria-pressed="' + (annF === 'visibles') + '">Visibles (' + vis.length + ')</button><button type="button" data-af="masquees" aria-pressed="' + (annF === 'masquees') + '">Masquées (' + mas.length + ')</button></div>' +
        (annF === 'nouvelle'
          ? '<div class="card"><h2>Nouvelle annonce</h2><p class="muted small" style="margin-top:-4px">Elle s\'affiche en haut de l\'accueil des étudiants choisis (chacun peut la masquer).</p>' + cibles(cat) +
            '<label class="f">Titre<input id="an-t" maxlength="120" placeholder="Ex. : La biochimie est disponible !"></label><label class="f">Message (facultatif)<textarea id="an-x" rows="3" maxlength="1000"></textarea></label><button type="button" class="btn" id="an-go">Publier</button></div>'
          : liste.length ? liste.map(function (a) {
            return '<div class="card"><div class="row" style="gap:6px"><span class="tag ' + (a.actif ? 'corrige' : '') + '">' + (a.actif ? 'Visible' : 'Masquée') + '</span><span class="tag">' + esc(cibleNoms(cat, a.ecoles && a.ecoles.length ? a.ecoles : a.ecole ? [a.ecole] : [])) + '</span><span class="small muted">' + fmt(a.date) + '</span></div>' +
              '<p style="margin:8px 0 4px;font-weight:600">' + esc(a.titre) + '</p>' + (a.texte ? '<p class="mtext">' + esc(a.texte) + '</p>' : '') +
              '<div class="row"><button type="button" class="btn ghost" data-atog="' + esc(a.id) + '" data-v="' + (a.actif ? '0' : '1') + '">' + (a.actif ? 'Masquer' : 'Afficher') + '</button><button type="button" class="btn danger" data-adel="' + esc(a.id) + '">Supprimer</button></div></div>';
          }).join('') : '<p class="muted" style="text-align:center">' + (annF === 'visibles' ? 'Aucune annonce visible.' : 'Aucune annonce masquée.') + '</p>'))) return;
      on('[data-af]', function (b) { annF = b.dataset.af; H.render(); });
      on('[data-atog]', function (b) { db.doc('annonces/' + b.dataset.atog).update({ actif: b.dataset.v === '1' }).then(H.render).catch(fail); });
      on('[data-adel]', function (b) { if (!sure(b)) return; db.doc('annonces/' + b.dataset.adel).delete().then(function () { toast('Annonce supprimée'); H.render(); }).catch(fail); });
      if (annF === 'nouvelle') {
        var getC = bindCibles();
        $('an-go').onclick = function () {
          var t = $('an-t').value.trim(), x = $('an-x').value.trim(), ec = getC();
          if (!t) { toast('Écris un titre'); return; }
          this.disabled = true;
          db.collection('annonces').add({ titre: t, texte: x, ecoles: ec, ecole: ec.length === 1 ? ec[0] : '', actif: true, date: FV.serverTimestamp() })
            .then(function () { toast('Annonce publiée'); annF = 'visibles'; H.render(); }).catch(fail);
        };
      }
    }).catch(err);
  }

  // ---------- Sondages ----------
  var sondF = 'liste';
  function vSond() {
    Promise.all([getCat(), db.collection('sondages').orderBy('date', 'desc').limit(50).get()]).then(function (r) {
      var cat = r[0], data = docs(r[1]);
      if (!put('<div class="chips" role="group" aria-label="Vue"><button type="button" data-of="nouveau" aria-pressed="' + (sondF === 'nouveau') + '">＋ Nouveau sondage</button><button type="button" data-of="liste" aria-pressed="' + (sondF === 'liste') + '">Sondages (' + data.length + ')</button></div>' +
        (sondF === 'nouveau'
          ? '<div class="card"><h2>Nouveau sondage</h2><p class="muted small" style="margin-top:-4px">Il s\'affiche sur l\'accueil des étudiants visés ; chaque appareil répond une seule fois.</p>' + cibles(cat) +
            '<label class="f">Question<input id="so-q" maxlength="200" placeholder="Ex. : Quelle matière veux-tu en premier ?"></label><label class="f">Précision (facultatif)<textarea id="so-x" rows="2" maxlength="500"></textarea></label>' +
            '<label class="f">Réponses possibles, une par ligne (2 à 8)<textarea id="so-o" rows="5" placeholder="Physiologie&#10;Biochimie&#10;Anatomie"></textarea></label>' +
            '<label class="row" style="margin-bottom:12px;cursor:pointer"><input type="checkbox" id="so-c" style="width:auto"> Permettre un commentaire libre</label><button type="button" class="btn" id="so-go">Publier</button></div>'
          : data.length ? data.map(function (s) {
            return '<div class="card"><div class="row" style="gap:6px"><span class="tag ' + (s.actif ? 'corrige' : '') + '">' + (s.actif ? 'En cours' : 'Fermé') + '</span><span class="tag">' + esc(cibleNoms(cat, s.ecoles)) + '</span><span class="small muted">' + fmt(s.date) + '</span></div>' +
              '<p style="margin:8px 0;font-weight:600">' + esc(s.question) + '</p><div data-res="' + esc(s.id) + '"><p class="small muted">Chargement des résultats…</p></div>' +
              '<div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-otog="' + esc(s.id) + '" data-v="' + (s.actif ? '0' : '1') + '">' + (s.actif ? 'Fermer' : 'Rouvrir') + '</button><button type="button" class="btn danger" data-odel="' + esc(s.id) + '">Supprimer</button></div></div>';
          }).join('') : '<p class="muted" style="text-align:center">Aucun sondage pour l\'instant.</p>'))) return;
      on('[data-of]', function (b) { sondF = b.dataset.of; H.render(); });
      on('[data-otog]', function (b) { db.doc('sondages/' + b.dataset.otog).update({ actif: b.dataset.v === '1' }).then(H.render).catch(fail); });
      on('[data-odel]', function (b) {
        if (!sure(b, 'Supprimer avec ses réponses')) return; b.disabled = true;
        var id = b.dataset.odel;
        db.collection('sondages/' + id + '/votes').get().then(function (q) {
          var d = q.docs, p = Promise.resolve();
          for (var i = 0; i < d.length; i += 400) (function (ch) { p = p.then(function () { var bt = db.batch(); ch.forEach(function (x) { bt.delete(x.ref); }); return bt.commit(); }); })(d.slice(i, i + 400));
          return p;
        }).then(function () { return db.doc('sondages/' + id).delete(); }).then(function () { toast('Sondage supprimé'); H.render(); }).catch(fail);
      });
      if (sondF === 'nouveau') {
        var getC = bindCibles();
        $('so-go').onclick = function () {
          var q = $('so-q').value.trim(), opts = $('so-o').value.split('\n').map(function (o) { return o.trim(); }).filter(Boolean).slice(0, 8);
          if (!q || opts.length < 2) { toast('Écris une question et au moins 2 réponses'); return; }
          this.disabled = true;
          db.collection('sondages').add({ question: q, texte: $('so-x').value.trim(), options: opts, ecoles: getC(), commentaire: $('so-c').checked, actif: true, date: FV.serverTimestamp() })
            .then(function () { toast('Sondage publié'); sondF = 'liste'; H.render(); }).catch(fail);
        };
      } else data.forEach(function (s) {
        Promise.all([Promise.all((s.options || []).map(function (o, i) { return count('sondages/' + s.id, 'votes', [['choix', 'EQUAL', i]]); })),
          s.commentaire ? db.collection('sondages/' + s.id + '/votes').orderBy('date', 'desc').limit(100).get().then(function (q) { return docs(q).filter(function (v) { return v.commentaire; }); }) : []
        ]).then(function (res) {
          var el = alive() && $('view').querySelector('[data-res="' + CSS.escape(s.id) + '"]'); if (!el) return;
          var par = res[0], tot = par.reduce(function (a, b) { return a + b; }, 0), com = res[1];
          el.innerHTML = s.options.map(function (o, i) { var p = pct(par[i], tot); return '<div class="rep"><span>' + esc(o) + '</span><div class="meter"><i style="width:' + p + '%"></i></div><span class="small muted">' + par[i] + ' · ' + p + ' %</span></div>'; }).join('') +
            '<p class="small muted">' + tot + ' réponse' + (tot > 1 ? 's' : '') + '</p>' +
            (com.length ? '<details><summary class="small">Commentaires (' + com.length + ')</summary>' + com.map(function (c) { return '<p class="small">« ' + esc(c.commentaire) + ' » <span class="muted">— ' + esc(s.options[c.choix]) + '</span></p>'; }).join('') + '</details>' : '');
        }).catch(function (e) { var el = alive() && $('view').querySelector('[data-res="' + CSS.escape(s.id) + '"]'); if (el) el.innerHTML = '<p class="small muted">Résultats indisponibles (' + esc(e.message) + ').</p>'; });
      });
    }).catch(err);
  }

  // ---------- Pouls+ ----------
  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I
  function nouveauCode() { var a = new Uint32Array(8); crypto.getRandomValues(a); return [].map.call(a, function (x) { return ALPHABET[x % ALPHABET.length]; }).join(''); }
  var codesF = 'libres', derniersCodes = [];
  var DUREES = [[5, '5 minutes (test)'], [60, '1 heure'], [1440, '1 jour'], [10080, '7 jours (essai)'], [43200, '1 mois'], [129600, '3 mois'], [259200, '6 mois'], [525600, '1 an']];
  function vPlus() {
    Promise.all([db.doc('config/premium').get(), db.collection('codes').orderBy('cree', 'desc').limit(500).get(), db.collection('abonnes').get()]).then(function (r) {
      var conf = r[0].exists ? r[0].data() : { lance: false }, codes = docs(r[1]), abonnes = docs(r[2]);
      var now = new Date(), actifs = abonnes.filter(function (a) { return date(a.fin) > now; });
      abonnes.sort(function (a, b) { return (date(b.fin) || 0) - (date(a.fin) || 0); });
      var libres = codes.filter(function (c) { return !c.utilisePar; }), utilises = codes.filter(function (c) { return c.utilisePar; });
      var lc = codesF === 'libres' ? libres : utilises;
      if (!put(
        '<div class="card"><h2>Pouls+ : ' + (conf.lance ? 'lancé' : 'en test (invisible pour les étudiants)') + '</h2><p class="muted small" style="margin-top:-4px">' +
          (conf.lance ? 'Les étudiants voient l\'espace Pouls+ sur l\'accueil.' : 'Pour tester : dans l\'appli des étudiants, ouvre pouls-ca330.web.app/#/testeur et connecte-toi avec le compte administrateur.') +
          '</p><p class="muted small">Fonctions prêtes : révision des erreurs (répétition espacée), bilan personnel. Les cours, fiches et QCM restent gratuits.</p>' +
          '<button type="button" class="btn ' + (conf.lance ? 'ghost' : '') + '" id="pl-lance">' + (conf.lance ? 'Masquer Pouls+' : 'Lancer Pouls+ pour tout le monde') + '</button></div>' +
        '<div class="card"><h2>Accès à Pouls+ après le lancement</h2><label class="row" style="cursor:pointer;margin-bottom:6px"><input type="checkbox" id="pl-payant" style="width:auto"' + (conf.payant ? ' checked' : '') + '> Réservé aux abonnés (code d\'accès)</label><p class="muted small">' +
          (conf.payant ? 'Une fois Pouls+ lancé, seuls les étudiants qui ont saisi un code valide (connectés avec Google) peuvent utiliser Pouls+. Les autres voient la présentation et le champ « code ».' : 'Accès libre : une fois Pouls+ lancé, tout le monde peut l\'utiliser gratuitement.') + '</p></div>' +
        '<div class="card"><h2>Créer des codes d\'accès</h2><p class="muted small" style="margin-top:-4px">Après un paiement (Orange Money, Moov Money…), donne un code à l\'étudiant : il le saisit dans Pouls+ ou dans Mon compte. Chaque code ne sert qu\'une fois.</p>' +
          '<div class="grid2"><label class="f">Nombre<input id="pl-n" type="number" min="1" max="50" value="1" inputmode="numeric"></label><label class="f">Durée<select id="pl-d">' + DUREES.map(function (d) { return '<option value="' + d[0] + '"' + (d[0] === 43200 ? ' selected' : '') + '>' + d[1] + '</option>'; }).join('') + '<option value="perso">Personnalisée…</option></select></label></div>' +
          '<div class="grid2" id="pl-perso" hidden><label class="f">Valeur<input id="pl-pn" type="number" min="1" value="5" inputmode="numeric"></label><label class="f">Unité<select id="pl-pu"><option value="1">minutes</option><option value="60">heures</option><option value="1440">jours</option><option value="43200">mois (30 j)</option></select></label></div>' +
          '<p class="small muted" id="pl-info"></p><label class="f">Note<input id="pl-note" maxlength="200" placeholder="Ex. : payé par Awa, 2 000 F, Orange Money"></label><button type="button" class="btn" id="pl-go">Créer</button>' +
          (derniersCodes.length ? '<div class="codes">' + derniersCodes.map(function (c) { return '<code>' + esc(c) + '</code>'; }).join('') + '<button type="button" class="btn ghost" id="pl-copy">Copier</button></div>' : '') + '</div>' +
        '<div class="card"><h2>Abonnés (' + actifs.length + ' actifs sur ' + abonnes.length + ')</h2>' + (abonnes.length ? abonnes.map(function (a) {
          var fin = date(a.fin), ok = fin > now;
          return '<div class="msg"><div style="font-weight:600;overflow-wrap:anywhere">' + esc(a.email || a.id.slice(0, 8)) + '</div><div class="small muted">depuis ' + jourLong(a.debut) + ' · fin ' + (ok ? 'le ' : '') + fmt(a.fin) + (ok ? '' : ' (expiré)') + '</div>' +
            '<div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-prol="' + esc(a.id) + '">+30 jours</button><button type="button" class="btn danger" data-abdel="' + esc(a.id) + '">Supprimer</button></div></div>';
        }).join('') : '<p class="muted small">Aucun abonné pour l\'instant.</p>') + '</div>' +
        '<div class="card"><div class="chips" role="group" aria-label="Codes"><button type="button" data-cf="libres" aria-pressed="' + (codesF === 'libres') + '">Codes libres (' + libres.length + ')</button><button type="button" data-cf="utilises" aria-pressed="' + (codesF === 'utilises') + '">Codes utilisés (' + utilises.length + ')</button></div>' +
          (lc.length ? lc.map(function (c) {
            return '<div class="msg"><div class="row" style="justify-content:space-between"><code>' + esc(c.id) + '</code><span>' + (!c.utilisePar ? '<button type="button" class="btn ghost" data-cc="' + esc(c.id) + '">Copier</button> <button type="button" class="btn danger" data-cdel="' + esc(c.id) + '" aria-label="Supprimer le code">✕</button>' : '') + '</span></div>' +
              '<div class="small muted">' + esc(libelleDuree(c.minutes != null ? c.minutes : (c.jours || 0) * 1440)) + ' · ' + esc(c.note || '—') + (c.utilisePar ? ' · ' + esc(c.email || 'compte') + ' le ' + jourLong(c.utiliseLe) : ' · créé le ' + jourLong(c.cree)) + '</div></div>';
          }).join('') : '<p class="muted small">Aucun code.</p>') + '</div>')) return;
      $('pl-lance').onclick = function () {
        if (!confirm(conf.lance ? 'Masquer Pouls+ pour tous les étudiants ? Seul ton compte testeur le verra à nouveau.' : 'Lancer Pouls+ ? Tous les étudiants verront l\'espace Pouls+ sur l\'accueil.')) return;
        this.disabled = true;
        db.doc('config/premium').set({ lance: !conf.lance, modifieLe: FV.serverTimestamp() }, { merge: true }).then(function () { toast(conf.lance ? 'Pouls+ masqué' : 'Pouls+ lancé'); H.render(); }).catch(fail);
      };
      $('pl-payant').onchange = function () { db.doc('config/premium').set({ payant: this.checked, modifieLe: FV.serverTimestamp() }, { merge: true }).then(H.render).catch(fail); };
      var minutes = function () { return $('pl-d').value === 'perso' ? Math.max(1, Math.round(+$('pl-pn').value * +$('pl-pu').value)) : +$('pl-d').value; };
      var info = function () { $('pl-perso').hidden = $('pl-d').value !== 'perso'; $('pl-info').innerHTML = 'Chaque code donnera <b>' + esc(libelleDuree(minutes())) + '</b> d\'accès à partir du moment où il est saisi (ajouté à la fin de l\'abonnement en cours).'; };
      ['pl-d', 'pl-pn', 'pl-pu'].forEach(function (id) { $(id).oninput = $(id).onchange = info; }); info();
      $('pl-go').onclick = function () {
        var n = Math.max(1, Math.min(50, Math.round(+$('pl-n').value) || 1)), m = minutes(), note = $('pl-note').value.slice(0, 200), bt = db.batch(), out = [];
        for (var i = 0; i < n; i++) { var c = nouveauCode(); out.push(c); bt.set(db.doc('codes/' + c), { minutes: m, jours: Math.max(1, Math.round(m / 1440)), note: note, cree: FV.serverTimestamp(), utilisePar: null, utiliseLe: null, email: '' }); }
        this.disabled = true;
        bt.commit().then(function () { derniersCodes = out; codesF = 'libres'; toast(n + ' code' + (n > 1 ? 's' : '') + ' créé' + (n > 1 ? 's' : '')); H.render(); }).catch(fail);
      };
      if ($('pl-copy')) $('pl-copy').onclick = function () { navigator.clipboard && navigator.clipboard.writeText(derniersCodes.join('\n')).then(function () { toast('Codes copiés'); }, function () {}); };
      on('[data-cf]', function (b) { codesF = b.dataset.cf; H.render(); });
      on('[data-cc]', function (b) { navigator.clipboard && navigator.clipboard.writeText(b.dataset.cc).then(function () { toast('Code copié'); }, function () {}); });
      on('[data-cdel]', function (b) { if (!sure(b, 'Supprimer ?')) return; db.doc('codes/' + b.dataset.cdel).delete().then(H.render).catch(fail); });
      on('[data-prol]', function (b) {
        var a = abonnes.find(function (x) { return x.id === b.dataset.prol; }), fin = date(a.fin);
        db.doc('abonnes/' + a.id).update({ fin: TS.fromMillis(Math.max(Date.now(), fin ? fin.getTime() : 0) + 30 * J) }).then(function () { toast('Abonnement prolongé de 30 jours'); H.render(); }).catch(fail);
      });
      on('[data-abdel]', function (b) { if (!sure(b, 'Supprimer ?')) return; db.doc('abonnes/' + b.dataset.abdel).delete().then(function () { toast('Abonnement supprimé'); H.render(); }).catch(fail); });
    }).catch(err);
  }

  // ---------- QCM et contenu : restent dans l'admin Pouls ----------
  function vEdit() {
    put('<div class="card"><h2>Correction des QCM et réglages du contenu</h2><p class="muted small">Ces deux outils dépendent directement du code des cours de Pouls (catalogue, format des QCM, versions Burkina…). Ils restent dans l\'admin Pouls pour ne pas risquer d\'abîmer le contenu, et s\'ouvrent dans un nouvel onglet, avec le même compte Google.</p>' +
      '<div class="row"><a class="btn" href="' + ANCIEN_ADMIN + '?onglet=qcm" target="_blank" rel="noopener">Corriger un QCM ↗</a><a class="btn ghost" href="' + ANCIEN_ADMIN + '?onglet=contenu" target="_blank" rel="noopener">Réglages du contenu ↗</a></div></div>');
  }

  // ---------- Rapport PDF ----------
  function rapportPdf(btn, toutes) {
    var ef = toutes ? 'toutes' : ecoleF;
    H.pdf(btn, Promise.all([getCat(), usagers()]).then(function (r) {
      var cat = r[0], keep = ecoleF; ecoleF = ef;
      var us = r[1].filter(inEcole), c = calc(us, cat); ecoleF = keep;
      var rows = function (k) { return repRows(cat, c, k).map(function (x) { return [x[0], fmtN(x[1])]; }); };
      var withPct = function (list) { var t = list.reduce(function (a, x) { return a + x[1]; }, 0); return list.map(function (x) { return [x[0], fmtN(x[1]), pct(x[1], t) + ' %']; }); };
      return {
        subtitle: 'Rapport de statistiques de Pouls',
        period: 'Données cumulées depuis le lancement · École : ' + (ef === 'toutes' ? 'toutes' : nomEcole(cat, ef)) + ' · ' + c.total + ' appareil' + (c.total > 1 ? 's' : ''),
        kpis: [['Appareils', c.total], ['Actifs (7 jours)', c.actifs7], ['Inscrits avec Google', c.comptes], ['QCM terminés', c.essais], ['Nouveaux (7 jours)', c.nouveaux7], ['Actifs (30 jours)', c.actifs30], ['Reviennent après 1 sem.', c.retention], ['Temps moyen', c.tempsMoyen]],
        tables: [
          ['Nouveaux appareils (14 derniers jours)', ['Date', 'Nouveaux'], c.jours.map(function (j) { return [j.cle.split('-').reverse().join('/'), j.n]; })],
          ef === 'toutes' ? ['Écoles', ['École', 'Appareils', 'Part'], withPct(repRows(cat, c, 'ecole'))] : null,
          ['Années d\'études', ['Année', 'Appareils', 'Part'], withPct(repRows(cat, c, 'annee'))],
          ['Matières les plus utilisées', ['Matière', 'Appareils', 'Ouvertures'], c.matieres.slice(0, 20).map(function (m) { return [m.nom, fmtN(m.appareils), fmtN(m.ouvertures)]; })],
          ['Chapitres les plus ouverts', ['Chapitre', 'Matière', 'Appareils', 'Ouvertures'], c.chapitres.slice(0, 20).map(function (x) { return [x.titre, x.matiere, fmtN(x.appareils), fmtN(x.ouvertures)]; })],
          ['QCM les plus difficiles', ['Chapitre', 'Appareils', 'Moyenne'], c.qcm.slice(0, 15).map(function (x) { return [x.titre, fmtN(x.appareils), Math.round(x.moyenne * 100) + ' %']; })],
          ['Système', ['Système', 'Appareils'], rows('os')],
          ['Appli installée', ['Réponse', 'Appareils'], rows('installee')]
        ].filter(Boolean),
        footer: 'Studiom Admin · Pouls',
        file: 'pouls-statistiques-' + new Date().toISOString().slice(0, 10) + '.pdf'
      };
    }));
  }

  return { sections: sections, show: show, signOut: function () { return auth.signOut(); }, who: function () { return admin && user ? user.email : ''; } };
};
