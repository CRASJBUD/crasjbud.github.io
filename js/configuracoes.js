/* =====================================================================================
   configuracoes.js — tela de Configurações (só Adm), com 4 partes:
     • Classificações (status da fila)   • Demandas   • Ajustes (tabela config)   • Log (só leitura, com "só erros")
   Grava direto nas tabelas: as regras do banco só deixam o Adm gravar as listas; os AJUSTES
   agora pedem também a função "Configurações do sistema" (CONFIG) — quem não tem lê, mas não
   edita (e o banco recusa de qualquer jeito).
   Para tirar um item de uso, desmarque "ativa" (não apague): o nome pode estar em atendimentos antigos.
   ATENÇÃO ao trocar NOMES: têm que ser iguais às listas suspensas da planilha REGISTRO (a cópia escreve o nome lá).
   ===================================================================================== */
const Configuracoes = (() => {
  const e = App.esc;
  let el = null, parte = 'class', dados = [];

  const TIPO_OPS = [['ADM', 'ADM (administrativo)'], ['PSICO', 'PSICO (psicossocial)']];
  const DESTINOS = [['', '— nenhum —'], ['CERT', 'CERT: linha nova em CERTIDÕES'], ['UNI', 'UNI: pedido na UNIPESSOAL'],
    ['CESTA', 'CESTA: DSF cesta básica'], ['FRALDA', 'FRALDA: DSF fralda'], ['ENTREGA_CERT', 'ENTREGA_CERT: registra entrega de certidão']];

  // Ajustes que NÃO aparecem na tela. Os do histórico antigo servem só para a importação,
  // que roda uma vez pelo editor do ajudante (ajImportarHistoricoAntigo). Depois de
  // importado, não há o que mexer: escondidos, a tela fica mais limpa. Se um dia precisar,
  // eles continuam no banco (Supabase → Table Editor → config).
  // REVISAO_LISTA_LIGADA (09/12) é mexido pela parte "Lista de revisão", com botão próprio.
  const CFG_OCULTAS = ['ID_LEGADO', 'ABA_LEGADO', 'LEGADO_COL_CPF', 'LEGADO_PRIMEIRA', 'REVISAO_LISTA_LIGADA'];

  // Cada parte: nome do botão, explicação de uma linha, tabela, ordem, como mostrar a linha
  // e os campos da janela. Os nomes falam do que a pessoa vê no dia a dia (revisão 05/12:
  // "Classificações" e "Log" confundiam).
  const PARTES = {
    class: {
      rot: 'Status da fila', novoRot: '+ Novo status',
      desc: 'As opções da triagem: em que fila a pessoa entra (Adm ou Psico), quem tem prioridade e o que vai sempre para o fim.',
      tabela: 'classificacoes', ordem: 'ordem',
      linha: x => '<b>' + e(x.nome) + '</b><small>' + (x.tipo ? e(x.tipo) : 'status final') + ' · ordem ' + e(x.ordem) + '</small><div>' +
        (x.prioridade ? '<span class="tg am">prioridade</span>' : '') + (x.no_fim ? '<span class="tg">sempre no fim</span>' : '') +
        (x.espera ? '' : '<span class="tg vd">final</span>') + (x.ativa ? '' : '<span class="tg vm">desativada</span>') + '</div>',
      campos: [
        { k: 'nome', rot: 'Nome', larg: 2, dica: 'Igual ao da lista da planilha (coluna G do CONTROLE).' },
        { k: 'tipo', rot: 'Tipo', tipo: 'sel', ops: [['', '— (status final)']].concat(TIPO_OPS) },
        { k: 'ordem', rot: 'Ordem na lista', tipo: 'num' },
        { k: 'cor', rot: 'Cor do selo (vazio = automática)' },
        { k: 'prioridade', rot: 'Prioridade (60+, 80+, gestante, PCD, autista)', tipo: 'cb' },
        { k: 'espera', rot: 'Fica na fila (desmarcado = status final)', tipo: 'cb' },
        { k: 'no_fim', rot: 'Sempre no fim da fila (reunião)', tipo: 'cb' },
        { k: 'ativa', rot: 'Ativa', tipo: 'cb' }
      ],
      novo: { tipo: 'ADM', ordem: 500, espera: true, ativa: true }
    },
    dem: {
      rot: 'Demandas', novoRot: '+ Nova demanda',
      desc: 'O que pode ser escolhido no atendimento e o nome que vai para o REGISTRO da planilha.',
      tabela: 'demandas', ordem: 'ordem',
      linha: x => '<b>' + e(x.nome) + '</b><small>' + e(x.tipo) + ' · ordem ' + e(x.ordem) + (x.formulario ? ' · formulário ' + e(x.formulario) : '') +
        (x.destino ? ' · destino ' + e(x.destino) : '') + '</small><div>' +
        (x.so_tecnico ? '<span class="tg ro">só técnico</span>' : '') + (x.so_observacao ? '<span class="tg">só observação</span>' : '') +
        (x.conta_reuniao ? '<span class="tg az">conta reunião</span>' : '') + (x.automatica ? '<span class="tg">automática</span>' : '') +
        (x.ativa ? '' : '<span class="tg vm">desativada</span>') + '</div>',
      campos: [
        { k: 'nome', rot: 'Nome', larg: 2, dica: 'Igual ao da lista da planilha REGISTRO (colunas G..J).' },
        { k: 'tipo', rot: 'Tipo', tipo: 'sel', ops: TIPO_OPS },
        { k: 'ordem', rot: 'Ordem na lista', tipo: 'num' },
        { k: 'formulario', rot: 'Formulário (código do modelo)', dica: 'Ex.: CONSULTA, DMAE, CERT. Vazio = sem formulário.' },
        { k: 'destino', rot: 'Destino', tipo: 'sel', ops: DESTINOS },
        { k: 'nome_registro', rot: 'Nome gravado no REGISTRO (se diferente)', dica: 'Ex.: SOLICITAÇÃO BPC grava ORIENTAÇÕES BPC.' },
        { k: 'texto_descricao', rot: 'Texto acrescentado na descrição', dica: 'Para os relatórios acharem.' },
        { k: 'so_tecnico', rot: 'Só técnico escolhe (PSICOSSOCIAL/GERAL)', tipo: 'cb' },
        { k: 'so_observacao', rot: 'Só observação (não ocupa os 4 campos)', tipo: 'cb' },
        { k: 'marca_unipessoal', rot: 'Marca ATUALIZADO na Unipessoal', tipo: 'cb' },
        { k: 'conta_reuniao', rot: 'Conta como Reunião na estatística', tipo: 'cb' },
        { k: 'automatica', rot: 'Automática (o sistema põe; não aparece para escolher)', tipo: 'cb' },
        { k: 'ativa', rot: 'Ativa', tipo: 'cb' }
      ],
      novo: { tipo: 'ADM', ordem: 500, ativa: true }
    },
    // Links úteis (parte 8d): a janela 🔗 do topo. A ordem é por grupo e, dentro dele, pelo número.
    links: {
      rot: 'Links úteis', novoRot: '+ Novo link',
      desc: 'Os links da janela 🔗 do topo, por grupo. "Link extra" vira um segundo botão (ex.: o PDF). Para tirar da janela, desmarque "Ativo".',
      tabela: 'links_uteis', ordens: ['grupo', 'ordem'],
      linha: x => '<b>' + e(x.nome) + '</b><small>' + e(x.grupo) + ' · ordem ' + e(x.ordem) + (x.descricao ? ' · ' + e(x.descricao) : '') + '</small>' +
        '<div class="dica" style="word-break:break-all">' + (x.url ? e(x.url) : 'sem link') + (x.url_extra ? ' · ' + e(x.rotulo_extra || 'extra') + ': ' + e(x.url_extra) : '') + '</div>' +
        (x.ativa ? '' : '<div><span class="tg vm">fora da janela</span></div>'),
      campos: [
        { k: 'grupo', rot: 'Grupo', dica: 'Ex.: LINKS GERAIS, UTILITÁRIOS INTERNOS, UTILITÁRIOS EXTERNOS.' },
        { k: 'nome', rot: 'Nome' },
        { k: 'url', rot: 'Link', larg: 2, dica: 'O endereço inteiro, começando com https://' },
        { k: 'descricao', rot: 'Descrição (aparece entre parênteses)', larg: 2 },
        { k: 'url_extra', rot: 'Link extra (opcional)', larg: 2 },
        { k: 'rotulo_extra', rot: 'Nome do link extra', dica: 'Ex.: PDF' },
        { k: 'ordem', rot: 'Ordem dentro do grupo', tipo: 'num' },
        { k: 'ativa', rot: 'Ativo (aparece na janela)', tipo: 'cb' }
      ],
      novo: { grupo: 'UTILITÁRIOS INTERNOS', ordem: 500, ativa: true }
    },
    cfg: {
      rot: 'Planilhas e modelos',
      desc: 'Onde o sistema grava, quais modelos de formulário usa e alguns números da fila. Clique num grupo para abrir. Para trocar uma planilha ou modelo, cole o link do Google.',
      tabela: 'config', ordem: 'grupo',
      linha: x => cfgLinha(x)
    },
    // Log: só leitura. Mostra as últimas 200 linhas (o que cada um fez + os erros ERRO_TELA, ERRO_AJUDANTE, ERRO_COPIA…).
    log: { rot: 'Registro de ações', desc: 'O que cada pessoa fez no sistema e os erros, do mais novo para o mais antigo. Só leitura.' },
    // Parte 13: quanto os gatilhos do ajudante gastaram da cota do Google (90 min/dia). Só leitura.
    uso: { rot: 'Gasto dos gatilhos', desc: 'Quanto tempo os gatilhos do ajudante gastaram por dia. A conta do Google dá 90 minutos por dia; passou disso, as cópias automáticas param até a cota renovar. Só leitura.' },
    // 09/12: a lista de revisão cadastral (sql/42), importada uma vez e limpa quando acabar.
    revl: { rot: 'Lista de revisão', desc: 'A lista de revisão cadastral (famílias não unipessoais). Importe uma vez colando a planilha ou escolhendo o arquivo; o alerta aparece pelo CPF do RF. Quando acabar, esconda ou limpe.' }
  };
  let soErros = false;
  const abertos = {};   // grupos de ajustes abertos (nome do grupo → true)

  function eu() { return (App.ctx() && App.ctx().usuario) || {}; }
  /** Pode mudar os ajustes? Adm E com a função "Configurações do sistema" (o banco confere de novo). */
  function temCfg() { return !!(eu().adm && (eu().funcoes || []).indexOf('CONFIG') >= 0); }

  function abrir(elemento) {
    el = elemento;
    el.innerHTML = App.cfgFaixa('config') + '<div class="card"><div class="row"><h2 class="cresce" style="margin:0">Ajustes do sistema</h2>' +
      '<button type="button" id="cNovo">+ Novo</button></div>' +
      '<div class="subnav" style="margin-top:12px">' + Object.keys(PARTES).map(k => '<button type="button" data-p="' + k + '">' + PARTES[k].rot + '</button>').join('') + '</div>' +
      '<p class="sub" id="cDesc" style="margin:0 0 10px"></p>' +
      '<div id="cLista"><p class="mut">Carregando…</p></div></div>';
    el.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { parte = b.dataset.p; carregar(); }; });
    el.querySelector('#cNovo').onclick = () => editar(null);
    App.cfgLiga(el);
    carregar();
  }

  async function carregar() {
    if (!el) return;
    const p = PARTES[parte];
    el.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === parte));
    // Ajustes novos entram pelo SQL (cada chave é usada por algum código), então não há "+ Novo" ali.
    el.querySelector('#cNovo').classList.toggle('hide', parte === 'cfg' || parte === 'log' || parte === 'uso' || parte === 'revl');
    el.querySelector('#cNovo').textContent = p.novoRot || '+ Novo';
    el.querySelector('#cDesc').textContent = p.desc || '';
    if (parte === 'log') return carregarLog();
    if (parte === 'uso') return carregarUso();
    if (parte === 'revl') return carregarRevLista();
    const r = await App.tarefa(async () => {
      let q = BD.cli.from(p.tabela).select('*');
      if (parte === 'cfg') q = q.order('grupo').order('chave');
      else { (p.ordens || [p.ordem]).forEach(o => { q = q.order(o); }); q = q.order('nome'); }
      const { data, error } = await q;
      if (error) throw BD.traduz(error);
      return data;
    });
    if (!r) return;
    dados = parte === 'cfg' ? r.filter(x => CFG_OCULTAS.indexOf(x.chave) < 0) : r;

    // Ajustes: um grupo fechado por assunto (Planilhas, Modelos, Fila…), com a contagem do que
    // está preenchido no título. Abrir só o grupo que interessa deixa a tela curta. Quem não
    // tem a função CONFIG vê a lista sem o botão Editar.
    if (parte === 'cfg') {
      const pode = temCfg();
      const aviso = pode ? '' : '<p class="sub" style="margin:8px 0">Para mudar os ajustes é preciso a função Configurações do sistema.</p>';
      const grupos = [];
      dados.forEach((x, i) => {
        let g = grupos[grupos.length - 1];
        if (!g || g.nome !== x.grupo) { g = { nome: x.grupo, itens: [] }; grupos.push(g); }
        g.itens.push(i);
      });
      const corpo = grupos.map(g => {
        // Só os de ID/modelo/aba têm "preenchido ou não"; os outros (números, textos) sempre têm valor.
        const contaveis = g.itens.filter(i => cfgTipo(dados[i].chave) !== 'outro');
        const cheios = contaveis.filter(i => cfgTexto(dados[i].valor)).length;
        const resumo = contaveis.length ? cheios + ' de ' + contaveis.length + ' preenchidos' : g.itens.length + ' ajuste' + (g.itens.length > 1 ? 's' : '');
        return '<details class="alD cfgG"' + (abertos[g.nome] ? ' open' : '') + ' data-g="' + e(g.nome) + '">' +
          '<summary><b>' + e(g.nome) + '</b> <span class="sub">· ' + e(resumo) + '</span></summary>' +
          g.itens.map(i => '<div class="lin"><div class="txt">' + PARTES.cfg.linha(dados[i]) + '</div>' +
            (pode ? '<button type="button" class="sec sm" data-i="' + i + '">Editar</button>' : '') + '</div>').join('') +
          '</details>';
      }).join('');
      el.querySelector('#cLista').innerHTML = aviso + (dados.length ? corpo : '<p class="mut">Nada aqui ainda.</p>');
      // Lembra quais grupos estão abertos (ao salvar, a lista é redesenhada).
      el.querySelectorAll('#cLista details[data-g]').forEach(d => {
        d.addEventListener('toggle', () => { abertos[d.dataset.g] = d.open; });
      });
      if (pode) el.querySelectorAll('#cLista [data-i]').forEach(b => { b.onclick = () => editar(dados[Number(b.dataset.i)]); });
      return;
    }

    el.querySelector('#cLista').innerHTML = dados.length ? dados.map((x, i) =>
      '<div class="lin' + (x.ativa === false ? ' apagado' : '') + '"><div class="txt">' + p.linha(x) + '</div>' +
      '<button type="button" class="sec sm" data-i="' + i + '">Editar</button></div>').join('') : '<p class="mut">Nada aqui ainda.</p>';
    el.querySelectorAll('#cLista [data-i]').forEach(b => { b.onclick = () => editar(dados[Number(b.dataset.i)]); });
  }

  // Log (só leitura). "Só erros" = ações que começam com ERRO_ (tela, ajudante, cópia para a planilha).
  // Por que só 200: o log cresce todo dia; para ver mais antigo, o Adm consulta no Supabase (Table Editor → log).
  // 08/12 (Irving: "filtros nos logs"): além do "Só erros", dá para filtrar por texto (procura
  // na ação, no alvo, no detalhe e no login), pelo começo da ação (ex.: PLANILHA, UNI, LOGIN),
  // pela pessoa (login) e pelo período. Continua trazendo no máximo 200 linhas, as mais novas.
  const logF = { q: '', acao: '', login: '', de: '', ate: '' };
  // Tira do texto o que tem significado no filtro do banco (vírgula, parênteses, % e *).
  const limpaF = v => String(v || '').replace(/[,()%*\\]/g, ' ').trim();
  async function carregarLog() {
    const r = await App.tarefa(async () => {
      let q = BD.cli.from('log').select('em, login, acao, alvo, detalhe').order('em', { ascending: false }).limit(200);
      if (soErros) q = q.like('acao', 'ERRO%');
      const t = limpaF(logF.q), ac = limpaF(logF.acao).toUpperCase(), lg = limpaF(logF.login);
      if (t) q = q.or('acao.ilike.*' + t + '*,alvo.ilike.*' + t + '*,detalhe.ilike.*' + t + '*,login.ilike.*' + t + '*');
      if (ac) q = q.ilike('acao', ac + '%');
      if (lg) q = q.ilike('login', '%' + lg + '%');
      if (/^\d{4}-\d{2}-\d{2}$/.test(logF.de)) q = q.gte('em', logF.de + 'T00:00:00-03:00');
      if (/^\d{4}-\d{2}-\d{2}$/.test(logF.ate)) q = q.lte('em', logF.ate + 'T23:59:59.999-03:00');
      const { data, error } = await q;
      if (error) throw BD.traduz(error);
      return data;
    });
    if (!r || parte !== 'log') return;
    const quando = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('pt-BR'); };
    const temFiltro = soErros || logF.q || logF.acao || logF.login || logF.de || logF.ate;
    el.querySelector('#cLista').innerHTML =
      '<div class="logF">' +
        '<input id="lfQ" placeholder="Procurar (ação, detalhe, alvo, login)" value="' + e(logF.q) + '">' +
        '<input id="lfAcao" placeholder="Ação começa com (ex.: PLANILHA)" value="' + e(logF.acao) + '">' +
        '<input id="lfLogin" placeholder="Login" value="' + e(logF.login) + '">' +
        '<label>De <input id="lfDe" type="date" value="' + e(logF.de) + '"></label>' +
        '<label>Até <input id="lfAte" type="date" value="' + e(logF.ate) + '"></label>' +
      '</div>' +
      '<div class="row" style="margin:4px 0 8px;gap:8px;flex-wrap:wrap"><label class="cb"><input type="checkbox" id="cErros"' + (soErros ? ' checked' : '') + '> Só erros</label>' +
        '<button type="button" class="sm" id="lfIr">Filtrar</button>' +
        (temFiltro ? '<button type="button" class="sec sm" id="lfLimpa">Limpar filtros</button>' : '') +
        '<span class="cresce"></span><span class="sub">' + r.length + (r.length >= 200 ? ' (as 200 mais novas)' : '') + ' linha(s)</span>' +
        '<button type="button" class="sec sm" id="cAtual">↻ Atualizar</button></div>' +
      (r.length ? r.map(x => '<div class="lin"><div class="txt"><b>' + e(x.acao) + '</b>' +
        (/^ERRO/.test(x.acao) ? ' <span class="tg vm">erro</span>' : '') +
        '<small>' + e(quando(x.em)) + ' · ' + e(x.login || '—') + (x.alvo ? ' · ' + e(x.alvo) : '') + '</small>' +
        (x.detalhe ? '<div class="dica" style="white-space:pre-wrap;word-break:break-word">' + e(x.detalhe) + '</div>' : '') +
        '</div></div>').join('') : '<p class="mut">' + (temFiltro ? 'Nada encontrado com esses filtros.' : 'Log vazio.') + '</p>');
    const q = s => el.querySelector(s);
    const filtrar = () => {
      logF.q = q('#lfQ').value.trim(); logF.acao = q('#lfAcao').value.trim(); logF.login = q('#lfLogin').value.trim();
      logF.de = q('#lfDe').value; logF.ate = q('#lfAte').value;
      carregarLog();
    };
    q('#lfIr').onclick = filtrar;
    ['#lfQ', '#lfAcao', '#lfLogin'].forEach(s => q(s).addEventListener('keydown', ev => { if (ev.key === 'Enter') filtrar(); }));
    ['#lfDe', '#lfAte'].forEach(s => q(s).addEventListener('change', filtrar));
    if (q('#lfLimpa')) q('#lfLimpa').onclick = () => { Object.keys(logF).forEach(k => { logF[k] = ''; }); soErros = false; carregarLog(); };
    q('#cErros').onchange = ev => { soErros = ev.target.checked; filtrar(); };
    q('#cAtual').onclick = carregarLog;
  }

  // =====================================================================================
  // Gasto dos gatilhos (parte 13). Os números ficam no próprio ajudante (Uso.gs), nas
  // Propriedades do script, e chegam pela ação 'usoGatilhos' (só Adm). Por que lá e não no
  // banco: o ajCopiar roda de minuto em minuto, e gravar no banco a cada vez gastaria
  // internet e tempo do próprio gatilho; a Propriedade custa milissegundos.
  // =====================================================================================
  const USO_NOMES = {
    ajCopiar: 'Cópias para a planilha (1 min)',
    ajAlertasCopiar: 'Leitura das planilhas (15 min)',
    ajAlertasNoite: 'Cópia completa da noite (22h)',
    ajIndices: 'Índices de certidões e DSF (1 h)',
    ajPlanilhaEditada: 'Edição à mão na planilha',
    ajHorarioLigar: 'Liga os gatilhos (10h)',
    ajHorarioDesligar: 'Desliga os gatilhos (19h)'
  };
  /** 95000 ms → "1 min 35 s"; 800 → "0,8 s". */
  function usoTempo(ms) {
    ms = Number(ms) || 0;
    if (ms < 10000) return (ms / 1000).toFixed(1).replace('.', ',') + ' s';
    const s = Math.round(ms / 1000), m = Math.floor(s / 60);
    return m ? m + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : '') : s + ' s';
  }
  function usoDia(d) { return d.slice(6, 8) + '/' + d.slice(4, 6) + '/' + d.slice(0, 4); }

  async function carregarUso() {
    const r = await App.tarefa(() => BD.ajudante('usoGatilhos', {}));
    if (!r || parte !== 'uso') return;
    const lim = (r.limiteMin || 90) * 60000;
    const hoje = (r.dias || []).find(x => x.dia === r.hoje) || { dia: r.hoje, ms: 0, fns: {} };
    const pct = Math.min(100, Math.round(hoje.ms / lim * 100));
    // Verde até 60%, amarelo até 85%, vermelho acima: dá tempo de agir antes de estourar.
    const cor = pct >= 85 ? 'vm' : pct >= 60 ? 'am' : 'vd';
    const barra = '<div style="height:12px;border-radius:6px;background:var(--linha,#ddd);overflow:hidden;margin:6px 0">' +
      '<div style="height:100%;width:' + pct + '%;background:' + (cor === 'vm' ? '#c62828' : cor === 'am' ? '#f9a825' : '#2e7d32') + '"></div></div>';
    const quando = t => t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
    const fns = Object.keys(hoje.fns).sort((a, b) => (hoje.fns[b].ms || 0) - (hoje.fns[a].ms || 0));
    const linhas = fns.map(f => {
      const u = hoje.fns[f];
      return '<div class="lin"><div class="txt"><b>' + e(USO_NOMES[f] || f) + '</b>' +
        '<small>' + e(f) + ' · ' + e(usoTempo(u.ms)) + ' em ' + u.n + ' execuç' + (u.n === 1 ? 'ão' : 'ões') +
        ' · média ' + e(usoTempo(u.n ? u.ms / u.n : 0)) + ' · a mais longa ' + e(usoTempo(u.max)) +
        ' · última às ' + e(quando(u.ult)) +
        (u.erros ? ' · <span class="tg vm">' + u.erros + ' com erro</span>' : '') + '</small></div></div>';
    }).join('');
    const antigos = (r.dias || []).filter(x => x.dia !== r.hoje).map(x =>
      '<div class="lin"><div class="txt"><b>' + e(usoDia(x.dia)) + '</b> <small>' + e(usoTempo(x.ms)) + ' de ' + (r.limiteMin || 90) + ' min' +
      (x.ms > lim ? ' · <span class="tg vm">passou da cota</span>' : '') + '</small></div></div>').join('');
    const gat = r.gatilhos == null ? '<span class="mut">não consegui ler</span>'
      : r.gatilhos.length ? r.gatilhos.map(g => '<span class="tg">' + e(g) + '</span>').join(' ') : '<span class="mut">nenhum</span>';
    el.querySelector('#cLista').innerHTML =
      '<div class="row" style="margin:8px 0"><b class="cresce">Hoje (' + e(usoDia(hoje.dia)) + '): ' + e(usoTempo(hoje.ms)) + ' de ' + (r.limiteMin || 90) + ' min</b>' +
      '<span class="tg ' + cor + '">' + pct + '%</span> <button type="button" class="sec sm" id="cAtual">↻ Atualizar</button></div>' + barra +
      (linhas || '<p class="mut">Nenhum gatilho rodou hoje ainda.</p>') +
      (antigos ? '<h3 style="margin:16px 0 4px">Dias anteriores</h3>' + antigos : '') +
      '<p class="sub" style="margin:14px 0 4px">Gatilhos instalados agora: ' + gat + '</p>' +
      '<p class="dica">O tempo é medido dentro de cada função. O Google conta também a partida de cada execução (em geral menos de 1 s), ' +
      'então o número oficial é um pouco maior. Rodar uma função pelo editor também entra aqui. O dia vai de 0h a 0h.</p>';
    el.querySelector('#cAtual').onclick = carregarUso;
  }

  // =====================================================================================
  // LISTA DE REVISÃO CADASTRAL (09/12, sql/42)
  // Irving: "importar uma única vez e uma configuração para limpar". A planilha chega com
  // ~45 colunas (PUBLICO, COD FAMILIAR, NOME RF, NIS RF, CPF RF, ..., LIMITE_BLOQ_PBF,
  // LIMITE_CANC_PBF ...). A tela lê o texto colado (do Excel/Sheets sai separado por TAB)
  // ou o arquivo .txt/.tsv/.csv, acha as colunas PELO TÍTULO (se faltar título, usa a
  // posição: A, E, Z e AA) e manda ao banco de 500 em 500. Os dados não passam pelo GitHub
  // nem pelo ajudante: vão do navegador do Adm direto para o banco.
  // =====================================================================================
  const RL_LOTE = 500;
  /** Título da coluna sem acento, maiúsculo, "_" e espaços repetidos viram um espaço. */
  function rlNorm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[_\s]+/g, ' ').trim().toUpperCase();
  }
  /** Separa o texto em linhas e células, respeitando aspas (célula com TAB ou quebra de linha). */
  function rlCelulas(txt, sep) {
    const linhas = [];
    let lin = [], cel = '', aspas = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (aspas) {
        if (ch === '"') { if (txt[i + 1] === '"') { cel += '"'; i++; } else aspas = false; }
        else cel += ch;
      } else if (ch === '"' && cel === '') aspas = true;
      else if (ch === sep) { lin.push(cel); cel = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && txt[i + 1] === '\n') i++;
        lin.push(cel); linhas.push(lin); lin = []; cel = '';
      } else cel += ch;
    }
    if (cel !== '' || lin.length) { lin.push(cel); linhas.push(lin); }
    return linhas.filter(l => l.some(c => String(c).trim() !== ''));
  }
  /** Data em dd/mm/aaaa: aceita dd/mm/aaaa, aaaa-mm-dd e o número de série do Excel. Texto
   *  que não é data fica como veio (a planilha às vezes traz "SEM DATA" etc.). */
  function rlData(v) {
    const t = String(v == null ? '' : v).trim();
    let m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t);
    if (m) return m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + (m[3].length === 2 ? '20' + m[3] : m[3]);
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    if (m) return m[3] + '/' + m[2] + '/' + m[1];
    if (/^\d{5}$/.test(t) && +t > 20000 && +t < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + (+t) * 86400000);
      return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear();
    }
    return t;
  }
  const rlDig = v => String(v == null ? '' : v).replace(/\D/g, '');
  /** Números que o Excel encurta (tira o zero da frente): volta para o tamanho certo. */
  function rlPad(v, n, min) { const d = rlDig(v); return d && d.length >= min && d.length < n ? d.padStart(n, '0') : d; }
  function rlTel(ddd, tel) {
    const d = rlDig(ddd).slice(-2), t = rlDig(tel);
    if (t.length < 8) return '';
    const n = (t.length >= 10 ? t : d + t).slice(-11);
    return n.length === 11 ? n.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
      : n.length === 10 ? n.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3') : t;
  }
  /** Lê o texto colado/arquivo. Devolve { itens, linhas, semCpf, comTitulo, sep }. */
  function rlLer(txt) {
    txt = String(txt || '').replace(/^\uFEFF/, '');
    const l1 = (txt.split(/\r?\n/).find(x => x.trim()) || '');
    const sep = l1.indexOf('\t') >= 0 ? '\t' : (l1.split(';').length > l1.split(',').length ? ';' : ',');
    const L = rlCelulas(txt, sep);
    // A linha de títulos: uma das 5 primeiras com "CPF RF".
    let iCab = -1;
    for (let i = 0; i < Math.min(5, L.length); i++) if (L[i].some(c => rlNorm(c) === 'CPF RF')) { iCab = i; break; }
    const cab = iCab >= 0 ? L[iCab].map(rlNorm) : [];
    const col = (nome, pos) => { const i = cab.indexOf(nome); return i >= 0 ? i : (iCab >= 0 && nome !== 'PUBLICO' && nome !== 'CPF RF' && nome !== 'LIMITE BLOQ PBF' && nome !== 'LIMITE CANC PBF' ? -1 : pos); };
    const C = {
      pub: col('PUBLICO', 0), cod: col('COD FAMILIAR', 1), nome: col('NOME RF', 2), nis: col('NIS RF', 3), cpf: col('CPF RF', 4),
      bairro: col('BAIRRO', 8), tipo: col('TIPO', 9), titulo: col('TITULO', 10), logr: col('LOGRADOURO', 11), num: col('NUMERO', 12),
      comp1: col('COMPLEMENTO1', 13), comp2: col('COMPLEMENTO2', 14), cep: col('CEP', 15),
      ddd: col('DDD', 20), tel: col('TEL 1', 21), bloq: col('LIMITE BLOQ PBF', 25), canc: col('LIMITE CANC PBF', 26)
    };
    const titulos = iCab >= 0 ? L[iCab].map(x => String(x).trim()) : [];
    const por = {};
    let semCpf = 0, repetidos = 0, doisCpfs = 0;
    L.slice(iCab + 1).forEach(r => {
      const g = i => (i >= 0 && r[i] != null ? String(r[i]).trim() : '');
      // Irving (09/12): "tem até 2 CPFs". Uma célula com dois CPFs vira duas linhas da lista
      // (o alerta acha pelos dois); o 2º não é o RF, então não entra na base de pessoas.
      const bruto = g(C.cpf);
      let cpfs = rlDig(bruto).length <= 11 ? [rlPad(bruto, 11, 9)]
        : (bruto.match(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g) || []).map(rlDig);
      cpfs = cpfs.filter(c => c.length === 11);
      if (!cpfs.length) { semCpf++; return; }
      if (cpfs.length > 1) doisCpfs++;
      cpfs.forEach((cpf, ordem) => {
      if (por[cpf]) repetidos++;
      const dados = {};
      titulos.forEach((tt, i) => { if (tt && g(i)) dados[tt] = g(i); });
      const rua = [g(C.tipo), g(C.titulo), g(C.logr)].filter(Boolean).join(' ');
      const cep = rlPad(g(C.cep), 8, 7);
      por[cpf] = {
        cpf: cpf, publico: g(C.pub), cod: rlPad(g(C.cod), 11, 8), nome: g(C.nome), nis: rlPad(g(C.nis), 11, 9),
        bloq: rlData(g(C.bloq)), canc: rlData(g(C.canc)), dados: dados,
        pessoa: {
          tel: rlTel(g(C.ddd), g(C.tel)), rua: rua, num: g(C.num), comp: [g(C.comp1), g(C.comp2)].filter(Boolean).join(' '),
          bairro: g(C.bairro), cep: cep.length === 8 ? cep.slice(0, 5) + '-' + cep.slice(5) : ''
        }
      };
      if (ordem > 0) por[cpf].soLista = true;
      });
    });
    const itens = Object.keys(por).map(k => por[k]);
    return { itens: itens, linhas: L.length - (iCab + 1), semCpf: semCpf, repetidos: repetidos, doisCpfs: doisCpfs, comTitulo: iCab >= 0, sep: sep };
  }
  /** Arquivo → texto. Tenta UTF-8; se não for, lê como Windows-1252 (o "Salvar como" do Excel). */
  async function rlArquivo(f) {
    const buf = await f.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (_) { return new TextDecoder('windows-1252').decode(buf); }
  }

  let rlLido = null;   // o que foi lido e ainda não enviado
  // 10/12 (Irving: "onde apareceu quantas entraram na base de pessoas"): o resultado só
  // aparecia no aviso de 3 s. Agora fica guardado neste computador e aparece no painel.
  const RL_ULT = 'cras_revlista_ultima';
  function rlUltima() { try { return JSON.parse(localStorage.getItem(RL_ULT) || 'null'); } catch (_) { return null; } }
  async function carregarRevLista() {
    const r = await App.tarefa(() => BD.rpc('revisao_lista_resumo', {}));
    if (!r || parte !== 'revl') return;
    const L = el.querySelector('#cLista');
    if (r.total > 0) {
      L.innerHTML =
        '<div class="lin"><div class="txt"><b>' + r.total.toLocaleString('pt-BR') + ' família(s) na lista</b>' +
        '<small>importada em ' + e(r.importadoEm || '—') + ' · ' + r.dispensados.toLocaleString('pt-BR') + ' dispensada(s) no atendimento</small>' +
        '<div>' + (r.ligada ? '<span class="tg vd">alerta aparecendo</span>' : '<span class="tg vm">alerta escondido de todos</span>') + '</div>' +
        (u => !u ? '' : '<div class="dica">Última importação (feita neste computador, em ' + e(u.em) + '): ' + Number(u.gravados).toLocaleString('pt-BR') + ' família(s)' +
          (u.pes ? ' · base de pessoas: <b>' + Number(u.pessoasNovas).toLocaleString('pt-BR') + ' pessoa(s) nova(s)</b>, ' +
            Number(u.pessoasJaNaBase).toLocaleString('pt-BR') + ' já estavam (não mexi)' : ' · sem mexer na base de pessoas') +
          (u.ignorados ? ' · ' + Number(u.ignorados).toLocaleString('pt-BR') + ' com CPF inválido' : '') + '</div>')(rlUltima()) +
        '</div></div>' +
        '<div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">' +
          '<button type="button" class="sec" id="rlLiga">' + (r.ligada ? 'Esconder o alerta de todos' : 'Mostrar o alerta de novo') + '</button>' +
          '<button type="button" class="dang" id="rlLimpa">Limpar a lista</button></div>' +
        '<p class="dica">Esconder: a lista fica guardada, só o alerta some (dá para mostrar de novo). Limpar: apaga a lista inteira. ' +
        'As pessoas que a importação acrescentou à base de pessoas continuam lá. Para importar outra lista, limpe primeiro.</p>';
      L.querySelector('#rlLiga').onclick = async () => {
        const ok = await App.tarefa(() => BD.rpc('revisao_lista_ligar', { p_liga: !r.ligada }), r.ligada ? 'Alerta escondido.' : 'Alerta aparecendo de novo.');
        if (ok != null) carregarRevLista();
      };
      L.querySelector('#rlLimpa').onclick = async () => {
        if (!(await App.confirmar('Apagar a lista de revisão inteira (' + r.total.toLocaleString('pt-BR') + ' famílias)? Não tem volta: para ter de novo, só importando outra vez.', 'Apagar a lista', true))) return;
        const n = await App.tarefa(() => BD.rpc('revisao_lista_limpar', {}));
        if (n != null) { App.aviso(n.toLocaleString('pt-BR') + ' linha(s) apagada(s).', 'ok'); carregarRevLista(); }
      };
      return;
    }
    rlLido = null;
    L.innerHTML =
      '<p class="sub" style="margin:6px 0">Nenhuma lista importada. Abra a planilha, selecione tudo (com a linha dos títulos), copie e cole aqui; ou escolha o arquivo salvo como .txt/.tsv/.csv.</p>' +
      '<input type="file" id="rlArq" accept=".txt,.tsv,.csv,text/plain,text/csv">' +
      '<textarea id="rlTxt" rows="6" style="width:100%;margin-top:8px;font-family:monospace;font-size:12px" placeholder="Cole aqui a planilha (com a linha PUBLICO, COD FAMILIAR, NOME RF, ... CPF RF ...)"></textarea>' +
      '<div id="rlPrev" class="sub" style="margin:6px 0"></div>' +
      '<label class="cb" style="margin:8px 0"><input type="checkbox" id="rlPes" checked> Também alimentar a base de pessoas com o RF de cada família</label>' +
      '<p class="dica" style="margin-top:0">Só entra quem AINDA NÃO está na base (com nome, NIS, telefone, endereço, CEP e código familiar). ' +
      'CPF que já está na base é ignorado: o que veio dos formulários não muda. Limpar a lista depois não tira essas pessoas.</p>' +
      '<div class="row" style="gap:8px;margin-top:8px"><button type="button" id="rlIr" disabled>Importar</button><span class="sub" id="rlProg"></span></div>';
    const prev = () => {
      const p = L.querySelector('#rlPrev'), b = L.querySelector('#rlIr');
      if (!rlLido || !rlLido.itens.length) {
        p.innerHTML = rlLido ? '<span style="color:var(--err)">Não achei nenhum CPF RF válido. Confira se copiou a coluna CPF RF (com a linha dos títulos).</span>' : '';
        b.disabled = true; return;
      }
      const x = rlLido.itens[0];
      p.innerHTML = '<b>' + rlLido.itens.length.toLocaleString('pt-BR') + ' família(s)</b> com CPF RF' +
        (rlLido.semCpf ? ' · ' + rlLido.semCpf + ' linha(s) sem CPF válido (ficam de fora)' : '') +
        (rlLido.doisCpfs ? ' · ' + rlLido.doisCpfs + ' linha(s) com 2 CPFs (os dois entram na lista)' : '') +
        (rlLido.repetidos ? ' · ' + rlLido.repetidos + ' CPF(s) repetido(s) (fica a última linha)' : '') +
        (rlLido.comTitulo ? '' : ' · <span style="color:var(--err)">sem a linha dos títulos: usei a posição das colunas (A, E, Z, AA)</span>') +
        '<br>Confira a 1ª: Público <b>' + e(x.publico || '—') + '</b> · Bloqueio <b>' + e(x.bloq || '—') + '</b> · Cancelamento <b>' + e(x.canc || '—') + '</b>';
      b.disabled = false;
    };
    L.querySelector('#rlTxt').oninput = ev => { rlLido = ev.target.value.trim() ? rlLer(ev.target.value) : null; prev(); };
    L.querySelector('#rlArq').onchange = async ev => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      if (/\.xlsx?$/i.test(f.name)) { App.aviso('Arquivo do Excel não dá: salve como "Texto (separado por tabulações)" ou copie e cole.', 'err'); return; }
      try { rlLido = rlLer(await rlArquivo(f)); L.querySelector('#rlTxt').value = ''; prev(); }
      catch (err) { App.aviso('Não consegui ler o arquivo: ' + ((err && err.message) || err), 'err'); }
    };
    L.querySelector('#rlIr').onclick = () => rlImportar(L);
  }

  async function rlImportar(L) {
    if (!rlLido || !rlLido.itens.length) return;
    const itens = rlLido.itens, pes = L.querySelector('#rlPes').checked;
    if (!(await App.confirmar('Importar ' + itens.length.toLocaleString('pt-BR') + ' família(s) para a lista de revisão' +
      (pes ? ' e alimentar a base de pessoas' : '') + '?', 'Importar'))) return;
    const prog = L.querySelector('#rlProg'), b = L.querySelector('#rlIr');
    b.disabled = true;
    const solta = App.bloquear('Importando a lista de revisão…');
    const tot = { gravados: 0, ignorados: 0, pessoasNovas: 0, pessoasJaNaBase: 0 };
    let i = 0;
    try {
      for (; i < itens.length; i += RL_LOTE) {
        prog.textContent = 'Enviando ' + Math.min(i + RL_LOTE, itens.length).toLocaleString('pt-BR') + ' de ' + itens.length.toLocaleString('pt-BR') + '…';
        const r = await BD.rpc('revisao_lista_importar', { p_itens: itens.slice(i, i + RL_LOTE), p_pessoas: pes });
        Object.keys(tot).forEach(k => { tot[k] += (r && r[k]) || 0; });
      }
      try { await BD.rpc('revisao_lista_importou', { p_total: tot.gravados, p_pessoas: pes }); } catch (_) { /* só o log */ }
      try { localStorage.setItem(RL_ULT, JSON.stringify(Object.assign({ pes: pes, em: new Date().toLocaleString('pt-BR') }, tot))); } catch (_) { /* sem espaço: só não guarda */ }
      solta();
      App.aviso('Lista importada: ' + tot.gravados.toLocaleString('pt-BR') + ' família(s)' +
        (pes ? ' · ' + tot.pessoasNovas.toLocaleString('pt-BR') + ' pessoa(s) nova(s) na base; ' + tot.pessoasJaNaBase.toLocaleString('pt-BR') + ' já estavam (não mexi)' : '') + '. O resultado fica no painel.', 'ok');
      rlLido = null;
      carregarRevLista();
    } catch (err) {
      solta();
      b.disabled = false;
      // Parou no meio: o que já foi fica, e mandar de novo não duplica (o banco troca pelo CPF).
      prog.textContent = 'Parou em ' + i.toLocaleString('pt-BR') + ' de ' + itens.length.toLocaleString('pt-BR') + '. Clique Importar de novo (o que já foi não duplica).';
      App.aviso((err && err.message) ? err.message : String(err), 'err');
      App.logErro('revisao_lista:importar', (err && err.message) ? err.message : String(err));
    }
  }

  // =====================================================================================
  // Ajustes que são ID/link (modelos, planilhas, pasta) ou nome de aba
  // =====================================================================================
  /** doc = modelo do Docs · planilha = ID de planilha · pasta = pasta do Drive · aba · curto · outro. */
  function cfgTipo(k) {
    if (/^MODELO_/.test(k)) return 'doc';
    if (/^ID_/.test(k)) return 'planilha';
    // PASTA_TEMP, PASTA_CI, PASTA_ESTATISTICA, PASTA_DOCUMENTOS: link ou ID de pasta do Drive.
    if (/^PASTA_/.test(k)) return 'pasta';
    if (/^ABA_/.test(k)) return 'aba';
    // Coluna do CPF e primeira linha do histórico antigo: texto curto, pode ficar vazio (usa o padrão).
    if (k === 'LEGADO_COL_CPF' || k === 'LEGADO_PRIMEIRA') return 'curto';
    // 10/12: o código do aparelho do WhatsApp (ex.: DF17-3D8A-BDF9). Texto curto, mostrado como
    // está e pode ficar vazio (vazio = não conta o WhatsApp).
    if (k === 'WHATS_APARELHO') return 'curto';
    return 'outro';
  }
  function cfgTexto(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    return JSON.stringify(v);
  }
  /** Do link (…/d/ID ou …/folders/ID) ou do próprio ID, devolve só o ID; texto inválido = ''. */
  function cfgId(v) {
    const t = String(v == null ? '' : v).trim();
    if (!t) return '';
    const m = /\/d\/([A-Za-z0-9_-]+)/.exec(t) || /\/folders\/([A-Za-z0-9_-]+)/.exec(t);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]+$/.test(t) ? t : '';
  }
  function cfgUrl(k, id) {
    const t = cfgTipo(k);
    return t === 'doc' ? 'https://docs.google.com/document/d/' + id
      : t === 'pasta' ? 'https://drive.google.com/drive/folders/' + id
        : 'https://docs.google.com/spreadsheets/d/' + id;
  }

  /**
   * O rótulo guardado no banco junta o nome e o que acontece quando está vazio
   * ("Aba do CONTROLE. Vazio = CONTROLE."). Na tela eles ficam separados: o nome em cima e,
   * só quando o ajuste está vazio, "vazio: usa CONTROLE".
   */
  function cfgRotulo(x) {
    const r = String(x.rotulo || x.chave);
    const m = /^(.*?)\.?\s*Vazio\s*=\s*(.*?)\.?\s*$/i.exec(r);
    let nome = m ? m[1] : r;
    // "ID da planilha principal" → "Planilha principal": o "ID" é detalhe técnico.
    nome = nome.replace(/^ID d[aoe]s?\s+(\S)/i, (s, l) => l.toUpperCase());
    return { nome: nome, vazio: m ? m[2] : '' };
  }

  function cfgLinha(x) {
    const t = cfgTipo(x.chave);
    const val = cfgTexto(x.valor);
    const rot = cfgRotulo(x);
    let estado;
    if (t === 'outro') {
      // Números e textos: mostra o valor. Uma lista (ex.: critérios de renda) só diz quantos itens tem.
      estado = Array.isArray(x.valor) ? '<span class="tg az">lista com ' + x.valor.length + ' itens</span>'
        : (x.valor && typeof x.valor === 'object') ? '<span class="tg az">vários valores</span>'
          : '<span class="tg az">' + e(val) + '</span>';
    } else if (!val) {
      // Vazio não é erro: diz o que o sistema faz assim ("vazio → CONTROLE", "vazio → não consulta o SUAS").
      estado = '<span class="tg">vazio</span>' + (rot.vazio ? ' <small>→ ' + e(rot.vazio) + '</small>' : '');
    } else if (t === 'aba' || t === 'curto') {
      estado = '<span class="tg vd">✔ ' + e(val) + '</span>';   // o nome da aba / a coluna: dá para ler
    } else {
      estado = '<span class="tg vd">✔ preenchido</span>';      // ID do Google: não adianta mostrar
      if (/^[A-Za-z0-9_-]+$/.test(val)) {
        estado += ' <a class="abrir" href="' + e(cfgUrl(x.chave, val)) + '" target="_blank" rel="noopener">Abrir</a>';
      }
    }
    // A chave técnica (ex.: ID_PRINCIPAL) fica só na dica do mouse: serve para suporte.
    return '<b title="' + e(x.chave) + '">' + e(rot.nome) + '</b><div style="margin-top:2px">' + estado + '</div>';
  }

  // Campos da janela de um ajuste: o tipo do campo segue o tipo do valor guardado.
  function cfgCampos(x) {
    const t = cfgTipo(x.chave);
    const tipo = typeof x.valor === 'number' ? 'num' : typeof x.valor === 'boolean' ? 'cb'
      : (x.valor && typeof x.valor === 'object') ? 'json' : 'texto';
    const dica = t === 'doc' ? 'Cole o link do Google Docs (docs.google.com/document/d/… ou o link do Drive) ou só o ID.'
      : t === 'planilha' ? 'Cole o link da planilha (docs.google.com/spreadsheets/d/…) ou só o ID.'
        : t === 'pasta' ? 'Cole o link da pasta (drive.google.com/drive/folders/…) ou só o ID.'
          : t === 'aba' ? 'Nome exato da aba. Vazio = o padrão do sistema.'
            : t === 'curto' ? (x.chave === 'LEGADO_COL_CPF'
              ? 'Coluna do CPF na planilha (letra ou número). Vazio = C.'
              : x.chave === 'WHATS_APARELHO'
                ? 'O código do aparelho como aparece na coluna B da aba Relatórios (ex.: DF17-3D8A-BDF9). Maiúsculas, minúsculas e espaços não importam.'
                : 'Primeira linha de dados da planilha. Vazio = 2.')
              : 'Chave ' + x.chave + (x.publico ? ' · todos os usuários leem' : ' · só o Adm lê');
    return [{ k: 'valor', rot: cfgRotulo(x).nome, tipo: tipo, larg: 2, dica: dica }];
  }

  function editar(x) {
    const p = PARTES[parte], novo = !x;
    const cs = parte === 'cfg' ? cfgCampos(x) : p.campos;
    const v = novo ? Object.assign({}, p.novo) : Object.assign({}, x);
    const titulo = novo ? (p.novoRot || '+ Novo').replace(/^\+\s*/, '') : parte === 'cfg' ? cfgRotulo(x).nome : (x.nome || x.chave);
    const j = App.janela('<h2>' + e(titulo) + '</h2>' + App.formHtml(cs, v) +
      (parte !== 'cfg' && parte !== 'links' && !novo ? '<div class="dica" style="margin-top:8px">Mudar o NOME não muda os atendimentos já gravados nem a lista da planilha.</div>' : '') +
      '<div class="row fim"><button type="button" class="sec" data-n>Cancelar</button><button type="button" data-s>Salvar</button></div>', true);
    j.el.querySelector('[data-n]').onclick = j.fechar;
    j.el.querySelector('[data-s]').onclick = async () => {
      let d;
      try { d = App.lerForm(j.el, cs); } catch (err) { return App.aviso(err.message, 'err'); }
      if (parte === 'cfg') {
        const t = cfgTipo(x.chave);
        if (t === 'outro') {
          if (d.valor === null || d.valor === '') return App.aviso('O ajuste não pode ficar vazio.', 'err');
        } else if (t === 'doc' || t === 'planilha' || t === 'pasta') {
          // Aceita o link inteiro e guarda só o ID. Texto que não é link nem ID: recusa.
          const raw = String(d.valor == null ? '' : d.valor).trim();
          if (raw) {
            const id = cfgId(raw);
            // Texto curto não é ID (o ajudante também ignora): evita gravar um erro de digitação.
            if (!id || id.length < (t === 'pasta' ? 10 : 20)) return App.aviso('Cole o link do Google (…/d/… ou …/folders/…) ou só o ID (letras, números, - e _).', 'err');
            d.valor = id;
          } else {
            d.valor = '';
          }
        }
        // As ABA_* e os IDs podem ficar vazios (voltam ao padrão/reserva); os outros não.
      } else {
        // Campos de texto vazios viram "nada" no banco (null), não texto vazio.
        Object.keys(d).forEach(k => { if (d[k] === '') d[k] = null; });
        if (!d.nome) return App.aviso('Preencha o nome.', 'err');
        d.nome = d.nome.toUpperCase();
        if (d.ordem === null) d.ordem = 0;
        if (parte === 'links') {
          d.grupo = String(d.grupo || 'LINKS').toUpperCase();
          // Só endereço de verdade (a janela 🔗 também ignora o que não começa com http).
          if ((d.url && !/^https?:\/\//i.test(d.url)) || (d.url_extra && !/^https?:\/\//i.test(d.url_extra)))
            return App.aviso('O link precisa começar com https:// (copie o endereço inteiro do navegador).', 'err');
        }
      }
      const ehPrincipal = parte === 'cfg' && x.chave === 'ID_PRINCIPAL';
      const ok = await App.tarefa(async () => {
        const t = BD.cli.from(p.tabela);
        let r;
        // .select() no fim: um update que a regra do banco recusou volta vazio; sem isto, a
        // tela diria "Salvo" mesmo sem ter gravado nada.
        if (novo) r = await t.insert(d).select('*');
        else if (parte === 'cfg') r = await t.update(d).eq('chave', x.chave).select('chave');
        else r = await t.update(d).eq('id', x.id).select('id');
        if (r.error) throw BD.traduz(/duplicate|unique/i.test(r.error.message) ? new Error('Já existe um item com esse nome.') : r.error);
        if (!r.data || !r.data.length) throw new Error('Não foi salvo. Confira a sua permissão para mudar os ajustes (função Configurações do sistema).');
        return true;
      }, ehPrincipal ? null : 'Salvo.');
      if (ok) {
        j.fechar();
        if (ehPrincipal) App.aviso('Ajuste salvo. Rode ajInstalarVolta no ajudante para a volta da planilha ouvir a planilha nova.', 'ok');
        carregar();
      }
    };
  }

  // menu: false = fora da barra de abas; abre pelo menu da conta → Configurações (como hoje).
  App.registrar({ id: 'config', titulo: 'Configurações', pode: u => u.adm, abrir: abrir, menu: false });
  return { carregar, _rlLer: rlLer, _rlData: rlData };
})();
