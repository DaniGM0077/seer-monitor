const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
'use strict';
const fields={temp_C:['Temperatura','°C'],cpu_pct:['CPU','%'],ram_pct:['RAM','%'],wifi_dBm:['Wi-Fi','dBm'],rtt_ms:['Red','ms'],consulta_ms:['Consulta SSH','ms']};
let data={},metric='temp_C',picked=false,historyData=[],coords=[],lastGood=0;
const fmt=(x,n=1)=>Number.isFinite(x)?x.toLocaleString('es-ES',{maximumFractionDigits:n}):'—';
const ts=t=>new Date(t).toLocaleTimeString('es-ES',{hour12:false});
const active=()=>data.live && performance.now()-lastGood<25000 && (!window.bank||fresh(data.samples?.at(-1)));
function fresh(row){
 const age=data.ts-row?.unix_s+(Date.now()-lastGood)/1000;
 return age>=0&&age<7
}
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
 const precise=key.endsWith('_deg')||key==='relative_m',digits=precise?3:1;
 for(let s of ['Mín '+fmt(lo,digits),'Media '+fmt(avg,digits),'Máx '+fmt(hi,digits),arr.length+'/'+series.length+' muestras']){
  let b=document.createElement('span');b.textContent=s;stats.append(b)
 }
 const pad=Math.max((hi-lo)*.12,precise ? .002 : .5),min=(precise||lo<0||key==='wifi_dBm')?lo-pad:Math.max(0,lo-pad),max=hi+pad;
 const X=i=>(precise?55:39)+i*(w-(precise?81:65))/Math.max(1,series.length-1),Y=y=>11+(max-y)/(max-min)*(h-36);
 g.font='11px Consolas, monospace';g.textAlign='right';
 for(let i=0;i<4;i++){const y=11+i*(h-36)/3;
 g.fillStyle='#98a7b3';g.fillText(fmt(max-i*(max-min)/3,digits),precise?50:34,y+4);
 g.strokeStyle='#2c353f';g.beginPath();g.moveTo(precise?55:39,y);g.lineTo(w-15,y);g.stroke()}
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
 if(typeof details==='function')details();
 const pi=active(),net=data.net?.at(-1),ok=pi&&!!net&&Math.abs(data.ts-net.unix_s)<25&&net.rtt_ms!=null&&(!window.bank||fresh(net));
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
 window.bank?.update();
}
$('#interval').onchange=render;
$('#plot').onpointermove=e=>{
 const x=e.offsetX,p=coords.reduce((best,p)=>Math.abs(p[0]-x)<Math.abs((best?.[0]??Infinity)-x)?p:best,null);
 const t=$('#tooltip');if(!p){t.hidden=true;return}
 t.hidden=false;t.textContent=ts(p[2].unix_s*1000)+' · '+measurement(metric,p[2][metric]);t.style.left=Math.max(0,Math.min(p[0],$('#plot').clientWidth-t.offsetWidth))+'px'
};
$('#plot').onpointerleave=()=>$('#tooltip').hidden=true;
const buckets={samples:new Map(),net:new Map()},queries=[];
let sessions=[];
const iso=d=>new Date(d.unix_s*1000).toISOString();
const local=d=>new Date(d.unix_s*1000).toLocaleString('es-ES');
function collect(){
 for(const [name,map] of Object.entries(buckets)){
  const batch=data[name]||[];
  for(const d of batch)map.set(d.unix_s,d);
  if(map.size){
   const cutoff=[...map.keys()].at(-1)-7200;
   for(const k of map.keys())if(k<cutoff)map.delete(k);
  }
 }
 if(!$('#history').hidden)archive()
}
function answer(q,s){
 $('#feedback').textContent=s;
 queries.unshift([ts(Date.now()),q,s]);queries.length=Math.min(queries.length,50)
}
function run(input){
 const q=input.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f¿?¡!.]/g,'').trim();
 const reply=s=>answer(input,s);
 if(!q)return reply('Escribe una consulta o elige uno de los botones inferiores.');
 if(['vista previa','sube a 40 cm, espera 10 segundos y aterriza'].includes(q))return reply('Vista previa local · Subir a 40 cm → esperar 10 s → aterrizar. No se envía al equipo.');
 const alias={'como esta la raspberry':'estado','como esta la pi':'estado','como esta seer':'estado','dame el estado':'estado','a que temperatura esta la raspberry':'temperatura','que temperatura tiene':'temperatura','que temperatura tiene la pi':'temperatura','como esta la red':'red','cuanto espacio queda':'disco','cuanta memoria queda':'memoria','latencia':'red','senal':'wifi','avisos':'alimentacion','wi-fi':'wifi'};
 const cmd=Object.prototype.hasOwnProperty.call(alias,q)?alias[q]:q;
 if(cmd==='ayuda'||cmd==='guia'){tab('guide');return}
 if(cmd==='registros'){tab('history');return}
 if(!['estado','temperatura','cpu','ram','wifi','ssh','red','alimentacion','disco','memoria','tiempo'].includes(cmd))return reply('Consulta no reconocida. Escribe «ayuda» para ver las opciones. No se envió nada.');
 const d=data.samples?.at(-1);
 if(!d)return reply('Sin datos compartidos. Abre el enlace completo y comprueba que la emisión esté activa.');
 const prefix=(active()?'Lectura · ':'Registro anterior · ')+local(d)+'\n';
 const show=k=>Number.isFinite(d[k])?measurement(k,d[k]):'sin lectura';
 if(cmd==='estado')return reply(prefix+'Pi 5 · '+show('temp_C')+' · CPU '+show('cpu_pct')+' · RAM '+show('ram_pct')+' · '+show('wifi_dBm'));
 if(cmd==='red'){
  const recent=(data.net||[]).filter(r=>Math.abs(d.unix_s-r.unix_s)<=60),valid=recent.filter(r=>Number.isFinite(r.rtt_ms));
  return reply(prefix+(valid.length?'Red · '+valid.length+'/'+recent.length+' respuestas · Media '+fmt(valid.reduce((s,r)=>s+r.rtt_ms,0)/valid.length,2)+' ms':'Sin respuestas de red en este intervalo.'))
 }
 if(cmd==='alimentacion')return reply(prefix+(d.flags==null?'Sin diagnóstico':d.flags===0?'Sin avisos · 0x0':'Avisos registrados · 0x'+d.flags.toString(16)));
 if(cmd==='disco')return reply(prefix+(d.disk_free_GiB==null?'Sin lectura':fmt(d.disk_free_GiB,2)+' GiB disponibles en la partición raíz.'));
 if(cmd==='tiempo')return reply('El tiempo de encendido solo está disponible en el panel local.');
 const k={cpu:'cpu_pct',ram:'ram_pct',temperatura:'temp_C',wifi:'wifi_dBm',ssh:'consulta_ms',memoria:'ram_pct'}[cmd];
 reply(prefix+fields[k][0]+' · '+show(k)+(cmd==='memoria'?' en uso':''))
}
$('#terminal').onsubmit=e=>{e.preventDefault();run($('#command').value)};
all('.quick button').forEach((b,i)=>b.onclick=()=>{
 const q=i===3?'Sube a 40 cm, espera 10 segundos y aterriza':b.textContent;
 $('#command').value=q;run(q)
});
function drawHistory(){
 if(!historyData.length||$('#history').hidden)return;
 const key=$('#histMetric').value;
 draw($('#histPlot'),$('#histStats'),historyData,key);
 if(!historyData.some(r=>Number.isFinite(r[key])))$('#histStats').textContent='Sin lecturas válidas de esta magnitud.'
}
function selectSeries(){
 const entry=sessions.find(x=>x.id===$('#sessions').value);if(!entry)return;
 const previous=$('#histMetric').value;
 const keys=entry.net?['rtt_ms']:Object.keys(fields).filter(k=>k!=='rtt_ms');
 $('#histMetric').replaceChildren(...keys.map(k=>new Option(fields[k].join(' · '),k)));
 if(keys.includes(previous))$('#histMetric').value=previous;
 historyData=entry.rows;
 $('#info').textContent=local(historyData[0])+' — '+local(historyData.at(-1))+' · '+historyData.length+' muestras';
 drawHistory()
}
function archive(){
 const previous=$('#sessions').value;sessions=[];
 for(const [name,map] of Object.entries(buckets)){
  let session;
  for(const row of map.values()){
   if(!session||row.unix_s-session.rows.at(-1).unix_s>25){
    session={net:name==='net',id:name+row.unix_s,rows:[]};sessions.push(session)
   }
   session.rows.push(row)
  }
 }
 sessions.sort((a,b)=>b.rows[0].unix_s-a.rows[0].unix_s);
 $('#series').hidden=!sessions.length;
 if(!sessions.length)$('#info').textContent=data.msg==='Acceso limitado'?'Abre el enlace completo de Dani para cargar las lecturas.':'Todavía no han llegado lecturas. Pulsa Actualizar para volver a comprobarlo.';
 if(sessions.length){
  $('#sessions').replaceChildren(...sessions.map(s=>new Option((s.net?'Red':'Raspberry')+' · '+local(s.rows[0]),s.id)));
  $('#sessions').value=sessions.find(s=>s.id===previous)?.id||sessions.find(s=>!s.net)?.id||sessions[0].id;
  selectSeries()
 }
 const events=$('#events');events.replaceChildren();
 if(!queries.length)events.textContent='Aún no has hecho ninguna consulta.';
 for(const [time,q,s] of queries){
  const block=document.createElement('div'),title=document.createElement('b'),info=document.createElement('small');
  block.className='event';title.textContent=time+' · '+q;info.textContent=s;block.append(title,info);events.append(block)
 }
}
$('#clear').onclick=()=>{queries.length=0;archive();$('#feedback').textContent='Consultas borradas.'};
$('#sessions').onchange=selectSeries;$('#histMetric').onchange=drawHistory;
$('#reload').onclick=async()=>{const b=$('#reload');b.disabled=true;b.textContent='Actualizando…';try{await sync();archive()}finally{b.disabled=false;b.textContent='Actualizar'}};
function tab(name){
 all('main>section').forEach(e=>e.hidden=e.id!==name);
 all('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===name));
 if(name==='history')archive();
 if(name==='monitor'){render();if(typeof refresh==='function')refresh()}
 window.scrollTo(0,0)
}
all('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
window.addEventListener('resize',drawHistory);
function pdf(rows,key){
 const num=x=>Number.isFinite(x)?x.toFixed(2):'--';
 let body='';
 const text=(x,y,n,s)=>{
  const str=s.replace(/[()\\]/g,'').replace(/[^\x20-\xff]/g,' ');
  body+='BT /F1 '+n+' Tf '+x+' '+y+' Td ('+str+') Tj ET\n'
 };
 const vals=rows.map(d=>d[key]).filter(Number.isFinite);
 body+='0.06 0.16 0.23 rg\n';
 text(36,793,13,'SEER   /   X250     +     GROUND STATION');
 text(36,749,22,'Registro compartido de banco');
 text(36,717,11,iso(rows[0])+'   -   '+iso(rows.at(-1))+'    UTC');
 text(36,685,13,fields[key].join('   /   ')+'     -     '+rows.length+' registros');
 if(vals.length){
  const lo=Math.min(...vals),hi=Math.max(...vals),span=Math.max(0.1,hi-lo);
  const x=d=>68+480*(d.unix_s-rows[0].unix_s)/Math.max(1,rows.at(-1).unix_s-rows[0].unix_s);
  const y=d=>448+170*(d[key]-lo)/span;
  for(let i=0;i<5;i++){
   text(25,445+i*42.5,9,num(lo+i*span/4));
   body+='0.83 0.86 0.89 RG 0.5 w 68 '+(448+42.5*i)+' m 550 '+(448+42.5*i)+' l S\n'
  }
  body+='0.86 0.29 0.09 RG 1.2 w\n';
  let prev;
  for(const d of rows){
   if(!Number.isFinite(d[key])){prev=null;continue}
   const start=prev&&d.unix_s-prev.unix_s<5?prev:d;
   body+=x(start).toFixed(2)+' '+y(start).toFixed(2)+' m '+(x(d)+0.3).toFixed(2)+' '+y(d).toFixed(2)+' l S\n';prev=d
  }
  text(68,425,10,iso(rows[0]).slice(11,19));text(489,425,10,iso(rows.at(-1)).slice(11,19)+' UTC')
 }else text(36,510,12,'Sin muestras válidas para esta magnitud.');
 ['Magnitud','Válidas','Mínimo','Media','Máximo'].forEach((label,i)=>text([36,216,300,390,480][i],376,12,label));
 Object.keys(fields).filter(k=>k in rows[0]).forEach((k,i)=>{
  const a=rows.map(d=>d[k]).filter(Number.isFinite);
  [fields[k].join(' / '),String(a.length),num(Math.min(...a)),num(a.reduce((s,n)=>s+n,0)/a.length),num(Math.max(...a))].forEach((v,j)=>text([36,216,300,390,480][j],345-i*25,11,v))
 });
 text(36,152,11,'Medias calculadas sobre lecturas válidas. Las muestras ausentes no cuentan como ceros.');
 text(36,128,11,'Datos de esta pestaña. El tiempo de red corresponde al enlace entre el portátil y la Raspberry.');
 text(36,80,10,'SEER   /   Salesianos Atocha     -     Banco sin actuación de motores');
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Length '+body.length+' >>\nstream\n'+body+'endstream'];
 let s='%PDF-1.4\n',offsets=[];
 objs.forEach((v,i)=>{offsets.push(s.length);s+=(i+1)+' 0 obj\n'+v+'\nendobj\n'});
 const index=s.length;s+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+index+'\n%%EOF\n';
 return new Blob([Uint8Array.from(s,c=>c.charCodeAt(0))],{type:'application/pdf'})
}
for(const type of ['pdf','csv','jsonl'])$('#'+type).onclick=()=>{
 if(!historyData.length)return;
 const rows=historyData.map(d=>({utc:iso(d),...d})),keys=Object.keys(rows[0]);
 const blob=type==='pdf'?pdf(rows,$('#histMetric').value):type==='csv'?new Blob([keys.join(',')+'\r\n'+rows.map(d=>keys.map(k=>d[k]??'').join(',')).join('\r\n')],{type:'text/csv'}):new Blob([rows.map(d=>JSON.stringify(d)).join('\n')+'\n'],{type:'application/x-ndjson'});
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='SEER_'+('rtt_ms' in rows[0]?'Red':'Pi')+'_'+rows[0].utc.replace(/[:.]/g,'-')+'.'+type;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
};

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
  const started=performance.now();
  const response=await fetch('https://seer-x250-banco.antiqueguild5.chatgpt.site/stream?clock=1',{cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(6000):undefined});
  if(response.status===204)throw Error('empty');
  if(!response.ok)throw Error('network');
  const b=new Uint8Array(await response.arrayBuffer());
  let raw;
  try{raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))}catch{throw Error('link')}
  const [piRows,netRows]=JSON.parse(new TextDecoder().decode(raw));
  const samples=piRows.map(([unix_s,temp_C,cpu_pct,ram_pct,wifi_dBm,consulta_ms,flags,disk_free_GiB])=>({unix_s,temp_C,cpu_pct,ram_pct,wifi_dBm,consulta_ms,flags,disk_free_GiB}));
  const net=netRows.map(([unix_s,rtt_ms])=>({unix_s,rtt_ms}));
  const latest=samples.at(-1).unix_s;
  const serverMs=Number(response.headers.get('X-Seer-Time'))||Date.parse(response.headers.get('Date'));
  if(!Number.isFinite(serverMs))throw Error('clock');
  const age=(serverMs+performance.now()-started)/1000-latest;
  const live=age>=-5&&age<25;
  data={samples,net,ts:serverMs/1000,live,msg:'Sesión sin actualizar'};
  lastGood=performance.now()-Math.max(0,age)*1000;collect();msg.textContent=live?'Datos de banco · Actualización cada 8–10 s':'Último registro · '+new Date(latest*1000).toLocaleString('es-ES')+' · Sin conexión en directo';
 }catch(e){
  const link=e.message==='link';data={msg:link?'Acceso limitado':'Sin datos recientes'};
  msg.textContent=link?'Para ver la telemetría, abre el enlace completo de Dani.':e.message==='clock'?'No se pudo verificar la hora del servidor. Actualiza la página.':'Esperando una sesión compartida de la Raspberry…';
 }finally{busy=false;render()}
}
function clock(){
 $('#clock').textContent=ts(Date.now());
 if(data.live&&(!active())){data.live=false;data.msg='Sesión sin actualizar';msg.textContent='Última lectura · '+new Date(data.samples.at(-1).unix_s*1000).toLocaleString('es-ES');render()}
}
clock();setInterval(clock,1000);sync();setInterval(()=>{if(!document.hidden)sync()},8500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){clock();sync()}});
window.addEventListener('resize',render);
window.addEventListener('hashchange',()=>location.reload());
