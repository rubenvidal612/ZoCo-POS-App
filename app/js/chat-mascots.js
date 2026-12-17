const THEMES = Object.freeze([
 ['classic','ZoCo original'],['azul','Azul brillante'],['pin','PIN oscuro'],['verde','Verde clásico'],['terminal','Terminal']
]);
export function validChatTheme(value) { return THEMES.some(([id])=>id===value) ? value : 'classic'; }
export function getChatTheme(key) { try {return validChatTheme(localStorage.getItem(key));} catch {return 'classic';} }
const THEME_IMAGES = Object.freeze({
 classic:'/assets/landing-3/zoco-z.svg', azul:'/assets/retro-chat/retro-01.png',
 pin:'/assets/retro-chat/tema-pin.png', verde:'/assets/retro-chat/retro-02.png',
 terminal:'/assets/retro-chat/tema-terminal.png'
});
function themeSample(id,full=false){
 const icon=THEME_IMAGES[id];
 return `<div class="zct-sample ${full?'zct-sample-full':''}" data-zct-theme="${id}" aria-hidden="true">
  <div class="zct-sample-bar"><img src="${icon}" alt="">Asistente ZoCo<span>···</span></div>
  <div class="zct-sample-messages">
    <div class="zct-sample-message user"><span class="zct-sample-copy"><b class="zct-sample-name">Tú</b>¿Cómo van mis ventas?</span></div>
    <div class="zct-sample-message assistant"><img class="zct-sample-avatar" src="${icon}" alt=""><span class="zct-sample-copy"><b class="zct-sample-name">ZoCo</b>Hoy llevas 5 ventas.</span></div>
    ${full?'':`<div class="zct-sample-message user"><span class="zct-sample-copy"><b class="zct-sample-name">Tú</b>¿Qué destaco hoy?</span></div>
    <div class="zct-sample-message assistant"><img class="zct-sample-avatar" src="${icon}" alt=""><span class="zct-sample-copy"><b class="zct-sample-name">ZoCo</b>Pon los tenis al frente.</span></div>`}
  </div>
  <div class="zct-sample-input"><span>Escribe tu pregunta…</span><b>${full?'Enviar':'➤'}</b></div>
 </div>`;
}
const COLORS=['#ff8c12','#34cbd0','#9059ea','#ffcf44','#ff7463','#254a8f','#72dbad','#985d3c','#f4f5fb','#4aaeff','#9cd643'];
const SHAPES=['classic','orb','visor','pixel','bee','bolt','ship','coco','moka'];
export const CHAT_MASCOTS = Object.freeze([
 ['Clásico',8,1,0,0],['Bolita Z',0,0,0,0],['Visor',1,0,0,0],['Pixel',2,2,0,0],
 ['Bimo',3,3,0,0],['Chispa',4,3,0,0],['Nexo',5,4,0,0],['Coco',6,3,0,0],
 ['Moka',7,3,1,0]
].map(([name,color,eyes,glasses,accessory],shape)=>Object.freeze({name,color,eyes,glasses,accessory,shape})));
const RETRO = Object.freeze(['Messenger','ICQ','AIM','Netscape','Ares Galaxy','Snapchat','Napster']);
const retroIndex = (i) => i - CHAT_MASCOTS.length;
const TABS=[
 ['shape','Forma',CHAT_MASCOTS.map(x=>x.name)],
 ['eyes','Ojos',['Visor','Sonrientes','Píxel','Redondos','Puntos']],
 ['glasses','Lentes',['Sin lentes','Redondos','De sol','Cuadrados']],
 ['accessory','Accesorios',['Sin accesorio','Gorra ZoCo','Audífonos','Moño']]
];
const choice=n=>({preset:n,custom:null});
export function validChoice(saved) {
 if (!saved || !Number.isInteger(saved.preset) || saved.preset<0 || saved.preset>=CHAT_MASCOTS.length+RETRO.length) return choice(0);
 if (!saved.custom) return choice(saved.preset);
 const spec={color:COLORS.length,...Object.fromEntries(TABS.map(([k,,opts])=>[k,opts.length]))};
 const o={};
 for(const [key,len] of Object.entries(spec)) {
   const n=saved.custom[key]; if(!Number.isInteger(n)||n<0||n>=len)return choice(saved.preset);
   o[key]=n;
 }
 return {preset:saved.preset<CHAT_MASCOTS.length ? saved.preset : 1,custom:o};
}
export function getChatMascot(key) { try {return validChoice(JSON.parse(localStorage.getItem(key)));} catch {return choice(0);} }
const Z = (x,y,w) => `<image href="/assets/landing-3/zoco-z.svg" x="${x}" y="${y}" width="${w}" height="${w}"/>`;
let svgUid=0;
export function renderChatMascot(selected, place='', mood='idle') {
 const {preset,custom}=validChoice(selected);
 if(!custom && retroIndex(preset)>=0){
  const index=retroIndex(preset)+1;
  return `<span class="zcm ${place} zcm-retro-art" data-zcm-mood="${mood}" data-zcm-shape="retro-${index}" aria-hidden="true"><img src="/assets/retro-chat/retro-0${index}.png" alt="" draggable="false"></span>`;
 }
 const s=custom||CHAT_MASCOTS[preset];
 const id='zc-avatar-'+(++svgUid), body=`url(#${id}b)`, dark=`url(#${id}v)`, metal=`url(#${id}m)`, amber=`url(#${id}o)`, glow='#5ff7f0';
 const e=(cx,cy,rx,ry,fill,rest='')=>`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${rest}/>`;
 const r=(x,y,w,h,rad,fill,rest='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${fill}" ${rest}/>`;
 const p=(d,fill,rest='')=>`<path d="${d}" fill="${fill}" ${rest}/>`;
 let shell='',plate='',extras='',badge='',fy=0,light=glow;
 const type=SHAPES[s.shape];
 if(type==='classic'){
  shell=e(52,95,13,16,dark)+e(76,95,13,16,dark)+r(36,99,24,15,8,amber)+r(67,99,24,15,8,amber)+
   r(43,72,42,34,15,body)+r(31,72,13,27,7,body,'transform="rotate(19 38 78)"')+
   `<g class="zcm-arm">`+r(84,69,14,27,7,body,'transform="rotate(-22 90 75)"')+'</g>'+
   r(23,25,82,52,23,body)+e(24,51,8,11,amber)+e(104,51,8,11,amber)+r(47,19,34,10,5,amber);
  plate=r(34,33,60,37,16,dark);badge=Z(54,76,20);fy=-7;
 }else if(type==='orb'||type==='visor'||type==='moka'){
  if(type==='visor')shell=p('M64 35 V23','none','stroke="#27445e" stroke-width="4"')+e(64,22,7,7,amber);
  if(type==='moka')shell=r(62,17,4,15,2,'#a47649')+r(49,17,30,8,4,'#804928');
  shell+=e(64,69,type==='visor'?46:42,type==='visor'?33:41,body)+e(20,68,7,14,metal)+e(108,68,7,14,metal);
  plate=r(31,46,66,35,16,dark);
  if(type==='orb')badge=r(49,82,30,20,9,'#fff8')+Z(52,81,24);
 }else if(type==='pixel'){
  shell=p('M38 32 L56 20 H90 L104 33 V90 L91 106 H39 L23 93 V46Z',body)+p('M23 46 L38 32 H104 L90 46Z','#ffffff30')+p('M90 46 L104 33 V90 L91 106Z','#11113870');
  shell+=p('M26 49H91 M26 60H91 M26 78H91 M26 91H91 M41 34V99 M55 31V104 M74 31V104','none','stroke="#421669" stroke-opacity=".64" stroke-width="1.5"');
  plate=r(30,48,64,33,7,dark);light='#f7cbff';
 }else if(type==='bee'){
  shell=e(32,48,15,22,'#bdeafa','transform="rotate(-32 32 48)"')+e(96,48,15,22,'#bdeafa','transform="rotate(32 96 48)"')+p('M51 41 Q46 30 42 25 M76 41 Q81 30 86 25','none','stroke="#303044" stroke-width="5"')+e(42,25,6,6,body)+e(86,25,6,6,body)+e(64,72,39,35,body)+p('M27 74 Q65 92 101 73 L99 84 Q65 104 30 85Z','#282636');
  light='#122139';
 }else if(type==='bolt'){
  shell=p('M64 19 H94 Q101 19 97 27 L78 52 H101 Q108 52 103 59 L54 112 Q49 117 50 108 L56 77 H32 Q23 77 29 69 L58 24 Q61 19 64 19Z',body);
  light='#253043';fy=-1;
 }else if(type==='ship'){
  shell=r(61,26,6,21,3,metal)+e(64,26,7,7,'#41cfff')+e(64,72,47,33,body)+e(64,79,51,16,'#147df0')+e(64,76,49,11,'#5adfff')+e(64,73,42,8,body)+r(53,93,22,6,3,amber);
  light='#9debff';fy=-3;
 }else if(type==='coco'){
  shell=e(31,36,15,15,body)+e(97,36,15,15,body)+e(64,69,44,37,body)+e(20,69,6,12,metal)+e(108,69,6,12,metal);
  plate=r(32,47,64,37,18,metal);light='#183944';
 }
 const lx=51,rx=77,y=62+fy,stroke=`stroke="${light}" stroke-width="4" stroke-linecap="round"`;
 const eyes=[()=>r(lx-4,y-8,8,16,4,light)+r(rx-4,y-8,8,16,4,light),
   ()=>p(`M${lx-5} ${y+3}q5 -10 10 0 M${rx-5} ${y+3}q5 -10 10 0`,'none',stroke),
   ()=>p(`M${lx-6} ${y+3}v-4h3v-4h6v4h3v4 M${rx-6} ${y+3}v-4h3v-4h6v4h3v4`,'none',stroke),
   ()=>e(lx,y,8,9,'#fff')+e(rx,y,8,9,'#fff')+e(lx,y,5,6,'#182239')+e(rx,y,5,6,'#182239')+e(lx-1,y-2,1.6,1.7,'white')+e(rx-1,y-2,1.6,1.7,'white'),
   ()=>e(lx,y,5,5,light)+e(rx,y,5,5,light)][s.eyes]();
 const smile=p(`M${(lx+rx)/2-5} ${y+12}q5 5 10 0`,'none',`stroke="${light}" stroke-width="2.7" stroke-linecap="round"`);
 const blink=p(`M${lx-6} ${y}q6 3 12 0 M${rx-6} ${y}q6 3 12 0`,'none',stroke);
 const glasses=[()=>'',()=>e(lx,y,11,11,'none','stroke="#ffdc8b" stroke-width="3.5"')+e(rx,y,11,11,'none','stroke="#ffdc8b" stroke-width="3.5"')+p(`M${lx+10} ${y}H${rx-10}`,'none','stroke="#ffdc8b" stroke-width="3"'),
  ()=>r(lx-10,y-7,20,14,5,'#111b36')+r(rx-10,y-7,20,14,5,'#111b36')+p(`M${lx+8} ${y-2}H${rx-8}`,'none','stroke="#111b36" stroke-width="4"'),
  ()=>r(lx-11,y-10,22,20,4,'none','stroke="#f4c5ff" stroke-width="3"')+r(rx-11,y-10,22,20,4,'none','stroke="#f4c5ff" stroke-width="3"')][s.glasses]();
 if(s.accessory===1)extras=p('M31 42 Q33 11 65 14 Q91 14 96 39 L109 43 Q113 48 103 48 H30Z',amber)+r(48,19,32,21,8,'#fffb')+Z(52,17,23);
 if(s.accessory===2)extras=p('M24 57 Q21 15 64 15 Q106 15 104 57','none','stroke="#172238" stroke-width="6"')+r(17,53,15,25,7,'#172238')+r(96,53,15,25,7,'#172238');
 if(s.accessory===3){const by=94;extras=p(`M64 ${by} l-12 -7 q-4 -2 -4 3 v9 q0 5 4 3 Z M64 ${by} l12 -7 q4 -2 4 3 v9 q0 5 -4 3 Z`,'#d94169')+e(64,by,4,5,'#fa6b92');}
 return `<span class="zcm ${place}" data-zcm-mood="${mood}" data-zcm-shape="${type}" aria-hidden="true"><svg viewBox="0 0 128 124" focusable="false">
 <defs><radialGradient id="${id}b" cx="32%" cy="19%" r="78%"><stop stop-color="#fff" stop-opacity=".94"/><stop offset=".33" stop-color="${COLORS[s.color]}"/><stop offset=".75" stop-color="${COLORS[s.color]}"/><stop offset="1" stop-color="#172246"/></radialGradient>
 <linearGradient id="${id}v" x2=".15" y2="1"><stop stop-color="#2b4156"/><stop offset=".48" stop-color="#0a141e"/><stop offset="1" stop-color="#020810"/></linearGradient>
 <linearGradient id="${id}m" x2=".2" y2="1"><stop stop-color="#fff"/><stop offset=".72" stop-color="#e9eef7"/><stop offset="1" stop-color="#9aaac1"/></linearGradient>
 <linearGradient id="${id}o" x2=".15" y2="1"><stop stop-color="#ffc454"/><stop offset="1" stop-color="#df4b00"/></linearGradient></defs>
 ${e(64,115,38,4,'#24345420')}<g class="zcm-body">${shell}${plate}
 <g class="zcm-eyes">${eyes}</g><g class="zcm-blink">${blink}</g><g class="zcm-smile">${smile}</g>
 ${glasses}${badge}${extras}</g></svg></span>`;
}
export function animateChatMascot(node,mood) {
 if(!node)return;
 clearTimeout(node._zcmTimer);
 node.dataset.zcmMood='idle';void node.offsetWidth;
 node.dataset.zcmMood=mood;
 node._zcmTimer=setTimeout(()=>{node.dataset.zcmMood='idle';},mood==='thinking'?2100:1150);
}

export function openChatMascotPicker({get,save,getTheme,saveTheme,focus}) {
 const sheet=document.createElement('dialog');
 sheet.className='zcm-sheet';
 sheet.setAttribute('aria-labelledby','zcm-title');
 document.body.append(sheet);
 let draft=validChoice(get()), editor=false, tab='shape', beforeEditor=null;
 let panel='mascots', themeDraft=validChatTheme(getTheme?.());
 const asCustom=()=>{const {shape,color,eyes,glasses,accessory}=draft.custom||CHAT_MASCOTS[draft.preset]||CHAT_MASCOTS[1];return {shape,color,eyes,glasses,accessory};};
 const render = (target) => {
  const isRetro=!draft.custom && retroIndex(draft.preset)>=0;
  const s=draft.custom||CHAT_MASCOTS[draft.preset]||CHAT_MASCOTS[1], currentTab=TABS.find(([k])=>k===tab);
  const sections = editor?'':`<div class="zct-section-switch" aria-label="Personalización"><button type="button" data-zct-panel="mascots" aria-pressed="${panel==='mascots'}">Personajes</button><button type="button" data-zct-panel="themes" aria-pressed="${panel==='themes'}">Temas</button></div>`;
  if(panel==='themes'&&!editor){
   const name=THEMES.find(([id])=>id===themeDraft)[1];
   sheet.innerHTML=`<div class="zcm-grip"></div><header class="zcm-head"><h2 id="zcm-title">Personalizar asistente</h2><button type="button" data-zcm-close aria-label="Cerrar sin guardar">×</button></header>
    ${sections}<div class="zcm-content"><div class="zct-preview-label"><strong>${name}</strong><span>Vista previa</span></div>${themeSample(themeDraft,true)}
    <div class="zct-theme-grid" aria-label="Temas disponibles">${THEMES.slice(1).map(([id,label])=>`<button type="button" data-zct-choice="${id}" aria-pressed="${id===themeDraft}">${themeSample(id)}<strong>${label}</strong></button>`).join('')}</div><button class="zct-original" type="button" data-zct-choice="classic" aria-pressed="${themeDraft==='classic'}">ZoCo original</button>
    </div><footer class="zcm-footer"><button type="button" data-zct-save>Guardar tema</button></footer>`;
   sheet.querySelector(target||'[data-zct-panel="themes"]')?.focus({preventScroll:true});return;
  }
  sheet.innerHTML=`<div class="zcm-grip"></div>
  <header class="zcm-head">${editor?'<button type="button" data-zcm-back aria-label="Volver a los personajes">‹</button>':''}<h2 id="zcm-title">${editor?'Crea tu personaje':'Personalizar asistente'}</h2><button type="button" data-zcm-close aria-label="Cerrar sin guardar">×</button></header>
  ${sections}<div class="zcm-content"><div class="zcm-preview">${renderChatMascot(draft,'zcm-preview-art')}
  <div><strong>${isRetro?'Icono seleccionado':draft.custom?'Mi personaje':s.name}</strong>${isRetro?'':'<div class="zcm-preview-actions"><button type="button" data-zcm-motion="hello">👋 Saludar</button><button type="button" data-zcm-motion="thinking">••• Pensando</button></div>'}</div></div>
  ${editor?`<div class="zcm-tabs" aria-label="Partes del personaje">${TABS.map(([key,label])=>`<button type="button" data-zcm-tab="${key}" aria-pressed="${key===tab}">${label}</button>`).join('')}</div>
   <div class="zcm-options" aria-label="${currentTab[1]}">${currentTab[2].map((name,i)=>`<button type="button" data-zcm-part="${i}" aria-pressed="${s[tab]===i}">${renderChatMascot({...draft,custom:{...asCustom(),[tab]:i}},'zcm-card-art')}<span>${name}</span></button>`).join('')}</div>
   <strong class="zcm-color-title">Color</strong><div class="zcm-colors" aria-label="Color">${COLORS.map((color,i)=>`<button type="button" data-zcm-color="${i}" aria-label="${['Naranja','Turquesa','Morado','Amarillo','Coral','Azul marino','Menta','Café','Blanco','Azul cielo','Verde'][i]}" aria-pressed="${s.color===i}" style="--zcm-color:${color}"></button>`).join('')}</div>`:
  `<div class="zcm-options" aria-label="Personajes">${CHAT_MASCOTS.map((m,i)=>`<button type="button" data-zcm-preset="${i}" aria-pressed="${!draft.custom&&draft.preset===i}" style="--zcm-tint:${COLORS[m.color]}20">${renderChatMascot(choice(i),'zcm-card-art')}<span>${i+1}. ${m.name}</span></button>`).join('')}</div>
  <h3 class="zcm-retro-heading">Iconos retro</h3><div class="zcm-options zcm-retro-options" aria-label="Iconos retro">${RETRO.map((label,index)=>{const i=index+CHAT_MASCOTS.length;return `<button type="button" data-zcm-retro data-zcm-preset="${i}" aria-label="${label}" aria-pressed="${!draft.custom&&draft.preset===i}">${renderChatMascot(choice(i),'zcm-card-art')}</button>`;}).join('')}</div>
  <button type="button" class="zcm-create" data-zcm-create><b aria-hidden="true">＋</b> ${draft.custom?'Editar mi personaje':'Crear mi personaje'}</button>`}</div>
  <footer class="zcm-footer"><button type="button" data-zcm-save>Guardar personaje</button></footer>`;
  sheet.querySelector(target||'[data-zcm-close]')?.focus({preventScroll:true});
 };
 function redraw(target,skipScroll=false){
  const sc=sheet.querySelector('.zcm-content')?.scrollTop||0;
  render(target);
  if(!skipScroll)sheet.querySelector('.zcm-content').scrollTop=sc;
 }
 sheet.addEventListener('click',e=>{
  if(e.target===sheet){const b=sheet.getBoundingClientRect();if(e.clientX<b.left||e.clientX>=b.right||e.clientY<b.top||e.clientY>=b.bottom)sheet.close();return;}
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if('zcmClose' in d){sheet.close();return;}
  if(d.zctPanel){panel=d.zctPanel;redraw(`[data-zct-panel="${panel}"]`,true);return;}
  if(d.zctChoice){themeDraft=validChatTheme(d.zctChoice);redraw(`[data-zct-choice="${themeDraft}"]`);return;}
  if('zctSave' in d){saveTheme?.(themeDraft);sheet.close();return;}
  if('zcmSave' in d){save(validChoice(draft));sheet.close();return;}
  if(d.zcmMotion){animateChatMascot(sheet.querySelector('.zcm-preview-art'),d.zcmMotion);return;}
  if('zcmPreset' in d){draft=choice(+d.zcmPreset);redraw(`[data-zcm-preset="${d.zcmPreset}"]`);return;}
  if('zcmCreate' in d){beforeEditor=draft;editor=true;tab='shape';draft={...draft,custom:asCustom()};redraw('[data-zcm-back]',true);return;}
  if('zcmBack' in d){editor=false;draft=beforeEditor;redraw('[data-zcm-create]',true);return;}
  if(d.zcmTab){tab=d.zcmTab;redraw(`[data-zcm-tab="${tab}"]`);return;}
  if('zcmPart' in d){draft={...draft,custom:{...asCustom(),[tab]:+d.zcmPart}};redraw(`[data-zcm-part="${d.zcmPart}"]`);return;}
  if('zcmColor' in d){draft={...draft,custom:{...asCustom(),color:+d.zcmColor}};redraw(`[data-zcm-color="${d.zcmColor}"]`);}
 });
 sheet.addEventListener('close',()=>{sheet.remove();focus?.();},{once:true});
 render();sheet.showModal();sheet.querySelector('[data-zcm-close]').focus({preventScroll:true});return sheet;
}
