/* =====================================================================================
   unidade.js — os dados da UNIDADE que usa o gerador (nome do CRAS, endereço, telefone,
   e-mail, a logo da unidade, quem assina e os critérios de renda).

   Cabeçalho com DUAS logos: a da Prefeitura (fixa) e, ao lado, a da unidade (enviada em
   Configurações). As duas viram UMA imagem só (montarLogos), do mesmo tamanho do logo do
   modelo: assim o cabeçalho de todos os formulários continua no mesmo lugar, sem mexer no
   motor. Sem a logo da unidade, o espaço dela fica em branco.

   Ficam salvos SÓ neste navegador (localStorage), neste computador. Nada vai para a internet.
   Se a unidade não preencher, o espaço sai em branco no papel.

   Os modelos (rapido/modelos/*.js) têm marcas ⟦UNID_…⟧ no lugar dos dados da unidade; antes
   de montar as folhas, aplicar() troca cada marca pelo que está salvo aqui.

   Dados de PESSOA atendida nunca são salvos: ficam só na memória e somem ao fechar a página.
   ===================================================================================== */
const Unidade = (() => {
  'use strict';
  const CHAVE = 'gerador-formularios:unidade';
  const CHAVE_EM = 'gerador-formularios:unidade-nuvem'; // "salvo em" da cópia da planilha que está aqui
  // imagem transparente de 1x1 (reserva, se faltar alguma imagem)
  const VAZIA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const PADRAO = () => ({
    nome: '', endereco: '', cep: '', fone: '', email: '', logo: '',
    ass: { nome: '', funcao: '', registro: '', cpf: '' },
    crit: []
  });

  let cfg = ler();

  function ler() {
    try {
      const x = JSON.parse(localStorage.getItem(CHAVE) || 'null');
      if (x && typeof x === 'object') return normalizar(x);
    } catch (e) { /* navegador sem localStorage (ou cheio): segue com tudo em branco */ }
    return PADRAO();
  }

  /** Deixa as configurações no formato certo (vindas da tela ou da planilha). */
  function normalizar(x) {
    const p = PADRAO(), o = x && typeof x === 'object' ? x : {};
    const r = Object.assign(p, o, { ass: Object.assign(p.ass, o.ass || {}), crit: Array.isArray(o.crit) ? o.crit : [] });
    ['nome', 'endereco', 'cep', 'fone', 'email'].forEach(k => { r[k] = String(r[k] == null ? '' : r[k]).slice(0, 200); });
    // a logo só pode ser uma imagem (PNG/JPG em base64)
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(String(r.logo || ''))) r.logo = '';
    return r;
  }

  /** Grava neste navegador. Devolve true se deu certo. */
  function salvar(novo) {
    cfg = normalizar(novo);
    prepararLogos();
    try { localStorage.setItem(CHAVE, JSON.stringify(cfg)); return true; }
    catch (e) { return false; }
  }

  function apagar() {
    cfg = PADRAO();
    prepararLogos();
    try { localStorage.removeItem(CHAVE); } catch (e) { }
  }

  const atual = () => cfg;
  const T = v => String(v == null ? '' : v).trim();

  /** A assinatura como sai no papel: "Nome - Função - Registro". */
  function assinatura() {
    const a = cfg.ass || {};
    return {
      nome: T(a.nome), funcao: T(a.funcao), cargo: T(a.funcao), registro: T(a.registro), cpf: T(a.cpf),
      texto: [a.nome, a.funcao, a.registro].map(T).filter(Boolean).join(' - ')
    };
  }

  /** Critérios no formato da conta (dados.js): números ou null. */
  function criterios() {
    const n = v => { const s = T(v).replace(/\./g, '').replace(',', '.'); if (!s) return null; const x = Number(s); return isNaN(x) ? null : x; };
    return (cfg.crit || []).filter(c => T(c.nome)).map(c => ({
      nome: T(c.nome), ativo: c.ativo !== false, fam: n(c.fam), pc: n(c.pc), idMin: n(c.idMin), idMax: n(c.idMax), semBpc: !!c.semBpc
    }));
  }

  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /** Troca as marcas ⟦…⟧ de um pedaço do modelo pelos dados da unidade. */
  function aplicar(html) {
    const v = {
      UNID_NOME: esc(T(cfg.nome)),
      UNID_NOME_MAIUSC: esc(T(cfg.nome).toUpperCase()),
      UNID_ENDERECO: esc(T(cfg.endereco)),
      UNID_CEP: esc(T(cfg.cep)),
      UNID_FONE: esc(T(cfg.fone)),
      UNID_EMAIL: esc(T(cfg.email)),
      UNID_LOGO: logos || window.IMG_LOGO || VAZIA, // Prefeitura + unidade (montarLogos)
      BRASAO: window.IMG_BRASAO || VAZIA
    };
    return String(html || '').replace(/⟦([A-Z_]+)⟧/g, (m, k) => (k in v ? v[k] : ''));
  }

  // ---------- as duas logos ----------
  // proporção do espaço do logo nos modelos (largura / altura): 307,75 x 64,4 pt
  const PROPORCAO = 307.75 / 64.4;
  let logos = '';            // a imagem pronta (Prefeitura + unidade), em data:image/png
  let montando = null;

  function carregarImg(src) {
    return new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => erro(new Error('imagem não abriu')); im.src = src; });
  }

  /** Monta a imagem do cabeçalho: logo da Prefeitura à esquerda e, à direita dela, o espaço da
   *  logo da unidade (em branco se não tiver). Devolve uma Promise com o data:image/png. */
  async function montarLogos(logoUnidade) {
    const H = 260, W = Math.round(H * PROPORCAO), VAO = Math.round(H * 0.12), LU = Math.round(H * 1.25);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    // Prefeitura: ocupa o que sobra à esquerda, sem esticar, centralizada na altura
    const pref = await carregarImg(window.IMG_LOGO);
    const lp = W - LU - VAO, kp = Math.min(lp / pref.width, H / pref.height);
    g.drawImage(pref, 0, (H - pref.height * kp) / 2, pref.width * kp, pref.height * kp);
    // unidade: no quadro da direita, inteira e centralizada
    if (logoUnidade) {
      try {
        const u = await carregarImg(logoUnidade);
        const ku = Math.min(LU / u.width, H / u.height), w = u.width * ku, h = u.height * ku;
        g.drawImage(u, lp + VAO + (LU - w) / 2, (H - h) / 2, w, h);
      } catch (e) { /* logo com defeito: o espaço fica em branco */ }
    }
    return cv.toDataURL('image/png');
  }

  /** Deixa a imagem das logos pronta com o que está salvo (chamar ao abrir e depois de salvar). */
  function prepararLogos() {
    montando = montarLogos(cfg.logo).then(x => { logos = x; return x; }).catch(() => { logos = ''; return ''; });
    return montando;
  }
  /** Espera a imagem das logos (antes de montar as folhas). */
  const logosProntas = () => montando || prepararLogos();

  /** Lê a logo enviada e reduz (no máximo 520 px de altura) para caber no navegador. */
  function lerLogo(arquivo) {
    return new Promise((ok, erro) => {
      if (!arquivo || !/^image\//.test(arquivo.type)) return erro(new Error('Escolha uma imagem (PNG ou JPG).'));
      const fr = new FileReader();
      fr.onerror = () => erro(new Error('Não consegui ler a imagem.'));
      fr.onload = async () => {
        try {
          const im = await carregarImg(fr.result);
          const k = Math.min(1, 520 / im.height, 650 / im.width);
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          ok(cv.toDataURL('image/png'));
        } catch (e) { erro(new Error('Esta imagem não abriu. Tente PNG ou JPG.')); }
      };
      fr.readAsDataURL(arquivo);
    });
  }

  /** A data da cópia da planilha que está neste navegador (vazia = nunca veio da planilha). */
  function nuvemEm(v) {
    try {
      if (v === undefined) return localStorage.getItem(CHAVE_EM) || '';
      if (v) localStorage.setItem(CHAVE_EM, v); else localStorage.removeItem(CHAVE_EM);
    } catch (e) { }
    return v || '';
  }

  return { atual, salvar, apagar, nuvemEm, assinatura, criterios, aplicar, montarLogos, prepararLogos, logosProntas, lerLogo, VAZIA };
})();
