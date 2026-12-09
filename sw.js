/* =====================================================================================
   sw.js — o "service worker" do app Fim do dia (09/12/2026).
   É o que faz o navegador aceitar instalar o app. De propósito, ele NÃO guarda o sistema em
   cache: a tela vem sempre da internet, como antes (assim ninguém fica preso numa versão
   velha, e a faixa "Saiu uma versão nova" continua valendo).
   A única coisa que ele faz: quando a internet cai e a pessoa abre ou recarrega a página,
   mostra a página offline.html ("Sem internet") em vez do erro do navegador.
   Só é registrado quando alguém usa o modo Fim do dia (fim-do-dia.js).
   Mudou este arquivo? Troque a VERSAO: o navegador instala a nova sozinho.
   ===================================================================================== */
const VERSAO = 'fim-do-dia-2026-12-09.1';
const GUARDAR = ['offline.html', 'img/icone.svg'];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(VERSAO).then(c => c.addAll(GUARDAR)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil((async () => {
    // A "pré-carga" deixa a página vir da internet sem esperar o service worker acordar.
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (e) { } }
    const chaves = await caches.keys();
    await Promise.all(chaves.filter(k => k !== VERSAO).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', ev => {
  // Só a abertura da página. Banco (Supabase), ajudante, JS e CSS passam direto, sem tocar.
  if (ev.request.mode !== 'navigate') return;
  ev.respondWith((async () => {
    try {
      const pre = await ev.preloadResponse;
      if (pre) return pre;
      return await fetch(ev.request);
    } catch (e) {
      const off = await caches.match('offline.html');
      return off || Response.error();
    }
  })());
});
