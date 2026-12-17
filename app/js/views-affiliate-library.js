import { el, esc } from './ui.js';
import { landingGalleryView } from './views-landing-gallery.js';

const assetDir = '/assets/affiliate-library/';
const folders = [
  { id: 'boutiques', title: 'Fotos Boutiques', icon: 'folder', cover: 'boutique.webp', flyers: [
    { id: 'tianguis', title: 'Tianguis' },
    { id: 'boutique', title: 'Boutique' },
    { id: 'mayoreo', title: 'Mayoreo' },
  ] },
  { id: 'zapaterias', title: 'Fotos Zapaterías', icon: 'footprints', cover: 'zapateria-inventario.webp', flyers: [
    { id: 'zapateria-inventario', title: 'Inventario' },
    { id: 'zapateria-caja', title: 'Caja' },
    { id: 'zapateria-ventas', title: 'Ventas' },
  ] },
];

const icon = name => `<span class="aflib-icon aflib-icon-${name}" aria-hidden="true"></span>`;

export function affiliateLibraryView({ referralCode } = {}) {
  const group = (folder) => `<button type="button" class="aflib-folder" data-folder="${folder.id}"
    aria-controls="aflib-${folder.id}" aria-expanded="${folder.id === 'boutiques'}">
    <span class="aflib-cover">${folder.cover
      ? `<img src="${assetDir}${folder.cover}" alt="" width="360" height="450" decoding="async">`
      : icon(folder.icon)}</span>
    <span class="aflib-folder-footer">${icon('folder')}<span class="aflib-folder-copy">
      <strong>${esc(folder.title)}</strong><small>${folder.flyers.length ? folder.flyers.length + ' flyers' : 'Sin fotos aún'}</small>
    </span>${icon('chevron-right')}</span>
  </button>`;

  const root = el(`<div class="aflib">
    <h2>Carpetas visuales</h2>
    <p class="aflib-subtitle">Material para compartir con tus clientes.</p>
    <button type="button" class="aflib-pages" data-folder="paginas" aria-controls="aflib-paginas" aria-expanded="false">
      ${icon('folders')}<span class="aflib-folder-copy"><strong>Páginas de Presentación</strong><small>3 landings</small></span>
      <img src="${assetDir}presentacion.webp" alt="" width="400" height="225" decoding="async">${icon('chevron-right')}
    </button>
    <section id="aflib-paginas" class="aflib-panel aflib-pages-panel" hidden aria-label="Páginas de Presentación"></section>
    <h3>Fotos por giro</h3>
    <div class="aflib-folders">${folders.map(group).join('')}</div>
    ${folders.map(folder => `<section class="aflib-panel" id="aflib-${folder.id}" ${folder.id === 'boutiques' ? '' : 'hidden'} aria-label="${esc(folder.title)}">
      <button type="button" class="aflib-panel-title" data-collapse="${folder.id}" aria-label="Cerrar ${esc(folder.title)}">
        ${icon('folder')}<strong>${esc(folder.title)}</strong>${icon('chevron-up')}
      </button>
      ${folder.flyers.length ? `<div class="aflib-flyers">${folder.flyers.map(({ id, title }) => `<button type="button" class="aflib-flyer" data-flyer="${id}" aria-label="Ver flyer de ${esc(title)}">
        <img src="${assetDir}${id}.webp" alt="" width="360" height="450" loading="lazy" decoding="async">
        <span>${esc(title)}</span>
      </button>`).join('')}</div>` : '<p class="aflib-empty">Todavía no hay fotos de zapaterías.</p>'}
    </section>`).join('')}
    <dialog class="aflib-dialog" aria-labelledby="aflib-flyer-label">
      <header><h3 id="aflib-flyer-label"></h3><button class="btn ghost sm" type="button" data-close>Cerrar</button></header>
      <img class="aflib-dialog-image" alt="">
      <footer><a class="btn" download>Descargar imagen</a></footer>
    </dialog>
  </div>`);

  const pagePanel = root.querySelector('#aflib-paginas');
  const controls = [...root.querySelectorAll('[data-folder]')];
  const valid = new Set(controls.map(b => b.dataset.folder));
  const flyerById = new Map(folders.flatMap(f => f.flyers.map(item => [item.id, item])));
  let active = 'boutiques';
  let landings = null;
  function show(id, reveal = false) {
    if (id && !valid.has(id)) return;
    active = id;
    for (const btn of controls) {
      const isOpen = btn.dataset.folder === active;
      btn.setAttribute('aria-expanded', String(isOpen));
      root.querySelector('#' + btn.getAttribute('aria-controls')).hidden = !isOpen;
    }
    if (active === 'paginas' && !landings) {
      landings = landingGalleryView({ referralCode });
      pagePanel.replaceChildren(landings.root);
    }
    if (active && reveal) {
      const panel = root.querySelector('#aflib-' + active);
      const triggerBottom = controls.find(b => b.dataset.folder === active).getBoundingClientRect().bottom;
      if (panel.getBoundingClientRect().top >= window.innerHeight - 88 || triggerBottom >= window.innerHeight - 88) {
        panel.scrollIntoView({ block: 'start' });
      }
    }
  }
  for (const btn of controls) btn.onclick = () => show(active === btn.dataset.folder ? null : btn.dataset.folder, true);
  for (const btn of root.querySelectorAll('[data-collapse]')) btn.onclick = () => {
    const trigger = controls.find(b => b.dataset.folder === btn.dataset.collapse);
    show(null);
    trigger.focus();
  };

  const dialog = root.querySelector('dialog');
  const title = dialog.querySelector('h3');
  const preview = dialog.querySelector('img');
  const download = dialog.querySelector('a');
  let lastFlyerButton = null;
  for (const btn of root.querySelectorAll('[data-flyer]')) btn.onclick = () => {
    const flyer = flyerById.get(btn.dataset.flyer);
    const src = assetDir + flyer.id + '.png';
    lastFlyerButton = btn;
    title.textContent = flyer.title;
    preview.alt = 'Flyer de ZoCo POS para ' + flyer.title;
    preview.src = src;
    download.href = src;
    download.download = 'ZoCo-' + flyer.title + '.png';
    dialog.showModal();
  };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.addEventListener('close', () => lastFlyerButton?.focus({ preventScroll: true }));
  return { root, destroy: () => { if (dialog.open) dialog.close(); landings?.destroy?.(); } };
}
