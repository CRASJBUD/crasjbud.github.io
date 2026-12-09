/* =====================================================================================
   app.js — as telas do gerador: entrar / cadastro, termos de uso, escolha do formulário,
   configurações da unidade, Sobre e as folhas prontas (imprimir e salvar PDF).
   ===================================================================================== */
const Tela = (() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const T = v => String(v == null ? '' : v).trim();
  const TELAS = ['telaCarregando', 'telaEntrar', 'telaTermos', 'telaEscolha', 'telaForm', 'telaConfig', 'telaSobre'];
  let liberado = false;     // já entrou (ou aceitou os termos, sem login)
  let atual = 'telaCarregando', antesDoSobre = null, rolagemForm = 0, tituloPag = document.title;

  // ---------- termos de uso (mudou o texto? aumente CFG.TERMOS_VERSAO) ----------
  const TERMOS =
    '<p><b>Termos de uso do Gerador de formulários</b></p>' +
    '<ol>' +
    '<li>O gerador é uma ferramenta de apoio para unidades da Assistência Social preencherem os formulários nos modelos oficiais. Use somente para o trabalho da sua unidade.</li>' +
    '<li><b>Os dados das pessoas atendidas não são salvos nem enviados.</b> O que você digita fica só na memória desta página, no seu computador, e some quando você fecha ou recarrega a página.</li>' +
    '<li>Ficam salvos neste navegador (e, com login, na sua conta, para carregar em outro computador): os dados da unidade (nome, endereço, CEP, telefone, e-mail, logo), quem assina e os critérios de renda. Use ⚙ Configurações para conferir ou apagar.</li>' +
    '<li>Confira o formulário antes de imprimir ou entregar. A responsabilidade pelas informações é de quem preenche e assina.</li>' +
    '<li>Não altere o texto dos modelos oficiais nem use o gerador para produzir documentos falsos.</li>' +
    '<li>O acesso é pessoal: não compartilhe seu usuário e senha. O acesso pode ser bloqueado a qualquer momento por quem mantém o gerador.</li>' +
    '<li>O gerador é oferecido como está, sem garantia. Se algo sair diferente do esperado, avise quem mantém o gerador.</li>' +
    '</ol>' +
    (T(CFG.CONTATO) ? '<p>Contato: ' + e(CFG.CONTATO) + '</p>' : '');

  // ---------- utilidades ----------
  let tToast = null;
  function aviso(m, tipo) {
    const t = $('#toast');
    t.textContent = m; t.className = 'on ' + (tipo || '');
    clearTimeout(tToast);
    tToast = setTimeout(() => { t.className = ''; }, tipo === 'err' ? 6000 : 3500);
  }
  function mostrar(id) {
    TELAS.forEach(x => $('#' + x).classList.toggle('hide', x !== id));
    atual = id;
    const logado = Acesso.comLogin() && !!Acesso.passe();
    $('#tSair').classList.toggle('hide', !logado);
    const p = Acesso.passe();
    $('#tQuem').textContent = logado && p ? [p.nome, p.unidade].filter(Boolean).join(' · ') : '';
    ['#tConfig', '#tInicio'].forEach(s => { $(s).disabled = !liberado; });
    // a lista suspensa de formulários: só depois de entrar; fora de um formulário, volta para "Ir para…"
    $('#tForm').classList.toggle('hide', !liberado);
    if (id !== 'telaForm') $('#tForm').value = '';
    window.scrollTo(0, 0);
  }
  function carregarScript(src) {
    return new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok;
      s.onerror = () => erro(new Error('Não achei ' + src + '.'));
      document.head.appendChild(s);
    });
  }

  // =====================================================================================
  // Entrar / cadastro / termos
  // =====================================================================================
  function telaEntrar(aba, msg) {
    liberado = false;
    const el = $('#telaEntrar');
    const cad = aba === 'cad';
    el.innerHTML = '<div class="card estreito">' +
      '<h2>Gerador de formulários</h2>' +
      '<div class="abas"><button type="button" id="aEnt" class="' + (cad ? '' : 'on') + '">Entrar</button>' +
      '<button type="button" id="aCad" class="' + (cad ? 'on' : '') + '">Criar cadastro</button></div>' +
      (msg ? '<div class="msg ' + (msg.tipo || 'info') + '">' + e(msg.txt) + '</div>' : '') +
      (cad
        ? '<form id="fCad" autocomplete="on">' +
          '<label>Seu nome completo</label><input name="nome" autocomplete="name" required>' +
          '<label>Unidade (ex.: CRAS Centro)</label><input name="unidade" autocomplete="organization" required>' +
          '<label>Cargo (ex.: Assistente Social)</label><input name="cargo" autocomplete="organization-title" required>' +
          '<label>Quem indicou você para usar o gerador</label><input name="indicacao" required placeholder="Nome e unidade de quem passou o link">' +
          '<label>Usuário (letras sem acento, números, ponto)</label><input name="usuario" autocomplete="username" required autocapitalize="none" spellcheck="false">' +
          '<label>Senha (pelo menos 6 caracteres)</label><input name="senha" type="password" autocomplete="new-password" required>' +
          '<label>Repita a senha</label><input name="senha2" type="password" autocomplete="new-password" required>' +
          '<label style="margin-top:12px">Termos de uso</label><div class="termos">' + TERMOS + '</div>' +
          '<label class="ck" style="margin-top:10px"><input type="checkbox" name="aceite"> Li e aceito os termos de uso</label>' +
          '<div class="acs"><button type="submit" class="ok">Enviar cadastro</button></div>' +
          '<p class="sub">Depois de enviado, o cadastro fica <b>pendente</b> até ser aprovado.</p></form>'
        : '<form id="fEnt" autocomplete="on">' +
          '<label>Usuário</label><input name="usuario" autocomplete="username" required autocapitalize="none" spellcheck="false">' +
          '<label>Senha</label><input name="senha" type="password" autocomplete="current-password" required>' +
          '<div class="acs"><button type="submit">Entrar</button></div>' +
          '<p class="sub">Esqueceu a senha? Fale com quem mantém o gerador' + (T(CFG.CONTATO) ? ' (' + e(CFG.CONTATO) + ')' : '') + '.</p></form>') +
      '</div>';
    $('#aEnt').onclick = () => telaEntrar('ent');
    $('#aCad').onclick = () => telaEntrar('cad');
    const f = el.querySelector('form');
    f.onsubmit = async ev => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(f).entries());
      const b = f.querySelector('button[type=submit]'), txt = b.textContent;
      if (cad) {
        if (d.senha !== d.senha2) return aviso('As duas senhas não são iguais.', 'err');
        if (!f.aceite.checked) return aviso('Para se cadastrar, marque que aceita os termos de uso.', 'err');
      }
      b.disabled = true; b.textContent = 'Aguarde…';
      try {
        if (cad) {
          if (T(d.indicacao).length < 3) throw new Error('Informe quem indicou você para usar o gerador.');
          await Acesso.cadastrar({ nome: d.nome, unidade: d.unidade, cargo: d.cargo, indicacao: d.indicacao, usuario: d.usuario, senha: d.senha, aceite: true });
          telaEntrar('ent', { tipo: 'ok', txt: 'Cadastro enviado! Assim que for aprovado, entre com seu usuário e senha.' });
        } else {
          const p = await Acesso.entrar(d.usuario, d.senha);
          // sem configurações na conta e 1ª vez neste navegador: o nome, o cargo e a unidade do
          // cadastro já entram nas Configurações
          const u = Unidade.atual();
          if (!p.comConfig && !T(u.nome) && !T(u.ass.nome)) {
            Unidade.salvar(Object.assign({}, u, { nome: T(p.unidade), ass: Object.assign({}, u.ass, { nome: T(p.nome), funcao: T(p.cargo) }) }));
          }
          liberar();
        }
      } catch (err) {
        aviso(err.message || String(err), 'err');
        b.disabled = false; b.textContent = txt;
      }
    };
    mostrar('telaEntrar');
  }

  /** modo: 'local' (sem login) ou 'novos' (já tem cadastro e os termos mudaram). */
  function telaTermos(modo) {
    liberado = false;
    const el = $('#telaTermos');
    el.innerHTML = '<div class="card estreito" style="max-width:620px">' +
      '<h2>' + (modo === 'novos' ? 'Os termos de uso mudaram' : 'Antes de começar') + '</h2>' +
      '<div class="termos">' + TERMOS + '</div>' +
      '<label class="ck" style="margin-top:10px"><input type="checkbox" id="tmOk"> Li e aceito os termos de uso</label>' +
      '<div class="acs"><button type="button" class="ok" id="tmAceito">Continuar</button></div></div>';
    $('#tmAceito').onclick = async () => {
      if (!$('#tmOk').checked) return aviso('Marque que aceita os termos para continuar.', 'err');
      if (modo === 'novos') {
        try { await Acesso.aceitarNovos(); } catch (err) { return aviso(err.message, 'err'); }
      } else Acesso.aceitarLocal();
      liberar();
    };
    mostrar('telaTermos');
  }

  function liberar() { liberado = true; telaEscolha(); }

  // =====================================================================================
  // Escolha do formulário
  // =====================================================================================
  function telaEscolha() {
    if (!liberado) return;
    const u = Unidade.atual();
    const falta = !T(u.nome) || !T((u.ass || {}).nome);
    $('#telaEscolha').innerHTML =
      '<h2>Qual formulário?</h2>' +
      (falta ? '<div class="pr aviso-amarelo">Primeira vez aqui? Abra <b>⚙ Configurações</b> e preencha o nome do seu CRAS, a logo da unidade e quem assina. ' +
        'Fica salvo neste navegador. Sem isso, esses espaços saem em branco no papel. ' +
        '<button type="button" class="sec sm" id="eCfg">Abrir Configurações</button></div>' : '') +
      '<div class="grade">' + Form.lista().map(([k, t]) => '<button type="button" data-f="' + e(k) + '">' + e(t) + '</button>').join('') + '</div>' +
      '<p class="pr dica" style="margin-top:16px">💡 Pergunte a quem indicou o gerador como funciona o <b>📋 Colar do DATAPREV</b>: deixa o preenchimento bem mais rápido. <a href="guia-dataprev.html" target="_blank" rel="noopener">Veja o guia rápido</a>.</p>' +
      '<p class="sub" style="margin-top:8px">Os dados das pessoas não são salvos: ficam só nesta página e somem ao fechar.</p>';
    $('#telaEscolha').querySelectorAll('[data-f]').forEach(b => b.onclick = () => abrirForm(b.dataset.f));
    const c = $('#eCfg'); if (c) c.onclick = telaConfig;
    mostrar('telaEscolha');
  }

  /** Abre um formulário (pela grade ou pela lista suspensa do topo). Cada formulário começa
   *  do zero: o que foi digitado no anterior não passa para o próximo. */
  function abrirForm(k) {
    if (!liberado) return;
    if (atual === 'telaForm' && Form.temDados() && !confirm('Trocar de formulário? O que foi digitado neste será perdido.')) {
      $('#tForm').value = Form.atual() || '';
      return;
    }
    Form.fechar();
    mostrar('telaForm');
    $('#tForm').value = k;
    Form.abrir(k, $('#telaForm'));
  }

  /** Do formulário para a escolha (avisa se tem coisa digitada). */
  function voltar() {
    if (Form.temDados() && !confirm('Sair deste formulário? O que foi digitado será perdido.')) return;
    Form.fechar();
    telaEscolha();
  }

  // =====================================================================================
  // Configurações da unidade
  // =====================================================================================
  function telaConfig() {
    if (!liberado) return;
    if (atual === 'telaForm' && Form.temDados() && !confirm('Sair deste formulário? O que foi digitado será perdido.')) return;
    Form.fechar();
    const u = JSON.parse(JSON.stringify(Unidade.atual()));
    const I = (k, v, rot, ph, extra) => '<div><label>' + e(rot) + '</label><input data-k="' + k + '" value="' + e(v || '') + '" placeholder="' + e(ph || '') + '" ' + (extra || '') + '></div>';
    const linhaCrit = (c, i) => '<tr data-i="' + i + '">' +
      '<td><input data-c="nome" value="' + e(c.nome || '') + '" placeholder="Ex.: Tarifa Social CEMIG"></td>' +
      '<td><input data-c="fam" value="' + e(c.fam == null ? '' : c.fam) + '" inputmode="decimal"></td>' +
      '<td><input data-c="pc" value="' + e(c.pc == null ? '' : c.pc) + '" inputmode="decimal"></td>' +
      '<td><input data-c="idMin" value="' + e(c.idMin == null ? '' : c.idMin) + '" inputmode="numeric"></td>' +
      '<td><input data-c="idMax" value="' + e(c.idMax == null ? '' : c.idMax) + '" inputmode="numeric"></td>' +
      '<td style="text-align:center"><input type="checkbox" data-c="semBpc" ' + (c.semBpc ? 'checked' : '') + '></td>' +
      '<td style="text-align:center"><input type="checkbox" data-c="ativo" ' + (c.ativo !== false ? 'checked' : '') + '></td>' +
      '<td><button type="button" class="ghost sm" data-tira="' + i + '" title="Remover">✕</button></td></tr>';
    function desenhar() {
      $('#telaConfig').innerHTML = '<div class="card">' +
        '<h2>⚙ Configurações da unidade</h2>' +
        (Acesso.comLogin() ? '<p class="sub">O Salvar grava <b>neste navegador e na sua conta</b>: ao entrar em outro computador, as configurações já vêm. ' :
          '<p class="sub">Fica salvo <b>só neste navegador</b>, neste computador (outro computador ou outro navegador começa em branco). ') +
        'O que não for preenchido sai em branco no papel.</p>' +
        '<h3>Unidade (cabeçalho dos formulários)</h3>' +
        '<table class="ftab"><tr><td style="width:50%">' + I('nome', u.nome, 'Nome da unidade', 'Ex.: CRAS Centro') + '</td>' +
        '<td>' + I('endereco', u.endereco, 'Endereço', 'Ex.: Rua das Flores, 100 – B. Centro') + '</td></tr>' +
        '<tr><td>' + '<table class="ftab"><tr><td>' + I('cep', u.cep, 'CEP', '00000-000', 'inputmode="numeric" maxlength="9" data-m="cep"') + '</td><td>' + I('fone', u.fone, 'Telefone', '(34) 0000-0000', 'inputmode="tel" maxlength="15" data-m="tel"') + '</td></tr></table>' + '</td>' +
        '<td>' + I('email', u.email, 'E-mail institucional', '') + '</td></tr></table>' +
        '<h3>Logo da unidade</h3>' +
        '<p class="sub">Sai ao lado da logo da Prefeitura, no cabeçalho de todos os formulários. PNG ou JPG. Sem logo, o espaço dela fica em branco.</p>' +
        '<div class="cabPrev"><div class="logoPrev" id="cLogoPrev"></div>' +
        '<div class="cx">DIRETORIA DE<br>PROTEÇÃO SOCIAL À FAMÍLIA<br>' + e(u.nome || ' ') + '<br>' + e(u.endereco || ' ') + '<br>CEP: ' + e(u.cep || '') + '&nbsp;&nbsp; Fone: ' + e(u.fone || '') + '</div></div>' +
        '<div class="row" style="margin-top:8px"><input type="file" id="cLogo" accept="image/png,image/jpeg,image/webp" class="hide">' +
        '<button type="button" class="sec sm" id="cLogoBt">Escolher a logo da unidade…</button>' +
        (u.logo ? '<button type="button" class="ghost sm" id="cLogoTira">Tirar a logo</button>' : '') + '</div>' +
        '<h3>Quem assina</h3>' +
        '<p class="sub">Sai nas assinaturas como "Nome - Função - Registro". Em computador usado por várias pessoas, cada uma troca aqui antes de gerar.</p>' +
        '<table class="ftab"><tr><td style="width:40%">' + I('ass.nome', u.ass.nome, 'Nome', '') + '</td><td>' + I('ass.funcao', u.ass.funcao, 'Função', 'Ex.: Assistente Social') + '</td></tr>' +
        '<tr><td>' + I('ass.registro', u.ass.registro, 'Registro / matrícula', 'Ex.: CRESS 00000') + '</td><td>' + I('ass.cpf', u.ass.cpf, 'CPF (formulário de campo)', '', 'inputmode="numeric" maxlength="14" data-m="cpf"') + '</td></tr></table>' +
        '<h3>Critérios de renda (DSF: "benefícios aos quais atende")</h3>' +
        '<p class="sub">A família atende o benefício quando a renda familiar e/ou per capita fica <b>abaixo</b> do valor e alguém está na faixa de idade. Deixe vazio o que não vale. Sem critérios, essa parte sai em branco.</p>' +
        '<div style="overflow:auto"><table class="ctab"><tr><th>Benefício</th><th>Renda familiar menor que (R$)</th><th>Per capita menor que (R$)</th><th>Idade mín.</th><th>Idade máx.</th><th>Não vale com BPC</th><th>Ativo</th><th></th></tr>' +
        (u.crit || []).map(linhaCrit).join('') + '</table></div>' +
        '<button type="button" class="sec sm" id="cCritMais" style="margin-top:6px">＋ Critério</button>' +
        '<div class="acs"><button type="button" class="ok" id="cSalvar">Salvar</button>' +
        '<button type="button" class="sec" id="cCanc">Voltar sem salvar</button>' +
        '<span class="esp" style="flex:1"></span><button type="button" class="ghost" id="cApagar">Apagar todas as configurações deste navegador</button></div></div>';

      const raiz = $('#telaConfig');
      raiz.querySelectorAll('[data-k]').forEach(x => x.addEventListener('input', () => {
        const m = x.dataset.m, d = x.value.replace(/\D/g, '');
        if (m === 'cep') x.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5, 8) : d;
        if (m === 'tel') x.value = d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{1,4})/, '($1) $2-$3') : d.length > 6 ? d.replace(/(\d{2})(\d{4})(\d{1,4})/, '($1) $2-$3') : d.length > 2 ? d.replace(/(\d{2})(\d{1,5})/, '($1) $2') : d;
        if (m === 'cpf') x.value = d.slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
      }));
      // prévia: as duas logos do jeito que vão sair no papel
      Unidade.montarLogos(u.logo).then(src => { const pv = $('#cLogoPrev'); if (pv) pv.style.backgroundImage = 'url(' + src + ')'; }).catch(() => { });
      $('#cLogoBt').onclick = () => $('#cLogo').click();
      $('#cLogo').onchange = async () => {
        const f = $('#cLogo').files[0];
        if (!f) return;
        coletar();
        try { u.logo = await Unidade.lerLogo(f); desenhar(); aviso('Logo carregada. Clique em Salvar para guardar.', 'ok'); }
        catch (err) { aviso(err.message, 'err'); }
      };
      const tira = $('#cLogoTira'); if (tira) tira.onclick = () => { coletar(); u.logo = ''; desenhar(); };
      $('#cCritMais').onclick = () => { coletar(); u.crit.push({ ativo: true }); desenhar(); };
      raiz.querySelectorAll('[data-tira]').forEach(b => b.onclick = () => { coletar(); u.crit.splice(+b.dataset.tira, 1); desenhar(); });
      $('#cSalvar').onclick = () => {
        coletar();
        if (!Unidade.salvar(u)) return aviso('Não consegui salvar neste navegador (ele pode estar no modo anônimo ou sem espaço). Tente uma imagem menor.', 'err');
        telaEscolha();
        if (!Acesso.comLogin() || !Acesso.passe()) return aviso('Configurações salvas neste navegador.', 'ok');
        // também na conta (planilha), por trás: a pessoa já pode seguir usando
        aviso('Salvo neste navegador. Enviando para a sua conta…');
        Acesso.salvarConfig(Unidade.atual())
          .then(() => aviso('Configurações salvas neste navegador e na sua conta.', 'ok'))
          .catch(err => aviso('Salvo só neste navegador: ' + (err && err.message || err) + ' Clique em Salvar de novo quando tiver internet.', 'err'));
      };
      $('#cCanc').onclick = telaEscolha;
      $('#cApagar').onclick = () => {
        if (!confirm('Apagar os dados da unidade, a logo, quem assina e os critérios deste navegador?')) return;
        Unidade.apagar(); Unidade.nuvemEm(''); aviso('Configurações apagadas deste navegador (na sua conta continuam as últimas salvas).', 'ok'); telaEscolha();
      };
    }
    function coletar() {
      const raiz = $('#telaConfig');
      raiz.querySelectorAll('[data-k]').forEach(x => {
        const k = x.dataset.k.split('.');
        if (k.length === 2) u[k[0]][k[1]] = x.value; else u[k[0]] = x.value;
      });
      u.crit = Array.from(raiz.querySelectorAll('tr[data-i]')).map(tr => {
        const o = {};
        tr.querySelectorAll('[data-c]').forEach(x => { o[x.dataset.c] = x.type === 'checkbox' ? x.checked : x.value; });
        return o;
      });
    }
    desenhar();
    mostrar('telaConfig');
  }

  // =====================================================================================
  // Sobre
  // =====================================================================================
  function telaSobre() {
    if (atual !== 'telaSobre') antesDoSobre = atual;
    $('#telaSobre').innerHTML = '<div class="card" style="max-width:720px;margin:0 auto">' +
      '<h2>Sobre</h2>' +
      '<p><b>Gerador de formulários</b> da Assistência Social: preenche os formulários nos modelos oficiais, com as mesmas regras do sistema de atendimento de onde veio ' +
      '(máscaras de CPF, data, telefone e dinheiro; campos que aparecem conforme a escolha; renda familiar e per capita calculadas; certidões, DSF, DMAE e os demais), ' +
      'e lê o texto copiado do <b>DATAPREV</b> ("📋 Colar do DATAPREV", <a href="guia-dataprev.html" target="_blank" rel="noopener">veja o guia</a>).</p>' +
      '<h3>Privacidade</h3>' +
      '<p>Os dados das pessoas atendidas <b>não são salvos nem enviados</b>: ficam na memória desta página e somem ao fechar. ' +
      'Neste navegador ficam só as configurações da unidade' + (Acesso.comLogin() ? ' e o seu passe de acesso (30 dias)' : '') + '.</p>' +
      '<h3>Funciona sem internet</h3>' +
      '<p>Depois de aberto uma vez com internet, o gerador continua abrindo sem internet neste navegador' + (Acesso.comLogin() ? ' (enquanto o passe valer)' : '') + '.</p>' +
      '<h3>Impressão</h3>' +
      '<p>Na janela de impressão, use <b>Margens: nenhuma</b> e <b>Escala: 100%</b> (ou "Ajustar à largura da página"). Certidões saem com a folha 2 em branco para frente e verso.</p>' +
      '<p class="sub">Versão ' + e(CFG.VERSAO) + (T(CFG.CONTATO) ? ' · Contato: ' + e(CFG.CONTATO) : '') + '</p>' +
      '<details><summary class="sub">Termos de uso</summary><div class="termos" style="margin-top:8px">' + TERMOS + '</div></details>' +
      '<div class="acs"><button type="button" class="sec" id="sbVoltar">← Voltar</button></div></div>';
    $('#sbVoltar').onclick = () => {
      const a = antesDoSobre || 'telaEscolha';
      if (a === 'telaEscolha') return liberado ? telaEscolha() : mostrar(a);
      mostrar(a);
    };
    mostrar('telaSobre');
  }

  // =====================================================================================
  // As folhas
  // =====================================================================================
  const ORIG = {};       // os modelos como vieram do arquivo (com as marcas ⟦…⟧)
  const fontes = document.fonts
    ? Promise.all(['400 12pt Corben', '700 12pt Corben'].map(f => document.fonts.load(f))).catch(() => null)
    : Promise.resolve();

  /** Carrega o modelo e devolve uma cópia com os dados da unidade no lugar das marcas. */
  async function modelo(chave) {
    if (!/^[A-Z_]+$/.test(String(chave || ''))) throw new Error('Modelo inválido.');
    if (!ORIG[chave]) {
      window.MODELOS = window.MODELOS || {};
      if (!window.MODELOS[chave]) await carregarScript('rapido/modelos/' + chave + '.js');
      ORIG[chave] = window.MODELOS[chave];
    }
    const o = ORIG[chave], cab = {};
    Object.keys(o.cabecalhos || {}).forEach(k => { cab[k] = Unidade.aplicar(o.cabecalhos[k]); });
    window.MODELOS[chave] = Object.assign({}, o, { corpo: Unidade.aplicar(o.corpo), cabecalhos: cab });
  }

  let ultimo = null;
  async function mostrarFolhas(r) {
    ultimo = r;
    rolagemForm = window.scrollY;
    const livro = $('#livro');
    $('#fAviso').textContent = 'Montando as folhas…';
    ['#fImp', '#fPdf'].forEach(s => { $(s).disabled = true; });
    document.body.classList.add('vendo-folhas');
    $('#telaFolhas').classList.remove('hide');
    window.scrollTo(0, 0);
    try {
      await Unidade.logosProntas();
      await modelo(r.chave);
      await fontes;
      const res = window.montarFormulario(livro, r.chave, r.dados || {});
      // a folha em branco não tem valores: o aviso de "campos que o sistema não conhece" não vale
      const avs = (res.avisos || []).filter(a => !(r.branco && /^Campos que o sistema/.test(a)));
      $('#fAviso').textContent = res.folhas + ' folha(s). Na impressão: margens "Nenhuma" e escala 100% (ou "Ajustar à largura").' +
        (avs.length ? ' Atenção: ' + avs.join(' · ') : '');
      document.title = r.nomeArq; // vira o nome sugerido no "Salvar como PDF"
      ['#fImp', '#fPdf'].forEach(s => { $(s).disabled = false; });
    } catch (err) {
      $('#fAviso').textContent = 'Não consegui montar este formulário: ' + (err && err.message || err);
    }
  }

  function fecharFolhas() {
    document.body.classList.remove('vendo-folhas');
    $('#telaFolhas').classList.add('hide');
    $('#livro').innerHTML = '';
    document.title = tituloPag;
    window.scrollTo(0, rolagemForm);
  }

  // PDF pronto, sem a janela de impressão: cada folha vira uma imagem nítida (2x) numa página
  // A4. As bibliotecas (html2canvas e jsPDF) ficam em rapido/libs e só carregam no 1º clique.
  let libs = null;
  function carregarLibs() {
    if (!libs) libs = carregarScript('rapido/libs/html2canvas.min.js').then(() => carregarScript('rapido/libs/jspdf.umd.min.js'))
      .catch(err => { libs = null; throw new Error('não consegui carregar o gerador de PDF'); });
    return libs;
  }
  async function gerarPdf(aoAndar) {
    await carregarLibs();
    await fontes;
    const folhas = Array.from(document.querySelectorAll('#livro .folha'));
    if (!folhas.length) throw new Error('não há folhas montadas');
    const PT = 72 / 96;
    let pdf = null;
    for (let i = 0; i < folhas.length; i++) {
      if (aoAndar) aoAndar(i + 1, folhas.length);
      const fl = folhas[i], w = fl.offsetWidth * PT, h = fl.offsetHeight * PT;
      const cv = await window.html2canvas(fl, {
        scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true,
        onclone: doc => doc.body.classList.add('paraPdf')
      });
      const img = cv.toDataURL('image/jpeg', 0.92);
      if (!pdf) pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', orientation: 'p', compress: true });
      else pdf.addPage('a4', 'p');
      const A4W = pdf.internal.pageSize.getWidth(), A4H = pdf.internal.pageSize.getHeight();
      const k = Math.min(1, A4W / w, A4H / h);
      pdf.addImage(img, 'JPEG', (A4W - w * k) / 2, 0, w * k, h * k, undefined, 'FAST');
    }
    pdf.setProperties({ title: document.title, creator: 'Gerador de formulários' });
    return pdf.output('blob');
  }
  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = String(nome).replace(/[\\/:*?"<>|]+/g, '-').trim();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function salvarPdf() {
    const b = $('#fPdf'), txt = b.textContent;
    b.disabled = true; $('#fImp').disabled = true;
    try {
      const blob = await gerarPdf((n, t) => { b.textContent = 'Gerando PDF… ' + (t > 1 ? n + '/' + t : ''); });
      baixar(blob, (ultimo ? ultimo.nomeArq : 'formulario') + '.pdf');
      aviso('PDF salvo em Downloads.', 'ok');
    } catch (err) {
      // sem o gerador (navegador antigo, arquivo aberto direto…): a janela de impressão salva também
      aviso('Não consegui gerar o PDF direto. Na janela que abrir, em "Destino", escolha "Salvar como PDF".', 'err');
      setTimeout(() => window.print(), 400);
    } finally {
      b.textContent = txt; b.disabled = false; $('#fImp').disabled = false;
    }
  }

  // =====================================================================================
  // Início
  // =====================================================================================
  async function iniciar() {
    Unidade.prepararLogos(); // deixa as duas logos prontas enquanto a pessoa escolhe
    $('#tInicio').onclick = () => { if (!liberado) return; if (atual === 'telaForm') voltar(); else telaEscolha(); };
    $('#tConfig').onclick = telaConfig;
    $('#tForm').innerHTML = '<option value="">Ir para o formulário…</option>' +
      Form.lista().map(([k, t]) => '<option value="' + e(k) + '">' + e(t) + '</option>').join('');
    $('#tForm').onchange = () => { const k = $('#tForm').value; if (k) abrirForm(k); else if (atual === 'telaForm') voltar(); };
    $('#tSobre').onclick = telaSobre;
    $('#tSair').onclick = () => {
      if (Form.temDados() && !confirm('Sair? O que foi digitado será perdido.')) return;
      Form.fechar(); Acesso.sair(); telaEntrar('ent');
    };
    $('#fVoltar').onclick = fecharFolhas;
    $('#fImp').onclick = () => window.print();
    $('#fPdf').onclick = salvarPdf;
    window.addEventListener('beforeunload', ev => { if (Form.temDados()) { ev.preventDefault(); ev.returnValue = ''; } });

    if (!Acesso.comLogin()) {
      if (Acesso.aceitouLocal()) liberar(); else telaTermos('local');
    } else if (!Acesso.passe()) {
      telaEntrar('ent');
    } else {
      // abre NA HORA com o que está guardado neste navegador, sem esperar a planilha
      liberar();
      // em segundo plano, com internet: confere se o acesso continua valendo. Bloqueado na
      // planilha = o passe é apagado e vale a partir da PRÓXIMA abertura (ninguém perde o que
      // está digitando). Termos novos: pede o aceite só se a pessoa ainda está na escolha.
      Acesso.conferir().then(r => {
        if (r === 'termos' && atual === 'telaEscolha') telaTermos('novos');
      });
    }

    // Sem internet: guarda os arquivos no navegador (só quando está publicado, não no arquivo aberto direto)
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => { });
    }
  }

  return { aviso, voltar, mostrarFolhas, iniciar };
})();

Tela.iniciar();
