'use strict';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={today:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',review:'m4 12 5 5L20 6 M4 5h5 M15 20h5',patients:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M19 8a4 4 0 0 1 0 8 M22 21v-2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',work:'M9 4V2h6v2 M3 6h18v15H3z M3 11h18 M10 11v3h4v-3',plus:'M12 5v14 M5 12h14',arrow:'m9 5 7 7-7 7',check:'m5 12 4 4L19 6',refresh:'M20 7v5h-5 M4 17v-5h5 M5.4 7a8 8 0 0 1 13.2-2L20 8 M4 16l1.4 3A8 8 0 0 0 19 17',alert:'m12 3 10 18H2z M12 9v5 M12 17v.2',clock:'M12 8v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',close:'m6 6 12 12 M6 18 18 6',upload:'M12 16V3 M7 8l5-5 5 5 M4 15v6h16v-6',note:'M14 2H4v20h16V8z M14 2v6h6 M8 12h8 M8 16h6',settings:'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',image:'M3 3h18v18H3z m0 14 6-6 4 4 3-3 5 5 M16 7h.01',shield:'m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6z m-5 9 4 4 6-7'};
paths.copy='M9 8h12v13H9z M15 8V3H3v13h6';
const icon=(name,cls='')=>`<span class="ico ${cls}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${paths[name]||paths.note}"/></svg></span>`;
// Live-connection dot sits beside the wordmark (Neil 11/15: no desktop top bar); it opens Console settings.
const brand=()=>'<div class="brand"><img src="icon.svg" alt=""><span>Auto<span>Note</span></span><button class="live-dot" data-action="settings" title="Connected · local data" aria-label="Connected · local data. Open console settings"><span class="dot teal"></span></button></div>';
const date=s=>{if(!s)return 'Not available';const d=new Date(s);return Number.isNaN(+d)?s:d.toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});};
const age=s=>{if(!s)return 'Not checked';const d=new Date(s);if(Number.isNaN(+d))return s;const m=Math.max(0,Math.round((Date.now()-d)/60000));return m<1?'Just now':m<60?`${m}m ago`:m<1440?`${Math.floor(m/60)}h ago`:`${Math.floor(m/1440)}d ago`;};
const shortProvider=id=>S.data?.providers.find(p=>p.id===id)?.name.replace('Dr. ','')||id;
const providersFor=p=>p.providers.length?p.providers.map(x=>`<span>${esc(shortProvider(x))}</span>`).join(''):'<span>Group list · provider not established</span>';
const labels={refresh:'Refresh clinical data',morning:'Prepare morning notes',consult:'New consult intake',apply_revision:'Apply note revision',capture_note:'Read current pended note',notifications:'Refresh Haiku consult orders'};
const requestStates={queued:'Waiting for device',awaiting_activation:'Not enabled for this scope',running:'Updating in Epic',succeeded:'Verified in Epic',conflict:'Note changed · review again',needs_reconciliation:'Check Epic before retrying',not_applied:'Not applied · original verified',cancelled:'Cancelled',verified:'Verified',failed:'Needs attention'};
if(localStorage.getItem('autonote_mode')==='demo'){
  localStorage.removeItem('autonote_scope');localStorage.removeItem('autonote_list');
}
localStorage.removeItem('autonote_mode');
const S={token:sessionStorage.getItem('autonote_token')||'',
  scope:localStorage.getItem('autonote_scope')||'all',list:localStorage.getItem('autonote_list')||'all',building:localStorage.getItem('autonote_building')||'all',location:(localStorage.getItem('autonote_location')||'all').replace(/^\d{3,5}(?:-[A-Z0-9]+)?\s*[-·]\s*/i,''),view:'review',filter:'new',tier:0,query:'',data:null,error:'',modal:null,busy:false,attachment:null};
try{S.expandedPatients=new Set(JSON.parse(sessionStorage.getItem('autonote_expanded_patients')||'[]'));}catch{S.expandedPatients=new Set();}
const initial=new URLSearchParams(location.hash.slice(1));
if(initial.has('token')){S.token=initial.get('token');sessionStorage.setItem('autonote_token',S.token);history.replaceState(null,'','#review');}
// #shot=<picture id>: the iPhone shortcut sent a screenshot and opened the console (2026-12-14). The id leaves the
// address at once, so a reload or a restored tab never opens the same picture again.
if(/^[0-9a-f]{24}$/.test(initial.get('shot')||'')){S.shot=initial.get('shot');history.replaceState(null,'','#review');}
const AUTOPLAN_URL=location.port==='8899'?'http://127.0.0.1:8896/':'/autonote/autoplan/';
if(location.hash.slice(1)==='autoplan')location.replace(AUTOPLAN_URL);
if(['today','review','patients','work','digest','data'].includes(location.hash.slice(1)))S.view=location.hash.slice(1)==='today'?'review':location.hash.slice(1);

async function api(path,body){
  if(window.Hosted)return Hosted.api(path,body);
  const usedToken=S.token;
  const r=await fetch('/autonote'+path,{method:body===undefined?'GET':'POST',headers:{...(S.token?{Authorization:'Bearer '+S.token}:{}),...(body===undefined?{}:{'Content-Type':'application/json','X-AutoNote-Request':'1'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  let value;try{value=await r.json();}catch{throw Error('The console did not return a readable response.');}
  if(!r.ok){if(r.status===401){S.token='';sessionStorage.removeItem('autonote_token');if(usedToken&&path==='/api/state'&&body===undefined)return api(path);}const e=Error(value.error||'Request failed.');e.status=r.status;throw e;}
  return value;
}
async function load(quiet=false){
  if(quiet&&Handoff.signoutVisible())return Handoff.checkSignout();
  try{S.data=dropTier3(await api('/api/state'));if(S.data.user.private_access){S.token='';sessionStorage.removeItem('autonote_token');}S.error='';if(S.scope!=='all'&&!S.scope.split(',').every(id=>S.data.providers.some(p=>p.id===id)))S.scope='all';if(S.list!=='all'&&!S.data.patients.some(p=>p.lists.includes(S.list)))S.list='all';render(quiet);void window.CaseReview?.sync();}
  catch(e){if(window.Hosted&&e.status===403)return Hosted.denied();S.error=e.message;if(e.status===401)renderUnlock();else if(S.data)render(quiet);else $('#app').innerHTML=`<div class="unlock">${brand()}<h1>Couldn’t load your day</h1><p>${esc(e.message)}</p><button class="btn primary" data-action="reload">Try again</button></div>`;}
}
function renderUnlock(){
  if(window.Hosted)return Hosted.login();
  $('#app').innerHTML=`<div class="unlock">${brand()}<h1>Your day, in view.</h1><p>Enter your private access key to open the console on this device.</p><form id="unlock-form"><label class="sr-only" for="access-key">Access key</label><input id="access-key" type="password" autocomplete="off" placeholder="Access key" required><button class="btn primary" type="submit">Open console ${icon('arrow')}</button></form><p class="form-error">${esc(S.error)}</p><small class="muted">Your session is kept in this browser tab. Private access through your Mac.</small></div>`;
}
function scopeIncludes(id){return S.scope==='all'||S.scope.split(',').includes(id);}
function scopeLabel(){return S.scope==='all'?'All providers':S.scope.split(',').map(shortProvider).join(' + ');}
function scopedPatients(){return (S.data?.patients||[]).filter(p=>(S.scope==='all'||p.providers.some(scopeIncludes))&&(S.list==='all'||p.lists.includes(S.list))&&LocationView.matches(p));}
function scopedResults(){const ids=new Set(scopedPatients().map(p=>p.id));return (S.data?.results||[]).filter(r=>ids.has(r.patient_id));}
function reviewPatients(){return LabView.patients(scopedResults(),S.filter,S.tier);}
function setView(view){S.view=view;S.query='';history.replaceState(null,'','#'+view);render();window.scrollTo(0,0);}
function nav(bottom=false){return `<nav class="${bottom?'bottomnav':'nav'}" aria-label="${bottom?'Mobile':'Main'} navigation">${(window.Hosted?[['review','Run'],['patients','Patients']]:[['review','Run'],['patients','Patients'],['work','Requests'],['digest','Digest'],['data','Data']]).map(([id,label])=>`<button data-action="navigate" data-view="${id}" class="${S.view===id?'active':''}" ${S.view===id?'aria-current="page"':''}>${icon(id)}<span>${label}</span>${id==='review'&&scopedResults().some(r=>r.tier&&!r.reviewed_at)?bottom?'<span class="nav-dot"></span>':`<span class="count">${LabView.patients(scopedResults()).length}</span>`:''}</button>`).join('')}<button data-action="autoplan" title="AutoPlan shadow notes — opens the AutoPlan review page">${icon('check')}<span>AutoPlan</span></button></nav>`;}
// AutoPlan review page in a tab (10/23). Same origin via Tailscale /autoplan; the
// frame is kept across background re-renders so typed comments are not lost.
function autoplanPage(){return `<div class="autoplan-tab"><div class="autoplan-tabhead"><h1>AutoPlan</h1><a class="btn link small" href="/autoplan/" target="_blank" rel="noopener">Open full page ${icon('arrow')}</a></div><iframe id="autoplan-frame" class="autoplan-frame" src="/autoplan/" title="AutoPlan review"></iframe></div>`;}
function scope(){const lists=[...new Set(S.data.patients.filter(p=>S.scope==='all'||p.providers.some(scopeIncludes)).flatMap(p=>p.lists))];return `<div class="scope" aria-label="Provider filter"><button class="pill ${S.scope==='all'?'active':''}" data-action="scope" data-id="all">All providers</button>${S.data.providers.map(p=>`<button class="pill ${S.scope!=='all'&&scopeIncludes(p.id)?'active':''}" data-action="scope" data-id="${esc(p.id)}"><span class="scope-dot"></span>${esc(p.name)}</button>`).join('')}<button class="pill" data-action="provider-group">Choose a group…</button></div><div class="patient-filters"><div class="list-scope"><label for="list-filter">List</label><select id="list-filter"><option value="all">All selected providers’ lists</option>${lists.map(l=>`<option value="${esc(l)}" ${l===S.list?'selected':''}>${esc(l)}</option>`).join('')}</select></div>${LocationView.control()}</div>`;}
function head(title,subtitle,extra=''){return `<div class="pagehead"><div><div class="eyebrow">${esc(new Date().toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'}))}</div><h1>${title}</h1><p>${subtitle}</p></div>${extra}</div>`;}
// Tier 3 is off (Dr. Sutaria, 2026-10-31): a tier-3 result is no longer a
// flag anywhere — not in To review, counts, the nav dot or the tier menu. Its
// abnormal colour stays (threshold_tier), so the value still reads as abnormal.
const MAX_TIER=2;
function dropTier3(d){for(const r of d?.results||[]){if(r.tier>MAX_TIER){r.threshold_tier=r.threshold_tier??r.tier;r.tier=0;}}return d;}
// iPhone home-screen app: the tab bar is fixed to the bottom of the screen, and after the screen changes size
// (a rotate, the wide phone opening) it was seen left part-way up the page (Neil 2026-12-17, a picture). The cause
// is NOT proven: nothing in this page moves the bar, and there is no such phone to test on. Laying the bar out again
// once the new size has settled is the usual cure for a fixed bar left behind; it changes nothing when the bar is right.
function reseatNav(){const h=document.getElementById('bottomnav-host');if(!h)return;h.hidden=true;void h.offsetHeight;h.hidden=false;}
let reseatTimers=[];
function reseatSoon(){reseatTimers.forEach(clearTimeout);reseatTimers=[0,300,900].map(ms=>setTimeout(reseatNav,ms));}
['resize','orientationchange','pageshow'].forEach(t=>window.addEventListener(t,reseatSoon));
if(window.visualViewport)window.visualViewport.addEventListener('resize',reseatSoon);
function bottomNav(html){let h=document.getElementById('bottomnav-host');if(!h){h=document.createElement('div');h.id='bottomnav-host';document.body.appendChild(h);}if(h.dataset.html!==html){h.dataset.html=html;h.innerHTML=html;}}
function render(quiet=false){
  if(!S.data)return;
  if(window.Hosted){if(!['review','patients'].includes(S.view))S.view='review';S.patientView='patients';}
  if(S.data.user?.role==='partner'){S.view='review';document.title='AutoNote · Morning run';$('#app').innerHTML=`<div class="shell partner"><div class="workspace"><main id="main">${S.error?`<div class="notice inline-error" role="alert">${esc(S.error)}</div>`:''}${RunBoard.page()}</main></div></div>`;bottomNav('');return;}
  if(S.view==='autoplan'&&document.getElementById('autoplan-frame'))return;
  if(quiet&&Handoff.signoutVisible()){void Handoff.checkSignout();return;}
  document.title='AutoNote · '+({today:'Today',review:'Morning run',patients:'Patients',work:'Requests',autoplan:'AutoPlan',digest:'Digest',data:'Data'}[S.view]);
  const body={today:today,review:reviewPage,patients:patientsPage,work:workPage,autoplan:autoplanPage,digest:()=>DigestView.page(),data:()=>DataView.page()}[S.view]();
  $('#app').innerHTML=`<div class="shell"><aside class="sidebar">${brand()}<div class="eyebrow">Your workspace</div>${nav()}<button class="btn primary sidebar-consult" data-action="consult">${icon('plus')} New consult</button>${S.data.user.role==='owner'?`<button class="btn soft sidebar-code" data-action="code-tool"># Patient code</button><button class="btn soft sidebar-code" data-action="rewalk-tool">${icon('refresh')} Update lists</button>`:''}<div class="sidebar-footer"><div class="person"><span class="avatar">NS</span><div><strong class="small">${esc(S.data.user.name)}</strong><p class="small muted">Private workspace</p></div></div><button class="btn link small" data-action="settings">${icon('settings')} Console settings</button></div></aside><div class="workspace"><header class="topbar">${brand()}<div class="top-actions">${S.data.user.role==='owner'?'<button class="icon-button code-tool-btn" data-action="code-tool" aria-label="Patient code">#</button>':''}<button class="icon-button" data-action="settings" aria-label="Console settings">${icon('settings')}</button><button class="btn primary" data-action="consult">${icon('plus')} New consult</button></div></header><main id="main">${S.error?`<div class="notice inline-error" role="alert">${esc(S.error)} <button class="btn link" data-action="reload">Retry</button></div>`:''}${body}</main></div></div>`;
  bottomNav(nav(true));
  syncCardControls();
  Handoff.loadSignout();
  if(window.Hosted)Hosted.decorate();
}
function cardControls(){return '<button class="btn link small" data-action="toggle-cards" aria-expanded="false">Expand all</button>';}
function syncCardControls(){
  const cards=[...document.querySelectorAll('#main .patient-card')],all=cards.length>0&&cards.every(c=>c.open);
  document.querySelectorAll('[data-action="toggle-cards"]').forEach(b=>{b.hidden=!cards.length;b.textContent=all?'Collapse all':'Expand all';b.setAttribute('aria-expanded',String(all));});
  const bulk=$('[data-action="review-all"]');if(bulk)bulk.disabled=!patientReviewIds($('#main')).length;
}
function rememberCards(){try{sessionStorage.setItem('autonote_expanded_patients',JSON.stringify([...S.expandedPatients]));}catch{}}
function toggleCards(){
  const cards=[...document.querySelectorAll('#main .patient-card')],expand=cards.some(c=>!c.open);
  cards.forEach(c=>{c.open=expand;if(expand)S.expandedPatients.add(c.dataset.cardKey);else S.expandedPatients.delete(c.dataset.cardKey);});
  rememberCards();syncCardControls();
}
function empty(title,detail,ico='check'){return `<div class="empty">${icon(ico)}<h3>${title}</h3><p>${detail}</p></div>`;}
function today(){
  const results=scopedResults(),fresh=LabView.patients(results),one=fresh.filter(r=>r.tier===1),two=fresh.filter(r=>r.tier===2),reviewed=LabView.patients(results,'reviewed').filter(g=>!g.results.some(r=>r.tier&&!r.reviewed_at));
  const patients=scopedPatients(),checked=patients.filter(p=>p.captured_at),old=patients.filter(p=>!p.captured_at||Date.now()-new Date(p.captured_at)>8*3600000).length;
  return head('Your day, in view.',`${patients.length} patients${S.scope==='all'?' across your lists':' · '+esc(scopeLabel())}. Start with what needs your attention.`)+scope()+RunView.overnight()+
  `<div class="summary-grid"><button class="summary-card urgent" data-action="review-tier" data-tier="1"><span class="eyebrow">Review first</span>${icon('alert')}<span class="number">${one.length}</span><span class="label">Tier 1 patients</span><span class="hint">Highest unreviewed priority</span></button><button class="summary-card early" data-action="review-tier" data-tier="2"><span class="eyebrow">Early rounds</span>${icon('clock')}<span class="number">${two.length}</span><span class="label">Tier 2 patients</span><span class="hint">Highest unreviewed priority</span></button><button class="summary-card reviewed" data-action="reviewed"><span class="eyebrow">Caught up</span>${icon('check')}<span class="number">${reviewed.length}</span><span class="label">Patients reviewed</span><span class="hint">Available priority findings</span></button></div>
  <div class="columns"><div><div class="sectionhead"><div><h2>Morning & other runs</h2><p>Every pass, with combined patient outcomes.</p></div><button class="btn link" data-action="new-run">Start a run ${icon('arrow')}</button></div>${RunView.daily()}
  <div class="sectionhead"><div><h2>Start here</h2><p>Each patient once, ordered by review priority.</p></div><div class="card-controls">${cardControls()}<button class="btn link" data-action="navigate" data-view="review">View all ${icon('arrow')}</button></div></div>${fresh.length?fresh.slice(0,3).map(patientFinding).join(''):empty('You’ve reviewed the available findings',old?'Some patient captures are old or missing. Refresh before concluding there is nothing new.':'A new specimen or amended report will appear here.')}</div>
  <div class="side-column"><div><div class="sectionhead"><h2>Clinical freshness</h2></div><div class="card refresh-card">${icon('refresh')}<h3>${old?`${old} patients need a fresh check`:'Your latest captures are available'}</h3><p>${checked.length} of ${patients.length} patients have capture evidence. Result times remain attached to each finding.</p><button class="btn primary" data-action="refresh">${icon('refresh')} Refresh clinical data</button></div><div class="card"><h3>Keep the distinction clear</h3><ul class="mini-list"><li>${icon('clock')} Result time <span class="small">When the lab/report is from</span></li><li>${icon('refresh')} Last checked <span class="small">When AutoNote captured it</span></li><li>${icon('check')} Reviewed <span class="small">What you acknowledged</span></li></ul></div></div>
  <div><div class="sectionhead"><h2>Next steps</h2></div><div class="card"><ul class="mini-list"><li><button class="btn link" data-action="consult">${icon('plus')} Add a new consult</button></li><li><button class="btn link" data-action="navigate" data-view="patients">${icon('note')} Update a patient’s note</button></li><li><button class="btn link" data-action="navigate" data-view="work">${icon('work')} Check your requests</button></li>${window.CaseReview?.links()||''}</ul></div>${S.data.warnings.length?`<div class="notice">${esc(S.data.warnings[0])}<br><button class="btn link" data-action="settings">View data coverage</button></div>`:''}</div></div></div>`;
}
function outcomeCounts(run){const all=run.outcomes||[],success=new Set(['pended','card_captured','precached','triage_captured','probe_note_exists','traversed_read_only']),covered=new Set(['not_on_list','chart_deceased','skipped_precached_tonight','skipped_fresh_capture','skipped_existing','already_pended','skipped_already_pended','skipped_consult_covered','hospice_skipped','discharged_encounter']);return {ready:all.filter(o=>success.has(o.state)).length,consult:all.filter(o=>['needs_consult','needs_new_consult'].includes(o.state)).length,covered:all.filter(o=>covered.has(o.state)).length,held:all.filter(o=>o.state==='deferred_labs_pending').length,issues:all.filter(o=>!success.has(o.state)&&!covered.has(o.state)&&o.state!=='deferred_labs_pending'&&!['needs_consult','needs_new_consult'].includes(o.state)).length};}
function patientReviewIds(root){
  return [...new Set([...root.querySelectorAll('[data-result-id][data-reviewed="false"]')].filter(e=>{
    if(e.closest('[hidden]'))return false;
    for(let p=e.parentElement;p&&p!==root;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.classList.contains('lab-history'))return false;
    return true;
  }).map(e=>e.dataset.resultId))];
}
function imagingFinding(r){return `<section class="group-imaging" data-result-id="${esc(r.id)}" data-reviewed="${!!r.reviewed_at}"><div class="row"><h3>${icon('image')} ${esc(r.label)}</h3><span class="badge ${r.critical?'red':r.reviewed_at?'teal':'neutral'}">${r.critical?'Critical':r.reviewed_at?'Reviewed':r.tier?'Tier '+r.tier:'Report'}</span></div><p class="impression">${esc(r.report)}</p><p class="small muted">${esc(date(r.result_time))} · ${esc(r.status||'Status unavailable')}${r.report_incomplete?' · Excerpt only':''}${!r.identity_precise?' · Report identity incomplete':''}</p>${r.reviewed_at?`<button class="btn link small" data-action="unreview" data-id="${esc(r.id)}">Undo review</button>`:''} </section>`;}
function resultPresentation(results){return `${LabView.render(results)}${results.filter(r=>r.kind!=='lab').map(imagingFinding).join('')}`;}
function patientLabs(p,results){return `<div class="result-group" data-patient-results data-patient-id="${esc(p.id)}"><div class="source-title"><span>Available labs & imaging</span><span>Checked ${esc(age(p.captured_at))}</span></div>${resultPresentation(results)}${results.some(r=>!r.reviewed_at)?'<button class="btn soft" data-action="review-patient">'+icon('check')+' Review patient</button>':''}</div>`;}
function refreshOpenLabs(){const root=$('[data-patient-results]');if(!root)return;const p=S.data.patients.find(p=>p.id===root.dataset.patientId);if(p)root.outerHTML=patientLabs(p,S.data.results.filter(r=>r.patient_id===p.id));}
function patientFinding(group){
  const p=S.data.patients.find(p=>p.id===group.patient_id);if(!p)return '';
  const pending=group.results.some(r=>!r.reviewed_at),key='live:'+p.id,mrn=String(p.mrn??'').trim();
  const identity=mrn?`<button type="button" class="patient-mrn" data-action="copy-mrn" data-mrn="${esc(mrn)}" aria-label="Copy MRN ${esc(mrn)}" title="Tap to copy MRN"><span>MRN <span class="mrn-value">${esc(mrn)}</span></span>${icon('copy')}</button>`:'<span class="patient-mrn unavailable">MRN unavailable</span>';
  return `<details class="card finding result-group patient-card tier${group.tier} ${pending?'':'is-reviewed'}" data-patient-id="${esc(p.id)}" data-card-key="${esc(key)}" ${S.expandedPatients.has(key)?'open':''}><summary class="patient-card-summary"><span class="grow"><strong class="finding-name">${esc(p.name)}</strong>${identity}<span class="location">${esc(p.room)} · ${esc(LocationView.label(p))}</span></span>${LabView.preview(group)}<span class="badge ${group.tier===1?'red':group.tier===2?'amber':'neutral'}">${group.critical?'Critical':group.tier?'Tier '+group.tier:pending?'History':'Reviewed'}</span>${icon('arrow','card-chevron')}</summary><div class="patient-card-body"><div class="row"><div class="provider-tags">${providersFor(p)}</div><button class="btn link small" data-action="patient" data-id="${esc(p.id)}">${icon('note')} Open notes</button></div>${resultPresentation(group.results)}<div class="finding-foot"><div class="times">Checked ${esc(age(p.captured_at))}</div>${pending?`<button class="btn soft" data-action="review-patient">${icon('check')} Review patient</button>`:`<span class="review-check">${icon('check')} Reviewed</span>`}</div></div></details>`;
}
function reviewPage(){return RunBoard.page();}
function patientsPage(){return head('Your patients','Find a patient, review their data, and direct the next step.')+scope()+`<div class="segments handoff-tabs"><button data-action="patient-view" data-id="patients" class="${S.patientView==='signout'?'':'active'}">Patients</button><button data-action="patient-view" data-id="signout" class="${S.patientView==='signout'?'active':''}">Sign-out</button></div>`+(S.patientView==='signout'?Handoff.page():`<label class="search">${icon('search')}<input id="patient-search" type="search" placeholder="Name, MRN, room, or building" value="${esc(S.query)}" autocomplete="off" aria-label="Search patients"></label><div id="patient-results">${patientRows()}</div>`);}
function patientRows(){const q=S.query.trim().toLowerCase(),patients=scopedPatients().filter(p=>[p.name,p.mrn,p.room,p.building,p.unit].join(' ').toLowerCase().includes(q));return patients.length?`<div class="patient-list">${patients.map(p=>{const urgent=S.data.results.filter(r=>r.patient_id===p.id&&r.tier===1&&!r.reviewed_at).length;return `<button class="patient-row" data-action="patient" data-id="${esc(p.id)}"><span class="room">${esc(p.room||'—')}</span><span class="grow"><h3>${esc(p.name)}</h3><span class="small muted">${esc(LocationView.label(p))} · MRN ${esc(p.mrn)}</span><span class="provider-tags">${providersFor(p)}</span></span>${p.intake?`<span class="badge amber">${esc(p.intake_status||'New consult')}</span>`:''}${urgent?`<span class="badge red">${urgent} priority</span>`:''}${icon('arrow','chevron')}</button>`;}).join('')}</div>`:empty('No patients match','Choose All locations or adjust the provider, list, or search.','search');}
function workPage(){const requests=S.data.requests.filter(r=>LocationView.requestMatches(r.payload)&&scopeIncludes(r.payload.provider_id)&&(S.list==='all'||r.payload.list===S.list||r.payload.lists?.includes(S.list)||!r.payload.list&&!r.payload.lists));return head('Your requests','A clear record of what you asked for and where it stands.')+scope()+`<div class="notice info">${esc(S.data.activation.message)}</div>${S.location!=='all'||S.building!=='all'?`<p class="small muted">Patient requests: ${esc(LocationView.selectedLabel())}. List-wide requests remain visible.</p>`:''}${requests.length?requests.map(requestCard).join(''):empty('Nothing waiting on your behalf','Refresh a list, add a consult, or request a note revision. Its status will stay here.','work')}<div class="sectionhead"><h2>Recent note revisions</h2></div>${S.data.revisions.filter(r=>scopeIncludes(r.provider_id)&&LocationView.matches(r)&&(S.list==='all'||LocationView.patient(r)?.lists.includes(S.list))).map(r=>{const p=S.data.patients.find(p=>r.note_id.startsWith(p.id+':'));return `<div class="card"><div class="row"><div><h3>${esc(p?.name||'Patient revision')}</h3><p class="small muted">${esc(shortProvider(r.provider_id))} · ${esc(r.state.replaceAll('_',' '))}</p></div><button class="btn soft" data-action="patient" data-id="${esc(p?.id||'')}">Review</button></div></div>`;}).join('')||'<p class="small muted">Saved revisions and authored proposals will appear here.</p>'}`;}
function refreshOutcomeSummary(outcomes){return [['captured','captured'],['claimed','in progress'],['pending','waiting'],['needs_reconciliation','need attention'],['not_attempted','not attempted']].map(([state,label])=>{const count=outcomes.filter(o=>o.state===state).length;return count||state==='captured'?`${count} ${label}`:'';}).filter(Boolean).join(' · ');}
function requestCard(r){const p=r.payload,local=p.destination==='provider A/P revision',status=r.evidence?.consumption_state==='withdrawn'?'Morning revision withdrawn':r.evidence?.consumption_state==='superseded'?'Replaced by newer revision':r.evidence?.consumption_state==='claimed'?'Being used by morning run':r.evidence?.consumption_state==='consumed'?'Used in verified morning note':r.evidence?.consumption_state==='conflict'?'Source changed · review revision':r.evidence?.consumption_state==='needs_reconciliation'?'Morning result needs reconciliation':r.state==='running'?(p.kind==='refresh'?'Refreshing clinical data':local?'Saving morning revision':p.kind==='morning'?'Preparing morning notes':p.kind==='capture_note'?'Reading current note':'Updating in Epic'):r.state==='succeeded'?(p.kind==='refresh'?'Refresh verified':p.kind==='consult'?(r.evidence?.result==='lists_only'?'Added to lists':'Consult pended'):local?'Approved for morning':'Verified in Epic'):(p.kind==='consult'&&{queued:'Sent to AutoNote',needs_reconciliation:'Needs attention'}[r.state]||requestStates[r.state]||r.state);return `<article class="card request-card"><div class="row start"><div class="request-label">${esc(labels[p.kind]||p.kind)}</div><span class="badge ${r.state==='cancelled'?'neutral':'amber'}">${esc(status)}</span></div><div class="request-detail">${esc(shortProvider(p.provider_id))} · ${esc(p.list||p.name||p.destination||'Patient-specific request')}${p.kind==='consult'?`<br>MRN ${esc(p.mrn)} · ${p.lists.map(esc).join(' · ')}<br>${p.prepare?'Add to lists · pend the consult':'Add to lists only · no consult note'}`:''}</div><div class="time">Requested ${date(r.created_at)}</div>${r.evidence?.message?`<p class="small">${esc(r.evidence.message)}</p>`:''}${p.kind==='refresh'&&r.evidence?.outcomes?`<p class="small">${esc(refreshOutcomeSummary(r.evidence.outcomes))}</p>`:''}${r.evidence?.same_note_row?'<p class="small">Verified in Epic · existing note updated</p>':''}${['awaiting_activation','queued'].includes(r.state)?`<button class="btn compact" data-action="cancel" data-id="${r.id}">Cancel request</button>`:''}</article>`;}


let lastFocus=null;
function dialog(title,subtitle,body,footer='',narrow=false){
  if(!S.modal)lastFocus=document.activeElement;
  $('#overlay').innerHTML=`<div class="backdrop"><section class="dialog ${narrow?'narrow':''}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><header class="dialog-head"><div><h2 id="dialog-title">${title}</h2><p>${subtitle}</p></div><button class="icon-button" data-action="close" aria-label="Close dialog">${icon('close')}</button></header><div class="dialog-body">${body}<div id="modal-error" class="form-error" role="alert"></div></div>${footer?`<footer class="dialog-footer">${footer}</footer>`:''}</section></div>`;
  document.body.classList.add('body-lock');setTimeout(()=>$('#overlay .icon-button')?.focus(),0);
}
function unsavedNote(){return NoteSheet.dirty()||Handoff.dirty();}
function closeDialog(force=false){if(!force&&unsavedNote()&&!confirm('Discard your unsaved note changes?'))return false;S.modal=null;S.attachment=null;$('#overlay').innerHTML='';document.body.classList.remove('body-lock');lastFocus?.focus();return true;}
function selectedProvider(){return S.scope==='all'?S.data.providers[0]?.id:S.scope.split(',')[0];}
function providerOptions(current=selectedProvider(),owners=null){return S.data.providers.filter(p=>!owners||owners.includes(p.id)).map(p=>`<option value="${esc(p.id)}" ${current===p.id?'selected':''}>${esc(p.name)}</option>`).join('');}
function openRefresh(kind='refresh'){
  const owner=selectedProvider(),provider=S.data.providers.find(p=>p.id===owner);
  dialog(kind==='refresh'?'Refresh clinical data':'Prepare morning notes',kind==='refresh'?'Choose the list you want checked.':'Keep each provider’s work explicit.',`<label for="action-provider">Provider</label><select id="action-provider">${providerOptions(owner)}</select><label for="action-list">Exact list</label><select id="action-list">${provider.lists.map(l=>`<option>${esc(l)}</option>`).join('')}</select><div class="notice info">${kind==='refresh'?'Refresh labs, imaging, medications, and vitals using a temporary template. Discard is verified. Existing notes and A/P revisions are preserved.':'Prepare and pend notes for the selected provider and list. This request never signs notes.'}</div><p class="small muted">Requests cover the entire selected list. Enabled lists start when their assigned devices are available. Follow progress and patient outcomes in Requests.</p>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" data-action="submit-run">Save request</button>`,true);
  S.modal={kind,requestKey:crypto.randomUUID()};
}
function openConsult(notification=null){
  S.attachment=null;S.autofill=null;const owner=selectedProvider(),mine=S.data?.user?.role==='owner';
  // Redesigned 2026-12-09 (Neil: "redesign the whole new consult page I don't like it"). Top to bottom: a picture
  // (paste, camera, photos) or an MRN -> the patients, each with its code -> pend a note or lists only -> lists -> Run.
  // An MRN typed here shows the code it already has at once; one with none gets a Make code button.
  dialog('New consult','',`<div class="cx">
<div class="cx-source" id="dropzone"><button type="button" class="cx-tile cx-main" data-action="paste-screenshot">${icon('upload')}<span>Paste</span></button><label class="cx-tile" for="screenshot-camera">${icon('image')}<span>Camera</span></label><input type="file" id="screenshot-camera" accept="image/*" capture="environment"><label class="cx-tile" for="screenshot-file">${icon('note')}<span>Photos</span></label><input type="file" id="screenshot-file" accept="image/*"></div>
<div id="upload-status" class="cx-status" aria-live="polite"></div>
<div id="consult-picks"></div>
<div class="cx-card"><div class="cx-mrnrow"><div class="cx-field"><label for="consult-mrn">MRN</label><input id="consult-mrn" inputmode="numeric" autocomplete="off" placeholder="Type or paste one"></div><div id="consult-code" class="cx-code" aria-live="polite"${mine?'':' hidden'}></div></div><div class="cx-field"><label for="consult-name">Name <span class="cx-opt">optional</span></label><input id="consult-name" autocomplete="off"></div></div>
<div class="cx-h">What to do</div>
<div class="cx-seg" role="radiogroup" aria-label="What to do"><button type="button" role="radio" aria-checked="true" class="on" data-action="consult-mode" data-only="0">${icon('note')}<span>Pend consult</span></button><button type="button" role="radio" aria-checked="false" data-action="consult-mode" data-only="1">${icon('patients')}<span>Lists only</span></button></div><input type="checkbox" id="lists-only" hidden>
<div class="cx-h">Add to lists</div>
<div id="consult-lists" class="cx-chips">${consultLists(owner)}</div>
<details class="consult-more"><summary>More options</summary><label for="consult-provider">Responsible provider</label><select id="consult-provider">${providerOptions(owner)}</select><label for="other-list">Another exact list</label><input id="other-list" placeholder="Exact Epic list name"><label for="intake-text">Consult message, or the text read from the picture</label><textarea id="intake-text" placeholder="Paste a message here."></textarea><div id="intake-notification"><button class="btn soft" data-action="refresh-notifications">${icon('refresh')} Check Haiku for new orders</button><div class="notice info">${S.data.notifications.length?'Select a captured notification. Patient identity is still verified before any Epic action.':'No verified notification capture is available. This does not mean there are no new orders.'}</div><div id="notification-patients">${notificationPatients()}</div></div>${window.CaseReview?`<label class="check"><input id="full-review" type="checkbox"><span><strong>Full review</strong><br><span class="muted">Read the whole chart once, then show what is new each day on this patient’s card.</span></span></label>`:''}</details>
</div>`,`<button class="btn primary cx-run" data-action="submit-consult">Run</button>`);
  S.modal={kind:'consult',requestKey:crypto.randomUUID()};if(notification)fillNotification(notification);
}
// "Pend the consult" or "Lists only": two buttons over the one #lists-only box everything else reads.
function consultMode(only){
  const box=$('#lists-only');if(!box)return;box.checked=!!only;
  document.querySelectorAll('[data-action="consult-mode"]').forEach(b=>{const on=(b.dataset.only==='1')===!!only;b.classList.toggle('on',on);b.setAttribute('aria-checked',String(on));});
  consultButton();
}
function notificationPatients(){const rows=S.data.notifications.filter(n=>(!n.provider_id||scopeIncludes(n.provider_id))&&LocationView.matches(n));return LocationView.control('notification-location-filter')+(rows.map(n=>`<button class="patient-row" data-action="pick-notification" data-id="${esc(n.id)}"><span class="grow"><h3>${esc(n.name)}</h3><span class="small muted">${esc(n.text)}</span></span>${icon('arrow')}</button>`).join('')||'<p class="small muted">No captured notifications match these filters.</p>');}
function consultLists(owner){const provider=S.data.providers.find(p=>p.id===owner);return ['.HRG-HMH',...provider.lists.filter(l=>l!=='.HRG-HMH'&&l!=='Rounding List'),...(owner==='sutaria'?['Rounding List']:[])].map(l=>`<label class="cx-chip${l==='.HRG-HMH'?' locked':''}"><input type="checkbox" name="consult-list" value="${esc(l)}" checked ${l==='.HRG-HMH'?'disabled':''}><span>${icon('check')}${esc(l)}${l==='.HRG-HMH'?' <em>always</em>':''}</span></label>`).join('');}
function fillNotification(id){const n=S.data.notifications.find(n=>n.id===id);if(!n)return;$('#consult-mrn').value=n.mrn;$('#consult-name').value=n.name;$('#intake-text').value=n.text;toast('Order selected.');}
function openPatient(id,owner=null){return NoteSheet.open(id,owner);}
function runDetail(id){const r=S.data.runs.find(r=>r.id===id);if(!r)return;const c=outcomeCounts(r);dialog(esc(r.pipeline==='precache'?'Overnight capture':'Run details'),`${esc(r.list)} · ${date(r.started_at)}`,`<div class="notice info">${esc(r.liveness||'Run completion recorded')} · ${r.completed}/${r.total??'?'} patients accounted for.</div><div class="row"><span class="badge teal">${c.ready} prepared/captured</span><span class="badge amber">${c.consult} consults</span><span class="badge red">${c.issues} need attention</span></div>${LocationView.outcomeSummary(r.outcomes)}${r.outcomes.filter(LocationView.matches).map(o=>`<div class="result-outcome">${icon(['pended','precached','triage_captured'].includes(o.state)?'check':'alert',o.state==='failed'?'bad':'')}<div><button data-action="patient" data-id="${esc(o.patient_id)}"><h3>${esc(o.name)}</h3></button><p>${esc(o.reason||o.state.replaceAll('_',' '))}</p></div></div>`).join('')||'<p class="audit-note">No patient outcomes match this location.</p>'}`);S.modal={kind:'run',id};}
function settings(){dialog('Console settings','Your connected workspace.',`<div class="settings-block"><h3>Refresh console</h3><p>Pull down from the top of any screen or sheet to refresh. Text you’re editing stays in place.</p><button class="btn soft" data-action="refresh-console">${icon('refresh')} Refresh console</button><button class="btn" data-action="reload-console">Reload app</button></div>${RunBoard.settingsBlock()}<div class="settings-block"><h3>Clinical execution</h3><p>${esc(S.data.activation.message)} Approved morning revisions are used only after the normal source and note checks pass. Other workflows show their activation state in Requests.</p></div><div class="settings-block"><h3>Coverage & freshness</h3><p>Source checked ${esc(date(S.data.updated_at))}. This is a source-read time, not the specimen time.</p>${S.data.warnings.map(w=>`<div class="notice">${esc(w)}</div>`).join('')||'<p>No source-read warnings reported.</p>'}</div><div class="settings-block"><h3>Your review preferences</h3><p>Tier 1: K &gt;5 / &lt;3; Na &gt;150 / &lt;125; CO₂ &lt;17; Phos &gt;6 / &lt;1.5; Mg &lt;1.2; lactate &gt;3; total Ca &gt;11. Values use the configured US units. Critical source flags remain prominent.</p><p>Lab tiers include only unreviewed results collected in the last 24 hours. Older or undated labs stay in history. These are review priorities. Review is personal and never implies clinical resolution.</p></div><div class="settings-block"><h3>Access</h3><p>${esc(S.data.user.name)} · ${esc(S.data.user.role)}. Additional users remain disabled until their provider permissions are configured.</p>${S.data.user.private_access?'<p class="small muted">Your private connection opens this workspace automatically.</p>':'<button class="btn" data-action="lock">Lock this browser tab</button>'}</div>`,'',true);S.modal={kind:'settings'};}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),4500);}
async function copyMrn(button){
  const mrn=button.dataset.mrn;if(!mrn)return;
  try{await navigator.clipboard.writeText(mrn);toast('MRN copied');}
  catch{toast('Couldn’t copy. Touch and hold the MRN to copy it.');}
}
function modalError(e){if($('#modal-error'))$('#modal-error').textContent=e.message;else toast(e.message);}
async function busy(fn,element){if(S.busy)return;S.busy=true;if(element)element.disabled=true;NoteSheet.sync();try{await fn();}catch(e){modalError(e);}finally{S.busy=false;if(element?.isConnected)element.disabled=false;NoteSheet.sync();}}
async function sendRequest(payload,key){await api('/api/requests',{key,payload});closeDialog();await load();setView('work');toast('Request saved. Follow its status here.');}
async function asPng(blob){const bmp=await createImageBitmap(blob),c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;c.getContext('2d').drawImage(bmp,0,0);return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('convert')),'image/png'));}
// Every number in the picture that could be an MRN, in reading order, each with the words beside it. A number after
// the word "MRN" is one for sure. A patient header shows it with no label (sex, age, birth date, number), so with no
// labelled number every lone 7-10 digit number is a candidate. The words are the number's own line, or the line
// right above it when that line holds no number of its own: a number never borrows another patient's line.
// A number with no "MRN" label is doubtful (doubt) when it is the wrong length for an MRN here (7-9 digits) or its own
// line says it is something else (a visit, an account, a phone): it is listed unticked and gets no code or card
// until he ticks it (Neil 2026-12-09).
function consultMrns(text){
  text=String(text||'');const seen=new Set(),out=[],wordy=r=>/[A-Za-z]{3}/.test(r.replace(/\bMRN\b/gi,''));
  const other=/\b(visit|csn|acct|account|har|phone|tel|cell|fax|pager|encounter|enc|order|ref|ssn|fin|npi)\b/i;
  const scan=(re,labelled)=>{for(const m of text.matchAll(re)){
    const b=m[1].replace(/^0+/,'');if(seen.has(b))continue;seen.add(b);
    const at=m.index+m[0].lastIndexOf(m[1]),above=text.slice(0,at).split('\n'),own=above.pop()+text.slice(at+m[1].length).split('\n')[0],up=above.reverse().find(r=>r.trim())||'';
    out.push({mrn:m[1],doubt:!labelled&&(b.length<7||b.length>9||other.test(own)),beside:(wordy(own)?own:wordy(up)&&!/\d{5}/.test(up)?up:'').replace(/\bMRN\b[\s:#.]*/gi,' ').replace(/\s+/g,' ').trim().slice(0,70)});}};
  scan(/\bMRN\b\D{0,4}(\d{5,12})\b/gi,true);
  if(!out.length)scan(/(?:^|[^\d\/.\-])(\d{7,10})(?![\d\/\-]|\.\d)/g,false);
  return out;
}
// One tick box each. Every patient read from the picture is ticked for him and he unticks anyone who should not be
// done (Neil 2026-12-09; before that nobody was ticked). A doubtful number starts unticked and says so. The patient
// code beside each MRN is filled in by consultCodes() as soon as it is made.
function consultPicks(found,onConsole){
  const bare=v=>String(v||'').trim().replace(/^0+/,'');
  return `<div class="cx-h">From the picture <span>· untick anyone not to do</span></div><div class="cx-picks">`+found.map(f=>{
    const p=onConsole(f.mrn),who=p?p.name:f.beside,sure=!!p||!f.doubt;
    return `<label class="cx-pick"><input type="checkbox" name="consult-pick" value="${esc(f.mrn)}"${sure?' checked':''}><span class="cx-pick-body"><span class="cx-pick-top"><strong class="cx-num">${esc(f.mrn)}</strong><span class="intake-code cx-codechip" data-intake-code="${esc(bare(f.mrn))}"></span>${p?'<span class="cx-tag">on console</span>':''}</span>${who?`<span class="cx-who">${esc(who)}</span>`:''}${sure?'':`<span class="cx-doubt" data-intake-doubt="${esc(bare(f.mrn))}">Not sure this is an MRN. Tick it if it is.</span>`}</span></label>`;}).join('')+'</div>';
}
// Every MRN on the form gets its patient code and its console card now, before Run (Neil 2026-12-09: "codes auto
// generated and displayed right there immediately per patient ... a card generated immediately in the console").
// A doubtful number (make:false) is only looked up: the patient database knowing it is what ticks it. Owner only. If
// this fails the form works as before, and Run still makes the code.
async function consultIntake(items){
  const modal=S.modal;if(!items.length||!modal||S.data?.user?.role!=='owner')return;
  const bare=v=>String(v||'').trim().replace(/^0+/,'');let v;
  try{v=await api('/api/consult-intake',{items,attachment:S.attachment});}catch{return;}
  if(S.modal!==modal)return;
  modal.codes=modal.codes||{};
  for(const p of v.patients||[]){
    modal.codes[bare(p.mrn)]=p.code||'';(modal.known=modal.known||{})[bare(p.mrn)]=!!p.known;
    const doubt=document.querySelector(`[data-intake-doubt="${bare(p.mrn)}"]`);
    if(doubt&&p.stored){const box=doubt.closest('label')?.querySelector('[name="consult-pick"]');if(box&&p.known)box.checked=true;doubt.textContent=p.known?'The patient database knows this MRN.':'';doubt.removeAttribute('data-intake-doubt');}
  }
  consultCodes();consultButton();
  if((v.patients||[]).some(p=>p.stored))window.PatientCodes?.refresh();    // the new card shows its code too
}
function consultCodes(){
  const codes=S.modal?.codes||{},bare=v=>String(v||'').trim().replace(/^0+/,'');
  document.querySelectorAll('[data-intake-code]').forEach(el=>{const c=codes[el.dataset.intakeCode]||'';if(el.textContent!==c)el.textContent=c;});
  const line=$('#consult-code'),typed=bare($('#consult-mrn').value),c=codes[typed];
  if(!line)return;
  if(c)return CodeBox.paint(line,{code:c,note:(S.modal?.known?.[typed]?'historical code':'new code')+' · card on the console'});
  CodeBox.paint(line,typed?(S.modal?.looked||{})[typed]||{}:{});
}
// The patient code for an MRN, on the New consult form and in the Patient code box (Neil 2026-12-09: "the ability to
// generate a code for an MRN - if an MRN already has a code then it should pre populate with that"). Looking is
// read-only (/api/code); only the Make code tap makes one. Owner only.
const CodeBox={
  timer:null,
  ok(v){return /^\d{5,12}$/.test(String(v||'').trim())&&/[1-9]/.test(v);},
  paint(el,st){
    if(!el)return;
    // Patient code box: one card — who, then code and MRN as two equal tap-to-copy tiles, then Open (Neil 2026-12-16: "ugly, fix it. make MRN tappable copy").
    const html=st.code&&st.card?`<div class="cx-card">${st.name?`<div class="cx-card-name">${esc(st.name)}</div>`:''}${st.tag?`<div class="cx-card-tag">${esc(st.tag)}</div>`:''}<div class="cx-card-ids"><button type="button" class="patient-code cx-tile code" data-code="${esc(st.code)}" title="Tap to copy patient code"><small>Code</small><strong>${esc(st.code)}</strong></button><button type="button" class="cx-tile" data-action="copy-mrn" data-mrn="${esc(st.mrn)}" aria-label="Copy MRN ${esc(st.mrn)}" title="Tap to copy MRN"><small>MRN</small><strong class="mrn-value">${esc(st.mrn)}</strong></button></div>${st.open?`<button type="button" class="btn primary cx-card-open" data-action="code-open" data-id="${esc(st.open)}">Open patient</button>`:`<div class="cx-card-tag">Not on the console today</div>`}</div>`
      :st.code?`<button type="button" class="patient-code cx-codechip big" data-code="${esc(st.code)}" title="Tap to copy patient code">${esc(st.code)}</button><span class="cx-codenote">${esc(st.note||'')}</span>${st.open?`<button type="button" class="btn soft compact" data-action="code-open" data-id="${esc(st.open)}">Open patient</button>`:''}`
      :st.matches?(st.matches.length?`<div class="cx-matches">${st.matches.map(p=>`<button type="button" class="cx-match" data-action="code-pick" data-mrn="${esc(p.mrn)}"><strong>${esc(p.name)}</strong><small>${esc([p.dob?'DOB '+p.dob:'','MRN '+p.mrn,p.code||'no code yet'].filter(Boolean).join(' · '))}</small></button>`).join('')}${st.more?`<span class="cx-codenote">${st.more} more — type more of the name</span>`:''}</div>`:'<span class="cx-codenote">No patient with that name</span>')
      :st.checking?'<span class="cx-codenote">Checking…</span>'
      :st.none?`<button type="button" class="btn soft compact" data-action="make-code">${icon('plus')} Make code</button><span class="cx-codenote">No code yet</span>`
      :st.error?`<span class="cx-codenote bad">${esc(st.error)}</span>`:'';
    const ds=el.dataset||(el.dataset={});if(ds.html!==html){el.innerHTML=html;ds.html=html;}
  },
  // look up as he types; the answer is kept for that MRN so the form can show it again without asking
  look(mrn,done){
    clearTimeout(this.timer);const m=String(mrn||'').trim();
    if(!this.ok(m))return done({});
    const key=m.replace(/^0+/,''),seen=(S.codeSeen=S.codeSeen||{})[key];
    if(seen?.code)return done(seen);
    done({checking:true});
    this.timer=setTimeout(async()=>{
      let st;try{const v=await api('/api/code',{mrn:m});st=v.code?{code:v.code,note:'existing code',mrn:v.mrn}:{none:true,mrn:v.mrn};}catch(e){st={error:e.message};}
      if(st.code)S.codeSeen[key]=st;done(st,m);
    },250);
  },
};
// Neil 2026-12-09: an MRN with no code gets one at once and says "new code", and its card is made; one seen before
// says "historical code". Made only for a whole MRN: 9 digits as he types (every HMH record number), or 7-10 digits
// when he leaves the box (as before), so a half-typed number never makes a patient.
function consultLook(left=false){
  if(S.data?.user?.role!=='owner'||!$('#consult-code'))return;
  const modal=S.modal,typed=$('#consult-mrn').value.trim(),key=typed.replace(/^0+/,'');
  if(modal?.codes?.[key])return consultCodes();
  clearTimeout(CodeBox.timer);
  if(!CodeBox.ok(typed)||!(left?/^\d{7,10}$/.test(typed):/^\d{9}$/.test(typed)))return CodeBox.paint($('#consult-code'),{});
  CodeBox.paint($('#consult-code'),{checking:true});
  CodeBox.timer=setTimeout(async()=>{
    if(S.modal!==modal||$('#consult-mrn').value.trim()!==typed)return;
    await consultIntake([{mrn:typed,beside:$('#consult-name').value.trim(),make:true}]).catch(()=>{});
    if(S.modal===modal&&$('#consult-mrn').value.trim()===typed&&!modal.codes?.[key])CodeBox.paint($('#consult-code'),{none:true});   // could not make it: the button tries again
  },250);
}
// "Update lists" (Neil 2026-12-16): one tap asks AutoNote to re-walk his list and every provider list on one phone,
// pend what is now on his list, and delete (on the Air) today's pended notes that are no longer on it.
function rewalkBody(s){
  const open=s.open,when=s.asked?`Asked ${esc(s.asked)}${s.closed?' · finished '+esc(s.closed):''}`:'';
  return `<div class="cx-card"><div class="cx-card-name">${esc(open?'Working on it':s.state==='idle'?'Ready':s.state==='done'?'Done':s.state==='failed'?'Did not finish':'Ready')}</div><div class="cx-card-tag">${esc(s.note||'')}${when?'<br>'+when:''}</div>${open?'':`<button type="button" class="btn primary cx-card-open" data-action="rewalk-go">Update lists now</button>`}</div>`;
}
async function openRewalkTool(){
  dialog('Update lists','One phone leaves the run, re-reads your list and every provider list, pends notes for patients now on your list, and deletes today’s pended notes for patients no longer on it. Nothing is signed.','<div id="rewalk-out" class="cx-code solo" aria-live="polite"><span class="cx-codenote">Checking…</span></div>','',true);
  const modal=S.modal={kind:'rewalk'};
  let s;try{s=await api('/api/rewalk',{});}catch(e){s={state:'failed',note:e.message};}
  if(S.modal===modal&&$('#rewalk-out'))$('#rewalk-out').innerHTML=rewalkBody(s);
}
async function rewalkGo(){
  const modal=S.modal,s=await api('/api/rewalk',{go:true});
  if(S.modal===modal&&$('#rewalk-out'))$('#rewalk-out').innerHTML=rewalkBody(s);
  toast(s.already?'Already asked — still working':'Asked AutoNote to update the lists');
}
// Patient code box: any MRN -> its code, or Make code. No console card, nothing sent to Epic.
function openCodeTool(){
  dialog('Patient code','Type a name, an MRN or a patient code. A name lists who matches; an MRN shows its code (a new one if it had none); a code shows whose it is.',`<label for="code-mrn">Name, MRN or code</label><input id="code-mrn" type="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Name, MRN, or code like #48213"><div id="code-out" class="cx-code solo" aria-live="polite"></div>`,'',true);
  S.modal={kind:'code'};setTimeout(()=>$('#code-mrn')?.focus(),30);
}
// Who an MRN is, from the patients on the console (name + the card to open). Not on the console = MRN only.
function codeToolWho(mrn){
  const key=String(mrn||'').replace(/^0+/,''),p=(S.data?.patients||[]).find(x=>String(x.mrn||'').replace(/^0+/,'')===key);
  return {card:true,name:p?.name||'',mrn,open:p?.id||''};
}
function codeToolLook(left=false){
  const modal=S.modal,m=$('#code-mrn').value.trim(),out=$('#code-out');
  clearTimeout(CodeBox.timer);
  // A patient code (Neil 2026-12-16: "enter either MRN or code"): # or @ in front, or 5-6 bare digits (an MRN is longer).
  // A name (Neil 2026-12-20: "need to be able to search by name too"): any letter in it. Lists who matches; a tap picks one.
  if(/[a-z]/i.test(m)){
    if(m.replace(/[^a-z0-9]/gi,'').length<2)return CodeBox.paint(out,{});
    CodeBox.paint(out,{checking:true});
    CodeBox.timer=setTimeout(async()=>{
      if(S.modal!==modal||$('#code-mrn').value.trim()!==m)return;
      let v;try{v=await api('/api/code',{name:m});}catch(e){return CodeBox.paint(out,{error:e.message});}
      if(S.modal!==modal||$('#code-mrn').value.trim()!==m)return;
      CodeBox.paint(out,{matches:v.matches,more:v.more});
    },300);
    return;
  }
  const cm=/^([#@])?(\d{5,7})$/.exec(m.replace(/\s/g,''));
  if(cm&&(cm[1]||cm[2].length<=6)){
    CodeBox.paint(out,{checking:true});
    CodeBox.timer=setTimeout(async()=>{
      if(S.modal!==modal||$('#code-mrn').value.trim()!==m)return;
      let v;try{v=await api('/api/code',{code:cm[2]});}catch(e){return CodeBox.paint(out,{error:e.message});}
      if(S.modal!==modal||$('#code-mrn').value.trim()!==m)return;
      CodeBox.paint(out,{code:v.code,...codeToolWho(v.mrn)});
    },cm[1]||left?250:900);
    return;
  }
  if(!CodeBox.ok(m)||!(left?/^\d{7,10}$/.test(m):/^\d{9}$/.test(m)))return CodeBox.paint(out,{});
  CodeBox.paint(out,{checking:true});
  CodeBox.timer=setTimeout(async()=>{
    if(S.modal!==modal||$('#code-mrn').value.trim()!==m)return;
    let v;try{v=await api('/api/code',{mrn:m,make:true});}catch(e){return CodeBox.paint(out,{error:e.message});}
    if(S.modal!==modal||$('#code-mrn').value.trim()!==m)return;
    CodeBox.paint(out,{code:v.code,...codeToolWho(v.mrn),tag:v.existed?'':'New code made just now'});if(!v.existed)window.PatientCodes?.refresh();
  },250);
}
async function makeCode(){
  if(S.modal?.kind==='code'){
    const modal=S.modal,m=$('#code-mrn').value.trim();
    const v=await api('/api/code',{mrn:m,make:true});if(S.modal!==modal)return;
    (S.codeSeen=S.codeSeen||{})[m.replace(/^0+/,'')]={code:v.code,note:'existing code',mrn:v.mrn};
    CodeBox.paint($('#code-out'),{code:v.code,...codeToolWho(v.mrn),tag:v.existed?'':'New code made just now'});window.PatientCodes?.refresh();return;
  }
  const typed=$('#consult-mrn').value.trim();if(!CodeBox.ok(typed))throw Error('Type the whole MRN first.');
  await consultIntake([{mrn:typed,beside:$('#consult-name').value.trim(),make:true}]);
  if(!S.modal?.codes?.[typed.replace(/^0+/,'')])throw Error('The code could not be made. Run still makes it.');
}
// A phone camera picture is far bigger than the reader takes (8 MB, 20 megapixels): it is drawn down to 3000 px on its
// long side first. The text on a photo of a list is still readable at that size.
async function fitPicture(file){
  if(!file)return file;
  try{
    const bmp=await createImageBitmap(file),k=Math.min(1,3000/Math.max(bmp.width,bmp.height));
    if(k===1&&file.size<=6000000&&/^image\/(png|jpeg|webp)$/.test(file.type))return file;
    const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',0.9));
    return b?new File([b],'picture.jpg',{type:'image/jpeg'}):file;
  }catch{return file;}
}
// Who this send is for: each ticked patient from the picture, plus an MRN typed in the box, less anyone this form has
// already sent.
function consultTargets(){
  const bare=v=>String(v||'').trim().replace(/^0+/,''),seen=new Set(S.modal?.sent||[]);
  return [...[...document.querySelectorAll('[name="consult-pick"]:checked')].map(x=>x.value),$('#consult-mrn').value.trim()].filter(v=>v&&!seen.has(bare(v))&&seen.add(bare(v)));
}
// The button says how many requests the tap will send.
function consultButton(){
  const b=document.querySelector('[data-action="submit-consult"]');if(!b)return;
  const n=consultTargets().length,only=$('#lists-only').checked;
  b.textContent=only?(n>1?`Run ${n} · lists only`:'Run · lists only'):(n>1?`Run ${n} consults`:'Run');
  b.classList?.toggle('cx-idle',!n);
}
// One tap sends it. Several patients are one request each, with the same lists and the same picture. A patient this
// form has already sent is never sent twice, so after an error the same tap sends only the rest.
function submitConsult(b){
  const targets=consultTargets(),typed=$('#consult-mrn').value.trim(),bare=v=>String(v||'').trim().replace(/^0+/,'');
  const base={kind:'consult',provider_id:$('#consult-provider').value,lists:[...document.querySelectorAll('[name="consult-list"]:checked')].map(x=>x.value),prepare:!$('#lists-only').checked,intake:$('#intake-text').value,attachment:S.attachment};
  if($('#other-list').value.trim())base.lists.push($('#other-list').value);
  if(!targets.length){$('#consult-mrn').focus();return modalError(Error(document.querySelector('[name="consult-pick"]')?'Nobody is ticked. Tick each patient to run, or type an MRN.':'No MRN yet. Paste the screenshot, or type the MRN.'));}
  const requestKey=S.modal.requestKey,fullReview=!!$('#full-review')?.checked,sent=S.modal.sent=S.modal.sent||[],done=[];
  return busy(async()=>{
    if(CodeBox.ok(typed)&&!S.modal?.codes?.[bare(typed)])await consultIntake([{mrn:typed,beside:$('#consult-name').value.trim(),make:true}]).catch(()=>{});
    for(const m of targets){
      const p={...base,mrn:m,name:m===typed?$('#consult-name').value.trim():((S.data?.patients||[]).find(x=>bare(x.mrn)===bare(m))?.name||'')};
      try{await api('/api/requests',{key:requestKey+':'+bare(m),payload:p});}
      catch(e){consultButton();throw Error(targets.length>1?`${done.length} of ${targets.length} sent. MRN ${m} was not: ${e.message} Tap again to send the rest.`:e.message);}
      sent.push(bare(m));done.push(p);
    }
    closeDialog();await load();setView('work');toast(done.length>1?`${done.length} consult requests saved. Follow them here.`:'Request saved. Follow its status here.');
    if(fullReview)for(const p of done){const r=await window.CaseReview.start(p.mrn,p.name);toast(r.message);}
  },b);
}
async function upload(file){
  if(!file)return;const status=$('#upload-status');
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)){try{file=await asPng(file);}catch{throw Error('That picture type can’t be read here. Copy a screenshot and paste again.');}}
  if(file.size>8000000)throw Error('That picture is over 8 MB. Crop it and paste again.');
  status.textContent='Reading the picture on this Mac…';
  const raw=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
  let value;try{value=await api('/api/extract',{image:raw});}catch(e){status.textContent='';throw e;}
  pictureRead(value);
}
// What a read picture puts on the form: the same for a pasted, taken or chosen picture and for one the iPhone
// shortcut sent (openShot). Gives back the numbers it found.
function pictureRead(value){
  const status=$('#upload-status');
  S.attachment=value.attachment;$('#intake-text').value=value.text;
  // One number that is surely an MRN fills the box. Several are each listed with the words beside them, ticked, one
  // request each; he unticks anyone who should not be done (Neil 2026-12-07, 2026-12-09). A doubtful number is always
  // listed, unticked, never put in the box.
  const mrn=$('#consult-mrn'),name=$('#consult-name'),bare=v=>String(v||'').trim().replace(/^0+/,''),onConsole=v=>(S.data?.patients||[]).find(p=>bare(p.mrn)===bare(v));
  // what an earlier picture put in the boxes goes when a new one is read; what he typed stays
  if(S.autofill){if(S.autofill.mrn&&mrn.value===S.autofill.mrn)mrn.value='';if(S.autofill.name&&name.value===S.autofill.name)name.value='';}
  const found=consultMrns(value.text),sure=f=>!f.doubt||!!onConsole(f.mrn),listed=found.length>1||(found.length===1&&!sure(found[0]));
  const match=found.length===1&&!listed?found[0].mrn:'',unsure=found.filter(f=>!sure(f)).length;if(match)mrn.value=match;
  $('#consult-picks').innerHTML=listed?consultPicks(found,onConsole):'';
  if(S.modal)S.modal.found=found;
  // an MRN the console already knows brings its name with it: that is the check that the right number was read
  // (2026-12-14) one MRN the console does not know yet: the name is read off the picture, beside that MRN
  const known=bare(mrn.value)&&onConsole(mrn.value),filled=name.value.trim()?'':known?known.name:match?consultName(value.text,match):'';
  if(filled)name.value=filled;
  S.autofill={mrn:match,name:filled};
  status.textContent=match?(known?'Picture read. MRN found: this patient is already on the console.':'Picture read. MRN found: check it below.'):listed?`Picture read. ${found.length-unsure} ${found.length-unsure===1?'patient':'patients'} found and ticked. Untick anyone who should not be done.${unsure?` ${unsure} ${unsure===1?'number is':'numbers are'} left unticked: not sure ${unsure===1?'it is an MRN':'they are MRNs'}.`:''}`:mrn.value.trim()?'Picture saved. No MRN was found in it; the one typed below is used.':'Picture saved, but no MRN was found in it. Type the MRN.';
  if(!mrn.value.trim()&&!listed)mrn.focus();
  consultButton();
  // codes and console cards now, not at Run; not waited for, so the list is on the screen at once
  consultIntake(found.map(f=>({mrn:f.mrn,beside:f.beside,make:sure(f)}))).catch(()=>{});
  return found;
}
// The patient's name for the one MRN a picture holds. Measured on the 12 pictures stored by 2026-12-14: the name is
// in front of the MRN on its own line, or on the nearest line above that holds no digits (the line between is sex,
// age and birth date). Taken only when that line reads as a name: letters only, two words or more, no provider or
// screen word. Three of the 12 gave the unit or the birth-date line as the words beside the MRN; one gave the
// attending's name, which follows the MRN on its line. Anything else is no name, never a guess.
function consultName(text,mrn){
  const lines=String(text||'').split('\n'),i=lines.findIndex(l=>l.includes(mrn));if(i<0||!mrn)return '';
  const not=/\b(md|np|rn|dr|phd|code|consult|consults|order|orders|chat|message|nephrology|patient|patients|room|bed|unit|isolation|allergies|inpatient|male|female|new|attending|reason|today|yesterday|list|search|name)\b/i;
  const ok=v=>{v=v.replace(/\s+/g,' ').trim();return v.length<=60&&/^[A-Za-z][A-Za-z .,'’"“”-]*$/.test(v)&&!not.test(v)&&(v.match(/[A-Za-z]{2,}/g)||[]).length>=2?v:'';};
  const front=ok(lines[i].slice(0,lines[i].indexOf(mrn)).replace(/\bMRN\b[\s:#.]*/gi,' '));
  if(front)return front;
  for(let j=i-1;j>=Math.max(0,i-3);j--){const l=lines[j].trim();if(!l||/\d/.test(l))continue;return ok(l);}
  return '';
}
// The shortcut's picture only: why Run is NOT pressed for him ('' = press it). Run goes unasked only when the
// picture leaves no question who it is. Measured on the same 12 pictures: two photos of a list put the first
// patient's MRN in the box and passed over the other patients' numbers, so any other 7-10 digit number on the
// picture stops it. The Mac read the picture twice, at two sizes (console/shot.py): both reads must give the same
// one MRN and the same name. An MRN the console already knows must carry the surname the picture shows.
function shotDoubt(value,found){
  const bare=v=>String(v||'').trim().replace(/^0+/,''),letters=v=>String(v||'').toLowerCase().replace(/[^a-z]/g,'');
  const numbers=t=>[...new Set([...String(t||'').matchAll(/(?:^|[^\d\/.\-])(\d{7,10})(?![\d\/\-]|\.\d)/g)].map(m=>bare(m[1])))];
  if(!found.length)return 'no MRN was read';
  const one=found.length===1&&!found[0].doubt?found[0].mrn:'';
  if(!one)return 'more than one number could be an MRN';
  if(!/^\d{9}$/.test(one))return 'the MRN is not 9 digits';
  if(numbers(value.text).some(n=>n!==bare(one)))return 'another number on the picture could be an MRN';
  const again=consultMrns(value.check);
  if(again.length!==1||again[0].doubt||again[0].mrn!==one||numbers(value.check).some(n=>n!==bare(one)))return 'the second read of the picture did not give the same MRN';
  const pictured=consultName(value.text,one);
  if(!pictured)return 'the name was not read';
  // surname and first name: on 1 of the 12 the second read lost only a last initial at the picture's edge
  const two=v=>letters(String(v).split(/[\s,]+/).filter(Boolean).slice(0,2).join(' '));
  if(two(consultName(value.check,one))!==two(pictured))return 'the second read of the picture did not give the same name';
  const known=(S.data?.patients||[]).find(p=>bare(p.mrn)===bare(one));
  // the console keeps "LAST, FIRST"; a picture may say "First Last" (2 of the 12 did): the console's surname must be one of the pictured words
  const surname=known?letters(String(known.name).split(/[\s,]+/)[0]):'';
  if(known&&(!surname||!pictured.split(/[\s,]+/).map(letters).includes(surname)))return 'the console has this MRN under another name';
  if($('#consult-mrn').value.trim()!==one||!$('#consult-name').value.trim())return 'the form does not hold what the picture said';
  const targets=consultTargets();
  if(targets.length!==1||targets[0]!==one)return 'the form holds more than this one patient';
  return '';
}
// The link the shortcut opens: New consult, filled from the picture it sent. The request key is the picture's own
// id, so the same picture can never make two requests for a patient.
async function openShot(id){
  if(S.modal&&!closeDialog())return;
  openConsult();const modal=S.modal,status=$('#upload-status');modal.requestKey='shot-'+id;
  let value,found;
  await busy(async()=>{status.textContent='Reading the screenshot…';try{value=await api('/api/extracted',{attachment:id});}catch(e){status.textContent='';throw e;}found=pictureRead(value);});
  if(!value||!found||S.modal!==modal||!value.auto)return;
  const why=shotDoubt(value,found);
  if(why){status.textContent+=` Not run for you: ${why}. Check it, then tap Run.`;return;}
  shotCountdown(modal,found[0].mrn);
}
// Three seconds with the MRN and the name in view, then the same Run he would tap. Any touch or key stops it.
function shotCountdown(modal,mrn,left=3){
  const status=$('#upload-status'),overlay=$('#overlay'),who=`${$('#consult-name').value.trim()} · MRN ${mrn}`,kinds=['pointerdown','keydown','input'];
  let timer;
  const end=()=>{clearTimeout(timer);kinds.forEach(k=>overlay.removeEventListener(k,stop,true));status.classList?.remove('go');};
  const stop=()=>{end();if(S.modal===modal)status.textContent=`${who}. Stopped. Check it, then tap Run.`;};
  const tick=()=>{
    if(S.modal!==modal)return end();
    if(left<1){end();status.textContent=`${who}. Sending…`;const t=consultTargets();if(t.length!==1||t[0]!==mrn){status.textContent=`${who}. Not run for you: the form changed. Tap Run.`;return;}return Promise.resolve(submitConsult(document.querySelector('[data-action="submit-consult"]'))).then(()=>{if(S.modal===modal)status.textContent=`${who}. Not sent. Tap Run to try again.`;});}
    status.textContent=`${who}. Read twice, same both times. Running in ${left}… touch the screen to stop.`;left--;timer=setTimeout(tick,1000);
  };
  kinds.forEach(k=>overlay.addEventListener(k,stop,true));status.classList?.add('go');tick();
}
// A phone offers no Paste on a picture unless the page asks for the clipboard itself, on a tap. The read() is the
// first thing that happens here, before any wait, so the browser still counts it as part of that tap.
async function pasteScreenshot(){
  const say=m=>{$('#upload-status').textContent=m;};
  if(!navigator.clipboard||!navigator.clipboard.read)return say('This browser can’t read the clipboard. Tap “or choose a picture”.');
  let items;
  try{items=await navigator.clipboard.read();}
  catch{return say('Nothing was pasted. Tap Paste again, then tap “Paste” when the phone offers it.');}
  for(const item of items){
    const type=['image/png','image/jpeg','image/webp'].find(t=>item.types.includes(t))||item.types.find(t=>t.startsWith('image/'));
    if(type)return upload(new File([await item.getType(type)],'pasted',{type}));
  }
  say('There is no picture on the clipboard. Copy the screenshot first, then tap Paste.');
}

document.addEventListener('submit',e=>{if(e.target.id==='unlock-form'){e.preventDefault();S.token=$('#access-key').value.trim();sessionStorage.setItem('autonote_token',S.token);load();}});
document.addEventListener('toggle',e=>{
  if(!e.target.isConnected)return;
  const key=e.target.dataset.cardKey;
  if(key){if(e.target.open)S.expandedPatients.add(key);else S.expandedPatients.delete(key);rememberCards();}
  RunView.rememberDay(e.target);
  syncCardControls();
},true);
document.addEventListener('keydown',e=>{if(e.target.closest('.patient-tabs')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const tabs=['notes','labs','handoff'],index=tabs.indexOf(S.modal.tab),tab=tabs[e.key==='Home'?0:e.key==='End'?2:(index+(e.key==='ArrowRight'?1:2))%3];NoteSheet.setTab(tab);$('#patient-'+tab+'-tab').focus();}});
document.addEventListener('input',e=>{if(e.target.id==='consult-mrn'){consultLook();consultButton();}if(e.target.id==='code-mrn')codeToolLook();if(e.target.id==='board-search')RunBoard.search(e.target.value);if(e.target.id==='patient-search'){S.query=e.target.value;$('#patient-results').innerHTML=patientRows();}if(e.target.closest('#note-edit-fields'))NoteSheet.sync();});
document.addEventListener('change',e=>{
  if(e.target.matches('[data-location-filter],[data-building-filter]')){
    if(e.target.matches('[data-building-filter]')){S.building=e.target.value;S.location='all';localStorage.setItem('autonote_building',S.building);}
    else S.location=e.target.value;
    localStorage.setItem('autonote_location',S.location);render();
    if(S.modal?.kind==='run')runDetail(S.modal.id);
    if(S.modal?.kind==='run-group')RunView.detail(S.modal.id);
    if(S.modal?.kind==='consult')$('#notification-patients').innerHTML=notificationPatients();
  }
  if(e.target.id==='list-filter'){S.list=e.target.value;localStorage.setItem('autonote_list',S.list);render();}
  if(e.target.id==='action-provider'){const p=S.data.providers.find(p=>p.id===e.target.value);$('#action-list').innerHTML=p.lists.map(l=>`<option>${esc(l)}</option>`).join('');}
  if(e.target.id==='consult-provider')$('#consult-lists').innerHTML=consultLists(e.target.value);
  if(e.target.id==='lists-only'||e.target.id==='consult-mrn'||e.target.name==='consult-pick')consultButton();
  if(e.target.id==='note-provider'){if(unsavedNote()&&!confirm('Switch provider and discard your unsaved edit?')){e.target.value=S.modal.owner;return;}openPatient(S.modal.patientId,e.target.value);}
  if(e.target.id==='screenshot-file'||e.target.id==='screenshot-camera')busy(async()=>upload(await fitPicture(e.target.files[0])));
  // a number he ticks or types gets its code and card then
  if(e.target.id==='consult-mrn')consultLook(true);
  if(e.target.id==='code-mrn')codeToolLook(true);
  if(e.target.name==='consult-pick'&&e.target.checked&&!S.modal?.codes?.[String(e.target.value).replace(/^0+/,'')]){const f=(S.modal?.found||[]).find(f=>f.mrn===e.target.value);consultIntake([{mrn:e.target.value,beside:f?.beside||'',make:true}]).catch(()=>{});}
});
document.addEventListener('paste',e=>{if(S.modal?.kind!=='consult')return;const image=[...(e.clipboardData?.items||[])].find(x=>x.type.startsWith('image/'));if(image){e.preventDefault();busy(()=>upload(image.getAsFile()));}});
document.addEventListener('dragover',e=>{if(e.target.closest('#dropzone')){e.preventDefault();$('#dropzone').classList.add('drag');}});
document.addEventListener('dragleave',e=>{if(e.target.closest('#dropzone'))$('#dropzone').classList.remove('drag');});
document.addEventListener('drop',e=>{if(e.target.closest('#dropzone')){e.preventDefault();$('#dropzone').classList.remove('drag');busy(()=>upload(e.dataTransfer.files[0]));}});
document.addEventListener('keydown',e=>{if(!S.modal)return;if(e.key==='Escape')Handoff.beforeClose(()=>closeDialog());if(e.key==='Tab'){const els=[...$('#overlay').querySelectorAll('button,input,textarea,select,a[href]')].filter(x=>!x.disabled&&x.getClientRects().length);if(!els.length)return;const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault();}else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault();}}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const a=b.dataset.action;
  if(a==='copy-mrn'){e.preventDefault();e.stopPropagation();return copyMrn(b);}
  if(RunBoard.action(a,b))return;
  if(a==='navigate')return setView(b.dataset.view);
  if(a==='autoplan'){location.href=AUTOPLAN_URL;return;}
  if(a==='data-refresh')return DataView.refresh();
  if(a==='digest-refresh')return DigestView.refresh();
  if(a==='toggle-cards')return toggleCards();
  if(a==='scope'){S.scope=b.dataset.id;S.list='all';localStorage.setItem('autonote_scope',S.scope);localStorage.setItem('autonote_list','all');return render();}
  if(a==='provider-group'){dialog('Choose providers','Keep this group selected across the console.',`<div class="listchecks">${S.data.providers.map(p=>`<label class="check"><input type="checkbox" name="provider-group" value="${esc(p.id)}" ${scopeIncludes(p.id)?'checked':''}><span>${esc(p.name)}</span></label>`).join('')}</div>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" data-action="set-provider-group">Use selected providers</button>`,true);S.modal={kind:'providers'};return;}
  if(a==='set-provider-group'){const ids=[...document.querySelectorAll('[name="provider-group"]:checked')].map(e=>e.value);if(!ids.length)return modalError(Error('Choose at least one provider.'));S.scope=ids.length===S.data.providers.length?'all':ids.join(',');S.list='all';localStorage.setItem('autonote_scope',S.scope);localStorage.setItem('autonote_list','all');closeDialog();return render();}
  if(a==='review-tier'){S.tier=Number(b.dataset.tier);S.filter='new';return setView('review');}
  if(a==='reviewed'){S.tier=0;S.filter='reviewed';return setView('review');}
  if(a==='tier'){S.tier=Number(b.dataset.tier);return render();}
  if(a==='filter'){S.filter=b.dataset.id;return render();}
  if(a==='reload')return load();
  if(a==='refresh-console')return ConsoleRefresh.run();
  if(a==='reload-console')return location.reload();
  if(a==='settings')return settings();
  if(a==='refresh')return openRefresh();
  if(a==='new-run')return openRefresh('morning');
  if(a==='consult')return openConsult();
  if(a==='case-review')return window.CaseReview.open(b.dataset.mrn,b.dataset.name);
  if(a==='case-review-stop')return busy(()=>window.CaseReview.stop(b.dataset.mrn),b);
  if(a==='patient')return openPatient(b.dataset.id,b.dataset.owner||null);
  if(a==='lab-detail'){
    const root=b.closest('.result-group'),r=S.data.results.find(r=>r.id===b.dataset.id);if(!r)return;
    const detail=root.querySelector('.lab-expanded');detail.hidden=false;
    detail.innerHTML=LabView.details(r,S.data.results.filter(x=>x.patient_id===r.patient_id));
    return;
  }
  if(a==='close-lab-detail'){b.closest('.lab-expanded').hidden=true;return;}
  if(a==='run-detail')return runDetail(b.dataset.id);
  if(a==='run-group-detail')return RunView.detail(b.dataset.id);
  if(a==='run-group-consults')return RunView.consults(b.dataset.id);
  if(a==='close')return Handoff.beforeClose(()=>closeDialog());
  if(a==='patient-view'){S.patientView=b.dataset.id;return render();}
  if(a==='handoff-patient')return NoteSheet.open(b.dataset.id,b.dataset.provider,{tab:'handoff'});
  if(a==='handoff-generate-list')return busy(()=>Handoff.generateList(),b);
  if(a==='handoff-pdf')return busy(()=>Handoff.download(),b);
  if(a==='handoff-refresh')return busy(()=>load(),b);
  if(a==='lock'||a==='unlock-again'){closeDialog();S.token='';S.data=null;sessionStorage.removeItem('autonote_token');return renderUnlock();}
  if(a==='paste-screenshot')return busy(()=>pasteScreenshot(),b);
  if(a==='pick-notification')return fillNotification(b.dataset.id);
  if(a==='note-mode')return NoteSheet.setMode(b.dataset.id);
  if(a==='patient-tab')return NoteSheet.setTab(b.dataset.id);
  if(a==='use-revision'){if(unsavedNote()&&!confirm('Replace your unsaved edit with this version?'))return;return NoteSheet.open(S.modal.patientId,S.modal.owner,{revisionId:b.dataset.id});}
  if(a==='review-all'){
    const ids=patientReviewIds($('#main'));if(!ids.length)return toast('Expand a patient to review their captured findings.');dialog('Mark these findings reviewed?',`${ids.length} captured findings · ${S.scope==='all'?'all providers':esc(scopeLabel())}`,`<p class="detail-summary">This reviews the current captured findings for the expanded patients, including older results under Lab trends. A newly discovered result, new specimen, or amended report will still surface.</p><p class="small muted">This does not mark the clinical issues resolved or acknowledge results for another user.</p>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" data-action="confirm-review">${icon('check')} Mark reviewed</button>`,true);S.modal={kind:'review',ids};return;
  }
  if(a==='submit-consult')return submitConsult(b);
  if(a==='consult-mode')return consultMode(b.dataset.only==='1');
  if(a==='make-code')return busy(()=>makeCode(),b);
  if(a==='code-tool')return openCodeTool();
  if(a==='rewalk-tool')return openRewalkTool();
  if(a==='rewalk-go')return busy(()=>rewalkGo(),b);
  if(a==='code-pick'){const i=$('#code-mrn');if(i){i.value=b.dataset.mrn;codeToolLook(true);}return;}
  if(a==='code-open'){const id=b.dataset.id;closeDialog(true);return openPatient(id);}

  busy(async()=>{
    if(a==='review-patient'){const ids=patientReviewIds(b.closest('.result-group'));if(!ids.length)return toast('Expand a patient to review their captured findings.');await api('/api/review',{ids});await load();refreshOpenLabs();toast(`Patient reviewed. New or changed findings will bring them back.`);}
    if(a==='unreview'){await api('/api/unreview',{id:b.dataset.id});await load();refreshOpenLabs();toast('Returned to your review queue.');}
    if(a==='confirm-review'){const ids=S.modal.ids;await api('/api/review',{ids});closeDialog();await load();toast(`${ids.length} findings marked reviewed for you.`);}
    if(a==='refresh-notifications'){const provider=$('#consult-provider').value,p=S.data.providers.find(p=>p.id===provider);await sendRequest({kind:'notifications',provider_id:provider,list:p.lists[0]},crypto.randomUUID());}
    if(a==='choose-note'){const request=S.data.requests.find(r=>r.id===b.dataset.request),row=request.evidence.note_choices[Number(b.dataset.choice)];await sendRequest({...request.payload,row},crypto.randomUUID());}
    if(a==='capture-note'){const m=S.modal,p=S.data.patients.find(p=>p.id===m.patientId);await sendRequest({kind:'capture_note',provider_id:m.owner,patient_id:p.id,list:$('#capture-note-list').value},crypto.randomUUID());}
    if(a==='reload-patient'){const m=S.modal;if(unsavedNote())throw Error('Save your changes before refreshing this panel.');await load();openPatient(m.patientId,m.owner);}
    if(a==='submit-run')await sendRequest({kind:S.modal.kind,provider_id:$('#action-provider').value,list:$('#action-list').value},S.modal.requestKey);
    if(a==='confirm-request'){const m=S.modal;await sendRequest(m.payload,m.requestKey);if(m.fullReview){const r=await window.CaseReview.start(m.payload.mrn,m.payload.name);toast(r.message);}}
    if(a==='cancel'){await api('/api/cancel',{id:b.dataset.id});await load();toast('Request cancelled.');}
    if(a==='submit-note-change')await NoteSheet.submit();
    if(a==='cancel-note-change'){try{await NoteSheet.cancel();}catch(e){await NoteSheet.refresh();throw e;}}
  },b);
});
const shotLink=()=>{if(S.shot&&S.data&&!window.Hosted){const id=S.shot;S.shot='';openShot(id);}};
window.addEventListener('hashchange',()=>{const v=location.hash.slice(1),shot=/^shot=([0-9a-f]{24})$/.exec(v);if(shot){history.replaceState(null,'','#'+S.view);S.shot=shot[1];return shotLink();}if(v==='autoplan')return location.assign(AUTOPLAN_URL);if(['today','review','patients','work'].includes(v)){S.view=v==='today'?'review':v;render();}});
setInterval(()=>{if(!S.data||S.busy||document.visibilityState!=='visible')return;if(NoteSheet.waiting())return busy(()=>NoteSheet.refresh());if(Handoff.waiting())return Handoff.poll().catch(()=>{});if(!S.modal&&!document.querySelector('.patient-card[open] .lab-history[open],.patient-card[open] .lab-expanded:not([hidden])')&&document.activeElement?.tagName!=='INPUT')load(true);},10000);
load().then(shotLink);

function hasSubjective(note){return note?.state==='pended'&&note.editable===true&&note.ownership_verified===true&&note.fields?.length===18;}
function directEditor(note){
  if(!note.fields)return `<label for="revision-text">Your revised A/P</label><textarea id="revision-text" class="editor">${esc(note.text)}</textarea>`;
  const field=(text,i)=>`<label for="note-field-${i}">${i===0?'Assessment':i===16?'Quick Subjective':i===17?'Subjective Stack':'Plan line '+i}</label><textarea id="note-field-${i}" data-note-field="${i}" rows="${i===17?8:i===0||i===16?4:text?2:1}">${esc(text)}</textarea>`;
  const filled=note.fields.slice(0,16).map((text,i)=>text||i===0?field(text,i):'').join(''),empty=note.fields.slice(0,16).map((text,i)=>!text&&i?field(text,i):'').join('');
  return filled+(empty?`<details class="unused-plan"><summary>Add to an unused plan line</summary>${empty}</details>`:'')+(hasSubjective(note)?`<div class="subjective-fields">${field(note.fields[16],16)}${field(note.fields[17],17)}</div>`:'');
}
function noteCaptureControls(patient,owner){const provider=S.data.providers.find(p=>p.id===owner),lists=patient.lists.filter(l=>provider?.lists.includes(l));if(!lists.length)return '';const hasNote=S.data.notes.some(n=>n.patient_id===patient.id&&n.provider_id===owner&&n.editable);return `<details class="note-capture-details" ${hasNote?'':'open'}><summary>Read or refresh note from Epic</summary><label for="capture-note-list">Patient list</label><select id="capture-note-list">${lists.map(l=>`<option ${l===S.list?'selected':''}>${esc(l)}</option>`).join('')}</select><button class="btn soft" data-action="capture-note">${icon('refresh')} Read current pended note</button></details>`;}

function noteChoices(patient,owner){const request=S.data.requests.find(r=>r.payload.kind==="capture_note"&&r.payload.patient_id===patient.id&&r.payload.provider_id===owner&&r.evidence?.note_choices?.length);if(!request)return "";return `<h3>Choose the note to read</h3>${request.evidence.note_choices.map((row,i)=>`<button class="patient-row" data-action="choose-note" data-request="${esc(request.id)}" data-choice="${i}"><span class="grow"><span class="small">${esc(row)}</span></span>${icon("arrow")}</button>`).join("")}`;}
