// Vista interactiva aislada: nunca escribe en store, Supabase ni almacenamiento local.
import { demoForPreview, MODES } from './store.js';
export function openGiroDemo(mode) {
  const title = MODES[mode]?.label || mode;
  const products = demoForPreview(mode).map(p=>({...p}));
  const cart = [];
  let sales = 0, revenue = 0;
  const operations = [];
  const receipts = [];
  const weightModes = ['fruteria','carniceria','abarrotes','merceria'];
  let selectedQuantity = 1;
  const workflow = {"restaurante":["Mesas y comandas","Mesa 1","Mesa 2","Para llevar"],"barberia":["Agenda de citas","Corte","Manicure","Spa"],"lavanderia":["Órdenes","Recibido","En proceso","Listo"],"digitales":["Entregas digitales","Pendiente","Preparando archivo","Entregado"],"shoe":["Tallas","22","24","26"],"boutique":["Tallas","CH","M","G"],"farmacia":["Lotes","Lote A","Lote B","Caducidad próxima"],"fruteria":["Peso","250 g","500 g","1 kg"],"carniceria":["Peso","250 g","500 g","1 kg"],"ferreteria":["Unidades","Pieza","Caja","Metro"],"perfumeria":["Presentaciones","30 ml","50 ml","100 ml"],"joyeria":["Tallas","6","7","8"],"abarrotes":["Venta a granel","250 g","500 g","1 kg"],"papeleria":["Servicios de papelería","Copia B/N","Impresión color","Engargolado"],"optica":["Pedidos de lentes","Graduación","Armazón","Entrega"],"panaderia":["Pedidos de panadería","Mostrador","Apartado","Entrega"],"dulceria":["Paquetes de dulces","Por pieza","Bolsa","Paquete"],"cosmeticos":["Variantes de cosméticos","Tono claro","Tono medio","Tono oscuro"],"electronica":["Servicios de electrónica","Venta","Reparación","Garantía"],"mascotas":["Servicios para mascotas","Alimento","Baño","Accesorios"],"muebleria":["Pedidos de muebles","Exhibición","Apartado","Entrega"],"floreria":["Pedidos de arreglos","Ramo","Evento","Entrega"],"merceria":["Venta por medida","Metro","Medio metro","Pieza"],"refaccionaria":["Compatibilidad de refacciones","Marca","Modelo","Año"],"general":["Operaciones generales","Venta","Apartado","Entrega"]}[mode];
  const overlay = document.createElement('div');
  overlay.style.cssText='position:fixed;inset:0;z-index:100001;background:#091427d9;display:flex;justify-content:center;align-items:center;padding:12px';
  const panel = document.createElement('section');
  panel.style.cssText='background:var(--surface,#fff);color:var(--text,#172033);width:min(700px,100%);max-height:95dvh;overflow:auto;border-radius:20px;padding:20px;box-sizing:border-box';
  overlay.appendChild(panel);document.body.appendChild(overlay);
  const safe = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n=>'$'+Number(n||0).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
  function render(){
    panel.innerHTML=`<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div><small style="color:#ea580c;font-weight:700">MODO DEMOSTRACIÓN · SIN DATOS REALES</small><h2 style="margin:5px 0">${safe(title)}</h2></div><button type="button" data-close style="padding:12px;border-radius:10px">Volver a mi negocio</button></div>
    <p>Prueba productos y ventas ficticias. Nada se guarda en tu negocio.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0"><strong>Ventas simuladas: ${sales}</strong><strong>Total simulado: ${money(revenue)}</strong><strong>Carrito: ${cart.length}</strong></div>
    ${workflow ? `<section style="border:1px solid #ea580c55;border-radius:12px;padding:12px;margin:14px 0"><strong>${safe(workflow[0])} · Simulación</strong><p>Operaciones ficticias de este giro</p><div style="display:flex;gap:7px;flex-wrap:wrap">${workflow.slice(1).map((label,i)=>`<button type="button" data-operation="${i}" style="padding:10px;border-radius:9px">${safe(label)}</button>`).join("")}</div><p>${operations.length ? operations.map(safe).join(" · ") : "Sin operaciones simuladas"}</p></section>` : ""}
    ${weightModes.includes(mode) ? `<label style="display:block;margin:12px 0;font-weight:600">Cantidad de venta <select data-quantity style="padding:10px;border-radius:9px;font-size:16px"><option value="1">1 kg / unidad</option><option value="0.25">250 g / ¼ unidad</option><option value="0.5">500 g / ½ unidad</option><option value="2">2 kg / unidades</option></select></label>` : ''}
    <input data-search placeholder="Buscar productos del demo" aria-label="Buscar productos" style="box-sizing:border-box;width:100%;padding:12px;border:1px solid #aaa;border-radius:10px;margin-bottom:12px"/>
    <div data-products style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"></div>
    <div data-cart style="margin-top:14px"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button type="button" data-checkout style="background:#ea580c;color:white;border:0;border-radius:10px;padding:12px">Cobrar venta ficticia (${money(cart.reduce((a,p)=>a+p.price,0))})</button><button type="button" data-reset style="padding:12px;border-radius:10px">Reiniciar demo</button></div>
    ${receipts.length ? `<section aria-label="Historial de ventas simuladas" style="margin-top:15px"><strong>Últimas ventas ficticias</strong>${receipts.slice(0,5).map(r=>`<p style="margin:5px 0">Venta #${r.number}: ${r.items} artículos · ${money(r.total)}</p>`).join('')}</section>` : ''}
    <p style="font-size:13px;opacity:.8;margin-top:16px">¿Quieres usar este giro como otro negocio? La contratación es opcional y tiene un costo adicional de $100 MXN/mes. No se realizará ningún cobro desde esta demostración.</p>`;
    const qty=panel.querySelector('[data-quantity]');
    if(qty){qty.value=String(selectedQuantity);qty.onchange=()=>{selectedQuantity=Number(qty.value)}}
    const grid=panel.querySelector('[data-products]');
    const draw=()=>{
      const q=panel.querySelector('[data-search]').value.toLowerCase();
      grid.innerHTML=products.map((p,i)=>({p,i})).filter(({p})=>p.name.toLowerCase().includes(q)).map(({p,i})=>`<div style="border:1px solid #aaa5;border-radius:12px;padding:10px">${p.image ? `<img src="${safe(p.image)}" alt="${safe(p.name)}" loading="lazy" style="width:100%;height:100px;object-fit:cover;border-radius:9px;margin-bottom:7px" onerror="this.remove()">` : ''}<strong>${safe(p.name)}</strong><p style="margin:5px 0">${money(p.price)}</p><button type="button" data-add="${i}" style="padding:9px;border-radius:8px">+ Agregar</button></div>`).join('')||'<p>Sin resultados</p>';
    };
    draw();
    const cartArea=panel.querySelector('[data-cart]');
    cartArea.innerHTML=cart.length ? '<h3 style="margin:8px 0">Carrito de demostración</h3>'+cart.map((p,i)=>`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid #aaa5"><span>${safe(p.name)}${p.quantity && p.quantity!==1 ? ` × ${p.quantity}` : ""} · ${money(p.price)}</span><button type="button" data-remove="${i}" aria-label="Quitar ${safe(p.name)}" style="padding:8px;border-radius:8px">Quitar</button></div>`).join('') : '<p style="opacity:.7">Agrega un producto para simular una venta.</p>';
    cartArea.onclick=e=>{const b=e.target.closest('[data-remove]');if(!b)return;cart.splice(Number(b.dataset.remove),1);render()};
    panel.querySelectorAll('[data-operation]').forEach(b=>b.onclick=()=>{operations.push(workflow[Number(b.dataset.operation)+1]);render()});
    panel.querySelector('[data-search]').oninput=draw;
    grid.onclick=e=>{const b=e.target.closest('[data-add]');if(!b)return;cart.push({...products[Number(b.dataset.add)],price:Number((products[Number(b.dataset.add)].price*selectedQuantity).toFixed(2)),quantity:selectedQuantity});render()};
    panel.querySelector('[data-close]').onclick=()=>overlay.remove();
    panel.querySelector('[data-reset]').onclick=()=>{cart.length=0;sales=0;revenue=0;operations.length=0;receipts.length=0;selectedQuantity=1;render()};
    panel.querySelector('[data-checkout]').onclick=()=>{if(!cart.length)return;const total=cart.reduce((a,p)=>a+p.price,0);revenue+=total;sales++;receipts.unshift({number:sales,total,items:cart.length});cart.length=0;render()};
  }
  render();
}
