'use strict';
(()=>{
 const id=k=>document.getElementById('lab'+k);
 const shared=!!document.getElementById('sharing');
 const keys=['temp_C','cpu_pct','ram_pct','wifi_dBm','consulta_ms','disk_free_GiB'];
 const labels={...fields,disk_free_GiB:['Disco libre','GiB']};
 const valid=Number.isFinite;
 let mode='live',rows=[],index=0,metric='temp_C',origin='',error='',loading=false,sequence=0;
 let timer=null,elapsed=0,previous=0;
 const lab=id(''),buttons=[...lab.querySelectorAll('[data-mode]')];
 const stamp=r=>new Date(r.unix_s*1000).toLocaleString('es-ES');
 const measure=(r,k)=>valid(r?.[k])?fmt(r[k],2)+' '+labels[k][1]:'—';
 const currentRows=()=>mode==='replay'?rows:mode==='live'&&active()?data.samples:[];
 const fullTime=sec=>Math.floor(sec/60)+' min '+String(Math.floor(sec%60)).padStart(2,'0')+' s';
 const cards=keys.map(k=>{
  const b=document.createElement('button');b.textContent=labels[k][0];b.append(document.createElement('b'));
  b.onclick=()=>{metric=k;paint(true)};id('Metrics').append(b);return b
 });
 function pause(){
  clearInterval(timer);timer=null;
  id('Play').textContent=index===rows.length-1?'Repetir':index?'Continuar':'Reproducir'
 }
 function paint(redraw=false){
  if(lab.hidden||mode==='sim')return;
  const replay=mode==='replay',list=currentRows(),n=list.length,last=replay?index:n-1,r=list[last];
  id('Title').textContent=replay?'Grabación de la Raspberry':'Telemetría de la Raspberry';
  id('Origin').textContent=replay?origin||'ARCHIVO':shared?'DIRECTO COMPARTIDO':'DIRECTO LOCAL';
  id('Notice').textContent=replay?error||(loading?'Cargando grabación…':n?'Reproducción · '+stamp(list[0])+' — '+stamp(list[n-1]):'Abre el JSONL de una sesión de la Pi. La grabación se queda en este dispositivo.'):
   n?(shared?'Recepción compartida cada 8–10 s. Caducidad de 25 s.':'Recepción local por SSH. Caducidad de 7 s.'):
   data.offline?'Modo archivo. El directo requiere el panel local con captura activa.':
   shared?'Sin directo. Abre el enlace privado completo con la emisión activa.':'Esperando una muestra reciente de la Pi.';
  id('Controls').hidden=!replay||!n;
  id('Export').disabled=!n;
  cards.forEach((b,j)=>{
   b.lastChild.textContent=measure(r,keys[j]);b.classList.toggle('selected',keys[j]===metric);
   b.setAttribute('aria-pressed',String(keys[j]===metric))
  });
  id('Time').textContent=r?stamp(r)+' · '+(last+1)+' / '+n:'Sin muestra';
  id('Chart').textContent=labels[metric].join(' · ');
  const canvas=id('Plot');
  if(redraw||!replay){
   // La gráfica usa el tiempo de cada muestra y conserva los huecos.
   const g=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio);
   canvas.width=w*d;canvas.height=h*d;g.scale(d,d);
   const nums=list.map(x=>x[metric]).filter(valid);
   id('Stats').textContent=nums.length?'Mín '+fmt(Math.min(...nums),2)+' · Media '+fmt(nums.reduce((a,b)=>a+b,0)/nums.length,2)+' · Máx '+fmt(Math.max(...nums),2)+' · '+nums.length+' valores válidos':'Sin mediciones disponibles';
   if(nums.length){
    const lo=Math.min(...nums),hi=Math.max(...nums),span=Math.max(1,hi-lo);
    const x=r=>48+(r.unix_s-list[0].unix_s)/Math.max(.001,list[n-1].unix_s-list[0].unix_s)*(w-80);
    const y=v=>h-32-(v-lo)/span*(h-50);
    g.font='11px monospace';g.fillStyle='#a1b3c2';g.textAlign='right';
    for(let i=0;i<4;i++){
     const v=lo+span*i/3;g.fillText(fmt(v,2),42,y(v)+3);g.fillStyle='#293741';g.fillRect(48,y(v),w-80,1);g.fillStyle='#a1b3c2'
    }
    g.textAlign='center';
    const ticks=Math.min(w<470?3:6,n);
    for(let i=0;i<ticks;i++){
     const row=list[Math.round(i*(n-1)/Math.max(1,ticks-1))];
     g.fillText(ts(row.unix_s*1000),x(row),h-6)
    }
    g.strokeStyle='#68deba';g.lineWidth=1.6;g.beginPath();let prev;
    for(const row of list){
     if(!valid(row[metric])){prev=null;continue}
     const px=x(row),py=y(row[metric]);
     if(!prev||row.unix_s-prev.unix_s>5){g.moveTo(px,py);g.fillRect(px-1,py-1,2,2)}else g.lineTo(px,py);
     prev=row
    }
    g.stroke()
   }
   const jumps=list.filter(v=>v.consulta_ms>100).length;
   id('Summary').textContent=n?fullTime(list[n-1].unix_s-list[0].unix_s)+' · '+jumps+' consultas SSH > 100 ms en la ventana':'Sin datos';
   id('Next').disabled=!jumps;id('Seek').max=Math.max(0,n-1)
  }
  id('Seek').value=index;
  id('Cursor').hidden=!r||!replay;
  if(r&&replay){
   const ratio=(r.unix_s-list[0].unix_s)/Math.max(.001,list[n-1].unix_s-list[0].unix_s);
   id('Cursor').style.left=(48+ratio*(canvas.clientWidth-80))+'px'
  }
 }
 function load(source,name){
  if(!Array.isArray(source)||!source.length||source.length>50000)throw Error();
  let time=0;
  const clean=source.map(row=>{
   if(!valid(row.unix_s)||row.unix_s<=time||row.unix_s>4102444800||!keys.some(k=>valid(row[k]))||row.origen==='SIMULADO')throw Error();
   time=row.unix_s;
   const r={unix_s:time};
   for(const k of [...keys,'flags'])r[k]=valid(row[k])?row[k]:null;
   return r
  });
  rows=clean;origin=name
 }
 async function read(file){
  const turn=++sequence;pause();index=0;rows=[];origin='';error='';loading=true;paint(true);
  try{
   if(file){
    if(file.size>16000000)throw Error();
    const text=await file.text();if(turn!==sequence)return;
    load(text.split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s)),'ARCHIVO IMPORTADO · '+file.name);
    id('Sessions').value=''
   }else if(!shared){
    const sel=id('Sessions');
    if(!sel.options.length){
     const result=await get('/estado');if(turn!==sequence)return;
     const names=result.files.filter(k=>/^\d{8}T\d{6}Z$/.test(k));
     sel.replaceChildren(...names.map(k=>new Option(k+' · Pi',k)));sel.hidden=!names.length
    }
    if(sel.value){
     const source=await get('/archivo?id='+encodeURIComponent(sel.value)+'&tipo=series');
     if(turn===sequence)load(source,'ARCHIVO LOCAL · '+sel.value)
    }
   }
  }catch{if(turn===sequence)error='No se pudo leer la sesión. Usa un JSONL de la Pi con tiempos crecientes y hasta 50.000 muestras.'}
  finally{if(turn===sequence){loading=false;pause();paint(true)}}
 }
 function choose(m){
  pause();mode=m;
  for(const b of buttons)b.setAttribute('aria-pressed',String(m===b.dataset.mode));
  $('#observed').hidden=m==='sim';$('#synth').hidden=m!=='sim';id('Files').hidden=m!=='replay';
  document.dispatchEvent(new Event('labMode'));
  if(m==='replay'&&!rows.length&&!loading&&!shared)read();
  paint(true)
 }
 function seek(i){pause();index=i;pause();paint()}
 id('File').onchange=e=>{const file=e.target.files[0];if(file)read(file);e.target.value=''};
 id('Sessions').onchange=()=>read();
 id('Seek').oninput=e=>seek(Number(e.target.value));
 id('Reset').onclick=()=>seek(0);
 id('Next').onclick=()=>{
  metric='consulta_ms';
  const i=rows.findIndex((r,i)=>i>index&&r.consulta_ms>100);
  seek(i<0?rows.findIndex(r=>r.consulta_ms>100):i);paint(true)
 };
 id('Play').onclick=()=>{
  if(timer)return pause();
  if(!rows.length)return;
  if(index===rows.length-1)index=0;
  elapsed=rows[index].unix_s;previous=performance.now();id('Play').textContent='Pausar';paint();
  timer=setInterval(()=>{
   const now=performance.now();elapsed+=(now-previous)*parseFloat(id('Speed').value)/1000;previous=now;
   while(index+1<rows.length&&rows[index+1].unix_s<=elapsed)index++;
   if(index===rows.length-1)pause();
   paint()
  },100)
 };
 id('Export').onclick=()=>{
  const list=currentRows();if(!list.length)return;
  const kind=mode==='replay'?'REPRODUCCION':'DIRECTO';
  const text=[['modo','utc',...keys,'flags'],...list.map(r=>[kind,new Date(r.unix_s*1000).toISOString(),...[...keys,'flags'].map(k=>valid(r[k])?r[k]:'')])].map(r=>r.join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download='SEER_'+kind+'_'+list[0].unix_s+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 };
 for(const b of buttons)b.onclick=()=>choose(b.dataset.mode);
 new MutationObserver(()=>{
  if(lab.hidden){pause();document.dispatchEvent(new Event('labMode'))}else choose(mode)
 }).observe(lab,{attributes:true,attributeFilter:['hidden']});
 window.addEventListener('resize',()=>paint(true));
 setInterval(()=>{if(mode==='live')paint()},500);
 const route=new URLSearchParams(location.search).get('banco');
 if(['live','replay','sim'].includes(route)){mode=route;tab('lab');choose(mode)}
})();
