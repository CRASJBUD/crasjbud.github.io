/* =====================================================================================
   config.js — o que quem PUBLICA o gerador ajusta (não é o que a unidade preenche: isso fica
   em ⚙ Configurações, dentro da página).
   ===================================================================================== */
const CFG = {
  // Muda a cada entrega (aaaa-mm-dd.N). Aparece em Sobre.
  VERSAO: '2026-12-09.6',

  // Endereço /exec do Apps Script do acesso (apps-script/Acesso.gs; veja o LEIA-ME).
  // VAZIO = sem login: qualquer pessoa com o link usa, depois de aceitar os termos.
  ACESSO_URL: 'https://script.google.com/macros/s/AKfycbxsp-3ZPuMtGD3XKxCyrp2bd5KnG3XuKKPcI4_hYP6e10fz7wwvM2TLrkXkoiNXmm0_/exec',

  // Versão dos termos de uso. Mudou o texto dos termos (em app.js, TERMOS)? Aumente o número:
  // todo mundo terá que aceitar de novo.
  TERMOS_VERSAO: '1',

  // Contato de quem mantém o gerador (aparece em Sobre e na tela de cadastro). Pode ficar vazio.
  CONTATO: ''
};
