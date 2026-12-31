// Conservative parsing. All suggestions require explicit human confirmation.
const COLORS=['CABRA COMBINADA','ROSA PALO','ROSA PASTEL','AZUL MARINO','AZUL REY','CAFE OSCURO','CAFE CLARO','VERDE OLIVO','VERDE MENTA','BLANCO','NEGRO','ROJO','MIGA','JEANS','ROSA','BEIGE','CAFE','MIEL','ARENA','CAMEL','HUESO','NUDE','PLATA','DORADO','ORO','COBRE','GRIS','MARINO','AZUL','VERDE','AMARILLO','NARANJA','CORAL','LILA','MORADO','VINO','FIUSHA','FUCSIA','CHOCOLATE','CEREZA','CREMA','TAN','AVELLANA','MAQUILLAJE'];
export const normalize = x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[,](?=\d)/g,'.').replace(/[|]/g,' ').trim();
export function validSize(x){ if(!/^\d{1,2}(?:\.[05])?$/.test(String(x??'').trim()))return false;const n=Number(x);return n>=10&&n<=35&&n*2===Math.round(n*2);}
export function exactSize(x){const s=normalize(x).replace(/[()]/g,'').trim();return validSize(s)?String(Number(s)):'';}
export function parseShoeLabel(raw){
 const text=normalize(raw);const rows=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const result={code:'',color:'',size:'',format:'Sin identificar',warnings:[]};
 // A frame with several labeled boxes is not one unambiguous reading.
 const headers=[...text.matchAll(/\b(?:ESTILO|EDTILO|ESTIL0|ESTILQ)\b/g)];
 if(headers.length>1){result.warnings.push('Hay varias etiquetas. Recorta solamente una caja.');return result;}
 if(headers.length===1){
  // Never cross a line break into the color line or accept a color as the style.
  const m=rows.map(l=>l.match(/\b(?:ESTILO|EDTILO|ESTIL0|ESTILQ)[ \t]*[:.-]?[ \t]*([A-Z0-9][A-Z0-9-]{0,17})(?=\s|$)/)).find(Boolean);
  result.code=m&&/\d/.test(m[1])&&!COLORS.includes(m[1])?m[1]:'';result.format='Estilo impreso';
  const colors=COLORS.filter(c=>new RegExp('(?:^|[^A-Z])'+c+'(?:$|[^A-Z])').test(text));
  const precise=colors.filter(c=>!colors.some(d=>d!==c&&d.includes(c)));
  if(precise.length===1)result.color=precise[0];else if(precise.length>1)result.warnings.push('Se detectaron varios colores.');
  if(/\bMEX\b/.test(text)){
   result.format='Etiqueta con talla MEX';
   const m=text.match(/\bMEX\s*[:.-]?\s*\n?\s*(\d{2}(?:\.[05])?)\b/);
   // If USA/EURO numbers share the row, don't treat their first number as MEX.
   if(m && !/\b(?:USA|EURO)\b[^\n]*\bMEX\b/.test(text))result.size=exactSize(m[1]);
   if(!result.size){
    const table=rows.find(l=>/^\d{1,2}[YWC]?\s+\d{2}\s+\d{2}(?:\.[05])?$/.test(l));
    if(table)result.size=exactSize(table.split(/\s+/).at(-1));
   }
  }else{
   const explicit=text.match(/\b(?:TALLA|NUMERO|NUM)\s*[:.-]?\s*(\d{2}(?:\.[05])?)\b/);
   const circ=[...text.matchAll(/\(\s*(\d{2}(?:\.[05])?)\s*\)/g)].map(m=>exactSize(m[1])).filter(Boolean);
   const single=rows.map(exactSize).filter(Boolean);
   const trailing=rows.filter(l=>/\b(?:ESTILO|BASE)\b/.test(l)).flatMap(l=>{const m=l.match(/\s+(\d{2}\.[05])\s*$/);return m?[exactSize(m[1])]:[];});
   const candidates=[...new Set([...(explicit?[exactSize(explicit[1])]:[]),...circ,...single,...trailing].filter(Boolean))];
   if(candidates.length===1)result.size=candidates[0];else if(candidates.length>1)result.warnings.push('Hay más de una talla posible.');
  }
 }else{
  const simple=rows.map(l=>l.match(/^([A-Z0-9][A-Z0-9-]{0,17})\s+(?:(CHANCLA)\s+)?([A-Z][A-Z ]{1,30}?)\s+(\d{1,2}(?:\.[05])?)\s*$/)).filter(Boolean);
  if(simple.length===1){const m=simple[0];result.code=/\d/.test(m[1])?m[1]:'';result.format=m[2]?'Sello abreviado':'Texto en caja';if(COLORS.includes(m[3]))result.color=m[3];else result.warnings.push('Confirma el color leído.');if(m[2]&&/^\d$/.test(m[4])){result.size=String(20+Number(m[4]));result.warnings.push('Talla abreviada: confirma la equivalencia.');}else result.size=exactSize(m[4]);}
  else if(simple.length>1)result.warnings.push('Hay varias cajas. Selecciona solamente una etiqueta.');
 }
 if(!result.color){const found=COLORS.filter(c=>new RegExp('(?:^|[^A-Z])'+c+'(?:$|[^A-Z])').test(text));const precise=found.filter(c=>!found.some(d=>d!==c&&d.includes(c)));if(precise.length===1)result.color=precise[0];}
 if(!result.code||!result.color||!result.size)result.warnings.push('Completa o corrige los campos que faltan. Puedes recortar la talla por separado.');
 return result;
}
export function groupScans(rows){
 const m=new Map();for(const r of rows){const k=JSON.stringify([r.code,r.color,r.size]);const found=m.get(k);if(found)found.quantity++;else m.set(k,{code:r.code,color:r.color,size:r.size,quantity:1});}return [...m.values()];
}
