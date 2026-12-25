'use strict';

// Live morning-run board: the run's whole roster grouped by unit, each card a
// note status + device + tier + a text fishbone. Rebuilt from every poll.
const RunBoard=(()=>{
  const statusText={queued:'Queued',in_progress:'In progress',pended:'Pended',signed:'Signed',consult:'Needs consult',held:'Waiting for labs',cardonly:'Labs only',needsnote:'Needs note',skipped:'Skipped',failed:'Failed',retry:'Retry',interrupted:'Interrupted'};
  const statusFilters=[['all','All'],['in_progress','In progress'],['pended','Pended'],['signed','Signed'],['consult','Consult'],['held','Labs'],['cardonly','Labs only'],['needsnote','Needs note'],['retry','Retry'],['attention','Failed'],['queued','Queued'],['skipped','Skipped'],['processed','Processed']];
  const F={status:'all',building:'all',provider:'all',tier:0,query:'',view:'review'};
  try{Object.assign(F,JSON.parse(sessionStorage.getItem('autonote_board')||'{}'));}catch{}
  const remember=()=>{try{sessionStorage.setItem('autonote_board',JSON.stringify({...F,query:''}));}catch{}};
  // Past-day review (2026-11-21: "review prior morning runs per date"): a chosen day's board
  // is fetched read-only and shown in place of the live one; today's labs never ride an old card.
  let past=null,pastDay='',days=null;
  // One clock (2026-12-13): "today" is the server's Central-time day, never the newest run's day.
  // Before today's run has started the page says so; the latest run stays one tap away (showLatest).
  let showLatest=false;
  // Header layers (2026-12-17, "very confusing to use in practice"): the run line and the tier / building / sort
  // controls are one tap down. Open or closed is kept across the poll's redraw.
  let runOpen=false,filtersOpen=false;
  const todayKey=()=>String(S.data?.board?.today||'').replace(/-/g,'');
  const stale=()=>!!liveDay()&&!!todayKey()&&liveDay()!==todayKey();
  const lists=()=>(past?past.lists:(stale()&&!showLatest)?[]:S.data?.board?.lists)||[];
  const dayIso=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
  async function loadDays(){if(days||window.Hosted||S.data?.user?.role==='partner')return;days=[];try{days=(await api('/api/board')).days||[];render();}catch{days=null;}}
  // Today (or the latest run's day) is never a "past day": picking it shows the live board with its labs (Neil 2026-12-07).
  const liveDay=()=>String(S.data?.board?.day||'').replace(/-/g,'');
  async function pickDay(d){if(d==='today'){showLatest=false;d='';}else if(d&&d===liveDay()){showLatest=true;d='';}if(!d){past=null;pastDay='';render();return;}try{const r=await api('/api/board?day='+encodeURIComponent(d));past=r.board;pastDay=d;}catch(e){toast(e.message||'That day could not be loaded.');}render();}
  const daySel=()=>{if(!days||!days.length)return '';const live=liveDay(),lbl=d=>new Date(dayIso(d)+'T12:00:00').toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});return `<select class="rb-select${pastDay?' active':''}" data-board-select="board-day" aria-label="Run date">${stale()?`<option value="today"${pastDay||showLatest?'':' selected'}>Today · no run yet</option>`:''}${days.includes(live)?'':`<option value="${live}"${pastDay||(stale()&&!showLatest)?'':' selected'}>Latest run</option>`}${days.map(d=>d===live?`<option value="${d}"${pastDay||(stale()&&!showLatest)?'':' selected'}>${lbl(d)} · ${stale()?'latest run':'today'}</option>`:`<option value="${d}"${d===pastDay?' selected':''}>${lbl(d)}</option>`).join('')}</select>`;};
  // The master list is the board; no list buttons (Neil 12/24: "we don't need this").
  const current=()=>lists().find(b=>b.slug==='hrg-hmh')||lists()[0];
  const resultsFor=id=>past?[]:(S.data?.results||[]).filter(r=>r.patient_id===id);
  const building=p=>p.location_scope?.building||String(p.unit||'').replace(/^HMH\s+/,'').split(/\s+/)[0]||'Unknown';
  const unit=p=>p.location_scope?.unit||p.unit||'No location';
  // 'ICU' in the building filter = every ICU unit in any building (the fleet's own
  // ICU words, v2 roster/partition.py ICU_KEYWORDS), not one building.
  const isIcu=p=>/icu|ccu|critical care/i.test(unit(p));
  const inBuilding=p=>F.building==='all'||(F.building==='ICU'?isIcu(p):building(p)===F.building);
  // Building as it reads on the card, in front of the room: 'HMH DUNN' → 'Dunn';
  // other campuses keep their prefix ('HMCCH JONES').
  // Hospitalist (the roster row's attending) as it reads on the card:
  // 'Vu, Lien Ngoc, MD' → 'Vu, Lien Ngoc'. Full text stays in the tooltip.
  const attending=a=>String(a).replace(/,\s*(MD|DO|NP|PA|PA-C|APRN|FNP|AGACNP-BC|MBBS)\.?\s*$/i,'').trim();
  const bldg=p=>{const b=String(p.location_scope?.building||'').trim();if(!b)return '';
    return /^HMH\s/.test(b)?b.replace(/^HMH\s+/,'').split(/\s+/).map(w=>w.length>2?w[0]+w.slice(1).toLowerCase():w).join(' '):b;};
  // Board preferences (Console settings → Run board): per tier, what to group
  // by and how to order. Saved on the console per user so phone and desktop
  // agree; this browser keeps a copy for when the console can't be reached.
  const TRIGGER_NAMES={potassium:'Potassium',phosphorus:'Phosphorus',sodium:'Sodium',co2:'CO₂',lactate:'Lactate',magnesium:'Magnesium',calcium:'Calcium',imaging:'Imaging'};
  const STATUS_ORDER=['failed','interrupted','retry','needsnote','in_progress','consult','held','queued','pended','signed','cardonly','skipped'];
  // Provider filter (master-list run, 10/30): tags come from today's provider-list walks.
  // My list = Dr. Sutaria's own list only, and only on his view (10/31).
  const MY_LIST='Sutaria';
  // The board opens on the signed-in person's own list (Neil 2026-12-25: "console needs to auto load the provider
  // list for whomever is logged in"). own_list comes from the web copy's sign-in; here the owner is Dr. Sutaria and any
  // other account goes by its id. No list walked today under that name = everyone. A list picked by hand stays for
  // this session, for that person only.
  const me=()=>{const u=S.data?.user||{};return String(u.own_list||(u.role==='owner'?MY_LIST:u.id)||'').toLowerCase();};
  function openOwnList(b){if(F.pickedBy===me())return;
    F.provider=(b.providers||[]).find(x=>x.count>0&&x.label.toLowerCase()===me())?.label||'all';}
  const forgetList=()=>{F.provider='all';delete F.pickedBy;remember();};
  const providerOk=p=>F.provider==='all'||(F.provider==='unassigned'?!(p.providers||[]).length:(p.providers||[]).includes(F.provider==='mine'?MY_LIST:F.provider));
  const GROUPS=[['unit','Unit'],['trigger','Lab trigger'],['status','Note status'],['device','Device'],['none','No grouping']];
  const ORDERS=[['newest','Newest activity first'],['oldest','Oldest activity first'],['bed','Unit & bed'],['name','Name A–Z']];
  const SCOPES=[['0','All patients'],['1','Tier 1'],['2','Tier 2'],['3','Tier 3']];
  const DEFAULTS={rules:{0:{group:'unit',order:'bed'},1:{group:'unit',order:'newest'},2:{group:'trigger',order:'newest'},3:{group:'unit',order:'newest'}},
    triggers:Object.keys(TRIGGER_NAMES),shade:true};
  const clone=x=>JSON.parse(JSON.stringify(x));
  let localPrefs=null;try{localPrefs=JSON.parse(localStorage.getItem('autonote_board_prefs')||'null');}catch{}
  function prefs(){
    const saved=S.data?.prefs?.board||localPrefs||{},out=clone(DEFAULTS);
    for(const k of Object.keys(out.rules)){const r=saved.rules?.[k]||{};
      if(GROUPS.some(([g])=>g===r.group))out.rules[k].group=r.group;
      if(ORDERS.some(([o])=>o===r.order))out.rules[k].order=r.order;}
    if(Array.isArray(saved.triggers)){const known=saved.triggers.filter(k=>k in TRIGGER_NAMES);out.triggers=[...new Set([...known,...out.triggers])];}
    if(typeof saved.shade==='boolean')out.shade=saved.shade;
    return out;
  }
  let saveNote='';
  async function savePrefs(next){
    localPrefs=next;try{localStorage.setItem('autonote_board_prefs',JSON.stringify(next));}catch{}
    if(S.data){S.data.prefs={...(S.data.prefs||{}),board:next};}
    try{await api('/api/prefs',{board:next});saveNote='Saved for every device.';}
    catch(e){saveNote='Saved on this device only — the console could not store it ('+e.message+').';}
    const box=document.getElementById('board-settings');if(box)box.outerHTML=settingsBlock();
  }
  // Tapping a card's header shades it light green (kept per patient for the
  // day in this browser; resets tomorrow).
  const shadeKey='autonote_board_shade_'+new Date().toLocaleDateString('en-CA');
  let shades={};try{shades=JSON.parse(localStorage.getItem(shadeKey)||'{}')||{};}catch{}
  // A level attribute, not an inline style: the console's CSP (style-src 'self')
  // drops style="" attributes in rendered HTML, so the 10 s poll erased the shade.
  // A shade remembers which flags were on the card when it was tapped. A flag
  // that arrives later (labs back after "Waiting for labs", a new med flag) is
  // not covered, so the card loses its shade and returns to "To review"
  // (Dr. Sutaria, 2026-12-17). A shade saved before this change (value 1)
  // covers everything, as it did then.
  const flagSig=id=>{const p=(current()?.patients||[]).find(x=>x.patient_id===id);
    return [...resultsFor(id).filter(r=>r.tier>0&&!r.reviewed_at).map(r=>'r:'+r.id),...(p?.med_flags||[]).map(f=>'m:'+f.key+':'+f.text)];};
  const shadeCovers=id=>{const s=shades[id];if(!s)return false;if(!Array.isArray(s))return true;return flagSig(id).every(k=>s.includes(k));};
  const shadeAttr=id=>shadeCovers(id)&&prefs().shade?' data-shade':'';
  const collapsedKey='autonote_board_collapsed_groups',DONE_KEY='sec:done';
  let collapsed=new Set();try{collapsed=new Set(JSON.parse(localStorage.getItem(collapsedKey)||'[]'));}catch{}
  document.addEventListener('toggle',e=>{
    const g=e.target.isConnected&&e.target.classList&&e.target.classList.contains('rb-group')?e.target.dataset.groupKey:'';if(!g)return;
    if(e.target.open!==(g===DONE_KEY))collapsed.delete(g);else collapsed.add(g);
    try{localStorage.setItem(collapsedKey,JSON.stringify([...collapsed]));}catch{}
  },true);
  // A card tapped green stays where it is in "To review" (shaded) until he
  // switches tabs — no card moves under his finger (Dr. Sutaria, 2026-10-31:
  // "just two separate lists"). Switching tabs clears the hold.
  const held=new Set();
  document.addEventListener('click',e=>{
    const sum=e.target.closest('.rb-card>summary');if(!sum||e.target.closest('button,a,input')||!prefs().shade)return;
    const c=sum.parentElement,id=c.dataset.patientId;if(!id)return;
    if(!shadeCovers(id))held.add(id);
    shades[id]=flagSig(id);c.setAttribute('data-shade','');
    try{localStorage.setItem(shadeKey,JSON.stringify(shades));}catch{}
    const b=current();if(b)syncTierLeft(b);
  });
  // Long press on a card face = mark it unreviewed (drops the green shade,
  // card goes back to "To review"). The click that ends the press is eaten so
  // it neither toggles the card nor re-shades it.
  let lp=null,lpFired=0;
  const lpCancel=()=>{if(lp){clearTimeout(lp.t);lp=null;}};
  document.addEventListener('pointerdown',e=>{
    const sum=e.target.closest('.rb-card>summary');if(!sum||e.target.closest('button,a,input'))return;
    const id=sum.parentElement.dataset.patientId;if(!id)return;
    lpCancel();
    lp={x:e.clientX,y:e.clientY,t:setTimeout(()=>{
      lp=null;lpFired=Date.now();
      delete shades[id];held.delete(id);
      try{localStorage.setItem(shadeKey,JSON.stringify(shades));}catch{}
      try{navigator.vibrate&&navigator.vibrate(30);}catch{}
      refreshResults();
    },550)};
  },true);
  document.addEventListener('pointermove',e=>{if(lp&&Math.hypot(e.clientX-lp.x,e.clientY-lp.y)>10)lpCancel();},true);
  ['pointerup','pointercancel','scroll'].forEach(t=>document.addEventListener(t,lpCancel,true));
  window.addEventListener('click',e=>{
    if(Date.now()-lpFired<800&&e.target.closest('.rb-card>summary')){e.preventDefault();e.stopPropagation();lpFired=0;}
  },true);
  document.addEventListener('contextmenu',e=>{if(e.target.closest('.rb-card>summary'))e.preventDefault();},true);
  // Tier pill number = patients in that tier not yet shaded green, so it
  // counts down as cards are reviewed. Shading off ⇒ nobody counts as reviewed.
  const reviewed=id=>!!(shadeCovers(id)&&prefs().shade);
  // …among the patients the OTHER filters (status, building, search) show — so
  // the pill and the list's "To review" can never disagree.
  // Med tier (Dr. Sutaria, 2026-12-15): its own tier, from the server's
  // med-list-vs-labs flags (console/medflags.py). F.tier==='med' selects it.
  const MED='med',medFlags=p=>p.med_flags||[];
  const flagged=p=>LabView.priority(resultsFor(p.patient_id)).tier>0||medFlags(p).length>0;
  const inTier=(p,t)=>t===MED?medFlags(p).length>0:LabView.priority(resultsFor(p.patient_id)).tier===t;
  const tierLeft=(b,t)=>b.patients.filter(p=>matches(p,true)&&inTier(p,t)&&!reviewed(p.patient_id)).length;
  // Tier dropdown options read 'Tier 1 · 4' (4 = not yet reviewed).
  const syncTierLeft=b=>{document.querySelectorAll('[data-tier-left]').forEach(el=>{const t=el.dataset.tierLeft;el.textContent=t===MED?'Med · '+tierLeft(b,MED):'Tier '+t+' · '+tierLeft(b,Number(t));});
    const vc=viewCounts(b),t=document.getElementById('rb-n-todo'),d=document.getElementById('rb-n-done');if(t)t.textContent=vc.todo;if(d)d.textContent=vc.done;};

  // Three short lines: BMP fishbone, CBC, then Mg / Phos / Ca stacked.
  function fishbone(results){
    const labs=results.filter(r=>r.kind==='lab');
    if(!labs.length)return '';
    const {latest}=LabView.split(labs);
    const tone=r=>{const t=r.threshold_tier??r.tier;return r.critical||t===1?'lab-urgent':t===2?'lab-early':t===3?'lab-abnormal':'';};
    const v=k=>{const r=latest.get(k);return r?{t:String(r.value).replace(/\s+/g,'')+(r.critical?'!':''),c:tone(r)}:{t:'·',c:'fb-missing'};};
    const pad=(x,w,a='r')=>{const n=Math.max(0,w-x.t.length),l=a==='r'?n:a==='c'?Math.floor(n/2):0;return ' '.repeat(l)+`<span class="${x.c}">${esc(x.t)}</span>`+' '.repeat(n-l);};
    const width=(...xs)=>Math.max(...xs.map(x=>x.t.length));
    const blocks=[];
    const na=v('sodium'),k=v('potassium'),cl=v('chloride'),co2=v('co2'),bun=v('bun'),cr=v('creatinine'),glu=v('glucose');
    if(['sodium','potassium','chloride','co2','bun','creatinine','glucose'].some(x=>latest.has(x))){
      const a=width(na,k),b=width(cl,co2),c=width(bun,cr),g=glu.t.length;
      blocks.push([`${pad(na,a)}│${pad(cl,b)}│${pad(bun,c,'l')}╱${' '.repeat(g)}`,
        `${'─'.repeat(a)}┼${'─'.repeat(b)}┼${'─'.repeat(c)}&lt;${pad(glu,g,'l')}`,
        `${pad(k,a)}│${pad(co2,b)}│${pad(cr,c,'l')}╲${' '.repeat(g)}`]);
    }
    const wbc=v('wbc'),hgb=v('hemoglobin'),hct=v('hematocrit'),plt=v('platelets');
    if(['wbc','hemoglobin','hematocrit','platelets'].some(x=>latest.has(x))){
      const w=wbc.t.length,h=Math.max(3,width(hgb,hct)),p=plt.t.length;
      blocks.push([`${' '.repeat(w+1)}${pad(hgb,h,'c')}${' '.repeat(p+1)}`,
        `${pad(wbc,w)}&gt;${'─'.repeat(h)}&lt;${pad(plt,p,'l')}`,
        `${' '.repeat(w+1)}${pad(hct,h,'c')}${' '.repeat(p+1)}`]);
    }
    const mg=v('magnesium'),ph=v('phosphorus'),ca=v('calcium');
    if(['magnesium','phosphorus','calcium'].some(x=>latest.has(x))){
      const w=width(mg,ph,ca);
      blocks.push([`Mg ${pad(mg,w,'l')}`,`Ph ${pad(ph,w,'l')}`,`Ca ${pad(ca,w,'l')}`]);
    }
    // Lactate only when it is flagged (a tier or critical) — it is a trigger.
    const lac=latest.get('lactate');
    // Elevated beta hydroxybutyrate sits right under lactate, or in its place (2026-11-21).
    const flagged=r=>r&&(r.critical||(r.threshold_tier??r.tier)),extra=[];
    if(flagged(lac)){const x=v('lactate');extra.push(`Lac ${pad(x,x.t.length,'l')}`);}
    if(flagged(latest.get('bhb'))){const x=v('bhb');extra.push(`BHB ${pad(x,x.t.length,'l')}`);}
    if(extra.length)blocks.push([extra[0],extra[1]||'','']);
    if(!blocks.length)return '';
    const newest=Math.max(...labs.map(r=>Date.parse(r.result_time)||0));
    const old=newest&&Date.now()-newest>24*3600000;
    const when=newest?new Date(newest).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'';
    return `<pre class="rb-fish ${old?'rb-old':''}" title="${old?'Newest lab is older than 24 hours':'Latest values · newest collected '+esc(when)}">${[0,1,2].map(i=>blocks.map(b=>b[i]).join('   ')).join('\n')}</pre>`;
  }

  const SHORT={'Selected Medications':'Meds','Medical Decision Making':'MDM','Nutrition':'Diet','Imaging':'Img'};
  // The note's own subjective stack (labs dropped — the fishbone has them).
  // No A/P on the card (10/31, his call: yesterday's A/P is not wanted).
  function stack(p){
    return stack0(p)+pendedAp(p);
  }
  // The A/P typed into today's pended note, at the very bottom of the card.
  function pendedAp(p){
    if(!p.pended_ap?.text)return '';
    return `<div class="rb-stack rb-pap"><div class="rb-sec"><span class="rb-sec-t" title="Pended A/P · composed ${esc(date(p.pended_ap.at))}">A/P</span><div>${esc(p.pended_ap.text)}</div></div></div>`;
  }
  function stack0(p){
    const st=p.stack;
    if(!st)return `<p class="rb-nolabs">${['queued','in_progress'].includes(p.status)?'Stack appears once the template is read':p.status==='cardonly'?'No stack read':'No note written this run'}</p>`;
    return `<div class="rb-stack">${st.lead?`<p class="rb-lead">${esc(st.lead)}</p>`:''}${st.sections.filter(([t])=>t!=='Medical Decision Making').map(([t,b])=>`<div class="rb-sec"><span class="rb-sec-t">${esc(SHORT[t]||t)}</span><div>${esc(b)}</div></div>`).join('')}</div>`;
  }

  // Imaging reports that put this patient in their tier — on the card face
  // when the card is listed under the Imaging trigger.
  function imagingFace(p){
    const tier=(F.tier!==MED&&F.tier)||LabView.priority(resultsFor(p.patient_id)).tier;
    const rows=resultsFor(p.patient_id).filter(r=>r.kind!=='lab'&&r.tier===tier&&!r.reviewed_at);
    return rows.map(r=>`<div class="rb-img"><strong>${esc(r.label)}</strong> ${esc(String(r.report||'No report text').replace(/\s+/g,' ').trim())}</div>`).join('');
  }

  // Labs watch (Dr. Sutaria, 2026-12-18): a tick on the card, a badge beside it. The server sends what the phones
  // last read off Results for each ticked patient (console/labwatch.py). The web copy shows the badge, read-only.
  const canWatch=()=>!past&&!window.Hosted&&S.data?.user?.role==='owner';
  const lwBadge=w=>w?`<span class="rb-lw lw-${esc(w.badge.kind)}" title="Labs watch">${w.badge.kind==='abnormal'?'▲ ':w.badge.kind==='new'?'● ':w.badge.kind==='pending'?'⏳ ':''}${esc(w.badge.text)}</span>`:'';
  const lwTime=t=>t?new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'';
  const lwRow=r=>`<div class="rb-lw-row${r.abnormal.length?' bad':''}"><div><strong>${esc(r.name)}</strong> <span class="muted">${esc(date(r.dt))}</span>${r.abnormal.map(a=>`<span class="rb-lw-ab">${esc(a)}</span>`).join('')}</div><pre>${esc(r.text)}</pre></div>`;
  function lwBody(p){
    const w=p.labwatch,tick=canWatch()&&p.mrn?`<button type="button" class="btn link small rb-watch" data-action="labwatch-tick" data-mrn="${esc(p.mrn)}" data-on="${w?0:1}" aria-pressed="${!!w}">${w?'☑':'☐'} Watch labs</button>`:'';
    if(!w)return tick?`<div class="rb-lw-box">${tick}</div>`:'';
    const checked=w.scanned_at?'Last checked '+lwTime(w.scanned_at):'Not checked yet';
    return `<div class="rb-lw-box on">${tick}${lwBadge(w)}<span class="small muted">${esc(checked)}${w.failed?' · the last check could not read Results':''}</span>${w.new.length?`<div class="rb-lw-sec"><span class="rb-sec-t">NEW SINCE ${esc(lwTime(w.since))}</span>${w.new.map(lwRow).join('')}${canWatch()?`<button type="button" class="btn small" data-action="labwatch-review" data-mrn="${esc(p.mrn)}">Mark reviewed</button>`:''}</div>`:''}${w.pending.length?`<div class="rb-lw-sec"><span class="rb-sec-t">IN PROCESS</span>${w.pending.map(r=>`<div class="rb-lw-pend">${esc(r.name)} <span class="muted">${esc(date(r.dt))}</span></div>`).join('')}</div>`:''}</div>`;
  }
  const lwNote=()=>{const r=S.data?.labwatch?.request||{};return canWatch()&&r.note?'Labs watch: '+r.note+(r.asked?' · asked '+r.asked:'')+(r.closed?' · finished '+r.closed:''):'';};
  function lwButton(){
    const lw=S.data?.labwatch;if(!canWatch()||!lw||!lw.count)return '';
    // One quiet line of text beside "updated" (Neil 2026-12-25: "it's a background watcher after all"); when it was
    // asked and how it ended sit in the run details. Only a check that could not read the labs changes colour.
    const r=lw.request||{},bad=r.state==='failed'&&!/^Cancelled/.test(r.note||'');
    return `<button type="button" class="rb-lw-go${bad?' bad':''}" data-action="labwatch-go"${r.open?' disabled':''} title="${esc(lwNote()||'Read the watched patients\u2019 labs now')}">${r.open?'Checking labs…':(bad?'Labs not read · retry':'Check labs')+' · '+lw.count}</button>`;
  }
  function lwAction(a,b){
    const body=a==='labwatch-go'?{go:true}:a==='labwatch-review'?{mrn:b.dataset.mrn,reviewed:true}:{mrn:b.dataset.mrn,watch:b.dataset.on==='1'};
    b.disabled=true;
    api('/api/labwatch',body).then(r=>{if(a==='labwatch-go'&&r?.note)toast(r.note);return load(true);}).catch(e=>{b.disabled=false;toast(e.message);});
    return true;
  }

  function card(p,opts={}){
    const results=resultsFor(p.patient_id),rank=LabView.priority(results),key='board:'+p.patient_id;
    const fish=fishbone(results);
    const status=`<span class="rb-status rb-${p.status}" title="${esc(p.label+(p.stage?' · '+p.stage:'')+(p.since?' · '+date(p.since):''))}">${esc(p.status==='in_progress'&&p.stage?p.stage:p.status==='failed'?'Failed':p.status==='retry'?'Retry':p.label||statusText[p.status])}</span>`;
    const tier=(rank.tier?`<span class="rb-tier t${rank.tier}">${rank.critical?'!':''}T${rank.tier}</span>`:'')+(medFlags(p).length?'<span class="rb-tier tmed">Med</span>':'');
    const medFace=medFlags(p).length?`<div class="rb-med">${medFlags(p).map(f=>`<span class="rb-med-item" data-med-flag="${esc(f.key)}">${esc(f.text)}</span>`).join('')}</div>`:'';
    const noLabs=['queued','in_progress','held'].includes(p.status)?'labs pending':'no lab results today';
    return `<details class="rb-card patient-card tier${rank.tier}" data-patient-id="${esc(p.patient_id)}" data-card-key="${esc(key)}"${shadeAttr(p.patient_id)} ${S.expandedPatients.has(key)?'open':''}><summary><div class="rb-line"><span class="rb-namecol">${p.mrn?`<button type="button" class="rb-name rb-name-copy" data-action="copy-mrn" data-mrn="${esc(p.mrn)}" aria-label="Copy MRN ${esc(p.mrn)}" title="Tap to copy MRN"><strong>${esc(p.name)}</strong></button>`:`<strong class="rb-name">${esc(p.name)}</strong>`}${p.mrn?`<span class="rb-ids"><button type="button" class="patient-mrn" data-action="copy-mrn" data-mrn="${esc(p.mrn)}" aria-label="Copy MRN ${esc(p.mrn)}" title="Tap to copy MRN"><span class="mrn-value">${esc(p.mrn)}</span>${icon('copy')}</button></span>`:''}</span>${p.flags.map(f=>`<span class="rb-flag" title="Wildcard left in the pended note">${esc(f)}</span>`).join('')}<span class="rb-dev">${esc(p.device_label||'—')}</span><span class="rb-stcol">${status}${(p.providers||[]).length?`<span class="rb-prov" title="Provider list">${esc(p.providers.join(', '))}</span>`:''}${tier?`<span class="rb-tiers">${tier}</span>`:''}</span></div><div class="rb-where"><span class="rb-bed">${esc([bldg(p),p.bed||'—'].filter(Boolean).join(' '))}${p.away?' · in '+esc(p.away):''}</span>${p.attending?`<span class="rb-att" title="Hospitalist: ${esc(p.attending)}">${esc(attending(p.attending))}</span>`:''}</div>${fish||`<div class="rb-nolabs">${noLabs}</div>`}${medFace}${p.labwatch?`<div class="rb-lw-face">${lwBadge(p.labwatch)}</div>`:''}${imagingFace(p)}</summary><div class="rb-body"><div class="rb-meta"><span>${esc(p.label)}${p.since?' · '+esc(date(p.since)):''}${p.planned&&p.planned!==p.device?' · planned '+esc(p.planned):''}</span>${S.data?.user?.role==='partner'?'':`<button class="btn link small" data-action="patient" data-id="${esc(p.patient_id)}"${p.pended_ap?.text?' data-owner="sutaria" title="Open the pended note"':''}>${icon('note')} Notes</button>`}${window.CaseReview?.button(p)||''}<button class="btn link small rb-unreview" data-action="board-unreview" data-id="${esc(p.patient_id)}">Mark unreviewed</button></div>${lwBody(p)}${p.why?`<p class="rb-why small muted">Why: ${esc(p.why)}</p>`:''}${stack(p)}</div></details>`;
  }

  const isProcessed=p=>{const live=current()?.live;return !(['queued','in_progress','retry'].includes(p.status)||(live&&['held','interrupted'].includes(p.status)));};
  function statusOk(p){
    if(F.status==='processed')return isProcessed(p);
    return F.status==='attention'?['failed','interrupted'].includes(p.status):F.status==='all'||p.status===F.status;
  }
  function matches(p,anyTier){
    const rank=LabView.priority(resultsFor(p.patient_id));
    if(!anyTier&&F.tier&&!inTier(p,F.tier))return false;
    if(!statusOk(p))return false;
    if(!inBuilding(p))return false;
    if(!providerOk(p))return false;
    const q=F.query.trim().toLowerCase();
    return !q||[p.name,p.mrn,p.bed,p.unit,p.away,p.device_label,p.attending].join(' ').toLowerCase().includes(q);
  }

  // Full list (rounding view): the SAME cards as To review (same taps, shade,
  // long press), just every patient by unit then bed — no reviewed split.
  // Only the building and search filters apply.
  function listShown(b){
    const q=F.query.trim().toLowerCase();
    return b.patients.filter(p=>statusOk(p)&&inBuilding(p)&&providerOk(p)&&(!q||[p.name,p.mrn,p.bed,p.unit,p.away,p.attending].join(' ').toLowerCase().includes(q)));
  }
  function fullList(b){
    const shown=listShown(b);
    if(!shown.length)return empty('No patients match','Clear the status or building filter, or the search.','search');
    const groups=new Map();
    for(const p of shown){const k=unit(p);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
    const bedCmp=(x,y)=>String(x.bed||'~').localeCompare(String(y.bed||'~'),undefined,{numeric:true});
    return `<p class="small muted rb-lcount">${shown.length} patient${shown.length===1?'':'s'}</p>`+[...groups].map(([k,ps])=>{const g='list:'+k;
      return `<details class="rb-group" data-group-key="${esc(g)}"${collapsed.has(g)?'':' open'}><summary class="rb-unit">${icon('arrow')}<span>${esc(k)}</span><span class="rb-unit-n"> · ${ps.length}</span></summary><div class="rb-group-cards">${ps.sort(bedCmp).map(p=>card(p)).join('')}</div></details>`;}).join('');
  }

  function results(){
    const b=current();if(!b)return '';
    if(F.view==='list')return fullList(b);
    // To review = ONLY patients with an unreviewed flag (tier 1-3). Unflagged
    // patients live in Full list only (Dr. Sutaria, 2026-10-31).
    const shown=b.patients.filter(p=>matches(p)&&flagged(p));
    if(!shown.length)return empty('No flagged patients','Nobody matching these filters has a lab or medication flag. All shows everyone.','search');
    if(!prefs().shade)return grouped(shown,'');
    // Two separate tabs: To review / Reviewed. A card shaded while on To
    // review is held there until the tab changes.
    const {todo,done}=split(shown);
    if(F.view==='done')return done.length?grouped(done,'done:'):empty('Nothing reviewed yet','Tap a card on To review to mark it reviewed. Long press brings it back.','check');
    if(todo.length)return grouped(todo,'');
    // To review + Reviewed = flagged patients only; the rest are under All (88 patients, 36 flagged, read as a wrong count).
    const rest=F.tier?0:listShown(b).length-shown.length;
    return `<div class="rb-allreviewed">All ${done.length} flagged patient${done.length===1?'':'s'} reviewed.${rest>0?` ${rest} more ${rest===1?'has':'have'} no flags: see All.`:''}</div>`;
  }
  function split(shown){
    const done=shown.filter(p=>reviewed(p.patient_id)&&!held.has(p.patient_id));
    return {done,todo:shown.filter(p=>!done.includes(p))};
  }
  function viewCounts(b){
    const shown=b.patients.filter(p=>matches(p)&&flagged(p));
    return {todo:shown.filter(p=>!reviewed(p.patient_id)).length,done:shown.filter(p=>reviewed(p.patient_id)).length};
  }
  // Cards grouped per the tier's rule. `prefix` keeps a unit collapsed in
  // "Reviewed" independent of the same unit in "To review".
  function grouped(shown,prefix){
    const P=prefs(),rule=P.rules[F.tier]||P.rules[0],t=p=>String(p.since||''),pos=new Map(shown.map((p,i)=>[p,i]));
    const trigger=p=>{if(F.tier===MED)return 'Med';const tier=LabView.priority(resultsFor(p.patient_id)).tier;if(!tier)return medFlags(p).length?'Med':'No lab trigger';
      const keys=new Set(resultsFor(p.patient_id).filter(r=>r.tier===tier&&!r.reviewed_at).map(r=>r.kind==='lab'?r.key:'imaging'));
      const hit=P.triggers.find(k=>keys.has(k));return hit?TRIGGER_NAMES[hit]:'Other';};
    const keyOf={unit,trigger,status:p=>statusText[p.status]||p.status,device:p=>p.device_label||'No device',none:()=>''}[rule.group];
    const cmp={newest:(x,y)=>t(y).localeCompare(t(x)),oldest:(x,y)=>(!t(x))-(!t(y))||t(x).localeCompare(t(y)),
      bed:(x,y)=>pos.get(x)-pos.get(y),name:(x,y)=>String(x.name).localeCompare(String(y.name))}[rule.order];
    // Fixed-order groups first (trigger order from settings, status by urgency).
    const groups=new Map(rule.group==='trigger'?P.triggers.map(k=>[TRIGGER_NAMES[k],[]]):rule.group==='status'?STATUS_ORDER.map(k=>[statusText[k],[]]):[]);
    for(const p of shown){const k=keyOf(p);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
    let entries=[...groups].filter(([,ps])=>ps.length).map(([k,ps])=>[k,ps.sort((x,y)=>cmp(x,y)||pos.get(x)-pos.get(y))]);
    if(rule.group==='unit'||rule.group==='device'){
      if(rule.order==='name')entries.sort(([a],[b])=>a.localeCompare(b));
      else if(rule.order==='newest'||rule.order==='oldest')entries.sort(([,a],[,b])=>cmp(a[0],b[0]));
    }
    const counted=rule.group!=='unit';
    const cards=(k,ps)=>ps.map(p=>card(p,{imaging:rule.group==='trigger'&&k===TRIGGER_NAMES.imaging})).join('');
    if(rule.group==='none')return entries.map(([k,ps])=>cards(k,ps)).join('');
    // Tap a group header to collapse it; kept in this browser across polls.
    return entries.map(([k,ps])=>{const g=prefix+rule.group+':'+k;
      return `<details class="rb-group" data-group-key="${esc(g)}"${collapsed.has(g)?'':' open'}><summary class="rb-unit">${icon('arrow')}<span>${esc(k)}</span><span class="rb-unit-n${counted?'':' when-closed'}"> · ${ps.length}</span></summary><div class="rb-group-cards">${cards(k,ps)}</div></details>`;}).join('');
  }

  // Console settings → Run board.
  function settingsBlock(){
    const P=prefs(),sel=(kind,scope,opts,v)=>`<select data-board-pref="${kind}" data-scope="${scope}" aria-label="${kind} for ${scope==='0'?'all patients':'tier '+scope}">${opts.map(([id,l])=>`<option value="${id}" ${id===v?'selected':''}>${l}</option>`).join('')}</select>`;
    return `<div class="settings-block" id="board-settings"><h3>Run board</h3><p>How each view of the morning-run board is grouped and ordered. “Newest activity” is the last time the run touched the patient.</p>
      <div class="rb-prefs">${SCOPES.map(([id,l])=>`<div class="rb-pref-row"><strong>${l}</strong>${sel('group',id,GROUPS,P.rules[id].group)}${sel('order',id,ORDERS,P.rules[id].order)}</div>`).join('')}</div>
      <p class="small muted">Lab trigger order — a patient with several abnormal labs is listed under the first one here.</p>
      <ol class="rb-trigger-order">${P.triggers.map((k,i)=>`<li><span>${TRIGGER_NAMES[k]}</span><button type="button" class="btn link small" data-board-trigger="${k}" data-dir="-1" ${i?'':'disabled'} aria-label="Move ${TRIGGER_NAMES[k]} up">↑</button><button type="button" class="btn link small" data-board-trigger="${k}" data-dir="1" ${i<P.triggers.length-1?'':'disabled'} aria-label="Move ${TRIGGER_NAMES[k]} down">↓</button></li>`).join('')}</ol>
      <label class="rb-pref-check"><input type="checkbox" data-board-pref="shade" ${P.shade?'checked':''}> Tap a card to shade it green (clears each day)</label>
      <div class="rb-pref-actions"><button type="button" class="btn link small" data-board-clear-shade>Clear today’s shading</button><button type="button" class="btn link small" data-board-reset>Restore defaults</button></div>
      ${saveNote?`<p class="small muted" role="status">${esc(saveNote)}</p>`:''}</div>`;
  }
  document.addEventListener('change',e=>{
    const s=e.target.closest&&e.target.closest('[data-board-select]');
    if(s){action(s.dataset.boardSelect,{dataset:{id:s.value}});return;}
    const el=e.target.closest('[data-board-pref]');if(!el)return;
    const P=prefs();
    if(el.dataset.boardPref==='shade')P.shade=el.checked;else P.rules[el.dataset.scope][el.dataset.boardPref]=el.value;
    savePrefs(P);render();
  });
  document.addEventListener('click',e=>{
    const up=e.target.closest('[data-board-trigger]'),reset=e.target.closest('[data-board-reset]'),clear=e.target.closest('[data-board-clear-shade]');
    if(up){const P=prefs(),i=P.triggers.indexOf(up.dataset.boardTrigger),j=i+Number(up.dataset.dir);
      if(i<0||j<0||j>=P.triggers.length)return;[P.triggers[i],P.triggers[j]]=[P.triggers[j],P.triggers[i]];savePrefs(P);render();}
    else if(reset){savePrefs(clone(DEFAULTS));render();}
    else if(clear){shades={};try{localStorage.removeItem(shadeKey);}catch{}saveNote='Today’s shading cleared.';render();const box=document.getElementById('board-settings');if(box)box.outerHTML=settingsBlock();}
  });

  function providerSel(b,sel){
    const ps=(b.providers||[]).filter(x=>x.count>0);if(!ps.length)return ''; // empty provider lists stay out of the picker (Neil 2026-12-04)
    const un=b.patients.filter(p=>!(p.providers||[]).length).length;
    const opts=[['all','All providers'],...(S.data?.user?.role!=='partner'&&ps.some(x=>x.label===MY_LIST)?[['mine','My list · '+MY_LIST]]:[]),...ps.map(x=>[x.label,x.label+' · '+x.count]),['unassigned','Unassigned · '+un]];
    if(!opts.some(([id])=>id===F.provider))F.provider='all';
    return sel('board-provider','Provider',opts,F.provider);
  }
  const asOf=b=>{const t=(b.providers||[]).map(x=>x.as_of).sort()[0];return t?' · assignments as of '+new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'';};
  function page(){
    loadDays();const b=current();
    if(!b){const lr=stale()&&!pastDay?liveDay():'';return RunView.strip()+`<div class="rb-row rb-selects">${daySel()}</div>`+head('Morning run','No morning run today yet. The board fills in as soon as a run publishes its list.')+empty('No run to show',lr?'Today\u2019s run has not started. The latest run is from '+new Date(dayIso(lr)+'T12:00:00').toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})+'.':'Start a morning run; every patient appears here before the first note.','clock')+(lr?`<p class="rb-row"><button type="button" class="btn" data-action="board-day" data-id="${lr}">Show latest run</button></p>`:'');}
    openOwnList(b);
    // With a provider picked, the counts are that provider's patients and each count filters within them (Neil 2026-12-16).
    const mine=F.provider==='all'?null:b.patients.filter(providerOk);
    const c=mine?mine.reduce((m,p)=>(m[p.status]=(m[p.status]||0)+1,m),{processed:mine.filter(isProcessed).length,pended_consults:mine.filter(p=>p.status==='pended'&&p.consult).length}):(b.counts||{}),n=k=>k==='attention'?(c.failed||0)+(c.interrupted||0):c[k]||0;
    const total=mine?mine.length:b.total;
    // Every state is on the counts row again (Neil 12/17, same day: "let's put the other states back here too").
    // Failed and needs note show only when there is one, as failed always did.
    const STATES=[['processed','processed',''],['pended','pended','ok'],['cardonly','labs only',''],['consult','consult','warn'],['held','waiting for labs','warn'],['in_progress','in progress','run'],['retry','retry','warn'],['skipped','skipped',''],['needsnote','needs note','warn'],['attention','failed','bad']];
    const count=([k,l,cls])=>`<button type="button" class="rb-count ${cls}${F.status===k?' on':''}" data-action="board-count" data-id="${k}" title="${k==='pended'&&n('pended_consults')?'All pended notes (new consults among them)':'Show these patients'}"><strong>${n(k)}${k==='pended'&&n('pended_consults')?` (${n('pended_consults')})`:''}</strong> ${l}</button>`;
    const states=STATES.filter(([k])=>!['needsnote','attention'].includes(k)||n(k)||F.status===k);
    const buildings=[...new Set(b.patients.map(building))].filter(x=>x!=='ICU').sort();const icuN=b.patients.filter(p=>providerOk(p)&&isIcu(p)).length;
    if(F.tier>MAX_TIER)F.tier=0;const tiers=[1,2].map(t=>[t,tierLeft(b,t)]);
    if(!['all','ICU'].includes(F.building)&&!buildings.includes(F.building))buildings.push(F.building);
    const pill=(action,value,label,active)=>`<button class="rb-pill ${active?'active':''}" data-action="${action}" data-id="${esc(value)}">${label}</button>`;
    const sel=(action,label,opts,v,tierOpts)=>`<select class="rb-select${opts[0]&&v!==opts[0][0]?' active':''}" data-board-select="${action}" aria-label="${label}">${opts.map(([id,l])=>`<option value="${esc(id)}"${tierOpts&&id!=='0'?` data-tier-left="${esc(id)}"`:''}${id===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
    const tierName=t=>t===MED?'Med · '+tierLeft(b,MED):'Tier '+t+' · '+tierLeft(b,Number(t));
    // All = everyone in this provider + building, whatever their flags.
    const allN=b.patients.filter(p=>providerOk(p)&&inBuilding(p)).length;
    const active=(F.tier?1:0)+(F.building!=='all'?1:0);
    const chips=(F.tier?`<button type="button" class="rb-chip" data-action="board-tier" data-id="0" aria-label="Clear the tier filter"><span data-tier-left="${esc(String(F.tier))}">${esc(tierName(F.tier))}</span> ✕</button>`:'')+(F.building!=='all'?`<button type="button" class="rb-chip" data-action="board-building" data-id="all" aria-label="Clear the building filter">${esc(F.building)} ✕</button>`:'');
    const note=pastDay?'Past day, read-only':stale()?'Latest run, not today':'';
    return RunView.strip()+`<div class="rb-head"><div class="rb-title"><h1>${esc(b.list)}</h1><button type="button" class="rb-run" data-action="board-run" aria-expanded="${runOpen}" title="Run details">${b.live?'<span class="rb-live"></span>Live · ':''}updated ${esc(age(S.data.updated_at))}</button>${lwButton()}</div></div>
      ${note?`<p class="small rb-note"><strong>${note}</strong></p>`:''}${runOpen?`<p class="small muted rb-rundetail">${b.passes.length} pass${b.passes.length===1?'':'es'} · started ${esc(date(b.started_at))}${esc(asOf(b))}${lwNote()?'<br>'+esc(lwNote()):''}</p>`:''}
      <div class="rb-row rb-selects rb-scope">${daySel()}${providerSel(b,sel)}</div>
      <div class="rb-counts"><button type="button" class="rb-count${F.status==='all'?' on':''}" data-action="board-count" data-id="all" title="Show everyone"><strong>${total}</strong> patients</button>${states.map(count).join('')}</div>
      <div class="rb-filters"><div class="rb-views rb-tabs">${(()=>{const vc=viewCounts(b),sh=prefs().shade;return pill('board-view','review',`To review · <span id="rb-n-todo">${vc.todo}</span>`,F.view==='review'||(!sh&&F.view==='done'))+(sh?pill('board-view','done',`Reviewed · <span id="rb-n-done">${vc.done}</span>`,F.view==='done'):'');})()}${pill('board-view','list','All · '+allN,F.view==='list')}</div>
      <div class="rb-searchrow"><label class="rb-search">${icon('search')}<input id="board-search" type="search" placeholder="Name, MRN, bed, device, hospitalist" value="${esc(F.query)}" autocomplete="off" aria-label="Search the run"></label><button type="button" class="rb-pill rb-fbtn${active?' on':''}" data-action="board-filters" aria-expanded="${filtersOpen}">Filters${active?' · '+active:''}</button></div>
      ${chips&&!filtersOpen?`<div class="rb-row rb-chips">${chips}</div>`:''}${filtersOpen?`<div class="rb-row rb-selects rb-panel">${sel('board-tier','Tier',[['0','All tiers'],...tiers.map(([t,k])=>[String(t),'Tier '+t+' · '+k]),[MED,'Med · '+tierLeft(b,MED)]],String(F.tier||0),true)}${sel('board-building','Building',[['all','All buildings'],['ICU','All ICUs · '+icuN],...buildings.map(x=>[x,x])],F.building)}${cardControls()}${S.data?.user?.role==='partner'?'':'<button class="btn link small" data-action="settings">Sort settings</button>'}</div>`:''}</div>
      <div id="board-results" class="rb-list">${results()}</div>`;
  }

  function action(a,b){
    if(a==='board-day'){pickDay(b.dataset.id);return true;}
    if(a.startsWith('labwatch-'))return lwAction(a,b);
    if(a==='board-run'){runOpen=!runOpen;render();return true;}
    if(a==='board-filters'){filtersOpen=!filtersOpen;render();return true;}
    if(a==='board-tier')F.tier=b.dataset.id===MED?MED:Number(b.dataset.id);
    else if(a==='board-view'){F.view=['list','done'].includes(b.dataset.id)?b.dataset.id:'review';held.clear();}
    else if(a==='board-status')F.status=b.dataset.id;
    else if(a==='board-count'){const id=b.dataset.id;F.status=(F.status===id||id==='all')?'all':id;if(F.status!=='all'){F.view='list';F.tier=0;F.building='all';F.query='';}held.clear();}
    else if(a==='board-building')F.building=b.dataset.id;
    else if(a==='board-provider'){F.provider=b.dataset.id;F.pickedBy=me();}
    else if(a==='board-unreview'){const id=b.dataset.id;delete shades[id];held.delete(id);try{localStorage.setItem(shadeKey,JSON.stringify(shades));}catch{}}
    else return false;
    remember();render();return true;
  }
  function refreshResults(){const root=$('#board-results');if(root)root.innerHTML=results();const b=current();if(b)syncTierLeft(b);syncCardControls();}
  function search(value){F.query=value;refreshResults();}
  return {page,action,search,fishbone,settingsBlock,forgetList};
})();
