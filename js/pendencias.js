/* =====================================================================================
   pendencias.js — "O que falta o ajudante lançar" (pedido do Irving, 07/12/2026).
   Menu da conta → "Falta lançar na planilha".

   O que mostra: os avisos de cópia (copias_pendentes) que o ajudante ainda não escreveu nas
   planilhas, agrupados por destino (lista do dia, REGISTRO, certidões, DSF…), com a hora em
   que o aviso nasceu, quantas tentativas e se deu erro.

   Por que é leve (o gasto dos gatilhos do Google está perto do limite de 90 min/dia):
     • lê SÓ o banco (copias_pendentes_resumo, sql/38). Não chama o ajudante nem o Google, e o
       gatilho não muda em nada;
     • pergunta só quando a tela abre e quando a pessoa clica em ⟳. Nada fica perguntando
       sozinho de tempos em tempos.

   Sem nome nem CPF fora do que a tela do Dia já mostra: o nome aparece só nas cópias da lista
   do dia (CONTROLE) e do REGISTRO. A mensagem de erro do ajudante aparece só para o Adm.
   ===================================================================================== */
const Pendencias = (() => {
  const e = App.esc;

  // O nome de cada destino como a equipe conhece (a planilha / aba onde a cópia vai).
  const DESTINOS = {
    CONTROLE: 'Lista do dia (CONTROLE)',
    REGISTRO: 'Registro de atendimentos',
    CERTIDOES: 'Certidões',
    DSF: 'DSF',
    UNIPESSOAL: 'Unipessoal',
    DIA: 'Finalizar o dia',
    ICOM: 'ICOM (Libras)',
    ESTAT: 'Estatística do mês',
    FPGB: 'FPGB',
    CI: 'CIs',
    SUAS: 'Prontuários SUAS',
    COND: 'Condicionalidade',
    CASOS: 'Casos de rede'
  };

  // O horário em que o ajudante trabalha sozinho (tem que ser igual ao HOR_LIGA/HOR_DESLIGA do
  // ajudante/Horario.gs). Só serve para o texto da tela: fora dele, avisa que fica para depois.
  const HOR_LIGA = 10, HOR_DESLIGA = 19;

  /** Agora em Brasília: { dia da semana 0-6, hora, minuto }. */
  function agoraBr() {
    const p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
    const dias = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { dow: dias[p.weekday], h: Number(p.hour) % 24, m: Number(p.minute) };
  }
  /** O ajudante está no horário de copiar sozinho agora? */
  function noHorario(a) {
    a = a || agoraBr();
    return a.dow >= 1 && a.dow <= 5 && a.h >= HOR_LIGA && a.h < HOR_DESLIGA;
  }

  /** "aaaa-mm-ddThh:mm" (Brasília) → minutos desde então, contados a partir do "agora" do banco. */
  function minutosDesde(t, agora) {
    const a = Date.parse(String(agora || '') + ':00Z'), b = Date.parse(String(t || '') + ':00Z');
    return isNaN(a) || isNaN(b) ? 0 : Math.max(0, Math.round((a - b) / 60000));
  }
  function fmtEspera(m) {
    if (m < 1) return 'agora';
    if (m < 60) return 'há ' + m + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return 'há ' + h + 'h' + (m % 60 ? ' ' + (m % 60) + 'min' : '');
    return 'há ' + Math.floor(h / 24) + ' dia(s)';
  }
  function horaDe(t) { const m = /T(\d{2}:\d{2})/.exec(String(t || '')); return m ? m[1] : ''; }
  function diaDe(t) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || '')); return m ? m[3] + '/' + m[2] : ''; }

  let el = null, carregando = false;

  function abrir(alvo) {
    el = alvo;
    // 07/12 (Irving): esta tela fica em Configurações (a faixa no alto troca entre as três).
    el.innerHTML = App.cfgFaixa('pendencias') + '<div class="card"><div class="row" style="align-items:center;gap:8px;flex-wrap:wrap">' +
      '<h2 style="margin:0;flex:1">Falta lançar na planilha</h2>' +
      '<button type="button" class="sec sm" id="pdAtual">⟳ Atualizar</button></div>' +
      '<p class="sub" style="margin:6px 0 0">O que já está salvo no sistema e o ajudante ainda vai escrever nas planilhas da equipe. ' +
      'Normalmente leva até 1 minuto. Esta tela só olha o banco: abrir ou atualizar não gasta nada do Google.</p>' +
      '<div id="pdHor" style="margin-top:10px"></div>' +
      '<div id="pdLista" style="margin-top:10px"><p class="sub">Carregando…</p></div></div>';
    App.cfgLiga(el);
    el.querySelector('#pdAtual').onclick = carregar;
    carregar();
  }

  async function carregar() {
    if (!el || carregando) return;
    carregando = true;
    const b = el.querySelector('#pdAtual');
    if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Atualizando…'; }
    try {
      const r = await BD.rpc('copias_pendentes_resumo', {});
      desenha(r || {});
    } catch (err) {
      const l = el.querySelector('#pdLista');
      if (l) l.innerHTML = '<div class="msg err">' + e((err && err.message) || String(err)) + '</div>';
    } finally {
      carregando = false;
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = '⟳ Atualizar'; }
    }
  }

  function desenha(r) {
    const hor = el.querySelector('#pdHor'), l = el.querySelector('#pdLista');
    if (!hor || !l) return;
    const itens = r.itens || [], total = Number(r.total) || 0;
    const ok = noHorario();
    const velhos = itens.filter(x => minutosDesde(x.criado, r.agora) >= 5).length;
    const erros = itens.filter(x => x.com_erro).length;

    // A situação em uma linha: verde (nada), azul (andando), amarelo (fora do horário ou atrasado).
    let cls = 'ok', txt;
    if (!total) txt = '✓ Nada pendente: as planilhas estão em dia com o sistema.';
    else if (!ok) { cls = 'am'; txt = total + ' aviso(s) esperando. O ajudante copia sozinho só de segunda a sexta, das ' + HOR_LIGA + 'h às ' + HOR_DESLIGA + 'h: fica para o próximo horário.'; }
    else if (erros) { cls = 'err'; txt = total + ' aviso(s) esperando, ' + erros + ' com erro. O ajudante tenta de novo a cada minuto' + (r.adm ? ' (o erro aparece em cada linha).' : '; se continuar, avise o Adm.'); }
    else if (velhos) { cls = 'am'; txt = total + ' aviso(s) esperando, ' + velhos + ' há mais de 5 minutos. Se continuar assim, avise o Adm (pode ser o limite diário do Google).'; }
    else { cls = 'info'; txt = total + ' aviso(s) na fila do ajudante. Em até 1 minuto devem ir para a planilha.'; }
    hor.innerHTML = '<div class="msg ' + cls + '" role="status">' + e(txt) + '</div>';

    if (!itens.length) { l.innerHTML = ''; return; }

    // Agrupa por destino, na ordem em que aparecem (o mais antigo primeiro).
    const grupos = {}, ordem = [];
    itens.forEach(x => { if (!grupos[x.destino]) { grupos[x.destino] = []; ordem.push(x.destino); } grupos[x.destino].push(x); });
    const por = r.por_destino || {};
    l.innerHTML = ordem.map(dest => {
      const g = grupos[dest];
      const n = Number(por[dest]) || g.length;
      return '<div class="alSec">' + e(DESTINOS[dest] || dest) + ' <small>· ' + n + '</small></div>' +
        g.map(x => {
          const m = minutosDesde(x.criado, r.agora);
          const quem = x.quem ? '<b>' + e(x.quem) + '</b>' : (x.dia ? 'Dia ' + e(diaDe(x.dia)) : '<span class="sub">—</span>');
          return '<div class="pr" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center' +
            (x.com_erro ? ';border-color:var(--err)' : '') + '">' +
            '<span>' + quem + (x.erro ? '<br><small style="color:var(--err)">' + e(x.erro) + '</small>' : (x.com_erro ? '<br><small style="color:var(--err)">deu erro; tentando de novo</small>' : '')) + '</span>' +
            '<small class="sub">' + e(diaDe(x.criado)) + ' ' + e(horaDe(x.criado)) + ' · ' + e(fmtEspera(m)) +
            (x.tentativas ? ' · ' + e(x.tentativas) + ' tentativa(s)' : '') + '</small></div>';
        }).join('');
    }).join('') + (total > itens.length ? '<p class="sub">Mostrando os ' + itens.length + ' mais antigos de ' + total + '.</p>' : '');
  }

  // Fora da barra de abas: abre pelo menu da conta (topo.js, #bMenuPend).
  // 07/12: só o Adm (fica em Configurações). O banco continua deixando qualquer logado consultar.
  App.registrar({ id: 'pendencias', titulo: 'Falta lançar na planilha', pode: u => !!(u && u.adm), abrir: abrir, menu: false });

  return { abrir, carregar, noHorario, minutosDesde, fmtEspera };
})();
