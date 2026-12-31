// Safe, explicit inventory batch preparation. No I/O or mutation in this module.
import {normalize,validSize,groupScans} from './shoe-label-parser.js';
export const modelKey=(code,color)=>JSON.stringify([normalize(code),normalize(color)]);
export const labelKey=r=>JSON.stringify([normalize(r.code),normalize(r.color),String(Number(r.size))]);
const sourceCode=p=>normalize(p.shoeModelCode||p.code);
const liveProducts=s=>(s.products||[]).filter(p=>p&&!p.isDemo&&p.active!==false);
export function matchShoeModel(state,code,color){
 const model=normalize(code),shade=normalize(color);
 const same=liveProducts(state).filter(p=>sourceCode(p)===model);
 const exact=same.flatMap(p=>Array.isArray(p.colors)&&p.colors.length
   ?p.colors.filter(c=>normalize(c)===shade).map(c=>({product:p,variantColor:c}))
   :normalize(p.color)===shade?[{product:p,variantColor:''}]:[]);
 const aliases=liveProducts(state).filter(p=>sourceCode(p)!==model&&/^\d+$/.test(model)&&/^\d+$/.test(sourceCode(p))&&Number(sourceCode(p))===Number(model));
 return {exact,same,aliases};
}
export function shoeBatchPlan({state,rows,meta,branchId,batchId,sections,makeId,now=new Date().toISOString()}){
 if(!batchId||!state.branches?.some(b=>b.id===branchId))throw Error('Elige una sucursal válida.');
 if(!rows.length||rows.length>3000)throw Error('El lote debe tener entre 1 y 3,000 pares.');
 if((state.adjustments||[]).some(a=>a.scanBatchId===batchId))return {already:true};
 const products=structuredClone(state.products||[]),adjustments=[],created=[],updated=new Set(),groups=groupScans(rows);
 const used=new Set(products.flatMap(p=>[p.code,...Object.values(p.variantBarcode||{}),...Object.values(p.variantSku||{})]).filter(Boolean).map(normalize));
 const matchesByModel=new Map();
 for(const row of groups){
  const code=normalize(row.code),color=normalize(row.color),size=String(Number(row.size)),qty=row.quantity;
  if(!/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(code)||!/[A-Z]/.test(color)||color.length>64||!validSize(row.size)||!Number.isSafeInteger(qty)||qty<1)throw Error('Corrige los datos de '+code+' '+color+'.');
  const key=modelKey(code,color),m=meta[key]||{};
  let match=matchesByModel.get(key);
  if(!match){
   const options=matchShoeModel({products},code,color);
   if(options.exact.length>1)throw Error('Hay varios productos con la misma clave y color: '+code+' '+color+'. Resuelve el duplicado en Productos.');
   if(options.exact.length===1){
    const {product,variantColor}=options.exact[0];match={product,variantColor};
    if(m.image){
     if(variantColor)product.colorImages={...(product.colorImages||{}),[variantColor]:m.image};
     else product.image=m.image;
    }
    updated.add(product.id);
   }else{
    if((options.same.length||options.aliases.length)&&!m.confirmNew)throw Error('Confirma que '+code+' '+color+' es un producto diferente al existente.');
    const section=sections.find(s=>s.id===m.section),price=Number(m.price),cost=Number(m.cost);
    if(!section||!m.name?.trim()||m.price===''||m.price==null||!Number.isFinite(price)||price<=0||price>9999999||m.cost===''||m.cost==null||!Number.isFinite(cost)||cost<0||cost>9999999)throw Error('Completa nombre, sección, precio y costo de '+code+' '+color+'.');
    // Keep label model intact. Avoid ambiguity in the existing barcode/SKU search.
    let sku=code;
    if(used.has(normalize(sku))) {
     const base=code+'-'+color.replace(/[^A-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,28);
     sku=base;let suffix=2;while(used.has(normalize(sku)))sku=base+'-'+suffix++;
    }
    used.add(normalize(sku));
    const product={id:makeId('p'),shoeModelCode:code,code:sku,color,name:m.name.trim(),section:m.section,price,cost,brand:String(m.brand||'').trim(),image:m.image||'',active:true,catalog:false,colors:[],branchStock:{},sellBy:'pza'};
    products.push(product);created.push(product.id);match={product,variantColor:''};
   }
   matchesByModel.set(key,match);
  }
  const p=match.product,section=sections.find(s=>s.id===p.section);
  if(!section||!section.sizes.includes(size))throw Error('La talla MX '+size+' no corresponde a la sección de '+p.name+'. Corrige la talla o sección antes de guardar.');
  const vkey=match.variantColor?size+'|'+match.variantColor:size;
  p.branchStock ||= {}; p.branchStock[branchId] ||= {};
  const before=Number(p.branchStock[branchId][vkey]||0);
  if(!Number.isFinite(before)||before<0)throw Error('La existencia actual de '+p.name+' necesita revisión.');
  p.branchStock[branchId][vkey]=before+qty;
  adjustments.push({id:makeId('adj'),scanBatchId:batchId,date:now,type:'ajuste_positivo',branchId,productId:p.id,name:p.name,size:vkey,qty,before,after:before+qty,cost:Number(p.cost||0)*qty,reason:'Entrada por escáner de cajas',note:'Modelo '+code+' · '+color+' · talla MX '+size,user:state.user?.name||'-'});
 }
 return {products,adjustments,created:created.length,updated:updated.size,total:rows.length};
}
