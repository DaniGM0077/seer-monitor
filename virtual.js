'use strict';
(()=>{
const el=id=>document.getElementById(id);
const modes=[
 ['Secuencia completa','Tres fallos consecutivos. Observa qué lecturas se mantienen y cuándo se recupera cada una.'],
 ['Referencia','Sesenta segundos con muestras nuevas y enlace continuo.'],
 ['Sensor congelado','Entre 8 y 17 s se repite la última captura de altura. La alimentación sigue actualizándose.'],
 ['Pérdida de enlace','Entre 24 y 35 s se interrumpe la recepción de todos los paquetes.'],
 ['Caída de tensión','Entre 42 y 51 s aumenta la resistencia de la fuente ficticia. Compara tensión y corriente.']
];
function simulate(mode){
 const rows=[];
 let last=null,seq=-1,changed=0;
 for(let t=0;t<=60;t++){
  const fault=(n,start,end)=>(mode===0||mode===n)&&t>=start&&t<end;
  const freeze=fault(2,8,18),drop=fault(3,24,36),sag=fault(4,42,52);
  const a=6+0.6*Math.sin(t*.4),v=12-a*(sag ? 0.30 : 0.04);
  const frame=freeze?7:t;
  const packet=drop?null:{t,frame,h:40+2*Math.sin(frame*.5),v,a};
  if(packet){
   if(packet.frame!==seq){seq=packet.frame;changed=t}
   last=packet
  }
  const age=t-last.t,live=age<7,valid=live&&last.t-changed<3;
  const state=!live?'Enlace perdido':age?'Esperando paquete':!valid?'Sensor bloqueado':last.v<10.5?'Tensión baja':'Lectura válida';
  rows.push({origen:'SIMULADO',ensayo:modes[mode][0],t_s:t,fallo:freeze?'sensor':drop?'enlace':sag?'fuente':'ninguno',
   captura:packet?.frame??null,altura_rx_cm:packet?.h??null,tension_rx_V:packet?.v??null,corriente_rx_A:packet?.a??null,
   edad_paquete_s:age,altura_visible_cm:valid?last.h:null,tension_visible_V:live?last.v:null,
   corriente_visible_A:live?last.a:null,potencia_visible_W:live?last.v*last.a:null,estado:state})
 }
 return rows
}
const series=[['altura_visible_cm','Altura','cm',37,43,'#64dfb4'],['tension_visible_V','Tensión','V',9.5,12,'#ff955b'],['corriente_visible_A','Corriente','A',5,7,'#90baff'],['potencia_visible_W','Potencia','W']];
const fmt=n=>n==null?'—':n.toLocaleString('es-ES',{maximumFractionDigits:2});
let mode=0,t=0,rows,timer;
function chart(c,[key,label,unit,min,max,color]){
 const w=c.clientWidth,h=100,d=Math.min(devicePixelRatio,2);
 c.width=w*d;c.height=h*d;
 const g=c.getContext('2d');g.scale(d,d);
 const x=s=>38+(w-43)*s/60,y=v=>25+65*(max-v)/(max-min);
 g.font='12px system-ui';g.fillStyle=color;g.fillText(label+' · '+unit,0,13);
 for(const limit of [min,max]){
  g.fillStyle='#98a7b3';g.fillText(fmt(limit),0,y(limit)+4);
  g.fillStyle='#303c48';g.fillRect(38,y(limit),w-43,1)
 }
 let prev=null;
 for(const r of rows.slice(0,t+1)){
  if(r.fallo!=='ninguno'){g.fillStyle='#ff854a16';g.fillRect(x(r.t_s),25,x(1)-38,65)}
  if(r[key]==null){prev=null;continue}
  const px=x(r.t_s),py=y(r[key]);g.fillStyle=color;g.fillRect(px-1.5,py-1.5,3,3);
  if(prev){g.strokeStyle=color;g.lineWidth=2;g.beginPath();g.moveTo(...prev);g.lineTo(px,py);g.stroke()}
  prev=[px,py]
 }
 g.fillStyle='#c2cdda';g.fillRect(x(t),22,1,71)
}
function render(){
 const row=rows[t];
 el('time').textContent=t+' / 60 s';el('scrub').value=t;
 el('phase').textContent=row.estado+(row.edad_paquete_s?' · '+row.edad_paquete_s+' s sin datos':'');
 el('phase').classList.toggle('warn',row.estado!=='Lectura válida');
 el('play').textContent=timer?'Pausar':t===60?'Repetir':t?'Continuar':'Iniciar';
 series.forEach(([key,label,unit],i)=>{
  el('tiles').children[i].querySelector('strong').textContent=fmt(row[key])+' '+unit;
  if(i<3)chart(el('graphs').children[i],series[i])
 });
 el('simevents').replaceChildren();
 for(const r of rows.slice(0,t+1)){
  if(r.estado===rows[r.t_s-1]?.estado)continue;
  const div=document.createElement('div'),b=document.createElement('b');
  b.textContent=r.t_s+' s';div.append(b,r.estado==='Lectura válida'&&r.t_s?'Lectura recuperada':r.estado);el('simevents').prepend(div)
 }
}
function stop(){clearInterval(timer);timer=null}
function start(){
 stop();if(t===60)t=0;
 timer=setInterval(()=>{if(++t===60)stop();render()},1000/Number(el('speed').value));render()
}
function select(i){
 stop();t=0;mode=i;rows=simulate(i);
 [...el('options').children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
 el('explain').textContent=modes[i][1];render()
}
modes.forEach(([name],i)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>select(i);el('options').append(b)});
series.forEach(([,label],i)=>{
 const tile=document.createElement('div');tile.append(label,document.createElement('strong'));el('tiles').append(tile);
 if(i<3){const c=document.createElement('canvas');c.setAttribute('aria-label',label+' simulada');el('graphs').append(c)}
});
el('scrub').oninput=e=>{stop();t=Number(e.target.value);render()};
el('play').onclick=()=>{if(timer){stop();render()}else start()};
el('simreset').onclick=()=>select(mode);
el('speed').onchange=()=>{if(timer)start()};
el('simcsv').onclick=()=>{
 const csv=[Object.keys(rows[0]),...rows.slice(0,t+1).map(Object.values)].map(r=>r.join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 a.download='SEER_SIMULADO_'+mode+'_'+t+'s.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
};
window.addEventListener('resize',render);
document.addEventListener('labMode',()=>{stop();render()});
select(0)
})();
