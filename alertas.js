/* =====================================================================================
   alertas.js — o bloco de ALERTAS e o de HISTÓRICO da pessoa, e os selos dos cartões
   da fila. Aparência e regras copiadas do sistema atual (Index.html: alBloco/alHtml/
   alResumo/histBloco/desHist e cardFila).
   Quem lê as planilhas da equipe é o ajudante; a tela só chama as funções do banco
   `alertas_cpf`, `alertas_fila` e `historico_cpf` (sql/14-alertas-historico.sql), que
   exigem sessão e devolvem só o CPF pedido (ou os itens da fila do dia). Para o psicossocial,
   o histórico também mostra os pareceres (`parecer_listar`, sql/11, pelo CPF) e os DSFs
   da planilha DSF CONCLUÍDO com o mesmo nome (`dsf_historico`, sql/35).
   Os alertas NUNCA bloqueiam nada: se a consulta falhar, o erro aparece DENTRO do bloco
   e o atendimento segue.
   09/12/2026: a LISTA DE REVISÃO CADASTRAL (importada uma vez pelo Adm, sql/42) vem de
   `revisao_lista_cpf`, junto com o `alertas_cpf`, e fica em `d.rl`. Se ela falhar (ou o
   sql/42 ainda não rodou), o resto dos alertas aparece normal, só sem ela.
   ===================================================================================== */
const Alertas = (() => {
  const e = App.esc;
  const $ = id => document.getElementById(id);

  const TTL_PESSOA = 2 * 3600000;   // a consulta da pessoa fica guardada por 2 h
  const TTL_FILA = 3 * 60000;       // os selos da fila, por 3 min
  const MAX_FILA = 40;              // itens por consulta da fila (o banco aceita 60)
  const SEV = ['vermelho', 'preto', 'laranja', 'amarelo', 'azul', 'ciano', 'cinza', 'verde'];

  // ---------- memória da página ----------
  const cache = {};        // chave da pessoa → { d, t }
  const seq = {};          // número do último pedido de cada pessoa (descarta resposta velha)
  const pedidos = {};      // pedido em andamento de cada pessoa (não repete ao mesmo tempo)
  const hist = {};         // CPF → histórico (a página toda)
  const histSeq = {};
  const fila = {};         // id da chegada → { d, t }
  const filaPedidos = {};  // id da chegada com pedido em andamento
  const pessoaFila = {};   // chave da pessoa → o formato dos selos (vem da consulta completa)
  let atual = { key: '', cpf: '', nome: '', d: null, buscando: false, erro: '', buscado: 0 };
  let histAtual = { cpf: '', nome: '', d: null, erro: '', buscando: false };
  let alAberto = false, hiAberto = false;
  let recopiando = 0;      // trava o "Consultar de novo" (60 s / enquanto espera)

  // ---------- utilidades ----------
  function dig(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function nrm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }
  /** A chave da pessoa: o CPF quando tem 11 números; senão, o nome. */
  function chave(cpf, nome) { const d = dig(cpf); return d.length === 11 ? d : 'N:' + nrm(nome); }
  function uniq(a) { const o = []; (a || []).forEach(x => { if (o.indexOf(x) < 0) o.push(x); }); return o; }
  function piorCor(lista) { return SEV.filter(c => (lista || []).some(x => x === c))[0] || ''; }

  /** A hora da cópia mais nova (o `atualizado` é o maior `sinc`, em milissegundos). */
  function horaCopia(d) {
    if (!d || !d.atualizado) return '';
    const n = Number(d.atualizado);
    if (!n) return '';
    const dt = new Date(n);
    if (isNaN(dt.getTime())) return '';
    return dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  }

  // =====================================================================================
  // A CONSULTA DA PESSOA
  // =====================================================================================
  /** Mostra o guardado na hora (se tiver menos de 2 h) e pede a consulta nova. */
  function daPessoa(cpf, nome) {
    const k = chave(cpf, nome), c = dig(cpf), nomeTxt = String(nome || '');
    let forcar = false;
    if (atual.key !== k) {
      atual.key = k;
      atual.cpf = c;
      atual.nome = nomeTxt;
      atual.erro = '';
      atual.buscado = 0;
      atual.buscando = false;
      const pc = cache[k];
      atual.d = (pc && Date.now() - pc.t < TTL_PESSOA) ? pc.d : null;
    } else if (atual.nome !== nomeTxt) {
      // Mesmo CPF, nome corrigido: a Unipessoal não muda, mas o SUAS casa pelo nome.
      // Força uma consulta nova (a que estiver no ar pode ter ido com o nome antigo).
      atual.nome = nomeTxt;
      atual.buscado = 0;
      atual.buscando = false;
      forcar = true;
    }
    // O desenho da tela pode ter recriado os blocos: mostra o que já temos.
    desenha();

    const pc = cache[k];
    const fresco = pc && Date.now() - pc.t < TTL_PESSOA;
    const recente = atual.buscado && Date.now() - atual.buscado < 60000;
    if (!forcar && recente && fresco) return Promise.resolve(atual.d);
    return consultar(k, c, nome, forcar).catch(() => null);
  }

  function consultar(k, c, nome, forcar) {
    if (!forcar && pedidos[k]) return pedidos[k];
    const my = (seq[k] = (seq[k] || 0) + 1);
    if (atual.key === k) { atual.buscando = true; atual.buscado = Date.now(); desenha(); }
    // A lista de revisão vai junto; erro nela vira "sem lista" (nunca estraga os alertas).
    const rl = c && c.length === 11 ? BD.rpc('revisao_lista_cpf', { p_cpf: c }).catch(() => null) : Promise.resolve(null);
    const p = Promise.all([BD.rpc('alertas_cpf', { p_cpf: c || '', p_nome: String(nome || '') }), rl]).then(([d0, r]) => {
      const d = Object.assign({}, d0 || {}, { rl: r || null });
      if (seq[k] !== my) return d;   // resposta de um pedido antigo: só ignora
      cache[k] = { d: d, t: Date.now() };
      if (atual.key === k) { atual.d = d; atual.buscando = false; atual.erro = ''; desenha(); }
      filaDaPessoa(k, d);
      desenhaSelos();
      return d;
    }).catch(err => {
      if (seq[k] === my && atual.key === k) {
        atual.buscando = false;
        atual.erro = (err && err.message) ? err.message : String(err);
        desenha();
      }
      throw err;
    }).finally(() => { if (pedidos[k] === p) delete pedidos[k]; });
    pedidos[k] = p;
    return p;
  }

  // =====================================================================================
  // O BLOCO DE ALERTAS
  // =====================================================================================
  function bloco(rodape) {
    return '<details class="alD" id="alD"' + (alAberto ? ' open' : '') + ' ontoggle="Alertas.toggle(this.open)">' +
      '<summary><b>Alertas</b> <span id="alSum">' + resumo(atual.d) + '</span></summary>' +
      '<div id="alvo">' + html(atual.d) + erroHtml() + (rodape || '') + rodapeHtml() + '</div></details>';
  }

  function desenha() {
    const s = $('alSum'), a = $('alvo');
    if (!s && !a) return;
    if (s) s.innerHTML = resumo(atual.d) + (atual.buscando && atual.d ? ' <small class="sub">· atualizando…</small>' : '');
    if (a) a.innerHTML = html(atual.d) + erroHtml() + rodapeHtml();
    ligaRodape();
  }

  /** O resumo de uma linha que aparece com o bloco fechado. */
  function resumo(d) {
    if (!d) return '<span class="sub">' + (atual.erro ? 'erro na consulta' : 'consultando…') + '</span>';
    const p = [];
    if (d.semCpf) p.push('sem CPF');
    else if ((d.uni || []).length) (d.uni || []).slice(0, 3).forEach(x => p.push(stt(x)));
    if (d.rev) p.push(revTg(d.rev));
    if (d.rl && !d.rl.dispensado) p.push(rlTg(d.rl));
    const cf = (d.suas || []).filter(x => x.correspondencia === 'CONFIRMADA');
    const ps = (d.suas || []).filter(x => x.correspondencia === 'POSSIVEL');
    if (cf.length) p.push('<span class="suas">SUAS: ' + e(cf[0].situacao || 'sem situação') + '</span>');
    else if (ps.length) p.push('<span class="suas p">SUAS? ' + ps.length + ' possível(is)</span>');
    if (d.cond) p.push('<span class="tg cond">Condicionalidade</span>');
    if (atual.erro) p.push('<span style="color:var(--err)">⚠ erro na consulta</span>');
    return p.length ? p.join(' ') : '<span class="sub">nada encontrado</span>';
  }

  /** O conteúdo do bloco aberto.
   *  07/12 (Irving, "melhorar a tela de alertas"): antes cada consulta vazia virava uma caixa
   *  grande ("Nenhum registro…", "Nenhum prontuário…") do mesmo tamanho de um alerta de verdade,
   *  e o que importava se perdia. Agora o que FOI ENCONTRADO vem primeiro, em destaque, e o que
   *  foi conferido sem achar nada vira uma linha só de "✓ … nada", pequena e cinza. */
  function html(d) {
    if (!d) return '<div class="sub">' + (atual.buscando ? 'Consultando…' : 'Sem dados para mostrar.') + '</div>';
    const achados = [], nada = [];
    if (d.semCpf) {
      achados.push('<div class="alAviso">CPF não informado: a consulta por CPF (Unipessoal, Averiguação, Revisão) não foi feita.</div>');
    } else {
      const uni = d.uni || [];
      if (uni.length) {
        achados.push(uni.map(x => '<div class="al ' + e(x.cor || 'cinza') + '"><span>' +
          e(x.semStatus ? 'REGISTRO SEM STATUS PREENCHIDO' : (x.status || 'SEM STATUS')) + '</span><span class="alOnde">' +
          e(x.aba) + ' · linha ' + e(x.linha) +
          (x.url ? ' <a class="abrir" href="' + e(x.url) + '" target="_blank" rel="noopener">↗ Abrir planilha</a>' : '') +
          '</span></div>').join(''));
        if (uni.filter(x => x.aba === 'UNIPESSOAL').length > 1) {
          achados.push('<div class="alAviso">⚠ Este CPF aparece em mais de uma linha da aba UNIPESSOAL (provável duplicidade na planilha). Confira e apague a repetida.</div>');
        }
      } else nada.push('Unipessoal / Averiguação');
      if (!d.rev) nada.push('Revisão');
    }
    if (d.rev) achados.push(revHtml(d.rev));
    if (d.rl && !d.rl.dispensado) achados.push(rlHtml(d.rl));
    if (d.cond) achados.push(condHtml(d.cond));
    else nada.push('Condicionalidade');
    const su = d.suas || [];
    if (su.length) {
      achados.push('<div class="alSec">Prontuários SUAS <small>· confira se é a mesma pessoa</small></div>' +
        su.map(x => suasHtml(x)).join(''));
    } else nada.push('Prontuário SUAS');
    let h = achados.join('');
    if (!achados.length) h += '<div class="alLimpo">✓ Nenhum alerta para esta pessoa.</div>';
    if (nada.length) {
      h += '<div class="alNada" title="Consultado nas planilhas da equipe, sem registro">' +
        nada.map(n => '<span>✓ ' + e(n) + ': nada</span>').join('') + '</div>';
    }
    // Dispensado: uma linha pequena, com o "desfazer" (alguém pode ter clicado errado).
    if (d.rl && d.rl.dispensado) {
      h += '<div class="alNada"><span>Lista de revisão: dispensado' + (d.rl.dispPor ? ' por ' + e(d.rl.dispPor) : '') +
        (d.rl.dispEm ? ' em ' + e(d.rl.dispEm) : '') +
        ' · <button type="button" class="lnk sm" onclick="Alertas.rlDispensar(this, true)">desfazer</button></span></div>';
    }
    return h;
  }

  function stt(x) {
    return '<span class="stt"><i class="bol ' + e(x.cor || 'cinza') + '"></i>' +
      e(x.semStatus ? 'SEM STATUS' : (x.status || 'SEM STATUS')) + '</span>';
  }
  function revTg(r) {
    if (!r) return '';
    return '<span class="tg rev" title="Revisão cadastral' + (r.ano ? ' 20' + e(r.ano) : '') +
      ' · Público ' + e(r.pub) + (r.bloq ? ' · bloqueio em ' + e(r.bloq) : '') +
      (r.status ? ' · ' + e(r.status) : '') + '">REV' + e(r.ano || '') + ' PUB' + e(r.pub) + '</span>';
  }
  function revHtml(r) {
    return '<div class="al preto"><span>REVISÃO' + (r.ano ? ' 20' + e(r.ano) : '') +
      ' · Público ' + e(r.pub) + (r.bloq ? ' · bloqueio em ' + e(r.bloq) : '') + '</span><span>' +
      (r.status ? 'status: ' + e(r.status) : 'sem status') + ' · aba REVISÃO</span></div>';
  }
  // ---------- LISTA DE REVISÃO CADASTRAL (sql/42) ----------
  // Público (coluna A), limite de bloqueio (Z) e de cancelamento (AA). A lista só traz
  // famílias que NÃO são unipessoais. "Dispensar" esconde o alerta desta pessoa para todos.
  function rlTg(r) {
    return '<span class="tg am" title="Lista de revisão cadastral' + (r.pub ? ' · Público ' + e(r.pub) : '') +
      (r.bloq ? ' · bloqueio ' + e(r.bloq) : '') + (r.canc ? ' · cancelamento ' + e(r.canc) : '') + '">LISTA REVISÃO' +
      (r.pub ? ' · ' + e(r.pub) : '') + '</span>';
  }
  function rlHtml(r) {
    return '<div class="al laranja" style="flex-wrap:wrap;align-items:center"><span>REVISÃO CADASTRAL (lista)' +
      (r.pub ? ' · Público ' + e(r.pub) : '') + '</span><span class="alOnde">' +
      'Bloqueio: ' + e(r.bloq || '—') + ' · Cancelamento: ' + e(r.canc || '—') +
      ' <button type="button" class="sec sm" title="Esconde este alerta desta pessoa (para todos). Dá para desfazer." ' +
      'onclick="Alertas.rlDispensar(this, false)">✓ Dispensar</button></span>' +
      '<span style="flex-basis:100%;font-weight:500;font-size:12.5px;opacity:.95">Família não unipessoal' +
      (r.nome ? ' · RF: ' + e(r.nome) : '') + (r.cod ? ' · Cód. familiar ' + e(r.cod) : '') + '</span></div>';
  }
  /** Dispensa (ou desfaz) o alerta da lista de revisão da pessoa aberta. */
  async function rlDispensar(b, volta) {
    const c = atual.cpf;
    if (!c || c.length !== 11 || !atual.d || !atual.d.rl) return;
    if (b) b.disabled = true;
    try {
      await BD.rpc('revisao_lista_dispensar', { p_cpf: c, p_volta: !!volta });
      const u = (App.ctx() || {}).usuario || {};
      const rl = Object.assign({}, atual.d.rl, volta
        ? { dispensado: false, dispPor: null, dispEm: null }
        : { dispensado: true, dispPor: u.nome || '', dispEm: new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) });
      atual.d = Object.assign({}, atual.d, { rl: rl });
      if (cache[atual.key]) cache[atual.key] = { d: atual.d, t: cache[atual.key].t };
      filaDaPessoa(atual.key, atual.d);   // o selo do cartão some (ou volta) junto
      desenha();
      desenhaSelos();
      App.aviso(volta ? 'O alerta da lista de revisão voltou.' : 'Alerta da lista de revisão dispensado.', 'ok');
    } catch (err) {
      if (b && b.isConnected) b.disabled = false;
      App.aviso((err && err.message) ? err.message : String(err), 'err');
    }
  }

  function condHtml(c) {
    return '<div class="alCond"><span><small>CONDICIONALIDADE</small>' +
      e(String(c.texto || '').replace(/^Condicionalidade\s*-\s*/, '')) + '</span>' +
      (c.url ? '<a class="abrir" href="' + e(c.url) + '" target="_blank" rel="noopener">↗ Abrir planilha</a>' : '') +
      '</div>';
  }
  function suasHtml(p) {
    const corr = p.correspondencia;
    return '<div class="pr' + (corr === 'CONFIRMADA' ? ' f' : '') + '"><b>' + e(p.nome) + '</b> — ' +
      e(p.situacao || 'sem situação') + (p.num ? ' · Prontuário nº ' + e(p.num) : '') +
      (p.tecnico ? ' · Técnico: ' + e(p.tecnico) : '') +
      (p.url ? ' <a class="abrir" href="' + e(p.url) + '" target="_blank" rel="noopener">↗ Abrir planilha</a>' : '') +
      '<br><small>' + (corr === 'CONFIRMADA' ? 'Correspondência confirmada pelo CPF'
        : corr === 'DIVERGENTE' ? 'Mesmo nome, CPF divergente (' + e(p.cpf) + ')'
          : 'Possível correspondência pelo nome' + (p.cpf ? ' · CPF ' + e(p.cpf) : ' · sem CPF no prontuário')) +
      '</small></div>';
  }

  function erroHtml() {
    if (!atual.erro) return '';
    return '<div class="pr" style="border-color:var(--err);color:var(--err)">' + e(atual.erro) + '</div>';
  }
  function rodapeHtml() {
    const h = horaCopia(atual.d);
    return '<div class="alRod">' +
      '<span>Só de apoio: nada impede o atendimento' +
      (h ? ' · planilhas lidas às ' + e(h) : ' · planilhas ainda não lidas') + '</span>' +
      '<button type="button" class="lnk sm" id="alRecopiar" title="Pede ao ajudante para ler as planilhas de novo">⟳ Consultar de novo</button></div>';
  }
  function ligaRodape() {
    const b = $('alRecopiar');
    if (b) b.onclick = () => recopiar(b);
  }

  /** "Consultar de novo": manda o ajudante reler as planilhas e consulta esta pessoa outra vez. */
  async function recopiar(b) {
    if (recopiando) return;  // enquanto espera, ignora o 2º clique
    recopiando = Date.now();
    const txt = b ? b.innerHTML : '';
    if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Atualizando…'; }
    try {
      const r = await BD.ajudante('alertasRecopiar');
      if (r && r.aviso) App.aviso(r.aviso, 'ok');
      delete cache[atual.key];
      delete pedidos[atual.key];
      await consultar(atual.key, atual.cpf, atual.nome, true);
    } catch (err) {
      const msg = (err && err.message) ? err.message : String(err);
      const a = $('alvo');
      if (a) a.insertAdjacentHTML('afterbegin', '<div class="pr" style="border-color:var(--err);color:var(--err)">' + e(msg) + '</div>');
      App.aviso(msg, 'err');
    } finally {
      recopiando = 0;
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // =====================================================================================
  // O HISTÓRICO
  // =====================================================================================
  function historicoBloco() {
    return '<div class="card"><details class="alD" id="histD"' + (hiAberto ? ' open' : '') +
      ' ontoggle="Alertas.toggleHist(this.open)"><summary><b>Histórico</b> ' +
      '<span id="histSum" class="sub">buscando…</span></summary><div id="histP" class="sub"></div></details></div>';
  }

  /** Guarda o histórico por CPF na memória da página (não relê toda hora). */
  function historico(cpf, nome) {
    const c = dig(cpf);
    // O nome só serve para o psicossocial achar os DSFs da planilha (que não têm CPF).
    if (nome != null) histAtual.nome = String(nome || '');
    const trocou = histAtual.cpf !== c;
    if (trocou) {
      histAtual.cpf = c;
      histAtual.d = hist[c] || null;
      histAtual.erro = '';
      histAtual.buscando = false;
    }
    desenhaHist();
    if (c.length !== 11) return Promise.resolve(null);
    if (!trocou && histAtual.d) return Promise.resolve(histAtual.d);
    if (!trocou && histAtual.buscando) return Promise.resolve(null);
    return consultarHist(c);
  }

  function consultarHist(c) {
    const my = (histSeq[c] = (histSeq[c] || 0) + 1);
    histAtual.buscando = true;
    if (histAtual.cpf === c) desenhaHist();
    // Psicossocial: junto com o histórico, os pareceres anteriores do DSF (Irving, 07/12/2026).
    // É dado sensível: o banco (parecer_listar) só devolve para técnico; se recusar ou falhar,
    // o histórico aparece sem eles, sem erro.
    // 07/12/2026 (Irving): "nem todos os pareceres aparecem". Os DSFs antigos estão na
    // planilha DSF CONCLUÍDO (índice `dsf`), que não tem CPF, e alguns pareceres importados
    // vieram sem CPF. Por isso, além do CPF, buscamos também pelo NOME (dsf_historico, o
    // mesmo do botão 📜 Histórico da aba DSF). Homônimos podem aparecer juntos: a tela avisa.
    const u = (App.ctx() || {}).usuario || {};
    const nome = histAtual.nome;
    const par = u.tec ? BD.rpc('parecer_listar', { p_cpf: c }).catch(() => null) : Promise.resolve(null);
    const pn = u.tec && nrm(nome).replace(/\s+/g, ' ').trim().length >= 5
      ? BD.rpc('dsf_historico', { p_nome: nome }).catch(() => null) : Promise.resolve(null);
    const p = Promise.all([BD.rpc('historico_cpf', { p_cpf: c }), par, pn]).then(([d, pr, hn]) => {
      if (d && (Array.isArray(pr) || hn)) d = Object.assign({}, d, juntaPareceres(pr, hn));
      if (histSeq[c] !== my) return d;
      hist[c] = d;
      if (histAtual.cpf === c) { histAtual.d = d; histAtual.buscando = false; histAtual.erro = ''; desenhaHist(); }
      return d;
    }).catch(err => {
      if (histSeq[c] === my && histAtual.cpf === c) {
        histAtual.buscando = false;
        histAtual.erro = (err && err.message) ? err.message : String(err);
        desenhaHist();
      }
      throw err;
    });
    p.catch(() => { });
    return p;
  }

  /** Pareceres pelo CPF + pelo nome, sem repetir; e os DSFs da planilha pelo nome. */
  function juntaPareceres(pr, hn) {
    const vistos = {}, lista = [];
    const k = x => [x.data, x.tipo, x.decisao, String(x.texto || '').slice(0, 200)].join('|');
    (pr || []).forEach(x => { vistos[k(x)] = 1; lista.push(x); });
    (hn && hn.pareceres || []).forEach(x => { if (!vistos[k(x)]) { vistos[k(x)] = 1; lista.push(Object.assign({ peloNome: true }, x)); } });
    // Mais novos primeiro (data DD/MM/AAAA).
    const ord = s => String(s || '').split('/').reverse().join('');
    lista.sort((a, b) => ord(b.data) < ord(a.data) ? -1 : ord(b.data) > ord(a.data) ? 1 : 0);
    return { pareceres: lista, dsfs: hn && Array.isArray(hn.dsf) ? hn.dsf : null };
  }

  function desenhaHist() {
    const s = $('histSum'), p = $('histP');
    if (!s && !p) return;
    const c = histAtual.cpf;
    if (c.length !== 11) {
      if (s) s.textContent = 'sem CPF';
      if (p) { p.className = 'sub'; p.innerHTML = 'Sem CPF: histórico não consultado.'; }
      return;
    }
    const d = histAtual.d;
    if (!d) {
      if (s) s.innerHTML = histAtual.erro ? 'erro ao buscar' : 'buscando…';
      if (p) { p.className = 'sub'; p.innerHTML = histAtual.erro ? e(histAtual.erro) : 'Buscando histórico…'; }
      return;
    }
    if (s) s.innerHTML = resumoHist(d);
    if (p) {
      p.className = '';
      p.innerHTML = htmlHist(d) + (histAtual.erro
        ? '<div class="pr" style="border-color:var(--err);color:var(--err)">' + e(histAtual.erro) + '</div>' : '');
    }
  }

  function resumoHist(d) {
    const r = d.registro || [], a = d.antigos || [], p = [];
    if (r.length) {
      const u = r[0];
      p.push(r.length + ' atendimento' + (r.length > 1 ? 's' : '') + ' · último em ' +
        e(u.data) + ' (' + (u.tipo === 'PSICO' ? 'Psico' : 'Adm') + ')');
    } else p.push('nada neste sistema');
    if (a.length) p.push(a.length + ' no histórico antigo');
    if ((d.pareceres || []).length) p.push(d.pareceres.length + ' parecer' + (d.pareceres.length > 1 ? 'es' : ''));
    if ((d.dsfs || []).length) p.push(d.dsfs.length + ' DSF' + (d.dsfs.length > 1 ? 's' : '') + ' na planilha');
    return p.join(' · ');
  }

  function htmlHist(d) {
    const obs = t => {
      t = String(t || '');
      if (!t) return '';
      return t.length > 140
        ? '<details><summary class="cinzaL" style="cursor:pointer">' + e(t.slice(0, 140)) +
          '… <b>ver tudo</b></summary><div class="cinzaL" style="white-space:pre-wrap">' + e(t) + '</div></details>'
        : '<div class="cinzaL" style="white-space:pre-wrap">' + e(t) + '</div>';
    };
    const reg = (d.registro || []).map(x =>
      '<div class="cd" style="padding:8px 10px"><b>' + e(x.data) + '</b> ' +
      '<span class="tg ' + (x.tipo === 'PSICO' ? 'psi' : '') + '">' + (x.tipo === 'PSICO' ? 'Psico' : 'Adm') + '</span> ' +
      '<small>' + e(x.servidor) + '</small><div style="font-size:13.5px">' +
      e((x.demandas || []).join(' · ') || 'sem demanda') + '</div>' + obs(x.desc) + '</div>').join('');
    const ant = (d.antigos || []).map(x =>
      '<div class="cd" style="padding:8px 10px;background:#fafafa"><b>' + e(x.data) + '</b> ' +
      '<small>' + e(x.status) + '</small><div class="cinzaL">' +
      e((x.itens || []).join(' · ')) + '</div>' + obs(x.obs) + '</div>').join('');
    // Pareceres e DSFs da planilha: só vêm para o psicossocial (d.pareceres existe só nesse caso)
    const diaIso = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); };
    const dsfs = Array.isArray(d.dsfs) ? (d.dsfs.length ? '<div class="sub" style="margin:8px 0 4px">DSFs da planilha DSF CONCLUÍDO (pelo nome; só o psicossocial vê)</div>' +
      d.dsfs.map(x =>
        '<div class="cd" style="padding:8px 10px"><b>' + e(diaIso(x.dia)) + '</b> ' +
        '<span class="tg psi">' + e(x.tipo || 'DSF') + '</span>' + (x.situacao ? ' <b>' + e(x.situacao) + '</b>' : '') +
        (x.tecnico ? ' <small>' + e(x.tecnico) + '</small>' : '') +
        (/^https:\/\//i.test(x.url || '') ? ' · <a href="' + e(x.url) + '" target="_blank" rel="noopener">↗ planilha</a>' : '') + '</div>').join('') +
      '<div class="sub" style="margin-top:4px">Pessoa com o mesmo nome aparece junto.</div>'
      : '<div class="sub" style="margin-top:6px">Nenhum DSF com este nome na planilha.</div>') : '';
    const par = Array.isArray(d.pareceres) ? (d.pareceres.length ? '<div class="sub" style="margin:8px 0 4px">Pareceres (só o psicossocial vê)</div>' +
      d.pareceres.map(x =>
        '<div class="cd" style="padding:8px 10px"><b>' + e(x.data) + '</b> ' +
        '<span class="tg psi">' + e(x.tipo || 'DSF') + '</span>' + (x.decisao ? ' <b>' + e(x.decisao) + '</b>' : '') +
        (/^https:\/\//i.test(x.url || '') ? ' · <a href="' + e(x.url) + '" target="_blank" rel="noopener">PDF</a>' : '') +
        (x.peloNome ? ' <small>(achado pelo nome)</small>' : '') +
        obs(x.texto) + (x.ass ? '<small>' + e(x.ass) + '</small>' : '') + '</div>').join('')
      : '<div class="sub" style="margin-top:6px">Nenhum parecer.</div>') : '';
    return (reg ? '<div class="sub" style="margin:4px 0">Neste sistema</div>' + reg
      : '<div class="sub">Nada no registro deste sistema.</div>') +
      (ant ? '<div class="sub" style="margin:8px 0 4px">Histórico antigo</div>' + ant
        : '<div class="sub" style="margin-top:6px">Nada no histórico antigo.</div>') + par + dsfs;
  }

  /** Depois de finalizar um atendimento: o histórico daquela pessoa mudou. */
  function limparHistorico(cpf) {
    const c = dig(cpf);
    if (c.length === 11) delete hist[c];
    if (histAtual.cpf === c) { histAtual.d = null; histAtual.erro = ''; histAtual.buscando = false; }
  }

  // =====================================================================================
  // OS SELOS DOS CARTÕES DA FILA
  // =====================================================================================
  /** Converte a consulta completa da pessoa no formato dos selos (o do alertas_fila). */
  function filaDaPessoa(k, d) {
    const uni = d.uni || [];
    const cf = (d.suas || []).filter(x => x.correspondencia === 'CONFIRMADA');
    const ps = (d.suas || []).filter(x => x.correspondencia === 'POSSIVEL');
    pessoaFila[k] = {
      t: Date.now(),
      d: {
        cor: piorCor(uni.map(x => x.cor)),
        status: uniq(uni.map(x => x.semStatus ? 'SEM STATUS' : (x.status || 'SEM STATUS'))),
        rev: d.rev || null,
        suas: {
          conf: uniq(cf.map(x => x.situacao || 'sem situação')),
          poss: uniq(ps.map(x => x.situacao || 'sem situação')),
          div: (d.suas || []).filter(x => x.correspondencia === 'DIVERGENTE').length,
          tec: (cf[0] || {}).tecnico || '',
          tecP: (ps[0] || {}).tecnico || ''
        },
        cond: d.cond ? (d.cond.texto || '') : '',
        rl: d.rl && !d.rl.dispensado ? d.rl : null
      }
    };
  }

  /** Pede os selos dos itens ainda sem resultado (até MAX_FILA por vez). */
  function daFila(itens) {
    if (!itens || !itens.length) { desenhaSelos(); return; }
    const agora = Date.now();
    const pend = itens.filter(x => !(fila[x.id] && agora - fila[x.id].t < TTL_FILA) && !filaPedidos[x.id]);
    if (!pend.length) { desenhaSelos(); return; }
    const lote = pend.slice(0, MAX_FILA);
    lote.forEach(x => { filaPedidos[x.id] = true; });
    const payload = lote.map(x => ({ k: String(x.id), nome: x.nome || '', cpf: x.cpf || '' }));
    // 10/12 (Irving: "esse alerta poderia aparecer no card"): a lista de revisão (sql/43)
    // vem junto. Se falhar (ou o sql/43 não rodou), os outros selos aparecem normais.
    const rlP = BD.rpc('revisao_lista_fila', { p_itens: payload }).catch(() => null);
    Promise.all([BD.rpc('alertas_fila', { p_itens: payload }), rlP]).then(([res, rl]) => {
      lote.forEach(x => {
        let d = res && res[String(x.id)];
        const r = rl && rl[String(x.id)];
        if (d || r) d = Object.assign({}, d || {}, { rl: r || null });
        if (d) fila[x.id] = { d: d, t: Date.now() };
      });
      desenhaSelos();
      if (pend.length > MAX_FILA) setTimeout(() => daFila(itens), 300);  // tem mais gente: pega o próximo lote
    }).catch(err => {
      App.logErro('alertas:fila', (err && err.message) ? err.message : String(err));
    }).finally(() => { lote.forEach(x => { delete filaPedidos[x.id]; }); });
  }

  /** Redesenha só os selos (os cartões que estão na tela). */
  function desenhaSelos() {
    const agora = Date.now();
    const alvos = document.querySelectorAll('[data-selos]');
    for (let i = 0; i < alvos.length; i++) {
      const el = alvos[i];
      const id = el.getAttribute('data-selos');
      const cpf = dig(el.getAttribute('data-cpf') || '');
      const nome = el.getAttribute('data-nome') || '';
      const k = chave(cpf, nome);
      let r = null;
      const pf = pessoaFila[k];
      if (pf && agora - pf.t < TTL_PESSOA) r = pf.d;
      if (!r) {
        const ff = fila[id];
        if (ff && agora - ff.t < TTL_FILA) r = ff.d;
      }
      el.innerHTML = r ? selos(r) : '';
    }
  }

  function selos(r) {
    let s = '';
    if (r.status && r.status.length) {
      s += '<span class="stt"><i class="bol ' + e(r.cor || 'cinza') + '"></i>' +
        e(r.status.slice(0, 2).join(' · ')) + '</span>';
    }
    if (r.rev) s += revTg(r.rev);
    if (r.suas) {
      if ((r.suas.conf || []).length) {
        s += '<span class="suas">SUAS: ' + e(r.suas.conf[0]) + (r.suas.tec ? ' · ' + e(r.suas.tec) : '') + '</span>';
      } else if ((r.suas.poss || []).length) {
        const n = r.suas.poss.length;
        s += '<span class="suas p">SUAS? ' + (n > 1 ? n + ' possíveis'
          : e(r.suas.poss[0]) + (r.suas.tecP ? ' · ' + e(r.suas.tecP) : '')) + '</span>';
      }
    }
    if (r.cond) s += '<span class="tg cond">' + e(r.cond) + '</span>';
    if (r.rl) s += rlTg(r.rl);
    return s;
  }

  // =====================================================================================
  // O que o atendimento.js chama ao abrir a pessoa
  // =====================================================================================
  function abrir(cpf, nome) {
    daPessoa(cpf, nome);
    historico(cpf, nome);
  }
  function toggle(open) { alAberto = !!open; }
  function toggleHist(open) { hiAberto = !!open; }

  return {
    abrir, daPessoa, historico, bloco, html, resumo, historicoBloco,
    daFila, desenhaSelos, toggle, toggleHist, limparHistorico, rlDispensar
  };
})();
