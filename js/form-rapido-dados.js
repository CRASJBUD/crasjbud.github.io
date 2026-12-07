/* =====================================================================================
   form-rapido-dados.js — GERADO por simulado-html/conversor/copiar-psi.js. NÃO EDITE AQUI:
   mude o ajudante/Formularios.gs e rode de novo o copiar-psi.js.

   É a cópia da conta dos campos dos formulários (psi_dados_ e as funções que ela usa), para o
   modo rápido montar o formulário em HTML com os mesmos valores que o Script põe no Google Docs.
   Gerado em 2026-12-07.
   ===================================================================================== */
const PsiDados = (() => {
  'use strict';
  const PSI_FUSO = 'America/Sao_Paulo';
  /** Hora de Brasília "HH:mm" (no Script: Utilities.formatDate(new Date(), PSI_FUSO, 'HH:mm')). */
  function psi_horaBr_() {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: PSI_FUSO, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  }

const PSI_MODELO_NOMES = {
  CONSULTA:       'Formulário de Consulta (cadastro / recadastro)',
  CERT_NASC_MAT:  'Certidão de nascimento – matrícula',
  CERT_NASC_TERMO:'Certidão de nascimento – termo',
  CERT_CAS_MAT:   'Certidão de casamento – matrícula',
  CERT_CAS_TERMO: 'Certidão de casamento – termo',
  COMPAR:         'Declaração de comparecimento',
  RG:             'RG – impossibilidade de cadastro',
  PROPAO:         'Requerimento Pró-Pão',
  DMAE:           'Requerimento DMAE',
  DMAE_CANC:      'Cancelamento DMAE',
  EXCPES:         'Ficha de exclusão de pessoa',
  EXCFAM:         'Ficha de exclusão da família',
  DESLIG:         'Desligamento voluntário',
  TRANSF:         'Transferência de titularidade',
  DSF_CESTA:      'DSF – Cesta básica',
  DSF_FRALDA:     'DSF – Fralda',
  CAMPO:          'Formulário de Campo (entrevista domiciliar)',
  UNICONS:        'Consulta Unipessoal (consulta + termos)'
};

/** formulário + campos → qual modelo usar (a certidão tem 4 modelos). */
function psi_modeloChave_(form, f) {
  if (form === 'CERT') {
    return 'CERT_' + (f.tipo === 'CASA' ? 'CAS' : 'NASC') + '_' + (f.ident === 'TERMO' ? 'TERMO' : 'MAT');
  }
  return PSI_MODELO_NOMES[form] ? form : '';
}


// =====================================================================================
// A partir daqui é a cópia do Modelos.gs / Psico.gs / PsicoForms.gs do sistema atual.
// =====================================================================================

/** Igual ao cras_normalizar_ antigo: MAIÚSCULAS, sem acento e com espaços simples.
 *  NÃO troque por aj_copNorm_: ele devolve minúsculas, e o psi_dados_ compara com 'CASA',
 *  'PROPRIA', etc. */
function psi_norm_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}

/** 'dd/mm/aaaa' → ["dd/mm/aaaa", "dd", "mm", "aaaa"] (ou null). */
function psi_dmy_(d) {
  return /^(\d{2})\/(\d{2})\/(\d{4})/.exec(d || '');
}

const PSI_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const PSI_RG_OUTRO = 'NÃO POSSUI CADASTRO ÚNICO (CADÚNICO). NOS TERMOS DA PORTARIA MDS Nº 810, DE 14 DE SETEMBRO DE 2022, COM REDAÇÃO DADA PELA PORTARIA MDS Nº 889, DE 13 DE JUNHO DE 2023, ART. 8º, § 9º, INCISO I, É OBRIGATÓRIA A APRESENTAÇÃO DE DOCUMENTO OFICIAL DE IDENTIFICAÇÃO COM FOTO PARA IDENTIFICAÇÃO DO REQUERENTE. A AUSÊNCIA DO REFERIDO DOCUMENTO IMPOSSIBILITA A INCLUSÃO OU A ATUALIZAÇÃO CADASTRAL NO CADÚNICO.';

function psi_ocup_(m) {
  return [m.ocup, m.desc].filter(x => String(x || '').trim()).join(' - ');
}

/* ---------- renda e critérios ---------- */
function psi_renda_(v) {
  let b = String(v || '0').replace(/[^0-9.,]/g, '');
  if (b.indexOf(',') >= 0) b = b.replace(/\./g, '').replace(',', '.');
  const x = parseFloat(b);
  return isNaN(x) ? 0 : x;
}
function psi_ehBpc_(m) {
  const v = psi_norm_((m.ocup || '') + ' ' + (m.desc || ''));
  return v.indexOf('BPC') >= 0 || v.indexOf('LOAS') >= 0;
}
function psi_ehPensao_(m) {
  return psi_norm_((m.ocup || '') + ' ' + (m.desc || '')).indexOf('PENS') >= 0;
}
/** Calcula renda familiar, per capita e os benefícios cujos critérios de renda/idade a família atende. */
function psi_calcular_(membros, crit) {
  const ms = (membros || []).filter(m => String(m.nome || '').trim());
  const fam = ms.reduce((s, m) => s + psi_renda_(m.renda), 0), pc = ms.length ? fam / ms.length : 0;
  const atende = (crit || []).filter(c => c.ativo).filter(c => {
    if (c.fam != null && !(fam < c.fam)) return false;
    if (c.pc != null && !(pc < c.pc)) return false;
    if (c.idMin != null || c.idMax != null) {
      if (!ms.some(m => { const i = Number(m.idade); return String(m.idade).trim() !== '' && !isNaN(i) && (c.idMin == null || i >= c.idMin) && (c.idMax == null || i <= c.idMax); })) return false;
    }
    if (c.semBpc && ms.some(psi_ehBpc_)) return false;
    return true;
  }).map(c => c.nome);
  return { fam: fam, pc: pc, n: ms.length, atende: atende, bpc: ms.filter(psi_ehBpc_).map(m => m.nome), pensao: ms.filter(psi_ehPensao_).map(m => m.nome) };
}
function psi_moeda_(v) {
  return 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/* ---------- certidão ---------- */
/** SEXO da certidão. Nascimento: o sexo escolhido. Casamento: o da pessoa atendida e depois o do
 *  cônjuge ("FEMIN/MASC" ou "MASC/FEMIN"); casais homoafetivos ficam, por enquanto, em
 *  formulário manual. Vazio no casamento: "MASC/FEMIN" (como o modelo oficial). */
function psi_sexoCert_(f, casa) {
  const v = String(f.rSexo || '').trim().toUpperCase();
  if (!casa) return v;
  if (!v) return 'MASC/FEMIN';
  return /^F/.test(v) ? 'FEMIN/MASC' : 'MASC/FEMIN';
}

/** Certidão: mãe e pai ficam em campos separados (f.rMae/f.rPai; casamento: f.elaMae/f.elaPai e
 *  f.eleMae/f.elePai). O papel continua usando a filiação junta ("MÃE && PAI" → "MÃE E PAI"):
 *  aqui os campos novos viram os antigos (rFiliacao, elaFilha, eleFilho). Formulário antigo
 *  (só com o campo junto) fica como estava. */
function psi_certFil_(f) {
  const T = v => String(v == null ? '' : v).trim(), j = (m, p) => [T(m), T(p)].filter(Boolean).join(' && ');
  if ('rMae' in f || 'rPai' in f) f.rFiliacao = j(f.rMae, f.rPai);
  if ('elaMae' in f || 'elaPai' in f) f.elaFilha = j(f.elaMae, f.elaPai);
  if ('eleMae' in f || 'elePai' in f) f.eleFilho = j(f.eleMae, f.elePai);
  return f;
}

/* ---------- texto ---------- */
/** Completa "v" com espaços até ficar da largura de "molde" (o traço do modelo), em Arial.
 *  A Arial não tem letras da mesma largura: número e "_" valem 556, vírgula/ponto/barra/espaço
 *  valem 278 (em milésimos da letra). Por isso conta a largura e não a quantidade de caracteres.
 *  Se o valor já for mais largo, fica como está. */
function psi_completaLarg_(v, molde) {
  const L = { '_': 556, ',': 278, '.': 278, '/': 278, ' ': 278, '-': 333, ':': 278 },
    larg = s => String(s).split('').reduce((t, c) => t + (L[c] || 556), 0);
  const falta = larg(molde) - larg(v);
  return falta > 0 ? String(v) + ' '.repeat(Math.round(falta / 278)) : String(v);
}

/** Quebra um texto em n linhas de até "larg" caracteres (sem cortar palavra; Enter = linha nova).
 *  O que não couber vai na última. */
function psi_linhas_(txt, n, larg) {
  const out = [];
  String(txt || '').split(/\r?\n/).forEach(par => {
    let lin = '';
    par.split(/\s+/).filter(Boolean).forEach(w => {
      if (lin && (lin + ' ' + w).length > larg) { out.push(lin); lin = w; }
      else lin = lin ? lin + ' ' + w : w;
    });
    out.push(lin);
  });
  while (out.length && !out[out.length - 1]) out.pop();
  if (out.length > n) out.splice(n - 1, out.length, out.slice(n - 1).join(' '));
  while (out.length < n) out.push('');
  return out;
}

// -------------------------------------------------------------------------------------
// O dicionário de valores do formulário
// -------------------------------------------------------------------------------------

/** Monta o dicionário de valores de um formulário.
 *  ctx = { form, p (pessoa), comp {membros, moradia, beneficios, benOutro}, f (campos),
 *          ass {nome, cargo, registro, cpf, texto}, hoje, cras, crit } */
function psi_dados_(ctx) {
  const p = ctx.p || {}, f = ctx.f || {}, ass = ctx.ass || {}, d = {},
    X = b => b ? 'X' : ' ', s = v => String(v == null ? '' : v).trim(), U = v => s(v).toUpperCase();
  const m = psi_dmy_(ctx.hoje) || ['', '', '', ''],
    cad = !!s(p.nis),
    idade = (() => {
      const n = psi_dmy_(p.nasc);
      if (!n) return '';
      const h = new Date();
      let i = h.getFullYear() - +n[3];
      if (h.getMonth() + 1 < +n[2] || (h.getMonth() + 1 === +n[2] && h.getDate() < +n[1])) i--;
      return i >= 0 && i < 130 ? String(i) : '';
    })();

  Object.assign(d, {
    NOME: U(p.nome), CPF: s(p.cpf), RG: s(p.rg), RG_ORGAO: U(p.rgorgao), RG_UF: U(p.rguf), NASCIMENTO: s(p.nasc), IDADE: idade,
    MAE: U(p.mae), PAI: U(p.pai), NACIONALIDADE: U(p.nacionalidade), NATURALIDADE: U(p.natural), UF_NATURAL: U(p.uf), ESTADO_CIVIL: U(p.estcivil),
    PROFISSAO: U(p.profissao), TELEFONE: s(p.tel), EMAIL: s(p.email), RUA: U(p.rua), NUMERO: s(p.num), COMPLEMENTO: U(p.comp), BAIRRO: U(p.bairro),
    CEP: s(p.cep), CIDADE: U(p.cidade || 'Uberlândia'), NIS: s(p.nis), COD_FAMILIAR: s(f.codfam || p.codfam), X_CADUNICO_SIM: X(cad), X_CADUNICO_NAO: X(!cad),
    DATA: s(ctx.hoje), DATA_EXTENSO: m[1] ? (+m[1]) + ' de ' + PSI_MESES[+m[2] - 1] + ' de ' + m[3] : '',
    DATA_EXTENSO_MAIUSC: m[1] ? ((+m[1]) + ' de ' + PSI_MESES[+m[2] - 1] + ' de ' + m[3]).toUpperCase() : '',
    DIA: m[1], MES: m[2], MES_EXTENSO: m[2] ? PSI_MESES[+m[2] - 1] : '', ANO: m[3],
    HORA: psi_horaBr_(),
    ATENDENTE: s(ass.texto), ATENDENTE_NOME: s(ass.nome),
    ATENDENTE_FUNCAO: s(ass.funcao || ass.cargo), // no banco a função se chama "cargo"
    ATENDENTE_REGISTRO: s(ass.registro), CRAS: s(ctx.cras), OBSERVACOES: s(f.obs)
  });
  d.ENDERECO = [U(p.rua), s(p.num) ? 'Nº ' + s(p.num) : '', U(p.comp)].filter(Boolean).join(', ');
  d.ENDERECO_COMPLETO = [d.ENDERECO, U(p.bairro), s(p.cep) ? 'CEP: ' + s(p.cep) : ''].filter(Boolean).join(' - ');

  // família
  const ms = ((ctx.comp && ctx.comp.membros) || []).filter(x => s(x.nome)), calc = psi_calcular_(ms, ctx.crit || []);
  d.RENDA_FAMILIAR = psi_moeda_(calc.fam);
  d.RENDA_PER_CAPITA = psi_moeda_(calc.pc);
  d.QTD_PESSOAS = ms.length ? String(ms.length) : '';
  for (let i = 1; i <= 10; i++) {
    const x = ms[i - 1] || {};
    d['M' + i + '_NOME'] = U(x.nome);
    d['M' + i + '_PARENTESCO'] = s(x.parent);
    d['M' + i + '_CPF'] = s(x.cpf);
    d['M' + i + '_IDADE'] = s(x.idade);
    d['M' + i + '_OCUPACAO'] = psi_ocup_(x);
    d['M' + i + '_ESCOLARIDADE'] = s(x.esc);
    d['M' + i + '_RENDA'] = x.nome ? psi_moeda_(psi_renda_(x.renda)) : '';
    d['M' + i + '_NPC'] = [d['M' + i + '_NOME'], d['M' + i + '_PARENTESCO'], d['M' + i + '_CPF']].filter(Boolean).join(' / ');
    d['M' + i + '_RENDA_VALOR'] = x.nome ? psi_moeda_(psi_renda_(x.renda)).replace(/^R\$\s*/, '') : '';
  }

  // moradia
  const mor = (ctx.comp && ctx.comp.moradia) || {},
    sit = psi_norm_(mor.sit || ''), tp = psi_norm_(f.tipoMor || mor.hab || '');
  Object.assign(d, {
    X_CASA: X(tp === 'CASA'), X_BARRACO: X(tp === 'BARRACO'), X_APARTAMENTO: X(tp === 'APARTAMENTO'),
    X_PROPRIA: X(sit === 'PROPRIA'), X_ALUGADA: X(sit === 'ALUGADA'), X_FINANCIADA: X(sit === 'FINANCIADA'),
    X_CEDIDA: X(sit === 'CEDIDA'), X_INVASAO: X(sit === 'INVASAO' || sit === 'OCUPACAO'),
    VALOR_ALUGUEL: sit === 'ALUGADA' ? s(mor.valor) : '',
    VALOR_FINANCIAMENTO: sit === 'FINANCIADA' ? s(mor.valor) : '',
    X_MAIS_IMOVEL_SIM: X(f.maisImovel === 'S'), X_MAIS_IMOVEL_NAO: X(f.maisImovel === 'N')
  });

  // consulta
  const pr = f.prog || {}, st = s(f.c1sit),
    sib = (k, v, dt, txt) => {
      d['X_SIBEC_' + k] = X(st === v);
      if (dt) d['SIBEC_' + k + '_DATA'] = st === v ? s(f.c1data) : '';
      if (txt === 'V') d['SIBEC_' + k + '_VALOR'] = st === v ? s(f.c1valor) : '';
      if (txt === 'T') d['SIBEC_' + k + '_TEXTO'] = st === v ? s(f.c1motivo) : '';
    };
  Object.assign(d, {
    X_BOLSA_FAMILIA: X(pr.BSF), X_CEMIG: X(pr.CMG), X_OXIGENOTERAPIA: X(pr.OXG), X_CONCURSO: X(pr.CCP), X_ID_JOVEM: X(pr.IDJ), X_INCRA: X(pr.INC), X_DESCONTO_INSS: X(pr.DIN), X_HABITACAO: X(pr.HAB),
    X_BPC_REQUERIMENTO: X(pr.BB), X_BPC_BENEFICIARIO: X(pr.BBB), X_CARTEIRINHA_VIAGEM: X(pr.CVG), X_OUTRO: X(pr.OTT), OUTRO_PROGRAMA: pr.OTT ? s(f.outro) : '',
    X_CADASTRO_NOVO: X(f.situacao === 'CNO'), X_RECADASTRO: X(f.situacao === 'RDO'), DATA_ULT_ATUALIZACAO: s(f.dataUlt), RENDA_ULT_ATUALIZACAO: s(f.rendaUlt), RENDA_PER_CAPITA_ATUAL: s(f.rendaAtual),
    SIBEC_MUNICIPIO: st ? s(f.c1mun) : '', ANALISTA: st ? s(ass.texto) : '', ANALISTA_DATA: st ? s(ctx.hoje) : ''
  });
  // CAMPO 2 (consulta do SIBEC) sem situação escolhida = não foi consultado: sai sem assinatura,
  // sem data e sem município (ninguém assina o que não consultou).
  if (ctx.form === 'CONSULTA' || ctx.form === 'UNICONS') {
    if (f.situacao === 'CNO') { d.NIS = ''; d.DATA_ULT_ATUALIZACAO = ''; d.RENDA_ULT_ATUALIZACAO = ''; } // cadastro novo
  }
  if (ctx.form === 'UNICONS') d.RENDA_PER_CAPITA_ATUAL = ''; // na Consulta Unipessoal a renda atual é escrita à mão
  sib('PAGAMENTO', 'PAG', 1, 'V'); sib('LIBERADO', 'LIB', 1, 'V'); sib('CONCEDIDO', 'CON', 1, 'V');
  // Em pagamento / Liberado / Concedido: depois do valor e da data vem a 2ª coluna de opções.
  // O valor digitado é mais curto que o traço do modelo e puxava essa coluna para a esquerda:
  // completa com espaços até a largura do traço.
  ['PAGAMENTO', 'LIBERADO', 'CONCEDIDO'].forEach(k => {
    if (d['SIBEC_' + k + '_VALOR']) d['SIBEC_' + k + '_VALOR'] = psi_completaLarg_(d['SIBEC_' + k + '_VALOR'], '____________');
    if (d['SIBEC_' + k + '_DATA']) d['SIBEC_' + k + '_DATA'] = psi_completaLarg_(d['SIBEC_' + k + '_DATA'], '______/_______/_________');
  });
  sib('NAO_POSSUI', 'NAO'); sib('V_JOVEM', 'VJ'); sib('NAO_ACESSIVEL', 'NAC');
  sib('ENCERRADO', 'ENC', 1, 'T'); sib('BLOQUEADO', 'BLO', 1, 'T'); sib('CANCELADO', 'CAN', 1, 'T'); sib('SUSPENSO', 'SUS', 1, 'T');

  // certidão
  const casa = f.tipo === 'CASA', rcad = f.cad ? f.cad === 'S' : cad;
  const E = v => U(v).replace(/\s*&&\s*/g, ' E ');
  d.CONJUGE = U(p.conjuge);
  // 2ª linha da assinatura do requerente: o parentesco com o(a) registrado(a). Certidão de
  // familiar = o escolhido; da própria pessoa = "O PRÓPRIO"/"A PRÓPRIA" (nascimento, pelo sexo)
  // ou "CÔNJUGE" (casamento).
  d.PARENTESCO = f.familiar ? U(f.parentesco) : casa ? 'CÔNJUGE' : /^F/i.test(String(f.rSexo || p.sexo || '')) ? 'A PRÓPRIA' : /^M/i.test(String(f.rSexo || p.sexo || '')) ? 'O PRÓPRIO' : 'O(A) PRÓPRIO(A)';
  d.GENITORES_CONJUGE = casa ? (U(p.conjuge) || E(f.rNome).split(' E ').filter(x => x && x !== U(p.nome)).join(' E ')) : E(f.rFiliacao);
  Object.assign(d, {
    CARTORIO: U(f.cartorio), X_NASCIMENTO: X(!casa), X_CASAMENTO: X(casa), X_AVERBACAO: X(f.averb), REG_NOME: E(f.rNome || p.nome), REG_SEXO: psi_sexoCert_(f, casa), REG_FILIACAO: U(f.rFiliacao).replace(/\s*&&\s*/g, ' E '),
    ELE_FILHO_DE: U(f.eleFilho).replace(/\s*&&\s*/g, ' E '), ELA_FILHA_DE: U(f.elaFilha).replace(/\s*&&\s*/g, ' E '), REG_DATA: s(f.rData), REG_CPF: s(f.rCpf), CPF_DELE: s(f.cpfDele), CPF_DELA: s(f.cpfDela),
    MATRICULA: s(f.matricula), TERMO: s(f.termo), LIVRO: s(f.livro), FOLHAS: s(f.folhas), X_REG_CADUNICO_SIM: X(rcad), X_REG_CADUNICO_NAO: X(!rcad), OUTRO_ATO: s(f.outroAto)
  });

  // comparecimento / RG
  Object.assign(d, {
    COMPARECEU_PARA: s(f.motivoC), HORA_INICIO: s(f.inicio), HORA_FIM: s(f.fim), DOC_IDENTIFICACAO: s(f.doc),
    X_MOTIVO_OUTRO: X(f.motivo === 'OUTRO'), X_MOTIVO_ACOLHIMENTO: X(f.motivo === 'ACOLH'), X_MOTIVO_INTERNADO: X(f.motivo === 'INTERN'),
    X_MOTIVO_ADOLESCENTE: X(f.motivo === 'ADOL'), X_MOTIVO_PRISAO: X(f.motivo === 'PRISAO'), X_MOTIVO_SEM_CPF: X(f.motivo === 'SEMCPF'),
    MOTIVO_OUTRO_TEXTO: s(f.outroTxt) || (f.motivo === 'OUTRO' ? PSI_RG_OUTRO : '')
  });

  // Formulário de Campo (entrevista domiciliar). Entrevistador: o que foi digitado na tela
  // (vem da assinatura de quem gera).
  const cx = k => X(f[k]);
  Object.assign(d, {
    CAMPO_DATA: s(f.dataEnt) || s(ctx.hoje), CAMPO_ENDERECO: [U(p.rua), s(p.num) ? 'Nº ' + s(p.num) : '', U(p.bairro)].filter(Boolean).join(', '),
    X_CAMPO_UNIPESSOAL: cx('mUni'), X_CAMPO_AVERIGUACAO: cx('mAver'), X_CAMPO_LOCOMOCAO: cx('mLoc'), X_CAMPO_IRREGULAR: cx('mIrr'),
    X_CAMPO_MOTIVO_OUTRO: X(f.mOutro || s(f.mOutroTxt)), CAMPO_MOTIVO_OUTRO: U(f.mOutroTxt),
    X_CAMPO_REALIZADA: X(f.realiz === 'S'), X_CAMPO_NAO_REALIZADA: X(f.realiz === 'N'),
    X_CAMPO_NAO_LOCALIZADA: X(f.realiz === 'N' && f.nMot === 'NLOC'), X_CAMPO_LOCALIZADA: X(f.realiz === 'N' && f.nMot === 'LOC'),
    X_CAMPO_OUTRO_MOTIVO: X(f.realiz === 'N' && f.nMot === 'OUT'), CAMPO_OUTRO_MOTIVO: U(f.nMotTxt),
    X_CAMPO_ENC_CADUNICO: cx('eCad'), X_CAMPO_ENC_SERVICOS: cx('eServ'), X_CAMPO_ENC_DOCUMENTOS: cx('eDoc'), X_CAMPO_ENC_GESTORES: cx('eGest'),
    X_CAMPO_ENC_OUTRO: X(f.eOutro || s(f.eOutroTxt)), CAMPO_ENC_OUTRO: U(f.eOutroTxt), X_CAMPO_ENC_NENHUM: cx('eNenhum'),
    ENTREVISTADOR_NOME: U(f.entNome || ass.nome), ENTREVISTADOR_CPF: s(f.entCpf)
  });

  // Consulta Unipessoal: tabela de moradores do Termo de Declaração (linha 1 = o responsável;
  // 2 a 6 = f.m2nome… da tela, que vêm dos membros da AVERIGUAÇÃO ou são digitados)
  d.DATANC = s(p.nasc);
  for (let k = 2; k <= 6; k++) {
    d['NOME_' + k] = U(f['m' + k + 'nome']);
    d['DATANC_' + k] = s(f['m' + k + 'nasc']);
    d['PAR_' + k] = U(f['m' + k + 'par']);
    d['CPF_' + k] = s(f['m' + k + 'cpf']);
  }

  // subopções a) b) c) do 3.2.1 e 3.2.2
  const nl = f.realiz === 'N' && f.nMot === 'NLOC', lc = f.realiz === 'N' && f.nMot === 'LOC';
  Object.assign(d, {
    X_CAMPO_END_INEXISTENTE: X(nl && f.nSub1 === 'A'), X_CAMPO_DOM_NAO_LOC: X(nl && f.nSub1 === 'B'),
    X_CAMPO_RUF_NAO_LOC: X(lc && f.nSub2 === 'A'), X_CAMPO_RUF_RECUSOU: X(lc && f.nSub2 === 'B'), X_CAMPO_AMEACA: X(lc && f.nSub2 === 'C')
  });
  // itens 4 e 5: cada linha da tabela do modelo é um campo (7 e 6 linhas). O texto é quebrado
  // em linhas de até 95 caracteres (letra 9 na largura da página), sem cortar palavra; o Enter
  // que a pessoa deu também vira linha nova. Se sobrar, vai junto na última.
  psi_linhas_(s(f.infos), 7, 95).forEach((t, i) => d['CAMPO_INFO_' + (i + 1)] = t);
  psi_linhas_(s(f.concl), 6, 95).forEach((t, i) => d['CAMPO_CONCL_' + (i + 1)] = t);

  // DMAE / Pró-Pão
  const cons = (f.cons || []).concat([{}, {}, {}]).slice(0, 3),
    vals = cons.map(c => parseFloat(String(c.m3 || '').replace(',', '.'))).filter(x => !isNaN(x));
  Object.assign(d, {
    X_PRIMEIRA_VEZ: X(f.vez !== 'R'), X_RENOVACAO: X(f.vez === 'R'), CODIGO_IMOVEL: s(f.codigo),
    CONSUMO_MEDIO: vals.length ? (vals.reduce((a, x) => a + x, 0) / vals.length).toFixed(1).replace('.', ',') : '',
    MOTIVO_CANCELAMENTO: s(f.cancMotivo)
  });
  cons.forEach((c, i) => { d['CONSUMO_MES_' + (i + 1)] = s(c.mes); d['CONSUMO_M3_' + (i + 1)] = s(c.m3); });

  // exclusão / desligamento / transferência
  const em = s(f.excMotF || f.excMotP || f.excMot);
  Object.assign(d, {
    NIS_RF: s(f.nisRf || p.nis), DATA_EXCLUSAO: s(f.dataExc), PESSOA_NOME: U(f.pNome), PESSOA_NIS: s(f.pNis),
    X_EXC_FALECIMENTO: X(em === 'FAL'), X_EXC_DESLIGAMENTO: X(em === 'DES'), X_EXC_SOLICITACAO: X(em === 'SOL'),
    X_EXC_DECISAO_JUDICIAL: X(em === 'JUD'), X_EXC_RECUSA: X(em === 'REC'), X_EXC_OMISSAO: X(em === 'OMI'),
    X_EXC_NAO_LOCALIZADA: X(em === 'NLOC'), X_EXC_OUTRO: X(em === 'OUT'), EXC_OUTRO_TEXTO: s(f.excOutro),
    MOTIVO_DESLIGAMENTO: s(f.desMotivo), NOVO_RF_NOME: U(f.nvNome), NOVO_RF_CPF: s(f.nvCpf), NOVO_RF_NIS: s(f.nvNis),
    NOVO_RF_PARENTESCO: s(f.nvParent), MOTIVO_TRANSFERENCIA: s(f.trMotivo),
    NOVO_RF_ENDERECO: f.nvEndOp === 'DIF' ? U(f.nvEnd) : d.ENDERECO_COMPLETO // mesmo endereço (padrão) ou em outro
  });

  // DSF
  Object.assign(d, { X_DEFERIDO: X(f.decisao === 'DEFERIDO'), X_INDEFERIDO: X(f.decisao === 'INDEFERIDO'), DECISAO: s(f.decisao), PARECER: s(f.parecer), BENEFICIOS_ATENDE: calc.atende.join(', ') });
  {
    const fr = ctx.form === 'DSF_FRALDA', cp = ctx.comp || {}, mo = cp.moradia || {},
      ben = (cp.beneficios || []).concat(cp.benOutro ? [cp.benOutro] : []);
    Object.assign(d, {
      DSF_TIPO: fr ? 'FRALDA' : 'CESTA BÁSICA', DSF_TITULO_RECIBO: fr ? 'FRALDA' : 'CESTA BÁSICA EMERGENCIAL',
      DSF_ITEM_RECIBO: fr ? 'Pacote(s) de Fralda(s)' : 'Cesta(s) Básica(s)',
      CADUNICO_TEXTO: cad ? 'Família cadastrada no CadÚnico NIS:' + s(p.nis) : '', BENEFICIOS_RECEBE: ben.join(', '),
      QUEM_RECEBE_BPC: (calc.bpc || []).map(n => n + ' recebe BPC/LOAS.').join('\n'),
      QUEM_RECEBE_PENSAO: (calc.pensao || []).map(n => n + ' recebe pensão.').join('\n'),
      MORADIA_TEXTO: [mo.hab, mo.sit, mo.valor].map(s).filter(Boolean).join('  '),
      PARECER_COMPLETO: [f.decisao ? s(f.decisao) : '', s(f.parecer), s(ass.texto), f.decisao ? 'Data da entrega:___/____/_____' : ''].filter(Boolean).join('\n\n')
    });
  }

  return d;
}

  return { dados: psi_dados_, modeloChave: psi_modeloChave_, certFil: psi_certFil_, nomes: PSI_MODELO_NOMES };
})();
if (typeof module !== 'undefined') module.exports = PsiDados; // para o teste no Node
