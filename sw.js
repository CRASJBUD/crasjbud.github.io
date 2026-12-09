/* sw.js — guarda os arquivos do gerador no navegador para ele abrir SEM internet.
   Estratégia: entrega na hora o que está guardado e, se tiver internet, atualiza a cópia por
   trás (a novidade aparece na próxima vez que abrir). O acesso (Apps Script) nunca passa por aqui.
   Publicou arquivo novo ou mudou a lista? Troque a VERSAO. */
const VERSAO = 'gf-2026-12-09.6';
const ARQUIVOS = [
    './',
    'css/app.css',
    'img/icone.svg',
    'guia-dataprev.html',
    'img/guia/dados-da-familia.png',
    'img/guia/linha-da-pessoa.png',
    'index.html',
    'js/acesso.js',
    'js/app.js',
    'js/config.js',
    'js/dados.js',
    'js/formularios.js',
    'js/imagens.js',
    'js/unidade.js',
    'manifest.webmanifest',
    'rapido/estilo.css',
    'rapido/fontes/corben-400.woff2',
    'rapido/fontes/corben-700.woff2',
    'rapido/libs/html2canvas.min.js',
    'rapido/libs/jspdf.umd.min.js',
    'rapido/modelos/CAMPO.js',
    'rapido/modelos/CERT_CAS_MAT.js',
    'rapido/modelos/CERT_CAS_TERMO.js',
    'rapido/modelos/CERT_NASC_MAT.js',
    'rapido/modelos/CERT_NASC_TERMO.js',
    'rapido/modelos/COMPAR.js',
    'rapido/modelos/CONSULTA.js',
    'rapido/modelos/DESLIG.js',
    'rapido/modelos/DMAE.js',
    'rapido/modelos/DMAE_CANC.js',
    'rapido/modelos/DSF_CESTA.js',
    'rapido/modelos/DSF_FRALDA.js',
    'rapido/modelos/EXCFAM.js',
    'rapido/modelos/EXCPES.js',
    'rapido/modelos/PROPAO.js',
    'rapido/modelos/RG.js',
    'rapido/modelos/TRANSF.js',
    'rapido/modelos/UNICONS.js',
    'rapido/motor.js',
];
self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  ev.respondWith(caches.open(VERSAO).then(async c => {
    const guardado = await c.match(req, { ignoreSearch: true });
    const rede = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (guardado) { ev.waitUntil(rede); return guardado; }
    return (await rede) || (await c.match('./index.html')) || Response.error();
  }));
});
