'use strict';
const fields={temp_C:['Temperatura','°C'],cpu_pct:['CPU','%'],ram_pct:['RAM','%'],wifi_dBm:['Wi-Fi','dBm'],rtt_ms:['Red','ms'],consulta_ms:['Consulta SSH','ms']};
let data={},metric='temp_C',picked=false,historyData=[],coords=[],lastGood=0;
const fmt=(x,n=1)=>Number.isFinite(x)?x.toLocaleString('es-ES',{maximumFractionDigits:n}):'—';
const ts=t=>new Date(t).toLocaleTimeString('es-ES',{hour12:false});
const active=()=>data.live && Date.now()-lastGood<25000;
const pipe=k=>k==='rtt_ms'?(data.net||[]):(data.samples||[]);
const current=k=>pipe(k).at(-1)?.[k];
const measurement=(k,x)=>fmt(x)+' '+fields[k][1];
function draw(c,stats,series,key){
 const g=c.getContext('2d'),w=c.clientWidth,h=c.clientHeight,ratio=Math.min(2,devicePixelRatio);
 if(!w||!h)return [];
 c.width=w*ratio;c.height=h*ratio;g.scale(ratio,ratio);
 const arr=series.map(x=>x[key]).filter(Number.isFinite);
 stats.replaceChildren();
 if(!arr.length)return [];
 const lo=Math.min(...arr),hi=Math.max(...arr),avg=arr.reduce((s,n)=>s+n,0)/arr.length;
 for(let s of ['Mín '+fmt(lo),'Media '+fmt(avg),'Máx '+fmt(hi),arr.length+'/'+series.length+' muestras']){
  let b=document.createElement('span');b.textContent=s;stats.append(b)
 }
 const pad=Math.max((hi-lo)*.12,.5),min=key==='wifi_dBm'?lo-pad:Math.max(0,lo-pad),max=hi+pad;
 const X=i=>39+i*(w-65)/Math.max(1,series.length-1),Y=y=>11+(max-y)/(max-min)*(h-36);
 g.font='11px Consolas, monospace';g.textAlign='right';
 for(let i=0;i<4;i++){const y=11+i*(h-36)/3;
 g.fillStyle='#98a7b3';g.fillText(fmt(max-i*(max-min)/3),34,y+4);
 g.strokeStyle='#2c353f';g.beginPath();g.moveTo(39,y);g.lineTo(w-15,y);g.stroke()}
 g.textAlign='center';const count=Math.min(w<460?3:5,series.length);
 for(let i=0;i<count;i++){const j=Math.round(i*(series.length-1)/Math.max(count-1,1));g.fillText(ts(series[j].unix_s*1000),X(j),h-4)}
 const points=series.map((v,i)=>Number.isFinite(v[key])?[X(i),Y(v[key]),v]:null);
 const fill=g.createLinearGradient(0,0,0,h);fill.addColorStop(0,'#ff844946');fill.addColorStop(1,'#ff844900');
 let group=[];
 function segment(){
 if(!group.length)return;
 g.beginPath();for(let [x,y] of group)g.lineTo(x,y);
 g.lineWidth=2;g.strokeStyle='#ff884e';g.lineJoin='round';g.stroke();
 const [x,y]=group.at(-1);g.lineTo(x,h-25);g.lineTo(group[0][0],h-25);g.closePath();g.fillStyle=fill;g.fill();
 g.fillStyle='#ffab76';g.beginPath();g.arc(x,y,3,0,7);g.fill();group=[]
 }
 for(const v of points){if(!v){segment();continue} if(group.length&&v[2].unix_s-group.at(-1)[2].unix_s>5)segment();group.push(v)} segment();return points.filter(Boolean)
}
for(const [k,[label,unit]] of Object.entries(fields)){
 const b=document.createElement('button');b.innerHTML='<span>'+label+'</span><strong>—</strong><small>'+unit+'</small>';
 b.id='m_'+k;b.onclick=()=>{picked=true;metric=k;render()};$('#metrics').append(b)
}
function status(id,label,ok){$(id).textContent=label;$(id).classList.toggle('ok',ok)}
function render(){
 details();
 const pi=active(),net=data.net?.at(-1),ok=pi&&!!net&&data.ts-net.unix_s<25&&net.rtt_ms!=null;
 status('#netstat',ok?'Red activa':'Red sin datos',ok);status('#pistat',pi?'Pi en directo':data.msg||'Sin conexión',pi);
 $('#updated').textContent=pi?'SSH · '+ts(data.samples.at(-1).unix_s*1000):'SIN DIRECTO';
 if(!picked)metric=pi?'temp_C':'rtt_ms';
 for(const key in fields){
  const b=$('#m_'+key);b.querySelector('strong').textContent=fmt((key==='rtt_ms'?ok:pi)?current(key):null);b.classList.toggle('chosen',key===metric);b.setAttribute('aria-pressed',String(key===metric))
 }
 const flags=pi?current('flags'):null;
 const reasons=['Subtensión','Frecuencia limitada','Rendimiento limitado','Límite térmico'];
 const names=flags==null?[]:reasons.flatMap((name,i)=>flags&(1<<i)?[name]:flags&(1<<(16+i))?[name+' anterior']:[]);
 status('#flags',flags==null?'Sin lectura':flags===0?'Sin avisos · 0x0':names.join(', ')+' · 0x'+flags.toString(16),flags===0);
 $('#disk').textContent=pi&&Number.isFinite(current('disk_free_GiB'))?fmt(current('disk_free_GiB'),2)+' GiB':'Sin lectura';
 $('#chartName').textContent=(metric==='rtt_ms'?'Ping de red':fields[metric][0])+' · '+fields[metric][1];
 const recent=pipe(metric).slice(-Number($('#interval').value));
 $('#chartName').title='Lecturas del portátil';coords=draw($('#plot'),$('#stats'),recent,metric);
 $('#empty').textContent=coords.length?'':metric==='rtt_ms'?'Esperando respuestas de red':'Esperando lecturas de la Raspberry';
}
$('#interval').onchange=render;
$('#plot').onpointermove=e=>{
 const x=e.offsetX,p=coords.reduce((best,p)=>Math.abs(p[0]-x)<Math.abs((best?.[0]??Infinity)-x)?p:best,null);
 const t=$('#tooltip');if(!p){t.hidden=true;return}
 t.hidden=false;t.textContent=ts(p[2].unix_s*1000)+' · '+measurement(metric,p[2][metric]);t.style.left=Math.max(0,Math.min(p[0],$('#plot').clientWidth-t.offsetWidth))+'px'
};
$('#plot').onpointerleave=()=>$('#tooltip').hidden=true;
const token=location.hash.slice(1);
const msg=$('#sharing');
let busy=false;
async function sync(){
 if(busy)return;
 busy=true;
 try{
  if(!/^[a-zA-Z0-9_-]{43}$/.test(token))throw Error('link');
  const bytes=Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
  const response=await fetch('https://seer-x250-banco.antiqueguild5.chatgpt.site/stream',{cache:'no-store',signal:AbortSignal.timeout(6000)});
  if(response.status===204)throw Error('empty');
  if(!response.ok)throw Error('network');
  const b=new Uint8Array(await response.arrayBuffer());
  let raw;
  try{raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))}catch{throw Error('link')}
  const [piRows,netRows]=JSON.parse(new TextDecoder().decode(raw));
  const samples=piRows.map(([unix_s,temp_C,cpu_pct,ram_pct,wifi_dBm,consulta_ms,flags,disk_free_GiB])=>({unix_s,temp_C,cpu_pct,ram_pct,wifi_dBm,consulta_ms,flags,disk_free_GiB}));
  const net=netRows.map(([unix_s,rtt_ms])=>({unix_s,rtt_ms}));
  const latest=samples.at(-1).unix_s,age=Date.now()/1000-latest;
  const live=age>=-5&&age<25;
  data={samples,net,ts:live?Date.now()/1000:latest,live,msg:'Sesión sin actualizar'};
  lastGood=Date.now();msg.textContent=live?'Datos de banco · Actualización cada 8–10 s':'Último registro · '+new Date(latest*1000).toLocaleString('es-ES')+' · Sin conexión en directo';
 }catch(e){
  const link=e.message==='link';data={msg:link?'Acceso limitado':'Sin datos recientes'};
  msg.textContent=link?'Para ver la telemetría, abre el enlace completo de Dani.':'Esperando una sesión compartida de la Raspberry…';
 }finally{busy=false;render()}
}
function clock(){
 $('#clock').textContent=ts(Date.now());
 if(data.live&&(!active()||Date.now()/1000-data.samples.at(-1).unix_s>25)){data.live=false;data.msg='Sesión sin actualizar';msg.textContent='Última lectura · '+new Date(data.samples.at(-1).unix_s*1000).toLocaleString('es-ES');render()}
}
clock();setInterval(clock,1000);sync();setInterval(()=>{if(!document.hidden)sync()},8500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){clock();sync()}});
window.addEventListener('resize',render);
window.addEventListener('hashchange',()=>location.reload());
