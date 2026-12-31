// Conservative parsing. All suggestions require explicit human confirmation.
const COLORS=['CABRA COMBINADA','YUTE-ORO','YUTE ORO','ROSA PALO','ROSA PASTEL','AZUL MARINO','AZUL REY','CAFE OSCURO','CAFE CLARO','VERDE OLIVO','VERDE MENTA','BLANCO','NEGRO','ROJO','MIGA','JEANS','ROSA','BEIGE','CAFE','MIEL','ARENA','CAMEL','HUESO','NUDE','PLATA','DORADO','ORO','COBRE','GRIS','MARINO','AZUL','VERDE','AMARILLO','NARANJA','CORAL','LILA','MORADO','VINO','FIUSHA','FUCSIA','CHOCOLATE','CEREZA','CREMA','TAN','AVELLANA','MAQUILLAJE'];
export const normalize = x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[,](?=\d)/g,'.').replace(/[|]/g,' ').trim();
export function validSize(x){ if(!/^\d{1,2}(?:\.[05])?$/.test(String(x??'').trim()))return false;const n=Number(x);return n>=10&&n<=35&&n*2===Math.round(n*2);}
export function exactSize(x){const s=normalize(x).replace(/[()]/g,'').trim();return validSize(s)?String(Number(s)):'';}
export function parseShoeLabel(raw){
 const text=normalize(raw).replace(/\bESTIL©[OE]?(?=[\s:.-]|$)/g,'ESTILO').replace(/½/g,' 1/2');const rows=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const result={code:'',color:'',size:'',format:'Sin identificar',warnings:[]};
 // A frame with several labeled boxes is not one unambiguous reading.
 const headers=[...text.matchAll(/\b(?:ESTILO|EDTILO|ESTIL0|ESTILQ)\b/g)];
 if(headers.length>1||(headers.length===1&&/\bCHANCLA\b/.test(text)&&rows.some(l=>/^[0-9O]{1,8}\s+(?:LISO|LISA|CHANCLA)\b/.test(l)))){result.warnings.push('Hay varias etiquetas. Recorta solamente una caja.');return result;}
 if(headers.length===1){
  // Never cross a line break into the color line or accept a color as the style.
  const m=rows.map(l=>l.match(/\b(?:ESTILO|EDTILO|ESTIL0|ESTILQ)[ \t]*[:.-]?[ \t]*([A-Z0-9][A-Z0-9-]{0,17})(?=\s|$)/)).find(Boolean);
  result.code=m&&/\d/.test(m[1])&&!COLORS.includes(m[1])?m[1]:'';result.format='Estilo impreso';
  // RAMBER's ESTILO / COLOR / BASE labels use numeric styles; the OCR
  // frequently reads the printed leading zero as the letter O.
  if(/\bBASE\b/.test(text)&&/^[0-9O]+$/.test(result.code)&&result.code.includes('O')){
    result.code=result.code.replace(/O/g,'0');result.warnings.push('Se interpretó O como cero en la clave numérica. Revisa la etiqueta.');
  }
  // The line between ESTILO and BASE is the actual printed color, including
  // compounds/material names such as YUTE-ORO. Do not truncate it to a dictionary word.
  const styleAt=rows.findIndex(l=>/\b(?:ESTILO|EDTILO|ESTIL0|ESTILQ)\b/.test(l));
  const baseAt=rows.findIndex((l,i)=>i>styleAt&&/^BASE\b/.test(l));
  const colorLine=baseAt===styleAt+2?rows[styleAt+1].replace(/^COLOR[ \t]*:[ \t]*/,'').trim():'';
  if(colorLine&&/^[A-Z][A-Z0-9 /-]{1,63}$/.test(colorLine)&&!/^(USA|EURO|MEX|TALLA|NUMERO|CHANCLA|BASE|ESTILO)\b/.test(colorLine)){
   result.color=colorLine;
  }else{
   const colors=COLORS.filter(c=>new RegExp('(?:^|[^A-Z])'+c+'(?:$|[^A-Z])').test(text));
   const precise=colors.filter(c=>!colors.some(d=>d!==c&&d.includes(c)));
   if(precise.length===1)result.color=precise[0];else if(precise.length>1)result.warnings.push('Se detectaron varios colores.');
  }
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
  // Stamped chancla labels can put CHANCLA on a different line, and omit
  // the leading 2 of the MX size: 4 1/2 = 24.5. Never infer a lost style zero.
  const isStamp=/\bCHANCLA\b/.test(text);
  if(isStamp){
   result.format='Sello abreviado';
   const codeLines=rows.map(l=>l.match(/^([0-9O]{1,8})(?:[ \t]+(?:LISO|LISA|CHANCLA|[A-Z]))/)).filter(Boolean);
   if(codeLines.length>1){result.warnings.push('Hay varias cajas. Selecciona solamente una etiqueta.');return result;}
   const codeLine=codeLines[0];
   const shades=COLORS.filter(c=>new RegExp('(?:^|[^A-Z])'+c+'(?:$|[^A-Z])').test(text));
   const precise=shades.filter(c=>!shades.some(d=>d!==c&&d.includes(c)));
   if(codeLine){result.code=codeLine[1].replace(/O/g,'0');if(codeLine[1].includes('O'))result.warnings.push('Revisa los ceros de la clave del sello.');}
   if(precise.length===1)result.color=precise[0];
   if(precise.length>1){result.warnings.push('Hay varios colores. Revisa una sola caja.');result.code='';}
   // A size may be on its own line or after the color, but a single digit
   // at the beginning of a line (the model) cannot be reused as a size.
   const candidates=[];
   for(const l of rows){
    if(l===rows[0]&&!/\b(?:CHANCLA|LISO|LISA)\b/.test(l)&&!precise.some(c=>l.includes(c)))continue;
    const m=l.match(/(?:^|\s)([0-9]{1,2})(?:\s+1\s*\/\s*2|\.([05]))?\s*$/);
    if(!m||(/^\d{1,2}$/.test(l)&&l===rows[0]))continue;
    let n=Number(m[1]);if(n<10)n+=20;const half=/1\s*\/\s*2\s*$/.test(l)||m[2]==='5';
    const v=String(n+(half ? .5 : 0));if(validSize(v))candidates.push(v);
   }
   const sizes=[...new Set(candidates)];
   if(sizes.length===1&&precise.length===1)result.size=sizes[0];
   else if(sizes.length>1)result.warnings.push('Hay más de una talla posible.');
  }else{
   const simple=rows.map(l=>l.match(/^([A-Z0-9][A-Z0-9-]{0,17})\s+([A-Z][A-Z ]{1,30}?)\s+(\d{1,2}(?:\.[05])?)\s*$/)).filter(Boolean);
   if(simple.length===1){const m=simple[0];result.code=/\d/.test(m[1])?m[1]:'';result.format='Texto en caja';if(COLORS.includes(m[2]))result.color=m[2];else result.warnings.push('Confirma el color leído.');result.size=exactSize(m[3]);}
   else if(simple.length>1)result.warnings.push('Hay varias cajas. Selecciona solamente una etiqueta.');
  }
 }
 if(!result.color){const found=COLORS.filter(c=>new RegExp('(?:^|[^A-Z])'+c+'(?:$|[^A-Z])').test(text));const precise=found.filter(c=>!found.some(d=>d!==c&&d.includes(c)));if(precise.length===1)result.color=precise[0];}
 if(!result.code||!result.color||!result.size)result.warnings.push('Completa o corrige los campos que faltan. Puedes recortar la talla por separado.');
 return result;
}
export function groupScans(rows){
 const m=new Map();for(const r of rows){const k=JSON.stringify([r.code,r.color,r.size]);const found=m.get(k);if(found)found.quantity++;else m.set(k,{code:r.code,color:r.color,size:r.size,quantity:1});}return [...m.values()];
}

// Consolidate two independent OCR views of the same physical printed label.
// A conflicting value is left blank unless a third read agrees with one.
export function reconcilePrintedReadings(primary,secondary,third=null){
 const result={...primary,warnings:[...primary.warnings]};
 const aux=secondary?.format==='Estilo impreso'?secondary:null,final=third?.format==='Estilo impreso'?third:null;
 if(!aux)return result;
 for(const f of ['code','color']){
  const a=primary[f],b=aux[f],c=final?.[f]||'';
  if(!a||!b||a===b){result[f]=a||b;if(c&&result[f]&&c!==result[f]&&a!==b){result[f]='';result.warnings.push('Lecturas distintas de '+(f==='code'?'clave':'color')+'. Confirma manualmente.');}continue;}
  if(c===a||c===b){result[f]=c;result.warnings.push('Se corrigió '+(f==='code'?'la clave':'el color')+' con una segunda lectura independiente. Verifica los datos.');}
  else{result[f]='';result.warnings.push('Lecturas distintas de '+(f==='code'?'clave':'color')+'. Confirma manualmente.');}
 }
 return result;
}

