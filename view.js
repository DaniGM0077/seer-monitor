// Cada pieza tiene referencia, nombre y función. El orden corresponde a los grupos del visor.
const partes=[
['P01','Placa inferior','Recibe las raíces de los cuatro brazos y las uniones de los patines. En la v90, el apoyo del condensador se imprime aparte.'],
['P02 · P06','Placa superior','Cuatro postes de 20 mm sostienen la placa sobre el bastidor. El hueco central deja acceso al equipo de a bordo.'],
['P11','Patines','Los dos patines dejan espacio bajo el chasis para la batería y el sensor. En la v90, la separación de diseño con las raíces de los brazos es de 1,204 mm.'],
['P09','Brazos','Cuatro brazos unen la placa inferior con los motores. Entre dos ejes de motor opuestos hay 250 mm.'],
['E20 · E21','Motores y hélices','El diseño combina cuatro motores EMAX ECO III 2207 de 1700 KV con hélices tripala HQ V1S. La vista separa cada hélice de su motor.'],
['E01 · E02','Electrónica','La MicoAir743 V2 se encarga del control de vuelo. La Raspberry Pi 5 de 4 GB se destina a la comunicación y al procesamiento de órdenes. El enlace físico está pendiente de comprobación.'],
['P08A · P08B','Soporte óptico','El portador y el bisel alojan el MTF-02P orientado hacia el suelo. La cámara mide el movimiento del patrón y el telémetro mide distancia. El visor muestra las piezas del soporte.'],
['P18 · P19','Guarda lateral','La variante B añade el aro y cuatro separadores. El modelo deja 5 mm radiales respecto al barrido nominal. El aro deja abiertas las caras superior e inferior.'],
['E22','Batería','El volumen reservado para la batería queda bajo la placa, entre los dos patines. En la revisión v90 se estudió el recorrido de los conectores para poder extraerla.']
];
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const stage=$('#stage'),canvas=$('#model'),spread={},hint=$('#piece').textContent;
let chosen=-1,amount=0,goal=0,guard=false,refresh=()=>{},reset=()=>{},focusPiece=()=>{};

const motors=['+X / +Y','−X / +Y','−X / −Y','+X / −Y'];
const devices={
 E02:['Raspberry Pi 5','Temperatura, CPU y RAM de la placa'],
 E03:['Refrigeración de la Pi','Sin lectura de RPM. La temperatura del procesador es una medida independiente.'],
 E01a:['Controladora MicoAir743 V2','Sin integrar. No se reciben datos de actitud ni estado de armado.'],
 E01:['Variador AM32 55A','Sin telemetría del variador. Corriente y temperatura no disponibles.'],
 E22:['Batería de vuelo','Desconectada en banco. Sin medida de tensión ni carga.'],
 MTF:['MicoAir MTF-02P','Soporte óptico P08. Sensor fuera del banco, sin altura ni flujo óptico.'],
 E06:['Módulo E06','Sin enlace de datos. Identificación del módulo pendiente de confirmar.'],
 E07:['Módulo E07','Sin enlace de datos. Identificación del módulo pendiente de confirmar.']
};
motors.forEach((v,i)=>devices['motor'+i]=['Motor '+String.fromCharCode(65+i)+' · '+v,'EMAX ECO III 2207 · Sin telemetría de RPM, corriente ni temperatura. Letra del visor, sin asignación al ESC.']);
const device=$('#device');
for(const [id,[name]] of Object.entries(devices))device.add(new Option(name,id));
function key(id,g,d){
 if(g===4)return 'motor'+(d.x>0?(d.y>0?0:3):(d.y>0?1:2));
 if(g===6)return 'MTF';
 return devices[id]?id:'p'+g
}
function details(){
 if(chosen===-1)return;
 const item=devices[chosen],pi=chosen==='E02',fan=chosen==='E03';
 const live=active(),last=live?data.samples.at(-1):null;
 $('#partTitle').textContent=item?item[0]:partes[Number(chosen.slice(1))][1];
 $('#partStatus').textContent=pi?(live?'En directo · '+ts(last.unix_s*1000):'Sin lectura reciente de la Pi'):item?item[1]:partes[Number(chosen.slice(1))][2];
 $('#partStatus').classList.toggle('ok',pi&&live);
 const values=$('#partValues');values.replaceChildren();
 if((pi||fan)&&live){
  for(const k of (pi?['temp_C','cpu_pct','ram_pct','wifi_dBm']:['temp_C'])){
   const btn=document.createElement('button');btn.textContent=fields[k][0]+' '+measurement(k,last[k]);btn.onclick=()=>$('#m_'+k).click();values.append(btn);
  }
  if(pi){const hint=document.createElement('span');hint.textContent=last.flags==null?'Sin diagnóstico':last.flags===0?'Sin avisos':'Avisos · 0x'+last.flags.toString(16);values.append(hint)}
 }
}
function closePanel(){chosen=-1;device.value='';$('#telecard').hidden=true;$('#piece').hidden=false;$('#piece').textContent=hint;refresh()}
function choose(i){
 if(!i||chosen===i){closePanel();return}
 chosen=i;device.value=devices[i]?i:'';$('#piece').hidden=true;$('#telecard').hidden=false;details();focusPiece(i)
}
device.onchange=()=>choose(device.value);
$('#leave').onclick=closePanel;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePanel()});
function viewer(){
 const T=THREE,renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true}),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,2200);
 const V=T.Vector3,ray=new T.Raycaster(),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 camera.up.set(0,0,1);renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const root=new T.Group();scene.add(root);
 const colors=[0x949eaa,0x76828b,0xf56626,0xaab3bd,0x525b65,0x27625d,0xc17b35];
 const decode=(b,Type)=>new Type(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer);
 const meshes=piezas.map(([id,g,v,f,d,c])=>{
 let geo=new T.BufferGeometry();geo.setIndex(new T.BufferAttribute(decode(f,Uint16Array),1));
 geo.setAttribute('position',new T.BufferAttribute(Float32Array.from(decode(v,Int16Array),n=>n/100),3));
 const bounds=geo.attributes.position.array;geo=geo.toNonIndexed();geo.computeVertexNormals();geo.computeBoundingBox();
 const mat=new T.MeshStandardMaterial({color:colors[c],metalness:c===3?.48:.12,roughness:.5,side:T.DoubleSide});
 const obj=new T.Mesh(geo,mat);obj.userData={id,g,bounds,d:new V(...d),c};obj.userData.key=key(id,g,obj.userData.d);obj.castShadow=obj.receiveShadow=true;root.add(obj);return obj;
 });
 scene.add(new T.HemisphereLight(0xfffcf6,0xe6edf7,1.8));
 function light(x,y,z,n,color){const a=new T.DirectionalLight(color,n);a.position.set(x,y,z);scene.add(a);return a}
 const sun=light(-120,-95,650,2.4,0xfff9f1);light(100,300,200,2.2,0xe0ecff);light(340,-70,50,.9,0xffffff);
 sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-320,right:320,top:320,bottom:-320,near:1,far:1200});sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.28;sun.shadow.bias=-.0002;sun.shadow.radius=4;
 const ground=new T.Mesh(new T.PlaneGeometry(2000,2000),new T.ShadowMaterial({opacity:.07}));ground.receiveShadow=true;scene.add(ground);
 const presets=[[.36,.53],[0,Math.PI/2-.0001],[Math.PI/2,0],[0,-Math.PI/2+.0001]];
 let [yaw,elev]=presets[0],ty=yaw,te=elev,zoom=1,tz=1,selected=meshes.map(()=>0),w,h,frame=0,hover=-1,moved=false,down=null;
 let plateHidden=false;
 const plate=$('#plate');
 function setPlate(hidden){
   plateHidden=hidden;
   plate.textContent=hidden?'Poner placa':'Quitar placa';
   plate.title=(hidden?'Mostrar':'Ocultar')+' la placa superior P02';
   plate.classList.toggle('removed',hidden);
   if(hidden&&chosen==='p1')closePanel();
   hover=-1;invalidate();
 }
 plate.onclick=()=>setPlate(!plateHidden);
 const pins=[];
 for(const o of meshes){
  const {id,key:k}=o.userData;
  if(!['E02','E20'].includes(id)||pins.some(p=>p.k===k))continue;
  const b=document.createElement('button');b.className='pin';b.textContent=id==='E02'?'Pi':String.fromCharCode(65+Number(k.at(-1)));b.title=devices[k][0];b.setAttribute('aria-label',b.title);b.onclick=()=>choose(k);stage.append(b);
  pins.push({b,o,k,pos:o.geometry.boundingBox.getCenter(new V())});
 }
 function invalidate(){if(!frame)frame=requestAnimationFrame(draw)}
 function draw(){
  frame=0;if(!w||!h)return;let anim=false;
  function tick(a,b){if(reduced||Math.abs(a-b)<.001)return b;anim=true;return a+(b-a)*.16}
  yaw=tick(yaw,ty);elev=tick(elev,te);zoom=tick(zoom,tz);amount=tick(amount,goal);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const dir=new V(Math.sin(yaw)*Math.cos(elev),-Math.cos(yaw)*Math.cos(elev),Math.sin(elev));
  const ux=new V(Math.cos(yaw),Math.sin(yaw),0),uy=new V().crossVectors(dir,ux);
  meshes.forEach((o,j)=>{
   const {g,d,c}=o.userData;o.visible=(g!==7||guard)&&!(plateHidden&&o.userData.id==='P02');
   if(!o.visible){selected[j]=0;return}
   selected[j]=tick(selected[j],chosen===o.userData.key?1:0);
   const v=selected[j];o.position.copy(d).multiplyScalar(amount+(1-amount)*v*.78);
   if(g===0)o.position.z=-v*30;
   o.material.color.setHex(colors[c]).lerp(new T.Color(0xff5620),v*.95+(1-v)*(hover===o.userData.key?.44:0));
   const verts=o.userData.bounds,ox=o.position.dot(ux),oy=o.position.dot(uy);
   for(let j=0;j<verts.length;j+=3){
    const x=verts[j]*ux.x+verts[j+1]*ux.y+ox,y=verts[j]*uy.x+verts[j+1]*uy.y+verts[j+2]*uy.z+oy;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)
   }
  });
  const center=ux.clone().multiplyScalar((maxX+minX)/2).addScaledVector(uy,(maxY+minY)/2);
  camera.position.copy(center).addScaledVector(dir,900);camera.lookAt(center);
  const span=Math.max((maxX-minX)*h/w,maxY-minY )*1.14/zoom;
  camera.top=span/2;camera.bottom=-span/2;camera.right=span*w/h/2;camera.left=-camera.right;camera.updateProjectionMatrix();
  ground.visible=elev>.12&&elev<1.17&&amount<.01&&chosen===-1;ground.position.z=-102.5;
  renderer.render(scene,camera);
  const occupied=[];
  for(const {b,o,pos} of pins){
   const a=pos.clone().add(o.position).project(camera),x=(1+a.x)*w/2+17,y=(1-a.y)*h/2-13;
   b.hidden=chosen!==-1||down!==null||x<12||x>w-13||y<13||y>h-12||occupied.some(([u,v])=>Math.hypot(u-x,v-y)<48);
   if(!b.hidden){b.style.left=x+'px';b.style.top=y+'px';occupied.push([x,y])}
  }
  if(anim)invalidate()
 }
 function resize(){w=stage.clientWidth;h=stage.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);invalidate()}
 new ResizeObserver(resize).observe(stage);refresh=resize;
 function view(i){if(i>=0){[ty,te]=presets[i];yaw=ty+Math.atan2(Math.sin(yaw-ty),Math.cos(yaw-ty));tz=1}all('[data-v]').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));invalidate()}
 all('[data-v]').forEach((b,j)=>b.onclick=()=>view(j));
 function expand(x){goal=x;spread.value=x*100;$('#explode').innerHTML=x?'Montar <span>−</span>':'Despiece <span>＋</span>';invalidate()}
 $('#explode').onclick=()=>{closePanel();expand(goal?0:1)};
 spread.oninput=()=>{expand(+spread.value/100);};
 reset=()=>{setPlate(false);guard=false;hover=-1;closePanel();expand(0);view(0)};$('#reset').onclick=reset;
 focusPiece=i=>{hover=-1;invalidate()};
 function scale(n){tz=T.MathUtils.clamp(tz*n,.55,2.5);invalidate()}
 canvas.onwheel=e=>{if(e.ctrlKey){e.preventDefault();scale(e.deltaY<0?1.12:1/1.12)}};
 function hit(e){
 const r=canvas.getBoundingClientRect();ray.setFromCamera({x:(e.clientX-r.left)/w*2-1,y:1-(e.clientY-r.top)/h*2},camera);
 return ray.intersectObjects(meshes.filter(m=>m.visible),false)[0]?.object.userData.key??-1
 }
 function rotate(dx,dy){ty-=dx*.008;te=T.MathUtils.clamp(te+dy*.008,-1.5706,1.5706);view(-1)}
 canvas.onpointerdown=e=>{if(!e.isPrimary)return;canvas.setPointerCapture(e.pointerId);down=[e.clientX,e.clientY];hover=-1;moved=false;invalidate()};
 canvas.onpointermove=e=>{
 if(!e.isPrimary)return;
 if(down){let dx=e.clientX-down[0],dy=e.clientY-down[1];if(Math.abs(dx)+Math.abs(dy)>4||moved){rotate(dx,dy);down=[e.clientX,e.clientY];moved=true}}
 else if(e.pointerType==='mouse'){const g=hit(e);if(hover!==g){hover=g;canvas.style.cursor=g===-1?'grab':'pointer';invalidate()}}
 };
 canvas.onpointerleave=()=>{hover=-1;invalidate()};
 canvas.onpointerup=e=>{if(!down||!e.isPrimary)return;down=null;if(!moved){const g=hit(e);if(g!==-1)choose(g);else closePanel()}invalidate()};
 canvas.onpointercancel=()=>{down=null;invalidate()};
 canvas.onkeydown=e=>{const d={ArrowLeft:[-18,0],ArrowRight:[18,0],ArrowUp:[0,18],ArrowDown:[0,-18]}[e.key];if(d){e.preventDefault();rotate(...d)}};
 resize()
}
try{viewer()}catch(error){console.warn(error);$('#plate').hidden=true;$('#fallback').hidden=false;canvas.hidden=true;$('.controls').hidden=true;$('#piece').textContent='Vista fija · WebGL no disponible'}