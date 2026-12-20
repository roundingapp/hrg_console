// New consult from the web copy, for the doctor who is rounding today (Neil 2026-12-19: "do b. ok to lift view only").
// The ONE thing a partner's page may send besides card opens: {uid, mrn, ts} into `console_consults`
// (rules: create-only, own sign-in, server time, digits only). The mini decides everything else: whether this sign-in
// is today's rounder, which lists, whose login the note is pended under (console/hosted/consult_inbox.py). This page
// only shows the form to the sign-ins the mini published in hosted.consult_from, and shows back what the mini wrote
// on each entry (state + message). The box lives outside #app so a redraw never eats what she is typing.
(() => {
  'use strict';
  const COL = 'console_consults', DAY = 24 * 3600 * 1000;
  const fb = () => window._fb, esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 'Re-check my list' (Neil 2026-12-20: "yes add re walk my list button"): one more thing the page may send, {uid, ts}
  // into `console_rewalks`. It names no patient and no list; the mini decides whose list and whose login
  // (console/hosted/rewalk_inbox.py), re-walks it and pends a note for anyone on it without one.
  const RCOL = 'console_rewalks';
  let box = null, mine = [], off = null, watching = '', armed = '', busy = false, note = '';
  let walks = [], offWalks = null, walkBusy = false, walkNote = '';
  const lastWalk = () => walks.filter(r => r.t >= Date.now() - DAY).sort((a, b) => b.t - a.t)[0] || null;
  const walkOpen = () => { const w = lastWalk(); return !!w && (w.state === '' || w.state === 'sent'); };

  const allowed = () => {
    const u = fb()?.auth.currentUser, list = (typeof S !== 'undefined' && S.data?.hosted?.consult_from) || [];
    return u && list.includes(u.uid) ? u : null;
  };
  // A record number already on today's board is shown by name so she can see she typed the right one.
  function known(mrn) {
    const p = ((typeof S !== 'undefined' && S.data?.patients) || []).find(x => String(x.mrn || '').replace(/^0+/, '') === mrn.replace(/^0+/, ''));
    return p ? (p.name || '') : null;
  }
  // A consult AutoNote already pended today for this record number (from the mini), as "10:42 AM", or ''.
  function done(mrn) {
    const m = (typeof S !== 'undefined' && S.data?.hosted?.consults_pended) || {}, k = mrn.replace(/^0+/, '');
    for (const key of Object.keys(m)) if (key.replace(/^0+/, '') === k) return m[key];
    return '';
  }
  const hm = t => new Date(t).toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
  const LABEL = { '': 'Sending…', sent: 'Working', pended: 'Pended', failed: 'Not done', refused: 'Not sent', cancelled: 'Cancelled' };

  function rows() {
    const cut = Date.now() - DAY;
    return mine.filter(r => r.t >= cut).sort((a, b) => b.t - a.t).slice(0, 12).map(r => {
      const name = known(r.mrn);
      return `<li data-state="${esc(r.state || 'new')}"><b>${esc(LABEL[r.state || ''] || r.state)}</b><span>MRN ${esc(r.mrn)}${name ? ' · ' + esc(name) : ''} · ${esc(hm(r.t))}</span><small>${esc(r.message || 'Waiting for AutoNote to pick this up (under a minute).')}</small></li>`;
    }).join('');
  }

  function paint() {
    if (!box) return;
    const list = box.querySelector('.hc-list'), confirm = box.querySelector('.hc-confirm'), msg = box.querySelector('.hc-note');
    list.innerHTML = rows();
    list.hidden = !list.innerHTML;
    msg.textContent = note; msg.hidden = !note;
    if (armed) {
      const name = known(armed), at = done(armed), who = `MRN ${armed}${name ? ' — ' + name : ''}`;
      confirm.hidden = false;
      confirm.classList.toggle('hc-done', !!at);
      box.querySelector('[data-hc-send]').textContent = at ? 'Send anyway' : 'Send';
      confirm.querySelector('span').textContent = at ? `${who}. A consult was already pended for this patient today at ${at}. Look in your Incomplete notes before sending again.`
        : name === null ? `MRN ${armed} is not on today's list yet. Send a new consult for this record number?`
        : `${who}. Send a new consult?`;
    } else confirm.hidden = true;
    box.querySelector('[data-hc-send]').disabled = busy;
    const w = lastWalk(), wb = box.querySelector('[data-hc-rewalk]'), ws = box.querySelector('.hc-rewalk-status');
    wb.disabled = walkBusy || walkOpen();
    wb.textContent = walkOpen() ? 'Re-checking…' : 'Re-check my list';
    ws.dataset.state = walkNote ? 'refused' : (w ? (w.state || 'new') : '');
    ws.textContent = walkNote || (w ? `${hm(w.t)} — ${w.message || 'Waiting for AutoNote to pick this up (under a minute).'}` : '');
    ws.hidden = !ws.textContent;
  }

  function watch(u) {
    if (watching === u.uid) return;
    if (off) off();
    watching = u.uid; mine = [];
    const { collection, query, where, onSnapshot } = fb().fns;
    off = onSnapshot(query(collection(fb().db, COL), where('uid', '==', u.uid)), snap => {
      mine = snap.docs.map(d => { const v = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, mrn: v.mrn || '', state: v.state || '', message: v.message || '', t: v.ts?.toMillis ? v.ts.toMillis() : Date.now() }; });
      paint();
    }, () => { note = 'Could not load your sent consults. Check the connection.'; paint(); });
    if (offWalks) offWalks();
    walks = [];
    offWalks = onSnapshot(query(collection(fb().db, RCOL), where('uid', '==', u.uid)), snap => {
      walks = snap.docs.map(d => { const v = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, state: v.state || '', message: v.message || '', t: v.ts?.toMillis ? v.ts.toMillis() : Date.now() }; });
      paint();
    }, () => { walkNote = 'Could not load the re-check status. Check the connection.'; paint(); });
  }

  function build() {
    box = document.createElement('section');
    box.id = 'hosted-consult';
    box.innerHTML = `<form class="hc-form" autocomplete="off" novalidate><label for="hc-mrn">New consult</label><input id="hc-mrn" inputmode="numeric" pattern="[0-9]*" maxlength="12" placeholder="Patient MRN" aria-label="Patient MRN"><button type="submit" class="btn primary">Next</button></form>
<div class="hc-confirm" hidden><span></span><button type="button" class="btn primary" data-hc-send>Send</button><button type="button" class="btn" data-hc-cancel>Cancel</button></div>
<p class="hc-note" role="alert" hidden></p>
<p class="hc-help">AutoNote adds the patient to the master list and your list, writes the consult, and pends it under your login. Nothing is signed.</p>
<ul class="hc-list" hidden></ul>
<div class="hc-rewalk"><button type="button" class="btn" data-hc-rewalk>Re-check my list</button><span>Moved a patient onto your list? AutoNote pends a note for anyone on it without one. Not signed.</span></div>
<p class="hc-rewalk-status" hidden></p>`;
    box.querySelector('[data-hc-rewalk]').addEventListener('click', async () => {
      const u = allowed();
      if (!u || walkBusy || walkOpen()) return;
      walkBusy = true; walkNote = ''; paint();
      const { collection, addDoc, serverTimestamp } = fb().fns;
      try { await addDoc(collection(fb().db, RCOL), { uid: u.uid, ts: serverTimestamp() }); }
      catch (err) { walkNote = 'Not sent. Check the connection and try again.'; }
      walkBusy = false; paint();
    });
    box.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      const v = box.querySelector('#hc-mrn').value.trim();   // exact: a stray letter is a typo, never silently dropped
      note = '';
      if (!/^\d{5,12}$/.test(v)) { armed = ''; note = 'Enter the record number: 5 to 12 digits.'; return paint(); }
      armed = v; paint();
    });
    box.querySelector('#hc-mrn').addEventListener('input', () => { if (armed) { armed = ''; paint(); } });
    box.querySelector('[data-hc-cancel]').addEventListener('click', () => { armed = ''; paint(); });
    box.querySelector('[data-hc-send]').addEventListener('click', async () => {
      const u = allowed();
      if (!u || !armed || busy) return;
      busy = true; paint();
      const { collection, addDoc, serverTimestamp } = fb().fns;
      try {
        await addDoc(collection(fb().db, COL), { uid: u.uid, mrn: armed, ts: serverTimestamp() });
        box.querySelector('#hc-mrn').value = ''; armed = ''; note = '';
      } catch (err) {
        note = 'Not sent. Check the connection and try again.';
      }
      busy = false; paint();
    });
  }

  function decorate() {
    const u = allowed(), show = !!u && typeof S !== 'undefined' && S.view === 'review';
    if (!show) { if (box) box.hidden = true; if (!u && off) { off(); off = null; if (offWalks) { offWalks(); offWalks = null; } watching = ''; mine = []; walks = []; } return; }
    if (!box) {
      build();
      // signed out (or switched account): the box must not sit over the sign-in page
      fb().fns.onAuthStateChanged(fb().auth, x => { if (!x || x.uid !== watching) { box.hidden = true; if (off) { off(); off = null; } if (offWalks) { offWalks(); offWalks = null; } watching = ''; mine = []; walks = []; walkNote = ''; armed = ''; note = ''; box.querySelector('#hc-mrn').value = ''; } });
    }
    if (!box.isConnected) { const banner = document.getElementById('hosted-banner'); banner ? banner.after(box) : document.body.prepend(box); }
    box.hidden = false;
    watch(u);
    paint();
  }

  function install() {
    if (!window.Hosted || install.done) return;
    install.done = true;
    const inner = Hosted.decorate;
    Hosted.decorate = function () { const r = inner.apply(this, arguments); try { decorate(); } catch (e) { console.log('hosted consult', e); } return r; };
  }
  install();
  window.addEventListener('firebase-ready', install);
  window.HostedConsult = { decorate, known, done };
})();
