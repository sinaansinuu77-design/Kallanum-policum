const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const web=http.createServer((req,res)=>{res.setHeader('content-type','text/html; charset=utf-8');res.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:web,maxPayload:1024});
function count(){const msg=JSON.stringify({online:wss.clients.size});for(const c of wss.clients)if(c.readyState===1)c.send(msg)}
wss.on('connection',ws=>{ws.on('error',()=>{});ws.on('close',count);count()});
setInterval(()=>{for(const c of wss.clients){if(c.dead)c.terminate();else{c.dead=true;c.ping()}}},30000);
wss.on('connection',ws=>ws.on('pong',()=>ws.dead=false));
web.listen(process.env.PORT||3000,()=>console.log('Running'));
