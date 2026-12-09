/* =====================================================================================
   acesso.js — entrar, criar cadastro e o aceite dos termos.

   Como funciona (com CFG.ACESSO_URL preenchido):
     • "Criar cadastro" manda nome, unidade, cargo, quem indicou, usuário, senha e o aceite para o Apps Script, que
       grava uma linha na planilha com a situação PENDENTE. Quem mantém o gerador troca para
       APROVADO na planilha.
     • "Entrar" confere usuário e senha no Apps Script. Aprovado, ele devolve um passe (token)
       que vale 30 dias e fica guardado neste navegador. Com o passe, a página abre NA HORA, sem
       esperar a planilha (e mesmo sem internet). Com internet, depois de abrir, o passe é
       conferido em segundo plano: se o cadastro foi bloqueado na planilha, na PRÓXIMA vez que
       abrir a pessoa cai na tela de entrar (ninguém é tirado no meio de um formulário).
     • Configurações da unidade: o Salvar de ⚙ Configurações grava neste navegador E na conta da
       pessoa (aba Configuracoes da planilha). Ao entrar em outra máquina, elas já vêm. Ao abrir,
       vale o que está no navegador (sem espera); se a planilha tiver uma versão salva em outra
       máquina, a conferência em segundo plano traz e troca a deste navegador.
   • A senha nunca fica no navegador nem na planilha: lá fica só uma "impressão digital"
       (hash com sal), que não dá para desfazer.

   Sem CFG.ACESSO_URL: não tem login. A pessoa só aceita os termos uma vez (fica guardado no
   navegador).

   Importante: a página é pública (GitHub Pages). O login controla QUEM usa e registra o aceite;
   ele não esconde os arquivos de quem souber o endereço deles. Por isso nada sigiloso fica aqui.
   ===================================================================================== */
const Acesso = (() => {
  'use strict';
  const CH_PASSE = 'gerador-formularios:passe';
  const CH_ACEITE = 'gerador-formularios:aceite';
  const T = v => String(v == null ? '' : v).trim();

  const comLogin = () => !!T(CFG.ACESSO_URL);

  function lerJson(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function gravarJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function tirar(k) { try { localStorage.removeItem(k); } catch (e) { } }

  /** O passe guardado, se ainda vale. */
  function passe() {
    const p = lerJson(CH_PASSE);
    if (!p || !p.token || !p.exp || Date.now() > p.exp) return null;
    return p;
  }

  /** Aceite local (modo sem login): a versão dos termos que a pessoa aceitou. */
  const aceitouLocal = () => { const a = lerJson(CH_ACEITE); return !!(a && a.versao === CFG.TERMOS_VERSAO); };
  const aceitarLocal = () => gravarJson(CH_ACEITE, { versao: CFG.TERMOS_VERSAO, em: new Date().toISOString() });

  /** Chama o Apps Script. Vai como text/plain para o navegador não fazer a "pergunta prévia" (CORS). */
  async function chamar(acao, dados) {
    let r;
    try {
      r = await fetch(CFG.ACESSO_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ acao: acao }, dados || {}))
      });
    } catch (e) { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }
    let j = null;
    try { j = await r.json(); } catch (e) { }
    if (!j) throw new Error('O servidor de acesso não respondeu direito. Tente de novo em instantes.');
    if (!j.ok) throw new Error(j.erro || 'Não deu certo.');
    return j.dados || {};
  }

  async function entrar(usuario, senha) {
    const d = await chamar('entrar', { usuario: T(usuario).toLowerCase(), senha: String(senha || '') });
    const p = { token: d.token, exp: d.exp, nome: d.nome, unidade: d.unidade, cargo: d.cargo, usuario: d.usuario };
    gravarJson(CH_PASSE, p);
    // configurações salvas na conta (de outra máquina): já carregam aqui
    if (d.config && typeof d.config === 'object') { Unidade.salvar(d.config); Unidade.nuvemEm(d.cfgEm || ''); p.comConfig = true; }
    return p;
  }

  function cadastrar(o) {
    return chamar('cadastrar', {
      nome: T(o.nome), unidade: T(o.unidade), cargo: T(o.cargo), indicacao: T(o.indicacao),
      usuario: T(o.usuario).toLowerCase(), senha: String(o.senha || ''), aceite: !!o.aceite, termos: CFG.TERMOS_VERSAO
    });
  }

  /**
   * Confere o passe no servidor (só com internet). Devolve:
   *   true  = vale;  'termos' = vale, mas os termos mudaram e a pessoa precisa aceitar de novo;
   *   false = o servidor recusou (bloqueado, expirado);
   *   null  = não deu para conferir (sem internet): segue valendo o que está guardado.
   */
  async function conferir() {
    const p = passe();
    if (!p) return false;
    if (navigator.onLine === false) return null;
    try {
      const d = await chamar('conferir', { token: p.token, termos: CFG.TERMOS_VERSAO, cfgEm: Unidade.nuvemEm() });
      // a planilha tem configurações salvas em outra máquina: troca as deste navegador
      if (d && d.valido && d.config && typeof d.config === 'object') { Unidade.salvar(d.config); Unidade.nuvemEm(d.cfgEm || ''); }
      if (d && d.valido) return d.termosOk === false ? 'termos' : true;
      sair();
      return false;
    } catch (e) {
      // erro de rede: não tira a pessoa; recusa explícita do servidor: tira
      if (/conex|responde/i.test(e.message)) return null;
      sair();
      return false;
    }
  }

  function sair() { tirar(CH_PASSE); }

  /** Grava as configurações da unidade na conta da pessoa (planilha). */
  async function salvarConfig(config) {
    const p = passe();
    if (!comLogin() || !p) return false;
    const d = await chamar('salvarConfig', { token: p.token, config: config });
    Unidade.nuvemEm(d.cfgEm || '');
    return true;
  }

  /** Aceite dos termos novos por quem já tem cadastro (grava a data e a versão na planilha). */
  async function aceitarNovos() {
    const p = passe();
    if (!p) throw new Error('Entre de novo.');
    await chamar('aceitar', { token: p.token, termos: CFG.TERMOS_VERSAO });
  }

  return { comLogin, passe, entrar, cadastrar, conferir, sair, aceitarNovos, salvarConfig, aceitouLocal, aceitarLocal };
})();
