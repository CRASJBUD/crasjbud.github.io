/* =====================================================================================
   icom.js — PARTE 5c: a tela "ICOM" (gaveta → Histórico → ICOM). Libras por ligação.
   É o rIcom/icomModal/icomSalvar do sistema antigo (Index.html antigo, ~1379–1417), com os
   mesmos números e as mesmas colunas.
   RESPOSTA DO IRVING: a chamada grava no BANCO na hora e vai para a planilha do ICOM (uma aba
   por mês, como o Icom.gs antigo) só no FIM DO DIA — com o botão "Mandar para a planilha
   agora" para o Adm não esperar.
   O CRONÔMETRO DO TOPO (#bIcom, pedido do Irving em 05/12: igual ao sistema de hoje,
   icomHeader/icomIniciar/icomParar/icomAuto do Index.html antigo ~1383–1396):
     • tocar com alguém em triagem ou em atendimento liga o cronômetro para essa pessoa;
     • tocar de novo encerra e abre a janela já preenchida (início, fim, minutos, demandas);
     • sem ninguém selecionado, abre a janela para lançar à mão;
     • salvar a triagem, finalizar, encaminhar ou orientar a MESMA pessoa encerra sozinho
       (atendimento.js chama Icom.auto) — ninguém esquece o cronômetro ligado.
   O estado fica no sessionStorage (como o SS do antigo): recarregar a página não perde a
   chamada em andamento, e fechar a aba esquece.
   O ICOM é da equipe toda (no antigo era CRAS_PERFIS): qualquer usuário logado lança e vê.
   ===================================================================================== */
const Icom = (() => {
  const e = App.esc;
  const $ = id => document.getElementById(id);
  const soDigitos = v => String(v || '').replace(/\D/g, '');
  const p2 = n => ('0' + n).slice(-2);

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function hojeMes() {
    const d = new Date();   // 'aaaa-mm' (o input type=month)
    return d.getFullYear() + '-' + p2(d.getMonth() + 1);
  }
  /** 'aaaa-mm' (o campo da tela) → 'mm/aaaa' (o que o banco espera). */
  function mesBr(v) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(v || ''));
    return m ? m[2] + '/' + m[1] : '';
  }
  function diaBr(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }
  /** Minutos em "1h05" (o mesmo hm do original). */
  function hm(n) {
    n = Math.max(0, Number(n) || 0);
    return Math.floor(n / 60) + 'h' + p2(Math.round(n % 60));
  }
  /** Minutos entre dois "hh:mm" (para o cronômetro e a conferência). Sem fim, 0. */
  function minutosEntre(ini, fim) {
    const m1 = /^(\d{1,2}):(\d{2})/.exec(String(ini || ''));
    const m2 = /^(\d{1,2}):(\d{2})/.exec(String(fim || ''));
    if (!m1 || !m2) return 0;
    return Math.max(0, (Number(m2[1]) * 60 + Number(m2[2])) - (Number(m1[1]) * 60 + Number(m1[2])));
  }
  function cpfMascara(v) {
    const d = soDigitos(v).slice(0, 11);
    return d.length === 11 ? d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-' + d.slice(9) : d;
  }
  function hhmmAgora() {
    const d = new Date();
    return p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function adm() { return !!(App.ctx().usuario || {}).adm; }

  let el = null;
  let mes = '';        // 'aaaa-mm'
  let dados = null;    // o último icom_listar
  let trava = 0;       // 90 s, para o clique duplo não lançar duas chamadas

  // ---------- abrir a tela ----------
  function abrir(elemento) {
    el = elemento;
    mes = mes || hojeMes();
    dados = null;
    el.innerHTML =
      '<div class="card">' +
        '<div class="row" style="align-items:center">' +
          '<h2 style="margin:0;flex:1">ICOM · Libras</h2>' +
          '<button type="button" class="sec" id="icNovo">＋ Lançar à mão</button>' +
        '</div>' +
        '<p class="sub">Ligações em Libras pela central ICOM. As chamadas ficam no sistema e vão para a ' +
          'planilha no fim do dia (ou quando o Adm mandar).</p>' +
        '<div class="row">' +
          '<label style="margin:0" for="icm">Mês</label>' +
          '<input type="month" id="icm" value="' + e(mes) + '" style="max-width:200px;margin:0">' +
          '<span style="flex:1"></span><span id="icl" class="sub"></span>' +
        '</div>' +
      '</div>' +
      '<div id="icr"><div class="card sub"><span class="spin"></span>Carregando…</div></div>';

    $('icNovo').onclick = () => modal({ etapa: 'ATENDIMENTO' }, false);
    $('icm').onchange = () => { mes = $('icm').value || hojeMes(); carrega(); };
    carrega();
  }

  // ---------- carregar o mês ----------
  async function carrega() {
    if (!el || !$('icr')) return;
    const caixa = $('icr');
    const r = await App.tarefa(() => BD.rpc('icom_listar', { p_mes: mesBr(mes) }), '');
    if (r === undefined) {
      if (caixa && !dados) caixa.innerHTML = '<div class="card"><p class="sub">Não deu para carregar o ICOM.</p></div>';
      return;
    }
    dados = r;
    desenha();
  }

  function desenha() {
    const caixa = $('icr');
    if (!caixa || !dados) return;
    const t = dados.total || { n: 0, min: 0 };
    const it = dados.itens || [];
    const por = dados.por || [];
    const url = /^https:\/\//i.test(dados.url || '') ? dados.url : '';

    const elo = $('icl');
    if (elo) {
      elo.innerHTML = url
        ? '<a class="abrir" href="' + e(url) + '" target="_blank" rel="noopener">↗ Abrir planilha (' + e(dados.aba || '') + ')</a>'
        : '<span class="sub">' + e(dados.aba || '') + '</span>';
    }

    caixa.innerHTML =
      '<div class="card">' +
        // Totais (os mesmos três quadros do original): chamadas, tempo total e média.
        '<div class="tiles3">' +
          '<div class="tile" style="cursor:default"><b>' + e(t.n || 0) + '</b><span>chamadas</span></div>' +
          '<div class="tile" style="cursor:default"><b>' + e(hm(t.min)) + '</b><span>tempo total</span></div>' +
          '<div class="tile" style="cursor:default"><b>' + e(t.n ? Math.round(t.min / t.n * 10) / 10 : 0) + '</b><span>min em média</span></div>' +
        '</div>' +
        (por.length
          ? '<table class="ltab"><thead><tr><th>Atendente</th><th>Chamadas</th><th>Minutos</th></tr></thead><tbody>' +
            por.map(p => '<tr><td>' + e(p.atendente) + '</td><td>' + e(p.n) + '</td><td>' + e(p.min) + '</td></tr>').join('') +
            '</tbody></table>'
          : '') +
        (adm()
          ? '<div class="row" style="margin-top:10px">' +
              '<span class="sub" style="flex:1">' +
                (dados.nao_copiados
                  ? dados.nao_copiados + ' chamada(s) ainda não foram para a planilha.'
                  : 'Todas as chamadas já estão na planilha.') +
              '</span>' +
              (dados.nao_copiados
                ? '<button type="button" class="sec sm" id="icMandar">Mandar para a planilha agora</button>'
                : '') +
            '</div>'
          : '') +
      '</div>' +
      '<div class="card">' +
        (it.length
          ? '<table class="ltab"><thead><tr><th>Data</th><th>Nome</th><th>Min</th><th>Atendente</th><th>Etapa</th><th>Demandas / obs.</th></tr></thead><tbody>' +
            it.map(x =>
              '<tr><td>' + e(diaBr(x.dia)) + '<br><span class="sub">' + e(x.inicio || '') +
                (x.fim ? '–' + e(x.fim) : '') + '</span></td>' +
              '<td>' + e(x.nome) + '<br><span class="sub">' + e(cpfMascara(x.cpf)) + '</span></td>' +
              '<td><b>' + e(x.minutos) + '</b></td>' +
              '<td>' + e(x.atendente || '') + '</td>' +
              '<td>' + e(x.etapa || '') + '</td>' +
              '<td>' + e(x.demandas || '') + (x.obs ? '<br><span class="sub">' + e(x.obs) + '</span>' : '') + '</td></tr>').join('') +
            '</tbody></table>'
          : '<p class="sub">Nenhuma chamada neste mês.</p>') +
        (it.length >= 300 ? '<p class="sub">Mostrando as 300 mais recentes do mês.</p>' : '') +
      '</div>';

    const b = $('icMandar');
    if (b) b.onclick = () => mandar(b);
  }

  /** "Mandar para a planilha agora" (só Adm): o ajudante copia no próximo minuto. */
  async function mandar(b) {
    const ok = await App.confirmar('Mandar as chamadas que faltam para a planilha do ICOM agora? ' +
      'O ajudante copia em até 1 minuto, no horário de expediente.', 'Mandar agora');
    if (!ok) return;
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Mandando…';
    try {
      const r = await BD.rpc('icom_copiar_agora');
      App.aviso(r.mensagem || 'Pedido enviado.', 'ok');
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // ---------- o cronômetro do topo ----------
  const CHAVE = 'cras_icom';
  let tique = null;    // o setInterval que atualiza o botão

  /** A chamada em andamento: { ini (ms), nome, cpf, chegada, etapa } ou null. */
  function ler() {
    try { return JSON.parse(sessionStorage.getItem(CHAVE) || 'null'); } catch (erro) { return null; }
  }
  function gravar(ic) {
    try {
      if (ic) sessionStorage.setItem(CHAVE, JSON.stringify(ic));
      else sessionStorage.removeItem(CHAVE);
    } catch (erro) { }
  }

  /** Desenha o botão: parado = só o telefone; ligado = telefone + mm:ss em amarelo. */
  function bar() {
    const b = $('bIcom');
    if (tique) { clearInterval(tique); tique = null; }
    if (!b) return;
    const tel = b.querySelector('svg') ? b.querySelector('svg').outerHTML : '';
    const ic = ler();
    if (!ic) {
      b.classList.remove('on');
      b.innerHTML = tel;
      b.title = 'ICOM (Libras): liga o cronômetro para quem está selecionado, ou lança à mão';
      return;
    }
    const t = () => {
      const s = Math.max(0, Math.floor((Date.now() - ic.ini) / 1000)), m = Math.floor(s / 60);
      b.innerHTML = tel + p2(m) + ':' + p2(s % 60);
    };
    b.classList.add('on');
    b.title = 'ICOM ligado para ' + ic.nome + ' (' + String(ic.etapa || '').toLowerCase() + '). Toque para encerrar e registrar.';
    t();
    tique = setInterval(t, 1000);
  }

  /** O toque no botão do topo (o icomHeader do original). */
  function topo() {
    if (ler()) return parar();
    const p = (typeof Atendimento !== 'undefined' && Atendimento.pessoaAtual) ? Atendimento.pessoaAtual() : null;
    if (p) return iniciar(p);
    modal({ etapa: 'ATENDIMENTO' }, false);
  }

  function iniciar(p) {
    gravar({ ini: Date.now(), nome: p.nome, cpf: soDigitos(p.cpf), chegada: p.chegada, etapa: p.etapa });
    bar();
    App.aviso('ICOM ligado para ' + p.nome + ' (' + String(p.etapa).toLowerCase() + ').', 'ok');
  }

  /**
   * Encerra e abre a janela preenchida. `dem` = as demandas (ou a classificação da triagem);
   * sem ele, pergunta ao atendimento o que está marcado agora para essa pessoa.
   */
  function parar(dem) {
    const ic = ler();
    if (!ic) return;
    const f = Date.now();
    const A = typeof Atendimento !== 'undefined' ? Atendimento : null;
    // Começou na triagem e a mesma pessoa virou atendimento (o icomVirouAtend do original):
    // conferido aqui, na hora de encerrar, para valer qualquer caminho que abriu o atendimento.
    let etapa = ic.etapa;
    if (etapa === 'TRIAGEM' && A && A.chegadaAberta && A.chegadaAberta() === ic.chegada) etapa = 'TRIAGEM + ATENDIMENTO';
    if (dem === undefined) dem = A && A.demandasDe && ic.chegada ? A.demandasDe(ic.chegada) : '';
    if (!dem && ic.dem) dem = ic.dem;   // veio da janela (passaProTopo): o que já tinha sido digitado
    gravar(null);
    bar();
    const d = new Date(ic.ini), g = new Date(f);
    modal({
      dia: hojeISO(), nome: ic.nome, cpf: ic.cpf,
      inicio: p2(d.getHours()) + ':' + p2(d.getMinutes()), fim: p2(g.getHours()) + ':' + p2(g.getMinutes()),
      min: Math.max(1, Math.round((f - ic.ini) / 60000)), demandas: dem || '', etapa: etapa,
      nomeVazio: ic.nome === '(sem nome)', obs: ic.obs || ''
    }, true);
  }

  /** Salvou/finalizou a pessoa que está no cronômetro: encerra sozinho (o icomAuto do original). */
  function auto(chegada, dem) {
    const ic = ler();
    if (ic && chegada && ic.chegada === chegada) parar(dem);
  }

  /** A pessoa saiu da fila (excluída): o cronômetro dela some sem registrar, como no original. */
  function esquecer(chegada) {
    const ic = ler();
    if (ic && chegada && ic.chegada === chegada) { gravar(null); bar(); }
  }

  // ---------- lançar uma chamada ----------
  // p = o que já vem preenchido (do cronômetro do topo); auto = veio do cronômetro.
  function modal(p, auto) {
    p = p || {};
    const j = App.janela(
      '<h2>' + (auto ? 'Registrar a chamada ICOM' : 'Lançar chamada ICOM') + '</h2>' +
      '<p class="sub">Atendente: <b>' + e((App.ctx().usuario || {}).nome || '') + '</b>. ' +
        'Use o cronômetro (o Início e a Duração são preenchidos) ou digite. Confira os minutos antes de salvar.</p>' +
      '<div class="g3">' +
        '<div><label for="icData">Data</label><input id="icData" type="date" value="' + hojeMes() + '-01"></div>' +
        '<div><label for="icIni">Início</label><input id="icIni" maxlength="5" placeholder="hh:mm"></div>' +
        '<div><label for="icFim">Fim</label><input id="icFim" maxlength="5" placeholder="hh:mm"></div>' +
      '</div>' +
      '<div class="g2">' +
        '<div><label for="icNome">Nome da pessoa *</label><input id="icNome"></div>' +
        '<div><label for="icCpf">CPF</label><input id="icCpf" inputmode="numeric" maxlength="14" placeholder="000.000.000-00"></div>' +
      '</div>' +
      '<div class="g3">' +
        '<div><label for="icMin">Duração (minutos) *</label><input id="icMin" inputmode="numeric"></div>' +
        '<div><label for="icEtapa">Etapa</label><select id="icEtapa">' +
          ['TRIAGEM', 'ATENDIMENTO', 'TRIAGEM + ATENDIMENTO', 'OUTRO']
            .map(x => '<option' + (x === 'ATENDIMENTO' ? ' selected' : '') + '>' + x + '</option>').join('') +
        '</select></div>' +
        '<div><label for="icDem">Demandas</label><input id="icDem"></div>' +
      '</div>' +
      '<label for="icObs">Observação</label><textarea id="icObs" rows="2"></textarea>' +
      '<div class="row" style="margin-top:8px">' +
        '<button type="button" class="sec sm" id="icCrono">▶ Iniciar cronômetro</button>' +
        '<span id="icTempo" class="sub"></span>' +
      '</div>' +
      '<div class="acs"><button type="button" class="ok" data-ok>Salvar</button>' +
        '<button type="button" class="sec" data-n>' + (auto ? 'Descartar' : 'Cancelar') + '</button></div>');

    // A data do campo: a que veio do cronômetro; senão, o dia de hoje quando o mês da tela é o
    // atual (ou a tela do ICOM nem foi aberta); senão, o 1º do mês aberto.
    const dt = j.el.querySelector('#icData');
    dt.value = p.dia || (!mes || mes === hojeMes() ? hojeISO() : mes + '-01');
    const pre = (sel, v) => { const x = j.el.querySelector(sel); if (x && v != null && v !== '') x.value = String(v); };
    pre('#icIni', p.inicio);
    pre('#icFim', p.fim);
    pre('#icNome', p.nome);
    pre('#icCpf', p.cpf ? cpfMascara(p.cpf) : '');
    pre('#icMin', p.min);
    pre('#icDem', p.demandas);
    pre('#icEtapa', p.etapa);
    pre('#icObs', p.obs);
    if (p.nomeVazio) j.el.querySelector('#icNome').value = '';   // "(sem nome)" era só para o botão

    const cpf = j.el.querySelector('#icCpf');
    cpf.addEventListener('input', () => { cpf.value = cpfMascara(cpf.value); });

    const ini = j.el.querySelector('#icIni');
    const fim = j.el.querySelector('#icFim');
    const min = j.el.querySelector('#icMin');
    // Digitar o fim calcula a duração (sem passar por cima do que a pessoa já digitou, se o
    // cronômetro está desligado e o campo dos minutos está vazio).
    fim.addEventListener('change', () => {
      if (!ini.value || !fim.value) return;
      const m = minutosEntre(ini.value, fim.value);
      if (m > 0 && !min.value) min.value = String(m);
    });

    // ---------- cronômetro ----------
    let t = null, t0 = 0;
    const crono = j.el.querySelector('#icCrono');
    const tempo = j.el.querySelector('#icTempo');
    function pararCrono() {
      if (t) { clearInterval(t); t = null; }
    }
    crono.addEventListener('click', () => {
      if (t) {
        // Encerrar: preenche o fim e a duração (mínimo 1 minuto, como no original).
        pararCrono();
        const f = Date.now();
        fim.value = hhmmAgora();
        min.value = String(Math.max(1, Math.round((f - t0) / 60000)));
        crono.textContent = '▶ Iniciar cronômetro';
        tempo.textContent = 'Encerrado. Confira os minutos e salve.';
        return;
      }
      ini.value = hhmmAgora();
      t0 = Date.now();
      crono.textContent = '⏹ Encerrar';
      t = setInterval(() => {
        if (!j.el.isConnected) { passaProTopo(); return; }   // fechou a janela com ele ligado
        const s = Math.floor((Date.now() - t0) / 1000);
        tempo.textContent = 'Ligado há ' + Math.floor(s / 60) + ':' + p2(s % 60);
      }, 1000);
      tempo.textContent = 'Ligado há 0:00';
    });

    // 07/12 (Irving: "no ICOM tem um ligar cronômetro dentro da janelinha, mas se sair ele cai"):
    // fechar a janela com o cronômetro ligado (Esc, clique fora ou Cancelar) não perde mais a
    // chamada: ela passa para o cronômetro do topo (o botão do telefone, guardado no navegador),
    // com o mesmo início e o que já foi digitado. Tocar no telefone encerra e abre esta janela
    // já preenchida. Só Salvar desliga de vez.
    function passaProTopo() {
      if (!t) return;
      pararCrono();
      if (ler()) {   // já tem outra chamada no topo: não passa por cima dela
        App.aviso('O cronômetro da janela foi descartado: já há uma chamada ICOM ligada no topo.', 'err');
        return;
      }
      gravar({
        ini: t0, nome: j.el.querySelector('#icNome').value.trim() || '(sem nome)', cpf: soDigitos(cpf.value),
        chegada: null, etapa: j.el.querySelector('#icEtapa').value,
        dem: j.el.querySelector('#icDem').value, obs: j.el.querySelector('#icObs').value
      });
      bar();
      App.aviso('O cronômetro do ICOM continua no botão do telefone (no topo). Toque nele para encerrar e registrar.', 'ok');
    }
    function fechar(salvou) { if (salvou) pararCrono(); else passaProTopo(); j.fechar(); }
    // Veio do cronômetro: descartar perde a chamada, então pergunta antes (como o original).
    j.el.querySelector('[data-n]').onclick = async () => {
      if (auto && !(await App.confirmar('Descartar o registro desta chamada ICOM?', 'Descartar', true))) return;
      fechar();
    };
    j.el.querySelector('[data-ok]').onclick = async () => {
      const nome = j.el.querySelector('#icNome').value.trim();
      const minutos = parseInt(min.value, 10) || 0;
      const c = soDigitos(cpf.value);
      if (!nome) return App.aviso('Informe o nome da pessoa atendida.', 'err');
      if (c && c.length !== 11) return App.aviso('O CPF deve ter 11 números (ou fique em branco).', 'err');
      if (minutos < 1 || minutos > 1440) return App.aviso('Informe a duração em minutos (de 1 a 1440).', 'err');
      if (trava && Date.now() - trava < 90000) return App.aviso('Aguarde: ainda salvando a anterior.', 'err');
      trava = Date.now();
      try {
        const r = await BD.rpc('icom_registrar', {
          p_nome: nome,
          p_cpf: c || null,
          p_demandas: j.el.querySelector('#icDem').value,
          p_minutos: minutos,
          p_inicio: ini.value,
          p_fim: fim.value,
          p_etapa: j.el.querySelector('#icEtapa').value,
          p_obs: j.el.querySelector('#icObs').value,
          p_dia: dt.value || null
        });
        App.aviso(r.mensagem || 'Chamada registrada.', 'ok');
        fechar(true);
        mes = String(dt.value || '').slice(0, 7) || mes;
        if ($('icm')) $('icm').value = mes;
        carrega();
      } catch (erro) {
        App.aviso(erro.message || String(erro), 'err');
      } finally {
        trava = 0;
      }
    };
    setTimeout(() => { try { j.el.querySelector('#icNome').focus(); } catch (erro) { } }, 60);
  }

  // menu: false = fora da barra de abas; abre pela gaveta → Histórico → ICOM.
  App.registrar({ id: 'icom', titulo: 'ICOM', pode: () => true, abrir: abrir, menu: false });

  // O botão do topo: liga uma vez e já desenha (uma chamada em andamento sobrevive ao recarregar).
  (function ligaTopo() {
    const b = $('bIcom');
    if (!b) return;
    b.addEventListener('click', topo);
    bar();
  })();

  return { abrir, mesBr, hm, minutosEntre, cpfMascara, auto, esquecer, bar };
})();
