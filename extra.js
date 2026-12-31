S.teams=S.teams||[]; S.history=S.history||[]; S.sched=S.sched||[]; S.draw=S.draw||null;
if(S.match&&!S.match.sides){
  const m=S.match;
  Object.assign(m,{keys:[...m.ids],sides:m.ids.map(x=>[x]),names:m.ids.map(x=>P(x).name),type:'singles'});
}

document.head.insertAdjacentHTML('beforeend',`<style>
nav{overflow-x:auto}nav button{flex:1 0 64px}
.faces{display:flex;justify-content:center;gap:4px}.side .faces .av{margin:0;width:56px;height:56px}
.win .faces .av{width:120px;height:120px;margin:10px 0}
.bracket{display:flex;gap:10px;overflow-x:auto;align-items:flex-start}.round{min-width:220px;flex:1}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.8rem}
th,td{border:1px solid #bbb;padding:6px;text-align:left}
@media print{body{background:#fff;color:#000}nav,.noprint{display:none!important}.card{box-shadow:none;padding:0}.scroll{overflow:visible}}
</style>`);

let mode='singles', screenNow='login', pre={};
const team=k=>S.teams.find(t=>t.id===k);
const nm=k=>team(k)?.name||P(k)?.name||'Removed';
const members=k=>team(k)?.ids||[k];
const list=()=>mode==='doubles'?S.teams:S.players;
const overlap=(a,b)=>members(a).some(x=>members(b).includes(x));
const capFor=t=>t===S.rules.target?S.rules.cap:({11:15,15:21,21:30}[t]||t+9);
const opts=pick=>list().map((x,i)=>`<option value="${x.id}" ${(typeof pick==='number'?i===pick:x.id===pick)?'selected':''}>${esc(x.name)}</option>`).join('');
const typeBox=()=>`<label>Match type<select onchange="setMode(this.value)">
<option value="singles">Singles</option><option value="doubles" ${mode==='doubles'?'selected':''}>Doubles</option></select></label>`;
function setMode(v){mode=v;pre={};go(screenNow)}

function go(screen){
  if(!logged) screen='login';
  screenNow=screen;
  document.querySelectorAll('.confetti').forEach(c=>c.remove());
  $('nav').innerHTML=!logged?'':[['players','👤 Players'],['teams','👥 Doubles'],['rules','🔢 Points'],['tour','🏆 Event'],
    ['sched','🗓️ Schedule'],['draw','🔀 Rounds'],['play','🏸 Play'],['history','📜 History']]
    .map(([k,t])=>`<button class="${k===screen?'on':''}" onclick="go('${k}')">${t}</button>`).join('');
  $('app').innerHTML=views[screen]();
  scrollTo(0,0);
}

/* ---------- Doubles teams ---------- */
views.teams=()=>{
  mode='singles';
  return `<h1>Doubles Teams</h1>
${S.players.length<2?'<div class="card">Add at least two players first.</div>':`
<form class="card" onsubmit="saveTeam(event)">
<label>Team name<input name="tn" required maxlength="40"></label>
<label>Player 1<select name="a">${opts(0)}</select></label>
<label>Player 2<select name="b">${opts(1)}</select></label>
<button>Add team</button></form>`}
${S.teams.map(t=>`<div class="card row"><div><b>${esc(t.name)}</b><br><small>${t.ids.map(i=>esc(nm(i))).join(' & ')}</small></div>
<button class="alt" onclick="delTeam('${t.id}')">Delete</button></div>`).join('')}`;
};
function saveTeam(e){
  e.preventDefault(); const f=e.target, a=val(f,'a'), b=val(f,'b'), name=val(f,'tn');
  if(a===b) return alert('Choose two different players');
  if(!name) return alert('Enter a team name');
  S.teams.push({id:'t'+Date.now(),name,ids:[a,b]}); save(); go('teams');
}
const inUse=k=>S.match?.keys.includes(k)||S.draw?.slots.includes(k)||S.sched.some(f=>!f.done&&(f.a===k||f.b===k));
function delTeam(id){
  if(inUse(id)) return alert('Team is in a match, schedule or draw. Remove it there first.');
  if(confirm('Delete this team?')){S.teams=S.teams.filter(t=>t.id!==id);save();go('teams')}
}
function delPlayer(id){
  if(S.match?.ids.includes(id)||S.teams.some(t=>t.ids.includes(id))||inUse(id))
    return alert('Player is in a team, match, schedule or draw. Remove them there first.');
  if(confirm('Delete this player?')){S.players=S.players.filter(p=>p.id!==id);editId=null;save();go('players')}
}

/* ---------- Matches ---------- */
function begin(a,b,target,official,fix){
  if(overlap(a,b)) return alert('The same player cannot be on both sides');
  if(S.match&&S.match.winner===null&&!confirm('Replace the match in progress?')) return;
  const sides=[members(a),members(b)];
  S.match={keys:[a,b],sides,ids:sides.flat(),names:[nm(a),nm(b)],type:team(a)?'doubles':'singles',
    score:[0,0],log:[],target,cap:capFor(target),deuce:S.rules.deuce,winner:null,official,fix};
  save(); go('play');
}
function startMatch(e){
  e.preventDefault(); const f=e.target;
  begin(val(f,'a'),val(f,'b'),+val(f,'target'),false);
}
views.play=()=>{
  const m=S.match;
  if(m) return m.winner===null?board(m):views.win();
  return `<h1>New Match</h1>${list().length<2?`<div class="card">${typeBox()}<p>Add at least two ${mode==='doubles'?'teams':'players'} first.</p></div>`:`
<form class="card" onsubmit="startMatch(event)">${typeBox()}
<label>Side 1<select name="a">${opts(0)}</select></label>
<label>Side 2<select name="b">${opts(1)}</select></label>
<label>Points<input name="target" type="number" min="1" max="99" required value="${S.rules.target}"></label>
<button>Start match</button></form>`}`;
};
function board(m){
  return `<h1>${esc(S.tour.tname||'Friendly Match')}</h1>
<p>Play to ${m.target}${m.deuce?`, win by 2, cap ${m.cap}`:''}</p><br>
<div class="row" style="align-items:stretch">${m.sides.map((side,i)=>{
  const serving=m.log.length&&m.log[m.log.length-1]===i;
  return `<div class="card side"><div class="faces">${side.map(id=>av(P(id))).join('')}</div><b>${esc(m.names[i])}</b>
<div>${serving?`🏸 Serve: ${m.score[i]%2?'left':'right'} court`:'&nbsp;'}</div>
<div class="score">${m.score[i]}</div><button class="plus" onclick="addPt(${i})">+1</button>
<button class="alt" onclick="undoPt(${i})" ${m.score[i]?'':'disabled'}>Undo point</button></div>`}).join('')}</div>
<button class="alt" onclick="if(confirm('Cancel this match?'))endMatch()">Cancel match</button>`;
}
function addPt(i){
  const m=S.match; if(m.winner!==null)return;
  m.score[i]++; m.log.push(i);
  navigator.vibrate?.(30);
  const a=m.score[i], b=m.score[1-i];
  if(a>=m.target&&(!m.deuce||a-b>=2||a>=m.cap)){
    m.winner=i; m.theme=S.wins++%3; m.hid='h'+Date.now();
    S.history.push({id:m.hid,date:new Date().toLocaleString(),event:S.tour.tname||'Friendly',type:m.type,
      a:m.names[0],b:m.names[1],score:m.score.join(' - '),winner:m.names[i]});
    if(m.official&&S.draw){const k=findTie(m.keys); if(k){S.draw.wins[k]=m.keys[i];m.tie=k}}
    const f=S.sched.find(f=>f.id===m.fix);
    if(f) f.done=`${m.names[i]} won (${m.score.join('-')})`;
    save(); return go('win');
  }
  save(); go('play');
}
function undoPt(i){
  const m=S.match, at=m.log.lastIndexOf(i); if(at<0)return;
  if(m.winner!==null){
    S.history=S.history.filter(h=>h.id!==m.hid);
    if(m.tie&&S.draw) delete S.draw.wins[m.tie];
    const f=S.sched.find(f=>f.id===m.fix); if(f) f.done='';
    m.winner=null; m.tie=null; S.wins--;
  }
  m.log.splice(at,1); m.score[i]--;
  save(); go('play');
}
views.win=()=>{
  const m=S.match, w=m.winner, t=S.tour;
  setTimeout(confetti);
  return `<div class="win t${m.theme}"><div class="trophy">🏆</div><p>WINNER</p>
<div class="${m.type==='doubles'?'faces':''}">${m.sides[w].map(id=>av(P(id))).join('')}</div>
<h2>${esc(m.names[w])}</h2>
${m.sides[w].map(id=>{const p=P(id);return `<p><b>${esc(p.name)}</b><br>${[p.age&&'Age '+p.age,p.hand+' handed',p.club,p.info].filter(Boolean).map(esc).join(' · ')}</p>`}).join('')}
<h2>${m.score[w]} – ${m.score[1-w]}</h2><p>against ${esc(m.names[1-w])}</p><br>
<b>${esc(t.tname||'Friendly Match')}</b><p>${[t.venue,t.date].filter(Boolean).map(esc).join(' · ')}</p></div>
<button onclick="endMatch()">Done</button>
<button class="alt" onclick="undoPt(${w})">Undo winning point</button>`;
};

/* ---------- Schedule ---------- */
views.sched=()=>{
  const when=d=>new Date(d).toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
  return `<h1>Match Schedule</h1>
<form class="card" onsubmit="saveFixture(event)">${typeBox()}
<label>Side 1<select name="a">${opts(pre.a??0)}</select></label>
<label>Side 2<select name="b">${opts(pre.b??1)}</select></label>
<label>Round<input name="stage" value="${esc(pre.stage)}"></label>
<label>Date and time<input name="when" type="datetime-local" required></label>
<label>Court<input name="court"></label>
<button ${list().length<2?'disabled':''}>Add to schedule</button></form>
${[...S.sched].sort((x,y)=>x.when.localeCompare(y.when)).map(f=>`<div class="card">
<small>${esc(when(f.when))}${f.court?' · Court '+esc(f.court):''} ${esc(f.stage)}</small><br>
<b>${esc(nm(f.a))} vs ${esc(nm(f.b))}</b>${f.done?`<p>✅ ${esc(f.done)}</p>`:''}
<div class="row">${f.done?'':`<button onclick="playFixture('${f.id}')">Play</button>`}
<button class="alt" onclick="delFixture('${f.id}')">Delete</button></div></div>`).join('')}`;
};
function saveFixture(e){
  e.preventDefault(); const f=e.target;
  const x={id:'f'+Date.now(),a:val(f,'a'),b:val(f,'b'),stage:val(f,'stage'),when:val(f,'when'),court:val(f,'court'),done:''};
  if(overlap(x.a,x.b)) return alert('The same player cannot be on both sides');
  const clash=S.sched.some(y=>!y.done&&Math.abs(new Date(y.when)-new Date(x.when))<30*60000&&
    ((x.court&&x.court===y.court)||[y.a,y.b].some(k=>overlap(k,x.a)||overlap(k,x.b))));
  if(clash&&!confirm('A player or court is booked within 30 minutes. Add anyway?')) return;
  S.sched.push(x); pre={}; save(); go('sched');
}
function playFixture(id){const f=S.sched.find(f=>f.id===id);begin(f.a,f.b,S.rules.target,true,id)}
function delFixture(id){if(confirm('Delete this fixture?')){S.sched=S.sched.filter(f=>f.id!==id);save();go('sched')}}
function scheduleTie(a,b,stage){mode=team(a)?'doubles':'singles';pre={a,b,stage};go('sched')}

/* ---------- Knockout rounds ---------- */
const slotAt=(r,s)=>r===0?S.draw.slots[s]:winnerOf(r-1,s);
function winnerOf(r,i){
  const a=slotAt(r,2*i), b=slotAt(r,2*i+1);
  if(r===0){if(!a)return b; if(!b)return a}
  return S.draw.wins[r+'-'+i]||null;
}
const roundName=n=>n===2?'Final':n===4?'Semi-finals':n===8?'Quarter-finals':'Round of '+n;
function findTie(keys){
  for(let r=0,n=S.draw.slots.length;n>1;r++,n/=2)
    for(let i=0;i<n/2;i++){
      const a=slotAt(r,2*i), b=slotAt(r,2*i+1);
      if(a&&b&&!S.draw.wins[r+'-'+i]&&keys.includes(a)&&keys.includes(b)) return r+'-'+i;
    }
}
views.draw=()=>{
  if(!S.draw) return `<h1>Create Draw</h1><form class="card" onsubmit="makeDraw(event)">${typeBox()}
${list().map(x=>`<label><input type="checkbox" name="e" value="${x.id}" checked>${esc(x.name)}</label>`).join('')}
<button ${list().length<2?'disabled':''}>Generate rounds</button></form>`;
  let cols='';
  for(let r=0,n=S.draw.slots.length;n>1;r++,n/=2){
    let cards='', through=[];
    for(let i=0;i<n/2;i++){
      const a=slotAt(r,2*i), b=slotAt(r,2*i+1), w=winnerOf(r,i);
      if(w) through.push(nm(w));
      const label=k=>k?(k===w?'✅ ':'')+esc(nm(k)):r===0?'Bye':'To be decided';
      cards+=`<div class="card"><b>${label(a)}</b><br>vs<br><b>${label(b)}</b>
${a&&b&&!w?`<button onclick="begin('${a}','${b}',S.rules.target,true)">Play</button>
<button class="alt" onclick="scheduleTie('${a}','${b}','${roundName(n)}')">Set time</button>`:''}</div>`;
    }
    cols+=`<div class="round"><h3>${roundName(n)}</h3><br>${cards}
<div class="card"><b>${n===2?'🏆 Champion':'Qualified for '+roundName(n/2)}</b><p>${through.map(esc).join('<br>')||'—'}</p></div></div>`;
  }
  return `<h1>Tournament Rounds</h1><div class="bracket">${cols}</div>
<button class="alt" onclick="resetDraw()">Reset draw</button>`;
};
function makeDraw(e){
  e.preventDefault();
  const keys=[...e.target.querySelectorAll('[name=e]:checked')].map(x=>x.value);
  if(keys.length<2) return alert('Select at least two entries');
  const all=keys.flatMap(members);
  if(new Set(all).size!==all.length) return alert('A player is in more than one selected team');
  for(let i=keys.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[keys[i],keys[j]]=[keys[j],keys[i]]}
  let order=[1];
  while(order.length<keys.length){const sum=order.length*2+1;order=order.flatMap(s=>[s,sum-s])}
  S.draw={slots:order.map(s=>keys[s-1]||null),wins:{}};
  save(); go('draw');
}
function resetDraw(){
  if(!confirm('Reset the draw? Match history is kept.'))return;
  S.draw=null; if(S.match) S.match.tie=null; save(); go('draw');
}

/* ---------- History and downloads ---------- */
const HEAD=['Date','Tournament','Type','Side 1','Side 2','Score','Winner'];
const rows=()=>S.history.map(h=>[h.date,h.event,h.type,h.a,h.b,h.score,h.winner]);
const table=()=>`<table><tr>${HEAD.map(h=>`<th>${h}</th>`).join('')}</tr>
${rows().map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
views.history=()=>`<h1>Match History</h1>
${S.history.length?`<div class="card scroll">${table()}</div>
<div class="noprint"><button onclick="saveHTML()">Download HTML</button>
<button onclick="print()">Save as PDF</button>
<button onclick="saveCSV()">Download for Excel (CSV)</button>
<button class="alt" onclick="clearHistory()">Clear history</button></div>`:'<div class="card">No matches played yet.</div>'}`;
function download(name,type,text){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type}));
  a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function saveHTML(){
  download('match-history.html','text/html',`<!DOCTYPE html><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Match History</title>
<style>body{font-family:sans-serif}table{border-collapse:collapse}th,td{border:1px solid #999;padding:6px}</style>
<h1>Match History</h1>${table()}`);
}
function saveCSV(){
  const cell=v=>{let s=String(v);if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  download('match-history.csv','text/csv;charset=utf-8','\ufeff'+[HEAD,...rows()].map(r=>r.map(cell).join(',')).join('\r\n'));
}
function clearHistory(){if(confirm('Delete all match history?')){S.history=[];save();go('history')}}

go('login');