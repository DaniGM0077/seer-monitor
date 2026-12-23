'use strict';
(()=>{
const local=location.hostname==='127.0.0.1'||location.hostname==='localhost';
const live=local&&location.port==='8768';
const by=k=>document.getElementById('fc'+k);
const nav=document.createElement('button');nav.textContent='MAVLink';nav.dataset.tab='fc';
document.querySelector('nav').append(nav);
const area=document.createElement('section');area.id='fc';area.hidden=true;
document.querySelector('main').insertBefore(area,document.querySelector('footer'));
area.innerHTML=`
<div class="intro"><div><div class="eyebrow">MAVLINK / SOLO LECTURA</div><h1>Controladora</h1></div>
<div class="labBar"><button id="fcLive" class="outline">Directo local</button>
<label class="outline">Abrir fc.jsonl<input type="file" id="fcFile" accept=".jsonl" hidden></label>
<button id="fcCsv" class="outline">CSV de la ventana</button></div></div>
<p class="fcIntro"><strong>MAVLink</strong> es el protocolo que usa la controladora para comunicar al panel la orientación del dron, su altura y el estado de la batería. En SEER lo usamos para comprobar en el simulador las mismas gráficas y el modelo 3D que utilizaremos al conectar la MicoAir.</p>
<div id="fcInfo" role="status" class="tag"></div>
<div class="grid" style="margin-top:16px">
<article><div class="title"><h2>Actitud · SEER X250</h2><span id="fcState" class="mini"></span></div>
<canvas id="fcModel" style="width:100%;height:315px;display:block" aria-label="Orientación estimada"></canvas>
<p id="fcHint"></p><small>Vista ilustrativa. El eje rojo indica el frente supuesto del CAD (+X). Falta verificar la orientación de montaje.</small></article>
<article><h2>Telemetría</h2><div id="fcValues"></div>
<p id="fcWarn"></p></article></div>
<article style="margin-top:16px"><div class="title"><select id="fcMetric" aria-label="Serie temporal"></select><span id="fcTime" class="mini"></span></div>
<div class="plot"><canvas id="fcPlot"></canvas></div><div class="legend" id="fcStats"></div>
<div id="fcReplay" hidden><input style="width:100%;accent-color:var(--mint)" type="range" min="0" value="0" id="fcSeek" aria-label="Posición en el registro"><button class="primary" id="fcPlay">Reproducir</button> <button class="outline" id="fcStart">Inicio</button></div></article>
<p style="margin:15px 0">La altura es relativa al origen de la controladora. No es la distancia al suelo. Un guion indica dato ausente o caducado.</p>`;
const labels={roll_deg:['Balanceo','°'],pitch_deg:['Cabeceo','°'],yaw_deg:['Guiñada','°'],relative_m:['Altura relativa','m'],voltage_V:['Tensión','V'],current_A:['Corriente','A'],remaining_pct:['Batería','%']};
const names=Object.keys(labels);
const values=names.map(k=>{
 const div=document.createElement('div');div.className='row';div.textContent=labels[k][0];const b=document.createElement('b');div.append(b);by('Values').append(div);
 by('Metric').add(new Option(labels[k].join(' · '),k));return b
});
let rows=[],idx=0,play=null,version=0,incoming=live,issue='',model=null,busy=false;
by('Live').hidden=!live;
function init(){
 const T=window.THREE;
 if(!T||!window.piezas)return null;
 const canvas=by('Model'),renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 const scene=new T.Scene(),group=new T.Group(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,2500);
 cam.up.set(0,0,1);cam.position.set(530,-780,540);cam.lookAt(0,0,0);
 const decode=(b,Type)=>new Type(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer);
 const mats=[0x949eaa,0x76828b,0xf56626,0xaab3bd,0x525b65,0x27625d,0xc17b35].map(color=>new T.MeshStandardMaterial({color,side:T.DoubleSide}));
 for(const [,g,v,f,,c] of window.piezas){
  if(g===7)continue;
  const geo=new T.BufferGeometry();
  geo.setIndex(new T.BufferAttribute(decode(f,Uint16Array),1));
  geo.setAttribute('position',new T.BufferAttribute(Float32Array.from(decode(v,Int16Array),n=>n/100),3));
  geo.computeVertexNormals();group.add(new T.Mesh(geo,mats[c]))
 }
 const bounds=new T.Box3().setFromObject(group),center=bounds.getCenter(new T.Vector3());
 const radius=bounds.getSize(new T.Vector3()).length()/2;
 group.position.copy(center).multiplyScalar(-1);
 const pivot=new T.Group();pivot.add(group);scene.add(pivot);
 pivot.add(new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(0,0,55),radius*.64,0xff603a,25,14));
 const grid=new T.GridHelper(radius*2,12,0x60828b,0x283941);grid.rotation.x=Math.PI/2;grid.position.z=-radius*.42;scene.add(grid);
 scene.add(new T.HemisphereLight(0xffffff,0x90adce,2));
 const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(100,-250,480);scene.add(sun);
 renderer.setPixelRatio(Math.min(2,devicePixelRatio));
 let size='';
 return r=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  if(size!==w+'x'+h){
   size=w+'x'+h;renderer.setSize(w,h,false);
   cam.top=radius*Math.max(.83,h/w);cam.bottom=-cam.top;cam.right=cam.top*w/h;cam.left=-cam.right;cam.updateProjectionMatrix()
  }
  // Body FRD and NED to the drawing coordinates X forward, Y left, Z up.
  const rad=Math.PI/180;
  pivot.rotation.set(r.roll_deg*rad,-r.pitch_deg*rad,-r.yaw_deg*rad,'ZYX');
  renderer.render(scene,cam)
 }
}
function stop(){clearInterval(play);play=null;by('Play').textContent='Reproducir'}
function paint(){
 if(area.hidden)return;
 const r=rows[idx],ok=r?.linked===true,att=ok&&names.slice(0,3).every(k=>Number.isFinite(r[k]));
 by('Info').textContent=issue||(r?(incoming?'DIRECTO LOCAL':'REPRODUCCIÓN')+' · '+(r.source==='sitl'?'SITL / SIMULACIÓN · Quad genérico':'ENTRADA EXTERNA / ORIGEN SIN VERIFICAR')+' · SYS '+r.sysid:live?'Esperando mensajes MAVLink…':'Abre un archivo fc.jsonl de Ground para reproducir una sesión. El archivo se lee solo en tu navegador. El directo está disponible en el panel local.');
 by('State').textContent=!ok?'Sin enlace':r.armed===true?'Armado':r.armed===false?'Desarmado':'Estado desconocido';
 by('Time').textContent=r?'T + '+fmt(r.t_s,2)+' s · '+r.utc:'';
 by('Model').hidden=!att;
 by('Hint').textContent=att?'Orientación MAVLink · ATTITUDE':'Sin actitud vigente. Modelo oculto.';
 if(att){
  try{model=model||init();if(model)model(r);else throw Error()}catch{by('Hint').textContent='3D no disponible. Las cifras siguen visibles.'}
 }
 values.forEach((v,i)=>{const k=names[i];v.textContent=ok&&Number.isFinite(r[k])?fmt(r[k],3)+' '+labels[k][1]:'—'});
 by('Warn').textContent=!ok?'Sin HEARTBEAT reciente.':!att?'Actitud ausente o caducada.':!Number.isFinite(r.voltage_V)?'Sin tensión válida.':'HEARTBEAT · '+fmt(r.HEARTBEAT_age_s,2)+' s desde la recepción';
 by('Replay').hidden=incoming||!r;by('Seek').max=Math.max(0,rows.length-1);by('Seek').value=idx;
 by('Csv').disabled=!r;
 const key=by('Metric').value,windowRows=rows.slice(Math.max(0,idx-149),idx+1);
 draw(by('Plot'),by('Stats'),windowRows.map(p=>({unix_s:Date.parse(p.utc)/1000,[key]:p.linked?p[key]:null})),key)
}
async function poll(){
 if(!incoming||area.hidden||busy)return;
 const token=version;busy=true;
 try{
  const res=await fetch('/fc',{cache:'no-store',signal:AbortSignal.timeout(1100)});
  if(!res.ok)throw Error();
  const next=await res.json();if(token!==version)return;
  rows=next;idx=Math.max(0,rows.length-1);issue=''
 }catch{if(token===version){rows=[];idx=0;issue='Servidor local desconectado. Se han retirado las lecturas.'}}
 finally{busy=false;paint()}
}
by('Live').onclick=()=>{stop();version++;rows=[];idx=0;incoming=true;issue='';paint();poll()};
by('File').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;e.target.value='';
 stop();const token=++version;incoming=false;rows=[];idx=0;issue='Leyendo registro…';paint();
 try{
  if(file.size>25000000)throw Error();
  const text=await file.text();if(token!==version)return;
  const list=text.trim().split(/\r?\n/).map(s=>JSON.parse(s));
  if(!list.every((p,i)=>p.schema===1&&['sitl','external'].includes(p.source)&&p.source===list[0].source&&p.sysid===list[0].sysid&&Number.isInteger(p.sysid)&&typeof p.linked==='boolean'&&Number.isFinite(p.t_s)&&(!i||p.t_s>list[i-1].t_s)&&typeof p.utc==='string'&&/^\d{4}-/.test(p.utc)&&Number.isFinite(Date.parse(p.utc))&&names.every(k=>p[k]==null||Number.isFinite(p[k]))))throw Error();
  rows=list;idx=Math.max(0,list.findIndex(p=>p.linked&&Number.isFinite(p.roll_deg)));issue=''
 }catch{if(token===version)issue='Registro incompatible. Abre fc.jsonl de Ground v1.'}
 paint()
};
by('Play').onclick=()=>{
 if(play)return stop();
 if(idx===rows.length-1)idx=0;
 const start=performance.now(),t=rows[idx].t_s;by('Play').textContent='Pausar';
 play=setInterval(()=>{while(idx+1<rows.length&&rows[idx+1].t_s<=t+(performance.now()-start)/1000)idx++;paint();if(idx===rows.length-1)stop()},100)
};
by('Seek').oninput=e=>{stop();idx=Number(e.target.value);paint()};
by('Start').onclick=()=>{stop();idx=0;paint()};
by('Metric').onchange=paint;
by('Csv').onclick=()=>{
 const cols=['source','sysid','t_s','linked',...names];
 const text=[cols,...rows.slice(Math.max(0,idx-149),idx+1).map(p=>cols.map(k=>p[k]??''))].map(a=>a.join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));a.download='MAVLink_'+rows[0].source+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
};
nav.onclick=()=>tab('fc');
new MutationObserver(()=>{if(area.hidden)stop();else{paint();poll()}}).observe(area,{attributes:true,attributeFilter:['hidden']});
window.addEventListener('load',paint);window.addEventListener('resize',paint);setInterval(poll,250);
if(new URLSearchParams(location.search).has('mavlink')){
 nav.click();
 if(local&&location.port==='8769'){
  fetch('/fc-record').then(r=>{if(!r.ok)throw Error();return r.blob()})
   .then(f=>{if(!version)by('File').onchange({target:{files:[f]}})})
   .catch(()=>{issue='No se pudo cargar la grabación local.';paint()})
 }
}
})();
