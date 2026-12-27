const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const ROLES=[['രാജാവ്',1000],['മന്ത്രി',800],['പോലീസ്',500],['കള്ളൻ',0],['റാണി',700],['പാൽക്കാരൻ',400],['മീൻകാരൻ',300],['കർഷകൻ',200]];
const POLICE=2,KALLAN=3,CORRECT=500,WRONG=500,ROUNDS=10,DELAY=+process.env.BOT_DELAY||1500;
const web=http.createServer((q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');r.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:web,maxPayload:1024}),rooms=new Map();
const send=(ws,o)=>ws&&ws.readyState===1&&ws.send(JSON.stringify(o));
const clean=n=>String(n||'').trim().slice(0,12)||'Player';
const player=(name,ws)=>({id:crypto.randomBytes(4).toString('hex'),token:crypto.randomUUID(),name,ws,bot:!ws,total:0,away:0});
function update(R){const open=R.phase==='result'||R.phase==='end';
 for(const p of R.players)send(p.ws,{t:'state',code:R.code,token:p.token,you:p.id,host:R.host===p.id,phase:R.phase,round:R.round,
  role:p.role===undefined?null:ROLES[p.role][0],seen:!!p.seen,police:R.phase==='guess'||open?R.players.find(x=>x.role===POLICE)?.id:null,
  result:open?R.result:null,history:open?R.history:[],
  players:R.players.map(x=>({id:x.id,name:x.name,bot:x.bot,total:x.total,ready:!!x.seen,online:x.bot||!!x.ws,role:open?ROLES[x.role][0]:null,pts:open?x.pts:null}))})}
function deal(R){const cards=R.players.map((_,i)=>i);for(let i=cards.length-1;i>0;i--){const j=crypto.randomInt(i+1);[cards[i],cards[j]]=[cards[j],cards[i]]}
 R.round++;R.phase='cards';R.result=null;R.players.forEach((p,i)=>{p.role=cards[i];p.seen=p.bot});check(R)}
function check(R){if(R.phase==='cards'&&R.players.every(p=>p.seen)){R.phase='guess';const cop=R.players.find(p=>p.role===POLICE),round=R.round;
  if(cop.bot)setTimeout(()=>{if(R.phase==='guess'&&R.round===round&&cop.bot){const o=R.players.filter(p=>p!==cop);guess(R,cop,o[crypto.randomInt(o.length)].id)}},DELAY)}update(R)}
function guess(R,cop,id){if(R.phase!=='guess'||cop.role!==POLICE)return;const s=R.players.find(p=>p.id===id);if(!s||s===cop)return;
 const ok=s.role===KALLAN;for(const p of R.players){p.pts=p.role===POLICE?(ok?CORRECT:0):p.role===KALLAN?(ok?0:WRONG):ROLES[p.role][1];p.total+=p.pts}
 R.result={ok,police:cop.name,suspect:s.name};R.history.push({round:R.round,...R.result});R.phase=R.round>=ROUNDS?'end':'result';update(R)}
const reset=R=>{R.phase='lobby';R.round=0;R.history=[];R.result=null;for(const p of R.players){p.total=0;p.role=undefined;p.seen=false}};
function enter(ws,R,p){ws.R=R;ws.P=p;p.ws=ws;p.bot=false;p.away=0;update(R)}
function leave(R,p){if(R.phase==='lobby')R.players=R.players.filter(x=>x!==p);else{p.bot=true;p.ws=null;p.token='';p.seen=true}
 const h=R.players.find(x=>x.ws);if(!h)return rooms.delete(R.code);if(R.host===p.id)R.host=h.id;check(R);
 if(R.phase==='guess'&&p.bot&&p.role===POLICE){const o=R.players.filter(x=>x!==p);guess(R,p,o[crypto.randomInt(o.length)].id)}}
wss.on('connection',ws=>{ws.on('error',()=>{});ws.on('pong',()=>ws.dead=false);
 ws.on('close',()=>{const{R,P}=ws;if(R&&P.ws===ws){P.ws=null;P.away=Date.now();update(R)}});
 ws.on('message',d=>{let m;try{m=JSON.parse(d)}catch{return}if(!m)return;const{R,P}=ws;
  if(!R){
   if(m.t==='create'){if(rooms.size>=200)return send(ws,{t:'error',text:'Server is full'});let code;do code=String(crypto.randomInt(1000,10000));while(rooms.has(code));
    const p=player(clean(m.name),ws),N={code,players:[p],host:p.id,phase:'lobby',round:0,history:[],idle:0};rooms.set(code,N);return enter(ws,N,p)}
   const J=rooms.get(String(m.code));if(!J)return send(ws,{t:'error',text:'Room not found'});
   if(m.t==='rejoin'){const p=J.players.find(x=>x.token&&x.token===m.token);return p?enter(ws,J,p):send(ws,{t:'error',text:'Your seat has expired'})}
   if(m.t!=='join')return;if(J.phase!=='lobby')return send(ws,{t:'error',text:'Match already started'});if(J.players.length>=8)return send(ws,{t:'error',text:'Room is full'});
   const p=player(clean(m.name),ws);J.players.push(p);return enter(ws,J,p)}
  const host=R.host===P.id;
  if(m.t==='bot'&&host&&R.phase==='lobby'&&R.players.length<8){R.players.push(player('Test '+(R.players.filter(p=>p.bot).length+1)));update(R)}
  else if(m.t==='start'&&host&&R.phase==='lobby'&&R.players.length>=4)deal(R);
  else if(m.t==='seen'&&R.phase==='cards'){P.seen=true;check(R)}
  else if(m.t==='guess')guess(R,P,m.id);
  else if(m.t==='next'&&host&&R.phase==='result')deal(R);
  else if(m.t==='again'&&host&&R.phase==='end'){reset(R);update(R)}
  else if(m.t==='leave'){ws.R=null;leave(R,P);send(ws,{t:'left'})}
 })});
setInterval(()=>{for(const c of wss.clients){if(c.dead)c.terminate();else{c.dead=true;c.ping()}}
 for(const R of rooms.values()){if(!R.players.some(p=>p.ws)){R.idle+=20;if(R.idle>=300)rooms.delete(R.code);continue}R.idle=0;
  for(const p of [...R.players])if(!p.bot&&!p.ws&&Date.now()-p.away>90000)leave(R,p)}},20000);
web.listen(process.env.PORT||3000,()=>console.log('Running'));
