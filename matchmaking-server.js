const express=require("express"),http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto"),{Server}=require("socket.io"),{elo}=require("./ranks");
const ORIGIN=process.env.ALLOWED_ORIGIN||"*",FILE=path.join(process.env.DATA_DIR||__dirname,"players.json");
const app=express(),server=http.createServer(app),io=new Server(server,{cors:{origin:ORIGIN},maxHttpBufferSize:2e5});
let db={};try{db=JSON.parse(fs.readFileSync(FILE))}catch(e){if(e.code!=="ENOENT")throw e}
const save=()=>{fs.writeFileSync(FILE+".tmp",JSON.stringify(db));fs.renameSync(FILE+".tmp",FILE)};
const hash=t=>crypto.createHash("sha256").update(String(t)).digest("hex");
const pub=p=>({name:p.name,rp:p.rp,best:p.best,wins:p.wins,losses:p.losses,streak:p.streak});
const board=()=>Object.values(db).filter(p=>p.wins+p.losses).sort((a,b)=>b.rp-a.rp).slice(0,50).map(pub);
const queue=new Map(),busy=new Map();
function finish(m,w){if(m.done)return;m.done=true;const a=m.who[w].p,b=m.who[1-w].p,before=[a.rp,b.rp],after=elo(a.rp,b.rp);
[a,b].forEach((p,i)=>{p.rp=after[i];p.best=Math.max(p.best,p.rp);i?p.losses++:p.wins++;p.streak=i?Math.min(p.streak,0)-1:Math.max(p.streak,0)+1});save();
[w,1-w].forEach((k,i)=>m.who[k].s.emit("result",{won:!i,before:before[i],me:pub(i?b:a)}));m.who.forEach(x=>busy.delete(x.id))}
// The server keeps its own 501 score. A client's claimed winner or score is never used.
function score(m,i,raw){if(m.done||i!==m.turn)return;let s;try{s=JSON.parse(raw)}catch(e){return}if(!s||!Array.isArray(s.p))return;
if(s.turn!==m.turn){const r=check(m,m.darts);if(r.left!==undefined)m.left[i]=r.left;m.turn=1-i;m.darts=[];m.turns++;return}
const d=Array.isArray(s.darts)?s.darts:[];if(d.length>3||!d.every(x=>x&&Number.isInteger(x.n)&&([1,2,3].includes(x.m))&&(x.n>=0&&x.n<=20||x.n===25&&x.m<3)))return;
m.darts=d;if(check(m,d).win)finish(m,i)}
function check(m,darts){let l=m.left[m.turn];for(const d of darts){l-=d.n*d.m;if(l===0&&d.m===2)return{win:true,left:0};if(l<2)return{}}return{left:l}}
io.on("connection",s=>{let id;
s.on("hello",(d,ack)=>{if(typeof ack!=="function")return;d=d||{};
if(d.id&&db[d.id]&&db[d.id].key===hash(d.token))id=d.id;else{const name=String(d.name||"").replace(/[^a-z0-9 _.-]/gi,"").trim().slice(0,16)||"Player";
let shown=name,n=2;while(Object.values(db).some(p=>p.name.toLowerCase()===shown.toLowerCase()))shown=name.slice(0,13)+" "+n++;
id=crypto.randomUUID();d.token=crypto.randomBytes(32).toString("hex");db[id]={key:hash(d.token),name:shown,rp:1000,best:1000,wins:0,losses:0,streak:0};save()}
ack({id,token:d.token,me:pub(db[id])})});
s.on("board",ack=>typeof ack==="function"&&ack(board()));
s.on("queue-join",()=>{if(!id||busy.has(id))return;queue.set(id,{id,s,p:db[id],at:Date.now()});pair()});
s.on("relay",msg=>{const m=busy.get(id);if(!m||!msg)return;const i=m.who.findIndex(x=>x.s===s);if(i<0)return;if(msg.t==="s")score(m,i,msg.s);if(["hi","s","e"].includes(msg.t))m.who[1-i].s.emit("relay",msg)});
s.on("disconnect",()=>{if(queue.get(id)?.s===s)queue.delete(id);const m=busy.get(id),i=m?m.who.findIndex(x=>x.s===s):-1;if(i<0)return;
if(!m.done&&m.turns>=2)finish(m,1-i);m.done=true;m.who.forEach(x=>busy.delete(x.id));m.who[1-i].s.disconnect(true)})});
function pair(){const w=[...queue.values()];for(const a of w)for(const b of w){if(a===b||!queue.has(a.id)||!queue.has(b.id))continue;const range=150+Math.floor((Date.now()-Math.min(a.at,b.at))/5000)*100;
if(Math.abs(a.p.rp-b.p.rp)>range)continue;queue.delete(a.id);queue.delete(b.id);const m={who:[a,b],left:[501,501],turn:0,turns:0,darts:[],done:false};busy.set(a.id,m);busy.set(b.id,m);
[a,b].forEach((x,i)=>x.s.emit("match-found",{role:i?"guest":"host",opponent:(i?a:b).p.name}))}}
setInterval(pair,1000).unref();
app.get("/health",(_,r)=>r.json({ok:true,queued:queue.size}));
server.listen(process.env.PORT||3000,()=>console.log("Ranked server ready"));
