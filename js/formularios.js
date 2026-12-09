/* =====================================================================================
   formularios.js — a tela de preencher o formulário À MÃO.

   É a mesma tela de preenchimento do sistema original (os mesmos campos, na ordem do papel,
   as mesmas máscaras de CPF, data, telefone e dinheiro, os campos que aparecem e somem
   conforme a escolha, a composição familiar com a renda calculada na hora, a certidão com
   nascimento/casamento e o "Colar do DATAPREV"), só que SEM banco de dados:
     • nada vem de uma base: tudo é digitado (ou colado do DATAPREV);
     • nada é salvo: os dados da pessoa ficam só na memória desta página e somem ao fechar;
     • quem assina, o nome do CRAS e os critérios de renda vêm de ⚙ Configurações (unidade.js).
   ===================================================================================== */
const Form = (() => {
  'use strict';
  const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const $ = (sel, raiz) => (raiz || J.el || document).querySelector(sel);
  const T = v => String(v == null ? '' : v).trim();
  const nrm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ').trim().toUpperCase();
  const aviso = (m, tipo) => Tela.aviso(m, tipo);

  // A área do formulário aberto e o formulário dela.
  const J = { el: null };
  let P = null;

  // ---------- máscaras e catálogo de campos (cópia do sistema original) ----------
  // ---------- máscaras (as mesmas do atendimento; aqui não dá para chamar de lá) ----------
  function soDigitos(s) { return String(s || '').replace(/\D/g, ''); }
  function maskCpf(v) { const d = soDigitos(v).slice(0, 11); return d.length > 9 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4') : d.length > 6 ? d.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3') : d.length > 3 ? d.replace(/(\d{3})(\d{1,3})/, '$1.$2') : d; }
  function maskTel(v) { const d = soDigitos(v).slice(0, 11); return d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{1,4})/, '($1) $2-$3') : d.length > 6 ? d.replace(/(\d{2})(\d{4})(\d{1,4})/, '($1) $2-$3') : d.length > 2 ? d.replace(/(\d{2})(\d{1,5})/, '($1) $2') : d; }
  function maskData(v) { const d = soDigitos(v).slice(0, 8); return d.length > 4 ? d.replace(/(\d{2})(\d{2})(\d{1,4})/, '$1/$2/$3') : d.length > 2 ? d.replace(/(\d{2})(\d{1,2})/, '$1/$2') : d; }
  // dinheiro: "1621" → "16,21"; valor guardado ("250.0", "R$ 1.170,00") volta formatado
  function maskRS(v) { const d = String(v || '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 11), n = d.padStart(3, '0'); return n.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + n.slice(-2); }
  function psiRenda(v) { let b = String(v || '0').replace(/[^0-9.,]/g, ''); if (b.includes(',')) b = b.replace(/\./g, '').replace(',', '.'); const x = parseFloat(b); return isNaN(x) ? 0 : x; }
  function psiR$(v) { return 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function rsFmt(v, zero) { if (v == null || !String(v).trim()) return zero ? '0,00' : ''; return psiRenda(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function debounce(fn, ms) {
    let t = null;
    const f = function () { const a = arguments; clearTimeout(t); t = setTimeout(() => { t = null; fn.apply(null, a); }, ms); };
    f.cancelar = () => { clearTimeout(t); t = null; };
    return f;
  }

  // =====================================================================================
  // CAMPOS (cópia do sistema atual)
  // =====================================================================================
  const PSI_UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO', 'Estrangeiro'];
  const PSI_L = {
    estcivil: ['Solteiro(a)', 'Casado(a)', 'União Estável', 'Divorciado(a)', 'Viúvo(a)', 'Não Informado'], sexo: ['FEMININO', 'MASCULINO'],
    parent: ['RF', 'Filho(a)', 'Cônjuge/Companheiro(a)', 'Pai/Mãe', 'Irmão(a)', 'Avô/Avó', 'Neto(a)', 'Tio(a)', 'Sobrinho(a)', 'Enteado(a)', 'Não Parente'],
    ocup: ['Carteira Assinada', 'Autônomo', 'Aposentado', 'BPC/LOAS', 'Pensionista', 'Servidor Público', 'Militar', 'Desempregado', 'Estudante', 'Do Lar', 'De Colo'],
    esc: ['Nunca Frequentou', 'Primário', 'Fundamental Incompleto', 'Fundamental', 'Médio Incompleto', 'Médio Completo', 'Superior Incompleto', 'Superior/Especialização'],
    hab: ['Permanente', 'Improvisada', 'Zona Rural Permanente', 'Zona Rural Improvisada'], sit: ['Própria', 'Alugada', 'Financiada', 'Cedida', 'Invasão', 'Ocupação'],
    ben: ['Bolsa Família', 'BPC/LOAS', 'Tarifa Social CEMIG', 'Tarifa Social DMAE', 'Auxílio Gás', 'Pró-Pão']
  };
  /* catálogo de campos: [rótulo, tipo, opções]  tipo: t (texto) cpf tel dt (data) num sel par (pares valor/rótulo) area chk rs */
  const PSI_C = {
    'p.nome': ['Nome', 't'], 'p.cpf': ['CPF', 'cpf'], 'p.nasc': ['Data de nascimento', 'dt'], 'p.mae': ['Nome da mãe', 't'], 'p.pai': ['Nome do pai', 't'], 'p.nacionalidade': ['Nacionalidade', 't'],
    'p.estcivil': ['Estado civil', 'sel', PSI_L.estcivil], 'p.natural': ['Naturalidade', 't'], 'p.uf': ['UF', 'sel', PSI_UFS], 'p.profissao': ['Profissão', 't'], 'p.rg': ['Doc. identidade (RG)', 't'], 'p.rgorgao': ['Órgão emissor', 't'],
    'p.rguf': ['SSP/UF', 'sel', PSI_UFS], 'p.tel': ['Telefone', 'tel'], 'p.email': ['E-mail', 't'], 'p.rua': ['Endereço (rua / av.)', 't'], 'p.num': ['Nº', 't'], 'p.comp': ['Complemento', 't'], 'p.bairro': ['Bairro', 't'], 'p.cep': ['CEP', 't'],
    'p.cidade': ['Cidade', 't'], 'p.nis': ['NIS', 't'], 'p.codfam': ['Código familiar', 't'],
    'f.outro': ['Outro (qual)', 't'], 'f.situacao': ['Situação cadastral', 'par', [['CNO', 'Cadastro novo'], ['RDO', 'Recadastro']]], 'f.dataUlt': ['Data da últ. atualização', 'dt'], 'f.rendaUlt': ['Renda per capita da últ. atualização', 'rs'],
    'f.rendaAtual': ['RENDA PER CAPITA ATUAL (R$)', 'rs'], 'f.digData': ['Cadastro manual: data digitação', 'dt'], 'f.digRenda': ['Cadastro manual: renda per capita', 'rs'], 'f.c1mun': ['Consulta 01: benefício é do município', 't'],
    'f.c1sit': ['Situação SIBEC', 'par', [['', ''], ['PAG', 'Em pagamento'], ['LIB', 'Liberado'], ['CON', 'Concedido'], ['NAO', 'Não possui benefício'], ['VJ', 'Benef. V. Jovem'], ['NAC', 'Não acessível a este município'], ['ENC', 'Encerrado'], ['BLO', 'Bloqueado'], ['CAN', 'Cancelado'], ['SUS', 'Suspenso']]],
    'f.c1valor': ['Valor R$', 'rs'], 'f.c1data': ['Data', 'dt'], 'f.c1motivo': ['Comentário (motivo do encerramento / bloqueio / cancelamento / suspensão)', 't'], 'f.obs': ['', 'area'],
    'f.cartorio': ['Cartório de registro civil de', 't'], 'f.tipo': ['Certidão de', 'par', [['NASC', 'Nascimento'], ['CASA', 'Casamento']]], 'f.averb': ['Com averbação', 'chk'], 'f.ident': ['Identificação', 'par', [['MAT', 'Matrícula'], ['TERMO', 'Termo / livro / folhas']]],
    'f.matricula': ['Matrícula', 't'], 'f.termo': ['Termo nº', 't'], 'f.livro': ['Livro nº', 't'], 'f.folhas': ['Fls.', 't'], 'f.rNome': ['Nome', 't'], 'f.rSexo': ['Sexo', 'sel', PSI_L.sexo], 'f.rFiliacao': ['Filiação (mãe && pai)', 't'], 'f.rMae': ['Mãe', 't'], 'f.rPai': ['Pai', 't'], 'f.elaMae': ['Ela · mãe', 't'], 'f.elaPai': ['Ela · pai', 't'], 'f.eleMae': ['Ele · mãe', 't'], 'f.elePai': ['Ele · pai', 't'],
    'f.elaFilha': ['Ela filha de (mãe && pai)', 't'], 'f.eleFilho': ['Ele filho de (mãe && pai)', 't'], 'f.rData': ['Data', 'dt'], 'f.rCpf': ['CPF', 'cpf'], 'f.cpfDela': ['CPF dela', 'cpf'], 'f.cpfDele': ['CPF dele', 'cpf'],
    'p.conjuge': ['Cônjuge (nome completo)', 't'], 'f.dataEnt': ['Data da entrevista', 'dt'], 'f.mUni': ['2.1 Família unipessoal', 'chk'], 'f.mAver': ['2.2 Averiguação e revisão cadastral (Gov. Federal)', 'chk'], 'f.mLoc': ['2.3 Dificuldade de locomoção', 'chk'], 'f.mIrr': ['2.4 Apuração de suspeita de irregularidade', 'chk'], 'f.mOutroTxt': ['2.5 Outro(s) motivo(s) — qual(is)', 't'], 'f.realiz': ['Entrevista', 'par', [['', ''], ['S', '3.1 Realizada'], ['N', '3.2 Não realizada']]], 'f.nMot': ['Motivo (não realizada)', 'par', [['', ''], ['NLOC', '3.2.1 Família não localizada'], ['LOC', '3.2.2 Família localizada'], ['OUT', '3.2.3 Outro motivo']]], 'f.nMotTxt': ['Detalhe / outro motivo', 't'], 'f.nSub1': ['3.2.1 – qual', 'par', [['', ''], ['A', 'a) Endereço inexistente'], ['B', 'b) Domicílio não localizado']]], 'f.nSub2': ['3.2.2 – qual', 'par', [['', ''], ['A', 'a) RUF não localizado'], ['B', 'b) RUF recusou a prestar informação'], ['C', 'c) Ameaça ou risco à equipe']]], 'f.infos': ['', 'area'], 'f.concl': ['', 'area'], 'f.eCad': ['6.1 Atualização/inclusão no CadÚnico', 'chk'], 'f.eServ': ['6.2 Serviços no CRAS/CREAS', 'chk'], 'f.eDoc': ['6.3 Serviços de documentação', 'chk'], 'f.eGest': ['6.4 Comunicação a gestores de programas', 'chk'], 'f.eOutroTxt': ['6.5 Outro(s) — qual(is)', 't'], 'f.eNenhum': ['6.6 Nenhum', 'chk'], 'f.entNome': ['7.1 Nome do(a) entrevistador(a)', 't'], 'f.entCpf': ['7.2 CPF do(a) entrevistador(a)', 'cpf'], 'f.familiar': ['Certidão de um familiar (limpa os dados do registro; ficam endereço e telefone)', 'chk'], 'f.parentesco': ['Parentesco de quem pede com o(a) registrado(a)', 'sel', ['MÃE', 'PAI', 'FILHO', 'FILHA', 'CÔNJUGE', 'COMPANHEIRO', 'COMPANHEIRA', 'IRMÃO', 'IRMÃ', 'AVÔ', 'AVÓ', 'NETO', 'NETA', 'BISAVÔ', 'BISAVÓ', 'BISNETO', 'BISNETA', 'TIO', 'TIA', 'SOBRINHO', 'SOBRINHA', 'PRIMO', 'PRIMA', 'PADRASTO', 'MADRASTA', 'ENTEADO', 'ENTEADA', 'SOGRO', 'SOGRA', 'GENRO', 'NORA', 'CUNHADO', 'CUNHADA', 'MEIO-IRMÃO', 'MEIA-IRMÃ', 'TUTOR(A)', 'CURADOR(A)', 'GUARDIÃO / GUARDIÃ', 'RESPONSÁVEL LEGAL', 'PROCURADOR(A)']], 'f.genCon': ['Genitores/Cônjuge (vazio = automático: nascimento = filiação; casamento = cônjuge)', 't'],
    'f.cad': ['Está cadastrado no CadÚnico?', 'par', [['S', 'Sim'], ['N', 'Não']]], 'f.outroAto': ['Outro ato (opcional)', 't'],
    'f.motivoC': ['Compareceu para', 't'], 'f.inicio': ['Período das', 't'], 'f.fim': ['às (agora + 10 min)', 't'],
    'f.motivo': ['Motivo', 'par', [['OUTRO', 'Outros: não possui CadÚnico (texto padrão)'], ['ACOLH', 'Acolhimento institucional'], ['INTERN', 'Internado em unidade pública de saúde'], ['ADOL', 'Adolescente em medida socioeducativa'], ['PRISAO', 'Privado de liberdade'], ['SEMCPF', 'Maior de 18 sem CPF']]],
    'f.doc': ['Documento de identificação', 't'], 'f.outroTxt': ['Texto de "Outros" (vazio = texto padrão da Portaria MDS 810/2022)', 'area'],
    'f.vez': ['', 'par', [['1', '1ª vez'], ['R', 'Renovação']]], 'f.codigo': ['Código do imóvel', 't'], 'f.maisImovel': ['Possui mais de um imóvel?', 'par', [['', ''], ['N', 'Não'], ['S', 'Sim']]], 'f.tipoMor': ['Tipo', 'par', [['', ''], ['Casa', 'Casa'], ['Barraco', 'Barraco'], ['Apartamento', 'Apartamento']]],
    'f.codfam': ['Código domiciliar / familiar', 't'], 'f.nisRf': ['NIS do responsável familiar (RF)', 't'], 'f.dataExc': ['Data da exclusão', 'dt'], 'f.pNome': ['Nome da pessoa', 't'], 'f.pNis': ['NIS da pessoa', 't'], 'f.excOutro': ['Outro motivo (qual)', 't'],
    'f.excMotF': ['Motivo da exclusão', 'par', [['', ''], ['FAL', 'Falecimento de toda a família'], ['REC', 'Recusa em prestar informações'], ['OMI', 'Omissão / informações inverídicas'], ['SOL', 'Solicitação da família'], ['JUD', 'Decisão judicial'], ['NLOC', 'Não localização por 4 anos ou mais'], ['OUT', 'Outro']]],
    'f.excMotP': ['Motivo da exclusão', 'par', [['', ''], ['FAL', 'Falecimento da pessoa'], ['DES', 'Desligamento da família'], ['SOL', 'Solicitação da pessoa'], ['JUD', 'Decisão judicial']]],
    'f.desMotivo': ['Motivo do desligamento', 'area'], 'f.nvNome': ['Novo responsável familiar: nome', 't'], 'f.nvCpf': ['CPF do novo RF', 'cpf'], 'f.nvNis': ['NIS do novo RF', 't'], 'f.nvParent': ['Parentesco com o RF atual', 't'], 'f.nvEndOp': ['Endereço do novo responsável', 'par', [['', 'Mesmo endereço do RF atual'], ['DIF', 'Endereço diferente']]], 'f.nvEnd': ['Endereço do novo responsável (rua, nº, complemento, bairro, CEP)', 't'], 'f.trMotivo': ['Motivo da transferência', 'area'], 'f.cancMotivo': ['Motivo do cancelamento', 'area'],
    'f.decisao': ['Decisão', 'par', [['', '— sem decisão agora —'], ['DEFERIDO', 'DEFERIDO'], ['INDEFERIDO', 'INDEFERIDO']]], 'f.parecer': ['', 'area']
  };
  PSI_C['d.hoje'] = ['Data do formulário', 'dt'];
  PSI_C['f.averig'] = ['Averiguação cadastral (a família tem outros moradores além do responsável)', 'chk'];
  PSI_C['c.moradia.sit'] = ['Situação', 'sel', PSI_L.sit];
  // O valor do aluguel/financiamento tem a máscara de dinheiro (1.234,56),
  // a mesma da renda. Vazio continua vazio (não vira 0,00): só tem valor quem paga.
  PSI_C['c.moradia.valor'] = ['Valor R$ (aluguel / financiamento)', 'rs'];
  PSI_C['c.moradia.hab'] = ['Habitação', 'sel', PSI_L.hab];
  PSI_C['c.benOutro'] = ['Outro benefício', 't'];
  for (let k = 2; k <= 6; k++) {
    PSI_C['f.m' + k + 'nome'] = ['Morador ' + k + ' · nome', 't'];
    PSI_C['f.m' + k + 'nasc'] = ['Nascimento', 'dt'];
    PSI_C['f.m' + k + 'par'] = ['Parentesco', 't'];
    PSI_C['f.m' + k + 'cpf'] = ['CPF', 'cpf'];
  }

  const PSI_DEF = {
    CONSULTA: { t: 'Formulário de Consulta', lay: 'CONSULTA' },
    UNICONS: { t: 'Consulta Unipessoal (consulta + termos)', lay: 'UNICONS' },
    DSF_CESTA: { t: 'DSF – Cesta Básica', lay: 'DSF', comp: 1, ben: 1, par: 1 },
    DSF_FRALDA: { t: 'DSF – Fralda', lay: 'DSF', comp: 1, ben: 1, par: 1 },
    CERT: { t: 'Solicitação de Certidão + Anexo II', lay: 'CERT', ult: 1 },
    COMPAR: { t: 'Declaração de Comparecimento', lay: 'COMPAR' },
    RG: { t: 'Isenção RG (sem CadÚnico)', lay: 'RG', ult: 1 },
    DMAE: { t: 'Requerimento DMAE', lay: 'DMAE', comp: 1, ult: 1 },
    PROPAO: { t: 'Requerimento Pró-Pão', lay: 'PROPAO', comp: 1, ult: 1 },
    EXCFAM: { t: 'Ficha de exclusão da família', lay: 'EXCFAM' },
    EXCPES: { t: 'Ficha de exclusão de pessoa', lay: 'EXCPES' },
    DESLIG: { t: 'Desligamento voluntário', lay: 'DESLIG' },
    TRANSF: { t: 'Transferência de titularidade', lay: 'TRANSF' },
    DMAE_CANC: { t: 'Cancelamento DMAE', lay: 'DMAE_CANC' },
    CAMPO: { t: 'Formulário de Campo (entrevista domiciliar)', lay: 'CAMPO' }
  };

  /* layout de cada formulário, na ordem do papel: ['t',título] ['r',[[campo,peso],…]] ['b',bloco] ['n',nota] */
  const R = (...c) => ['r', c.map(x => Array.isArray(x) ? x : [x, 1])];
  const PSI_LAY = {
    /* Consulta Unipessoal: a mesma consulta + a tabela de moradores do Termo de Declaração.
       A tabela SÓ aparece na Averiguação: na Unipessoal a pessoa mora sozinha. */
    UNICONS: P => [R('f.averig')].concat(P.aver ? PSI_LAY.CONSULTA(P).concat([
      ['t', 'Termo de declaração · outros moradores (a linha 1 é o responsável)'],
      ['n', 'Unipessoal (mora sozinho): não há outros moradores. Esta tabela só aparece na Averiguação.'],
      ...[2, 3, 4, 5, 6].map(k => R(['f.m' + k + 'nome', 3], ['f.m' + k + 'nasc', 1.2], ['f.m' + k + 'par', 1.2], ['f.m' + k + 'cpf', 1.4]))
    ]) : PSI_LAY.CONSULTA(P)),
    CONSULTA: P => [
      ['t', 'CAMPO 1 · preenchido pelo atendente ou assistente social'],
      ['b', 'prog'], P.f.prog && P.f.prog.OTT ? R('f.outro') : null, /* "Outro (qual)" só aparece com Outro marcado */
      R(['p.tel', 1], ['p.nome', 3]), R('p.nasc', 'p.cpf'), R('p.mae'),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      ['t', 'Se o atendente ou assistente social possuir acesso ao sistema'],
      R('f.situacao'), P.f.situacao === 'CNO' ? R('p.codfam') : R('p.codfam', 'p.nis'),
      /* Consulta Unipessoal: sem renda atual (escrita à mão). Cadastro novo: sem NIS, sem data e sem renda da última atualização. */
      P.form === 'UNICONS' ? (P.f.situacao === 'CNO' ? null : R('f.dataUlt', 'f.rendaUlt')) : P.f.situacao === 'CNO' ? R('f.rendaAtual') : R('f.dataUlt', 'f.rendaUlt', 'f.rendaAtual'),
      ['t', 'CAMPO 2 · analista do sistema'],
      ['n', 'Assinatura do analista: <b>' + e(P.d.assinatura.texto || '(preencha em ⚙ Configurações)') + '</b>'],
      R(['f.c1mun', 2], ['f.c1sit', 2]),
      /* situação SIBEC: pagamento/liberado/concedido → valor e data; encerrado/bloqueado/cancelado/suspenso → data e comentário */
      ['PAG', 'LIB', 'CON'].includes(P.f.c1sit) ? R(['f.c1valor', 1], ['f.c1data', 1])
        : ['ENC', 'BLO', 'CAN', 'SUS'].includes(P.f.c1sit) ? R(['f.c1data', 1], ['f.c1motivo', 3]) : null,
      ['t', 'CAMPO 4 · observações'], R('f.obs')
    ].filter(Boolean),
    DSF: P => [
      ['t', '1. Solicitação'], ['n', 'Data: <b>' + e(P.d.hoje) + '</b>'], ['t', 'I. Identificação'],
      R(['p.nome', 3], ['p.nasc', 1.2], ['p.cpf', 1.4]), R(['p.natural', 2], ['p.uf', .8], ['p.mae', 3], ['p.tel', 1.6]), R(['p.estcivil', 1], ['p.nis', 1]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      ['n', 'Tipo de trabalho: vem da ocupação do RF (1ª linha da composição).'],
      ['t', 'II. Composição familiar'], ['b', 'comp'], ['b', 'calc'],
      ['t', 'Benefícios que a família recebe'], ['b', 'ben'],
      ['t', 'Moradia'], ['b', 'mor'],
      ['t', 'VII. Benefícios aos quais atende (critérios de renda)'], ['b', 'crit'],
      ['t', 'Parecer'], ['b', 'par']
    ],
    CERT: P => {
      const casa = P.f.tipo === 'CASA', mat = P.f.ident !== 'TERMO';
      PSI_C['f.rSexo'] = casa ? ['Sexo da pessoa atendida', 'sel', PSI_L.sexo] : ['Sexo', 'sel', PSI_L.sexo];
      PSI_C['f.rData'] = [casa ? 'Data do casamento' : 'Data de nascimento', 'dt']; /* o nome do campo diz qual data é */
      return [
        ['t', 'Solicitação de Registro Civil'],
        R(['f.cartorio', 3], ['f.tipo', 1.3], ['f.averb', 1]), R('f.familiar'),
        P.f.familiar ? R('f.parentesco') : null,
        P.f.familiar ? ['n', 'O parentesco sai na 2ª linha da assinatura do requerente. Sem familiar, sai "O PRÓPRIO / A PRÓPRIA" (nascimento) ou "CÔNJUGE" (casamento).'] : null,
        R(['f.rNome', 3], ['f.rSexo', 1]),
        casa && !P.f.familiar ? R('p.conjuge') : null,
        casa ? ['n', 'Casamento: ao digitar o cônjuge, o NOME acima fica "PESSOA && CÔNJUGE" (vira "E" no papel). Escolha o SEXO da pessoa atendida: no papel sai FEMIN/MASC ou MASC/FEMIN, a mãe, o pai e o CPF da pessoa vão para o lado certo (ELA/DELA ou ELE/DELE). No lado do cônjuge, digite a mãe, o pai e o CPF dele(a).'] : null,
        P.f.familiar && !casa ? ['n', 'Preencha abaixo os dados do familiar que está no registro.'] : null,
        casa ? R('f.elaMae', 'f.elaPai') : R('f.rMae', 'f.rPai'), casa ? R('f.eleMae', 'f.elePai') : null,
        mat ? R(['f.ident', 1], ['f.matricula', 3]) : R(['f.ident', 1.4], ['f.termo', 1], ['f.livro', 1], ['f.folhas', 1]),
        casa ? R(['f.rData', 1], ['f.cpfDela', 1], ['f.cpfDele', 1]) : R('f.rData', 'f.rCpf'),
        R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4], ['p.tel', 1.6]), R(['p.bairro', 2], ['p.cidade', 2], ['p.cep', 1]),
        /* CadÚnico começa em "Não" e o NIS fica escondido; "Sim" abre o NIS. */
        P.f.cad === 'S' ? R('f.cad', 'p.nis') : R('f.cad'),
        ['t', 'Anexo II · identificação do(a) requerente'],
        R(['p.nome', 3], ['p.nacionalidade', 1.3], ['p.estcivil', 1.3]),
        R(['p.profissao', 2], ['p.rg', 1.5], ['p.rgorgao', 1], ['p.cpf', 1.5]), R('p.email', 'f.outroAto'),
        ['n', 'Genitores/Cônjuge (Anexo II) sai sozinho: nascimento = a filiação; casamento = o cônjuge.']
      ].filter(Boolean);
    },
    COMPAR: P => [
      ['n', 'Declaro, para os devidos fins, que o(a) Sr.(a)…'], R(['p.nome', 3], ['p.cpf', 1.4]),
      ['n', '…residente na…'], R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      ['n', '…compareceu ao CRAS para…'], R(['f.motivoC', 3], ['f.inicio', 1], ['f.fim', 1])
    ],
    RG: P => [
      ['t', '2 Identificação do cidadão'], R('p.nome'), R('p.mae', 'p.pai'),
      R(['p.nasc', 1], ['p.natural', 2], ['p.uf', .8], ['f.doc', 1.6]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      ['t', '3. Motivo do encaminhamento'], R('f.motivo'), R('f.outroTxt'),
      ['t', '4 Responsável pelo encaminhamento'],
      ['n', '<b>' + e(P.d.assinatura.nome) + '</b> · documento ' + e(P.d.assinatura.registro || '(preencha o registro em ⚙ Configurações)')]
    ],
    DMAE: P => [
      R(['f.vez', 1], ['f.codigo', 2]), ['t', 'I – Identificação'], R(['p.nome', 3], ['p.nasc', 1]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      ['n', 'No papel o complemento sai junto do endereço (o formulário não tem campo próprio). A descrição de cada membro sai junto da ocupação ("Ocupação - Descrição").'],
      R(['p.rg', 2], ['p.rguf', .8], ['p.cpf', 1.6]), R(['p.natural', 2], ['p.estcivil', 1]),
      R(['p.profissao', 2], ['p.tel', 1]), R('p.nis'),
      ['t', 'II – Composição familiar'], ['b', 'comp'], ['b', 'calc'],
      ['t', 'III – Situação habitacional'], R('f.tipoMor', ['c.moradia.sit', 1], 'f.maisImovel'),
      ['t', 'IV – Consumo de água'], ['b', 'cons']
    ],
    EXCFAM: P => [R(['f.codfam', 1], ['f.nisRf', 1], ['f.dataExc', 1]), R(['f.excMotF', 2], ['f.excOutro', 2]), ['t', 'Parecer / observações'], R('f.obs')],
    EXCPES: P => [R(['f.codfam', 1], ['f.nisRf', 1], ['f.dataExc', 1]), R(['f.pNome', 3], ['f.pNis', 1.4]), R('f.excMotP')],
    DESLIG: P => [
      ['t', 'Responsável familiar'], R(['p.nome', 3], ['p.cpf', 1.4]), R(['p.codfam', 1], ['p.nis', 1], ['p.tel', 1]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      ['t', 'Pessoa que se desliga (se não for o RF)'], R(['f.pNome', 3], ['f.pNis', 1.4]), R('f.desMotivo')
    ],
    TRANSF: P => [
      ['t', 'Responsável familiar atual'], R(['p.nome', 3], ['p.cpf', 1.4]), R(['p.codfam', 1], ['p.nis', 1], ['p.tel', 1]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      ['t', 'Novo responsável familiar'], R(['f.nvNome', 3], ['f.nvCpf', 1.4]), R(['f.nvNis', 1], ['f.nvParent', 1]),
      R('f.nvEndOp'), P.f.nvEndOp === 'DIF' ? R('f.nvEnd') : null, R('f.trMotivo')
    ].filter(Boolean),
    CAMPO: P => [
      R(['f.dataEnt', 1], ['p.codfam', 1]), ['t', '1. Sobre a família'], R(['p.nome', 3], ['p.cpf', 1.4]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1], ['p.tel', 1.4]),
      ['t', '2. Motivo do cadastro em domicílio (pode marcar mais de um)'], R('f.mUni', 'f.mAver'), R('f.mLoc', 'f.mIrr'), R('f.mOutroTxt'),
      ['t', '3. Realização da entrevista'], R(['f.realiz', 1], ['f.nMot', 2]),
      P.f.realiz === 'N' && P.f.nMot === 'NLOC' ? R('f.nSub1') : null,
      P.f.realiz === 'N' && P.f.nMot === 'LOC' ? R('f.nSub2') : null, R('f.nMotTxt'),
      ['t', '4. Informações coletadas na entrevista'],
      ['n', 'Cabem 7 linhas de uns 95 caracteres (cerca de 650 letras); a quebra de linha é automática. Passou disso, o resto fica na última linha.'],
      R('f.infos'), ['t', '5. Conclusões'], ['n', 'Cabem 6 linhas de uns 95 caracteres (cerca de 560 letras).'], R('f.concl'),
      ['t', '6. Encaminhamentos (pode marcar mais de um)'], R('f.eCad', 'f.eServ'), R('f.eDoc', 'f.eGest'), R(['f.eOutroTxt', 3], ['f.eNenhum', 1]),
      ['t', '7. Entrevistador(a)'],
      ['n', 'Vem de quem assina (⚙ Configurações); dá para trocar aqui.'],
      R(['f.entNome', 3], ['f.entCpf', 1.4])
    ].filter(Boolean),
    DMAE_CANC: P => [
      R(['p.nome', 3], ['p.cpf', 1.4]), R(['p.rg', 1.5], ['p.tel', 1.5], ['p.nis', 1.5]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      R('f.codigo'), R('f.cancMotivo')
    ],
    PROPAO: P => [
      R('f.vez'), ['t', 'I – Identificação'], R(['p.nome', 3], ['p.nasc', 1]),
      R(['p.rua', 3], ['p.num', .8], ['p.comp', 1.4]), R(['p.bairro', 2], ['p.cep', 1]),
      R(['p.rg', 1.6], ['p.rguf', .8], ['p.cpf', 1.6], ['p.natural', 1.6], ['p.uf', .8]),
      R('p.estcivil', 'p.tel', 'p.nis'),
      ['t', 'II – Composição familiar'], ['b', 'comp'], ['b', 'calc'],
      ['t', 'IV – Situação habitacional'], R(['c.moradia.sit', 1], ['c.moradia.valor', 1])
    ]
  };

  const pv = (o, k) => k.split('.').reduce((a, x) => a == null ? a : a[x], o);

  /** Atributos de máscara do campo. Em vez de oninput inline (que precisa de função global),
   *  o formulário usa data-mask e um ouvinte só na janela. */
  function psiMask(t) {
    return t === 'cpf' ? 'inputmode="numeric" maxlength="14" data-mask="cpf" data-pula="1"'
      : t === 'tel' ? 'inputmode="tel" maxlength="15" data-mask="tel" data-pula="1"'
        : t === 'dt' ? 'inputmode="numeric" maxlength="10" data-mask="dt" data-pula="1" placeholder="dd/mm/aaaa"'
          : t === 'num' ? 'inputmode="decimal"' : '';
  }

  /** Certidão: "Não" no CadÚnico tira o NIS do papel (guarda na memória do formulário);
   *  voltar para "Sim" devolve o NIS que estava. */
  function certCadSync(P) {
    if (!P || P.form !== 'CERT') return;
    const nis = String(P.p.nis == null ? '' : P.p.nis).trim();
    if (P.f.cad !== 'S' && nis) { P.nisGuardado = nis; P.p.nis = ''; }
    else if (P.f.cad === 'S' && !nis && P.nisGuardado) P.p.nis = P.nisGuardado;
  }

  function psiCampo(k) {
    const c = PSI_C[k] || [k, 't'];
    const src = { p: P.p, f: P.f, c: P.comp, d: P.d }[k.split('.')[0]];
    const v = pv(src, k.split('.').slice(1).join('.'));
    const redraw = ['f.tipo', 'f.ident', 'f.rSexo', 'f.c1sit', 'f.realiz', 'f.nMot', 'f.situacao', 'f.nvEndOp', 'f.cad'].indexOf(k) >= 0 ? ' data-redraw="1"' : '';
    let h;
    if (c[1] === 'sel') {
      const l = c[2];
      h = '<select data-b="' + k + '"' + redraw + '><option value="">—</option>' +
        (v && !l.includes(v) ? [v].concat(l) : l).map(x => '<option ' + (x === v ? 'selected' : '') + '>' + e(x) + '</option>').join('') + '</select>';
    } else if (c[1] === 'par') {
      h = '<select data-b="' + k + '"' + redraw + '>' + c[2].map(x =>
        '<option value="' + e(x[0]) + '" ' + (String(v == null ? '' : v) === x[0] ? 'selected' : '') + '>' + e(x[1]) + '</option>').join('') + '</select>';
    } else if (c[1] === 'area') {
      h = '<textarea data-b="' + k + '" rows="' + (k === 'f.parecer' ? 6 : 3) + '">' + e(v || '') + '</textarea>';
    } else if (c[1] === 'chk') {
      return '<label class="ck" style="margin-top:26px"><input type="checkbox" data-b="' + k + '" ' + (v ? 'checked' : '') +
        (k === 'f.familiar' || k === 'f.averig' ? ' data-redraw="1"' : '') + '>' + e(c[0]) + '</label>';
    } else if (c[1] === 'rs') {
      h = '<input data-b="' + k + '" value="' + e(rsFmt(v, k !== 'f.c1valor' && k !== 'c.moradia.valor')) + '" inputmode="numeric" data-mask="rs">';
    } else {
      h = '<input data-b="' + k + '" value="' + e(v == null ? '' : v) + '" ' + psiMask(c[1]) + '>';
    }
    return (c[0] ? '<label>' + e(c[0]) + '</label>' : '') + h;
  }

  function psiLinha(cs) {
    const t = cs.reduce((s, c) => s + c[1], 0);
    return '<table class="ftab"><tr>' + cs.map(c =>
      '<td style="width:' + (c[1] / t * 100).toFixed(1) + '%">' + psiCampo(c[0]) + '</td>').join('') + '</tr></table>';
  }

  /* programas do cabeçalho do Formulário de Consulta (a mesma ordem do papel) */
  const PSI_PROG = [['BSF', 'Bolsa Família'], ['CMG', 'CEMIG'], ['OXG', 'Oxigenoterapia'], ['CCP', 'Concurso Público'], ['IDJ', 'ID Jovem'], ['INC', 'INCRA'], ['DIN', 'Desconto INSS'], ['HAB', 'Habitação'], ['BB', 'BPC/LOAS – Requerimento'], ['BBB', 'BPC/LOAS – Beneficiário'], ['CVG', 'Carteirinha Viagem'], ['OTT', 'Outro']];

  // =====================================================================================
  // Blocos do formulário
  // =====================================================================================
  function psiBloco(b) {
    const c = P.comp;
    if (b === 'prog') {
      return '<div>' + PSI_PROG.map(x =>
        '<label class="ck"><input type="checkbox" data-b="f.prog.' + x[0] + '"' +
        (pv(P.f, 'prog.' + x[0]) ? ' checked' : '') + (x[0] === 'OTT' ? ' data-redraw="1"' : '') + '>' +
        e(x[1]) + '</label>').join('') + '</div>';
    }
    if (b === 'comp') {
      const ms = c.membros.length ? c.membros : [{}];
      const dm = P.form === 'DMAE', pp = P.form === 'PROPAO';
      const info = P.compInfo ? '<div class="pr">Composição já preenchida em <b>' + e(P.compInfo.em) + '</b> por <b>' + e(P.compInfo.por) + '</b>. ' +
        '<button type="button" class="sec sm" data-comp-aproveitar>Aproveitar</button> ' +
        '<button type="button" class="sec sm" data-comp-apagar>Apagar e começar de novo</button></div>' : '';
      const dl = (k, l) => '<datalist id="dl_' + k + '">' + l.map(x => '<option value="' + e(x) + '">').join('') + '</datalist>';
      const I = (k, x, a) => '<input data-b="c.membros.' + k + '" value="' + e(x == null ? '' : x) + '" ' + (a || '') + '>';
      return info + dl('parent', PSI_L.parent) + dl('ocup', PSI_L.ocup) + dl('esc', PSI_L.esc) +
        '<div style="overflow:auto"><table class="ctab"><tr><th>Nome completo</th><th>Parentesco</th>' + (dm ? '<th>CPF</th>' : '') +
        '<th style="width:60px">Idade</th><th>' + (pp ? 'Profissão/ocupação' : 'Ocupação') + '</th>' + (pp ? '' : '<th>Descrição</th>') +
        (P.def.ben ? '<th>Escolaridade</th>' : '') + '<th style="width:95px">Renda R$</th><th></th></tr>' +
        ms.map((x, k) => '<tr><td>' + I(k + '.nome', x.nome) + '</td><td>' + I(k + '.parent', x.parent, 'list="dl_parent"') + '</td>' +
          (dm ? '<td>' + I(k + '.cpf', x.cpf, psiMask('cpf')) + '</td>' : '') +
          '<td>' + I(k + '.idade', x.idade, 'inputmode="numeric" data-total="1"') + '</td>' +
          '<td>' + I(k + '.ocup', x.ocup, 'list="dl_ocup" data-total="1"') + '</td>' +
          (pp ? '' : '<td>' + I(k + '.desc', x.desc) + '</td>') +
          (P.def.ben ? '<td>' + I(k + '.esc', x.esc, 'list="dl_esc"') + '</td>' : '') +
          '<td>' + I(k + '.renda', rsFmt(x.renda, true), 'inputmode="numeric" data-mask="rs" data-total="1"') + '</td>' +
          '<td><button type="button" class="ghost sm" data-comp-membro="' + k + '" title="Remover">✕</button></td></tr>').join('') +
        '</table></div><button type="button" class="sec sm" data-comp-add>＋ Membro</button>';
    }
    if (b === 'calc') return '<div class="calc" id="psiTot"></div>';
    if (b === 'crit') return '<div class="calc" id="psiCrit"></div>';
    if (b === 'ben') {
      return '<div>' + PSI_L.ben.map(x =>
        '<label class="ck"><input type="checkbox" data-ben="' + e(x) + '" ' +
        ((c.beneficios || []).includes(x) ? 'checked' : '') + '>' + e(x) + '</label>').join('') + '</div>' +
        psiLinha([['c.benOutro', 1]]);
    }
    if (b === 'mor') return psiLinha([['c.moradia.hab', 1], ['c.moradia.sit', 1], ['c.moradia.valor', 1]]);
    if (b === 'cons') {
      return '<div class="row" style="gap:8px;align-items:center;margin-bottom:6px"><label style="margin:0">Mês mais recente</label>' +
        '<select data-consref style="width:auto;flex:0 0 150px;margin:0">' +
        [-2, -1, 0, 1].map(o => '<option value="' + o + '" ' + ((P.f.consRef || 0) === o ? 'selected' : '') + '>' + psiMesTxt(o) + (o === 0 ? ' (atual)' : '') + '</option>').join('') +
        '</select><small class="sub">os 2 meses anteriores vêm sozinhos</small></div>' +
        '<table class="ftab"><tr>' + (P.f.cons || []).map((x, k) =>
          '<td><label>Mês</label><input data-b="f.cons.' + k + '.mes" value="' + e(x.mes || '') + '">' +
          '<label>m³</label><input data-b="f.cons.' + k + '.m3" value="' + e(x.m3 || '') + '" inputmode="decimal"></td>').join('') + '</tr></table>';
    }
    if (b === 'par') {
      return '<table class="ftab"><tr><td style="width:34%">' + psiCampo('f.decisao') + '</td>' +
        '<td><label>Assinatura</label><input value="' + e(P.d.assinatura.texto) + '" disabled></td></tr></table>' +
        psiCampo('f.parecer') + '<div id="psiPar" class="sub"></div>';
    }
    return '';
  }

  // =====================================================================================
  // DATAPREV (cópia do sistema atual)
  // =====================================================================================
  /* Lê o texto colado (copiado da tela do DATAPREV): código familiar, NIS, CPF, nome,
     nascimento, mãe e naturalidade/UF. */
  function dpLer(txt) {
    const t = String(txt || '').replace(/\r/g, ''), o = {}, m = (re, i) => { const x = re.exec(t); return x ? x[i || 1].trim() : '' };
    o.codfam = m(/(\d{9}-\d{2})/); o.nis = m(/NIS:\s*(\d{11})/i); o.cpf = m(/CPF:\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2})/i); o.nasc = m(/(\d{2}\/\d{2}\/\d{4})/);
    o.mae = m(/([A-ZÀ-Ý][A-ZÀ-Ý' ]+?)\s*\(\s*m[ãa]e\s*\)/i);
    const cid = /([A-ZÀ-Ý][A-ZÀ-Ý' ]+?)\s*\/\s*([A-Z]{2})\s*$/im.exec(t);
    if (cid) { o.natural = cid[1].trim(); o.uf = cid[2]; }
    /* nome: a 1ª linha (ou trecho entre tabs ou 2+ espaços) só de letras maiúsculas depois
       do CPF, que não seja a mãe nem a cidade */
    const depois = o.cpf ? t.slice(t.indexOf(o.cpf) + o.cpf.length) : t;
    o.nome = (depois.split(/[\n\t]+|\s{2,}/).map(x => x.trim()).find(x =>
      /^[A-ZÀ-Ý][A-ZÀ-Ý' ]{4,}$/.test(x) && !/\(m[ãa]e\)/i.test(x) && !(cid && x.indexOf(cid[1].trim()) === 0)) || '');
    /* mãe sem o "(mãe)": é o 1º nome em maiúsculas depois da data de nascimento / "(NN anos)" */
    if (!o.mae && o.nasc) {
      const ps = t.slice(t.indexOf(o.nasc) + o.nasc.length).split(/[\n\t]+|\s{2,}/).map(x => x.trim()).filter(Boolean);
      o.mae = ps.find(x => /^[A-ZÀ-Ý][A-ZÀ-Ý' ]{4,}$/.test(x) && x !== o.nome && !/\//.test(x) && !(cid && x.indexOf(cid[1].trim()) === 0)) || '';
    }
    if (o.cpf) o.cpf = maskCpf(o.cpf.replace(/\D/g, ''));
    return o;
  }

  /** Reconhece o quadro "Dados da família" (endereço, contato, renda, data de atualização). */
  function dpEhFam(t) { return /Estado cadastral|Data de inclus[ãa]o|Renda per capita|Cadastro v[áa]lido/i.test(t); }

  function dpFam(txt) {
    const t = String(txt || '').replace(/\r/g, ''), g = re => { const x = re.exec(t); return x ? x[1].trim() : '' }, o = {};
    o.codfam = g(/C[óo]digo familiar\s*(\d{9}-\d{2})/i);
    const tel = g(/Contato\s*(\(?\d{2}\)?\s*9?\d{4}-?\d{4})/i); if (tel) o.tel = maskTel(tel.replace(/\D/g, ''));
    o.rendaUlt = g(/Renda per capita\s*R\$\s*([\d.]+,\d{2})/i);
    o.dataUlt = g(/Data de atualiza[çc][ãa]o\s*(\d{2}\/\d{2}\/\d{4})/i);
    const mu = /Munic[íi]pio\/UF\s*([A-ZÀ-Ý' ]+?)\s*\/\s*([A-Z]{2})/i.exec(t); if (mu) { o.natural = mu[1].trim(); o.uf = mu[2]; }
    const en = /Endere[çc]o\s*([\s\S]*?)\n\s*Contato/i.exec(t);
    if (en) {
      let end = en[1];
      const cep = /CEP:?\s*(\d{2}\.?\d{3}-?\d{3})/i.exec(end);
      if (cep) { const d = cep[1].replace(/\D/g, ''); o.cep = d.slice(0, 5) + '-' + d.slice(5); }
      end = end.replace(/[,\s-]*CEP:?\s*[\d.\-]+/i, '');
      const ls = end.split('\n').map(x => x.trim()).filter(Boolean);
      let rua = '';
      /* duas linhas: "RUA X, 212 CASA 02" + "BAIRRO - CEP"; uma linha: "BAIRRO - RUA X 160 CS1, CEP …" */
      if (ls.length >= 2) { rua = ls[0]; o.bairro = ls.slice(1).join(' ').replace(/\s*-\s*$/, '').trim(); }
      else {
        const s = ls[0] || '', k = s.indexOf(' - ');
        if (k > 0) { o.bairro = s.slice(0, k).trim(); rua = s.slice(k + 3).trim(); } else rua = s.trim();
      }
      rua = rua.replace(/,\s*$/, '');
      let m;
      if (rua.indexOf(',') > 0) {
        const k = rua.indexOf(',');
        o.rua = rua.slice(0, k).trim();
        const r = rua.slice(k + 1).trim();
        m = /^(\d+[A-Z]?|S\/?N)\b\s*(.*)$/i.exec(r);
        if (m) { o.num = m[1]; o.comp = m[2].trim(); } else o.comp = r;
      } else if ((m = /^(.+?)\s+(\d+[A-Z]?|S\/N)(?:\s+(.*))?$/i.exec(rua))) {
        o.rua = m[1].trim(); o.num = m[2]; o.comp = (m[3] || '').trim();
      } else o.rua = rua;
    }
    Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; });
    return o;
  }

  function dpAbre() {
    if (!J.el) return;
    const bx = $('#dpBox'); if (!bx) return;
    bx.classList.remove('hide');
    $('#dpQual').textContent = 'Cole a linha da pessoa ou os Dados da família. Pode colar um e depois o outro.';
    const t = $('#dpTxt');
    t.value = ''; $('#dpRes').textContent = ''; t.focus();
    /* se o navegador deixar, já lê a área de transferência; senão, é Ctrl+V na caixa */
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(x => { if (x && x.trim() && !t.value) { t.value = x; psiDataprev(); } }).catch(() => { });
      }
    } catch (e) { }
  }

  /** Um botão só: reconhece a linha da pessoa ou o quadro "Dados da família" e completa o que achar. */
  function psiDataprev() {
    if (!P || !J.el) return;
    const txt = $('#dpTxt').value;
    if (dpEhFam(txt)) return psiDataprevFam(txt);
    psiColeta();
    const o = dpLer(txt), ach = [];
    /* a cidade do fim da linha é o município do CADASTRO (do benefício): só serve na Consulta */
    if ((P.form === 'CONSULTA' || P.form === 'UNICONS') && o.natural) {
      P.f.c1mun = o.natural + (o.uf ? '-' + o.uf : '');
      ach.push('município do benefício');
    }
    [['nome', 'nome'], ['cpf', 'CPF'], ['nis', 'NIS'], ['nasc', 'nascimento'], ['mae', 'mãe'], ['codfam', 'código familiar']].forEach(([k, r]) => {
      if (o[k]) { P.p[k] = o[k]; ach.push(r); }
    });
    if (o.codfam) P.f.codfam = o.codfam;
    if (!ach.length) { $('#dpRes').textContent = 'Não reconheci nada no texto colado.'; return; }
    psiDesenha();
    aviso('DATAPREV: ' + ach.join(', ') + ' preenchido(s). Confira antes de gerar.', 'ok');
  }

  /** Quadro "Dados da família": endereço, contato, renda per capita, data e código familiar. */
  function psiDataprevFam(txt) {
    if (!P || !J.el) return;
    psiColeta();
    const o = dpFam(txt), ach = [], vz = v => !String(v == null ? '' : v).trim() || String(v) === '0,00';
    const pe = (obj, k, v, r) => { if (!v) return; obj[k] = v; if (r && ach.indexOf(r) < 0) ach.push(r); };
    pe(P.p, 'codfam', o.codfam, 'código familiar');
    if (o.codfam) P.f.codfam = o.codfam;
    pe(P.p, 'tel', o.tel, 'contato');
    ['rua', 'num', 'comp', 'bairro', 'cep'].forEach(k => pe(P.p, k, o[k], 'endereço'));

    if (P.form === 'CONSULTA' || P.form === 'UNICONS') {
      const uc = P.form === 'UNICONS';
      /* CADASTRO NOVO: a renda do quadro já é a renda per capita ATUAL.
         RECADASTRO: a data e a renda da última atualização só entram se estão vazias.
         Consulta Unipessoal: a renda atual fica em branco (é escrita à mão no papel). */
      if (P.f.situacao === 'CNO') {
        if (o.rendaUlt && !uc) { P.f.rendaAtual = o.rendaUlt; ach.push('renda per capita atual'); }
      } else if (o.dataUlt && o.dataUlt === new Date().toLocaleDateString('pt-BR')) {
        if (o.rendaUlt && !uc) { P.f.rendaAtual = o.rendaUlt; ach.push('renda per capita atual (cadastro atualizado hoje)'); }
      } else {
        if (o.dataUlt && vz(P.f.dataUlt)) { P.f.dataUlt = o.dataUlt; ach.push('data da últ. atualização'); }
        if (o.rendaUlt && vz(P.f.rendaUlt)) { P.f.rendaUlt = o.rendaUlt; ach.push('renda per capita da últ. atualização'); }
      }
      if (o.natural && (vz(P.f.c1mun) || P.f.c1mun === 'Uberlândia-MG')) {
        P.f.c1mun = o.natural + (o.uf ? '-' + o.uf : '');
        ach.push('município do benefício');
      }
    }

    if (!ach.length) { $('#dpRes').textContent = 'Nada novo para completar (ou não reconheci o texto).'; return; }
    psiDesenha();
    aviso('DATAPREV (dados da família): ' + ach.join(', ') + ' preenchido(s). Confira antes de gerar.', 'ok');
  }

  // =====================================================================================
  // Coleta do que está na tela / totais / composição / DMAE
  // =====================================================================================
  function psiColeta() {
    if (!P || !J.el) return P;
    J.el.querySelectorAll('[data-b]').forEach(el => {
      const ks = el.dataset.b.split('.');
      const raiz = { p: P.p, f: P.f, c: P.comp, d: P.d }[ks[0]];
      if (!raiz) return;
      let t = raiz;
      for (let j = 1; j < ks.length - 1; j++) {
        const k = ks[j], nx = ks[j + 1];
        if (t[k] == null) t[k] = /^\d+$/.test(nx) ? [] : {};
        t = t[k];
      }
      t[ks[ks.length - 1]] = el.type === 'checkbox' ? el.checked : el.value;
    });
    // benefícios e moradia ficam fora do data-b (são listas)
    if (J.el.querySelector('[data-ben]')) {
      const bs = [];
      J.el.querySelectorAll('[data-ben]').forEach(el => { if (el.checked) bs.push(el.dataset.ben); });
      P.comp.beneficios = bs;
    }
    // Comparecimento: o motivo é o "compareceu para"
    if (P.f.motivoC !== undefined) P.f.motivo = P.form === 'COMPAR' ? P.f.motivoC : P.f.motivo;
    return P;
  }

  /** Renda familiar/per capita e os benefícios pelos critérios — aparece ao digitar. */
  function psiTotais() {
    if (!P || !J.el) return;
    const lin = [];
    J.el.querySelectorAll('[data-b$=".nome"]').forEach(el => {
      const k = el.dataset.b.split('.')[2];
      if (el.dataset.b.indexOf('c.membros.') !== 0 || !el.value.trim()) return;
      const g = c => { const x = J.el.querySelector('[data-b="c.membros.' + k + '.' + c + '"]'); return x ? x.value : ''; };
      lin.push({ nome: el.value.trim(), renda: psiRenda(g('renda')), idade: g('idade'), ocup: g('ocup') + ' ' + g('desc') });
    });
    const tot = lin.reduce((s, x) => s + x.renda, 0), pc = lin.length ? tot / lin.length : 0;
    const el = $('#psiTot');
    if (el) el.innerHTML = 'Renda familiar <b>' + psiR$(tot) + '</b> · per capita <b>' + psiR$(pc) + '</b> · ' + lin.length + ' pessoa' + (lin.length === 1 ? '' : 's');
    const ec = $('#psiCrit');
    if (!ec) return;
    const bpc = lin.some(x => /BPC|LOAS/.test(nrm(x.ocup)));
    const ok = (P.d.criterios || []).filter(c => c.ativo).filter(c =>
      (c.fam == null || tot < c.fam) && (c.pc == null || pc < c.pc) &&
      ((c.idMin == null && c.idMax == null) || lin.some(x => {
        const i = Number(x.idade);
        return String(x.idade).trim() !== '' && !isNaN(i) && (c.idMin == null || i >= c.idMin) && (c.idMax == null || i <= c.idMax);
      })) && !(c.semBpc && bpc)).map(c => c.nome);
    ec.innerHTML = ok.length ? '<b>' + ok.map(x => e(x)).join(', ') + '</b>' : 'Nenhum pelos critérios de renda.';
  }

  /** ＋ Membro / ✕ remover (a composição é uma tabela; redesenha para recalcular). */
  function psiMembro(k) {
    psiColeta();
    const ms = P.comp.membros;
    if (k < 0) ms.push({}); else ms.splice(k, 1);
    psiDesenha();
  }

  /** Hora + 10 min (Comparecimento: "das 09:10 às 09:20"). */
  function psiMais10(h) {
    const m = /^(\d{1,2}):(\d{2})/.exec(h || '');
    if (!m) return '';
    const t = (+m[1] * 60 + +m[2] + 10) % 1440;
    return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2);
  }

  /* DMAE: consumo de água em 3 meses. ref = mês mais recente em relação ao atual
     (-2, -1, 0 = atual, +1 = próximo); vêm ele e os 2 anteriores. */
  function psiMesTxt(o) {
    const d = new Date(), x = new Date(d.getFullYear(), d.getMonth() + o, 1);
    return ('0' + (x.getMonth() + 1)).slice(-2) + '/' + x.getFullYear();
  }
  function psiMeses(ref) {
    ref = ref || 0;
    const o = [];
    for (let i = 2; i >= 0; i--) o.push({ mes: psiMesTxt(ref - i), m3: '' });
    return o;
  }
  /* trocar o mês mais recente: refaz os 3 meses e mantém o m³ já digitado de um mês que continua na lista */
  function psiConsRef(ref) {
    psiColeta();
    const P0 = P, ant = {};
    (P0.f.cons || []).forEach(c => { if (c.mes) ant[c.mes] = c.m3; });
    P0.f.consRef = ref;
    P0.f.cons = psiMeses(ref).map(c => ({ mes: c.mes, m3: ant[c.mes] || '' }));
    psiDesenha();
  }

  // =====================================================================================
  // Pareceres anteriores do DSF
  // =====================================================================================
  const CERT_CIDADE = 'Uberlândia-MG';
  const CERT_INDIV = ['rNome', 'rCpf', 'rData', 'rFiliacao', 'rMae', 'rPai', 'rSexo', 'matricula', 'termo', 'livro', 'folhas', 'elaFilha', 'eleFilho', 'elaMae', 'elaPai', 'eleMae', 'elePai', 'cpfDela', 'cpfDele'];
  /* Certidão: nome do registro automático. Nascimento = a pessoa; casamento = "PESSOA && CÔNJUGE". */
  function certNomeAuto(f, p) {
    return f.tipo === 'CASA' ? [p.nome, p.conjuge].map(x => T(x)).filter(Boolean).join(' && ') : (p.nome || '');
  }
  /* SEXO na certidão: o campo guarda só o sexo da pessoa atendida; o papel faz FEMIN/MASC ou MASC/FEMIN. */
  function certSexoSync(P) { const f = P.f, v = T(f.rSexo); if (v.indexOf('/') >= 0) f.rSexo = /^F/i.test(v) ? 'FEMININO' : 'MASCULINO'; }
  function certCasaSync(P) {
    if (P.form !== 'CERT') return;
    certSexoSync(P);
    if (P.f.tipo !== 'CASA') return;
    const sx = nrm(T(P.f.rSexo).split('/')[0]);
    if (!sx) return;
    P.p.sexo = sx.indexOf('FEM') === 0 ? 'FEMININO' : 'MASCULINO';
    const fem = sx.indexOf('FEM') === 0;
    const cpf = T(P.p.cpf), ca = P.ca = P.ca || {};
    const mae = T(P.p.mae), pai = T(P.p.pai);
    const alvo = { elaMae: fem ? mae : '', elaPai: fem ? pai : '', cpfDela: fem ? cpf : '', eleMae: fem ? '' : mae, elePai: fem ? '' : pai, cpfDele: fem ? '' : cpf };
    Object.keys(alvo).forEach(k => {
      const v = String(P.f[k] || '');
      if (!v.trim() || (ca[k] !== undefined && v === ca[k])) { P.f[k] = alvo[k]; ca[k] = alvo[k]; }
    });
  }
  /* Certidão de um FAMILIAR: limpa os dados individuais do registro; endereço/telefone ficam. */
  function certFamSync(P) {
    if (P.f.familiar && !P.famLimpo) { CERT_INDIV.forEach(k => P.f[k] = ''); P.rnAuto = undefined; P.ca = {}; P.famLimpo = true; }
    else if (!P.f.familiar) P.famLimpo = false;
  }
  /* Formulário antigo (filiação junta 'MÃE && PAI') é separado: 1º nome = mãe, 2º = pai. */
  function certFilConv(f) {
    const sp = v => String(v || '').split(/\s*&&\s*/);
    [['rFiliacao', 'rMae', 'rPai'], ['elaFilha', 'elaMae', 'elaPai'], ['eleFilho', 'eleMae', 'elePai']].forEach(([j, m, p]) => {
      if (String(f[j] || '').trim() && !(m in f) && !(p in f)) { const x = sp(f[j]); f[m] = x[0] || ''; f[p] = x.slice(1).join(' && '); }
      delete f[j];
    });
  }
  /* .24: CPF digitado no registro (familiar na certidão de nascimento; CPF dela / dele no casamento)
  /* Ao gerar a certidão da PRÓPRIA pessoa: mãe e pai digitados no registro completam os da pessoa. */
  function certGuardaPais(P) {
    const f = P.f, eu = T(P.p.cpf).replace(/\D/g, '');
    if (f.familiar) return;
    let m = '', p = '';
    if (f.tipo !== 'CASA') { m = f.rMae; p = f.rPai; }
    else if (eu && T(f.cpfDela).replace(/\D/g, '') === eu) { m = f.elaMae; p = f.elaPai; }
    else if (eu && T(f.cpfDele).replace(/\D/g, '') === eu) { m = f.eleMae; p = f.elePai; }
    if (T(m) && !T(P.p.mae)) P.p.mae = T(m);
    if (T(p) && !T(P.p.pai)) P.p.pai = T(p);
  }
  function certNomeSync(P) {
    if (P.form !== 'CERT') return;
    certFilConv(P.f); certFamSync(P);
    if (P.f.familiar) return; // familiar: nada é preenchido sozinho
    certCasaSync(P);
    const cj = T(P.p.conjuge);
    if (P.f.tipo === 'CASA' && cj && nrm(P.f.rNome || '').indexOf(nrm(cj)) < 0) {
      P.f.rNome = certNomeAuto(P.f, P.p); P.rnAuto = P.f.rNome; return;
    }
    if (P.rnAuto === undefined) return; // nome veio do último formulário ou da edição: não mexe
    const novo = certNomeAuto(P.f, P.p);
    if (!T(P.f.rNome) || P.f.rNome === P.rnAuto) { P.f.rNome = novo; P.rnAuto = novo; }
  }

  // =====================================================================================
  // Rascunho (no banco)
  // =====================================================================================
  // Hoje / agora (fuso de Brasília)
  // =====================================================================================
  function hojeBr() {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
  }
  function horaBr() {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  }

  /** A lista para a tela de escolha: [chave, título]. */
  function lista() { return Object.keys(PSI_DEF).map(k => [k, PSI_DEF[k].t]); }

  // =====================================================================================
  // Abrir (tudo começa em branco, com os mesmos valores iniciais do sistema original)
  // =====================================================================================
  function abrir(form, el) {
    const def = PSI_DEF[form];
    if (!def) return aviso('Formulário desconhecido.', 'err');
    J.el = el;
    const ass = Unidade.assinatura();
    const d = { hoje: hojeBr(), hora: horaBr(), assinatura: ass, criterios: Unidade.criterios() };
    const pp = {}, f = {};

    if (form === 'CONSULTA' || form === 'UNICONS') {
      f.situacao = 'RDO'; f.prog = {}; f.obs = '';
      f.c1mun = 'Uberlândia-MG';
      if (form === 'CONSULTA') f.c1sit = 'NAO'; // SIBEC "não possui"; sem escolha, o CAMPO 2 sai sem assinatura
    } else if (form === 'CERT') {
      f.tipo = 'NASC'; f.averb = true; f.ident = 'MAT'; f.cad = 'N';
      f.rNome = ''; f.rCpf = ''; f.rData = ''; f.rSexo = ''; f.rMae = ''; f.rPai = '';
      pp.cidade = CERT_CIDADE; f.cartorio = CERT_CIDADE;
    } else if (form === 'COMPAR') {
      f.inicio = d.hora; f.fim = psiMais10(d.hora);
      f.motivoC = 'realizar o cadastro único';
    } else if (form === 'RG') {
      f.motivo = 'OUTRO'; f.doc = '';
    } else if (form === 'DMAE') {
      f.vez = '1'; f.consRef = 0; f.cons = psiMeses(0);
    } else if (form === 'PROPAO') {
      f.vez = '1';
    } else if (form === 'CAMPO') {
      f.dataEnt = d.hoje; f.entNome = ass.nome; f.entCpf = ass.cpf;
    } else if (form === 'EXCFAM' || form === 'EXCPES') {
      f.dataExc = d.hoje;
    }

    P = {
      form: form, def: def, p: pp, f: f, d: d,
      comp: { membros: def.comp ? [{ nome: '', parent: 'RF' }] : [], moradia: {}, beneficios: [], benOutro: '' },
      aver: false, rnAuto: form === 'CERT' ? '' : undefined, rfAuto: '', sujo: false
    };
    ouve(el);
    psiDesenha();
    window.scrollTo(0, 0);
  }

  // =====================================================================================
  // Desenhar
  // =====================================================================================
  function psiDesenha() {
    if (!P || !J.el) return;
    P.aver = P.form === 'UNICONS' && !!P.f.averig;
    certNomeSync(P);
    const D = P.def;
    const corpo = PSI_LAY[D.lay](P).map(it => it[0] === 't' ? '<div class="ftit">' + e(it[1]) + '</div>'
      : it[0] === 'n' ? '<p class="sub" style="margin:2px 0 8px">' + it[1] + '</p>'
        : it[0] === 'b' ? psiBloco(it[1]) : psiLinha(it[1])).join('');
    const semAss = !P.d.assinatura.texto
      ? '<p class="pr aviso-amarelo">Quem assina ainda não foi preenchido. Abra <b>⚙ Configurações</b> para colocar nome, função e registro (sem isso, esses espaços saem em branco).</p>' : '';

    J.el.innerHTML =
      '<div class="row"><h2 style="margin:0;flex:1">' + e(D.t) + '</h2>' +
      '<button type="button" class="sec sm" id="dpBt" title="Cole a linha da pessoa (código familiar, NIS, CPF, nome, nascimento, mãe, cidade) ou o quadro Dados da família (endereço, contato, renda, data de atualização). Pode colar um e depois o outro.">📋 Colar do DATAPREV</button></div>' +
      '<div id="dpBox" class="pr hide"><div class="sub" id="dpQual" style="margin-bottom:4px"></div>' +
      '<textarea id="dpTxt" rows="4" placeholder="Cole aqui (Ctrl+V) o texto do DATAPREV"></textarea>' +
      '<div class="row" style="margin-top:6px"><button type="button" class="ok sm" id="dpPreencher">Preencher</button><small class="sub" id="dpRes"></small><a class="sub" href="guia-dataprev.html" target="_blank" rel="noopener" style="margin-left:auto">Como usar?</a></div></div>' +
      semAss +
      '<p class="pr dica">💡 Ainda não usa o <b>📋 Colar do DATAPREV</b>? Pergunte a quem indicou o gerador como funciona: ele preenche vários campos de uma vez e deixa o preenchimento bem mais rápido. <a href="guia-dataprev.html" target="_blank" rel="noopener">Veja o guia rápido</a>.</p>' +
      '<p class="sub">Preencha à mão o que precisar. Campo vazio sai em branco no papel, para completar à caneta. Nada do que você digitar aqui é salvo.</p>' +
      '<table class="ftab"><tr><td style="width:25%">' + psiCampo('d.hoje') + '</td><td></td></tr></table>' +
      corpo +
      '<div class="acs"><button type="button" class="ok" id="bGerar">🖨 Gerar formulário</button>' +
      '<button type="button" class="sec" id="bBranco" title="O modelo com todos os campos em branco, para preencher à caneta">Folha em branco</button>' +
      '<button type="button" class="sec" id="bLimpar">Limpar tudo</button>' +
      '<button type="button" class="lnk" id="bVoltar">← Outros formulários</button></div>';

    $('#bGerar').onclick = gerar;
    $('#bBranco').onclick = emBranco;
    $('#bLimpar').onclick = () => { if (!P.sujo || confirm('Apagar tudo o que foi digitado neste formulário?')) abrir(P.form, J.el); };
    $('#bVoltar').onclick = () => Tela.voltar();
    $('#dpBt').onclick = dpAbre;
    $('#dpPreencher').onclick = psiDataprev;
    $('#dpTxt').addEventListener('paste', () => setTimeout(psiDataprev, 0));

    // selects que mudam o resto do formulário (situação, SIBEC, tipo, "Outro"…)
    J.el.querySelectorAll('[data-redraw]').forEach(x => x.addEventListener('change', () => { psiColeta(); certCadSync(P); psiDesenha(); }));

    // composição familiar: ＋ membro, ✕ remover
    const add = $('[data-comp-add]'); if (add) add.onclick = () => psiMembro(-1);
    J.el.querySelectorAll('[data-comp-membro]').forEach(b => b.onclick = () => psiMembro(Number(b.dataset.compMembro)));

    // DMAE: trocar o mês mais recente
    const cr = $('[data-consref]'); if (cr) cr.addEventListener('change', () => psiConsRef(Number(cr.value)));

    // Certidão: o cônjuge completa o NOME do registro
    const cj = $('[data-b="p.conjuge"]');
    if (cj) cj.addEventListener('input', () => {
      psiColeta(); certNomeSync(P);
      const rn = $('[data-b="f.rNome"]'); if (rn) rn.value = P.f.rNome || '';
    });

    // A renda e os critérios aparecem já na abertura (quem tem composição)
    if (D.comp) psiTotais();
  }

  /** O ouvinte único da área: máscaras, "pula campo", totais. Só liga uma vez por elemento. */
  function ouve(el) {
    if (el.dataset.ouvindo) return;
    el.dataset.ouvindo = '1';
    el.addEventListener('input', ev => {
      const t = ev.target;
      if (!P || !t || !t.dataset) return;
      if (t.id !== 'dpTxt') P.sujo = true;
      if (t.dataset.mask === 'cpf') t.value = maskCpf(t.value);
      else if (t.dataset.mask === 'tel') t.value = maskTel(t.value);
      else if (t.dataset.mask === 'dt') t.value = maskData(t.value);
      else if (t.dataset.mask === 'rs') t.value = (t.dataset.b === 'c.moradia.valor' && !/\d/.test(t.value)) ? '' : maskRS(t.value);
      // campo de tamanho fixo completo → o cursor pula para o próximo (CPF, data, celular)
      if (t.dataset.pula) {
        const mx = +t.getAttribute('maxlength');
        if (mx && t.value.length >= mx) {
          const cs = [...el.querySelectorAll('input,select,textarea')]
            .filter(x => !x.disabled && x.type !== 'hidden' && x.offsetParent !== null);
          const i = cs.indexOf(t);
          if (i >= 0 && cs[i + 1]) setTimeout(() => { cs[i + 1].focus(); if (cs[i + 1].select && cs[i + 1].tagName === 'INPUT') cs[i + 1].select(); }, 0);
        }
      }
      // o nome da pessoa vai junto para a 1ª linha da composição (o RF), enquanto ninguém mexer nela
      if (t.dataset.b === 'p.nome') {
        const rf = el.querySelector('[data-b="c.membros.0.nome"]');
        if (rf && (rf.value === P.rfAuto || !rf.value)) { rf.value = t.value; P.rfAuto = t.value; psiTotais(); }
      }
      // renda/idade/ocupação: recalcula os totais e os critérios (depois da máscara)
      if (t.dataset.total || /^c\.membros\.\d+\.nome$/.test(t.dataset.b || '')) psiTotais();
    });
  }

  // =====================================================================================
  // Gerar
  // =====================================================================================
  /** Monta { chave, dados, nomeArq } a partir do que está na tela. */
  function preparar() {
    psiColeta();
    certNomeSync(P);
    const P0 = P;
    if (P0.form === 'CERT') certGuardaPais(P0);
    const f = JSON.parse(JSON.stringify(P0.f));
    // Unipessoal (mora sozinho): moradores 2 a 6 não vão para o papel
    if (P0.form === 'UNICONS' && !P0.aver) for (let k = 2; k <= 6; k++) ['nome', 'nasc', 'par', 'cpf'].forEach(c => delete f['m' + k + c]);
    const ctx = {
      form: P0.form, p: P0.p, comp: P0.comp, f: f,
      ass: P0.d.assinatura, hoje: T(P0.d.hoje), cras: T(Unidade.atual().nome), crit: P0.d.criterios
    };
    if (ctx.form === 'CERT') PsiDados.certFil(ctx.f);
    const chave = PsiDados.modeloChave(ctx.form, ctx.f);
    const dados = PsiDados.dados(ctx);
    const nomeArq = [T(P0.p.nome || P0.f.pNome || P0.f.codfam).toUpperCase(), PsiDados.nomes[chave] || chave, carimbo()].filter(Boolean).join(' - ');
    return { chave, dados, nomeArq, titulo: P0.def.t };
  }

  function gerar() {
    if (!P) return;
    psiColeta();
    // o nome só é exigido onde o formulário tem o campo (as exclusões não têm: o papel usa código e NIS)
    if ($('[data-b="p.nome"]') && T(P.p.nome).length < 2) {
      aviso('Informe o nome. Para imprimir o modelo vazio, use "Folha em branco".', 'err');
      const n = $('[data-b="p.nome"]'); if (n) n.focus();
      return;
    }
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(T(P.d.hoje))) return aviso('A data do formulário precisa ser dd/mm/aaaa.', 'err');
    Tela.mostrarFolhas(preparar());
  }

  /** O mesmo modelo com todos os campos vazios (cada campo mostra o traço do modelo). */
  function emBranco() {
    if (!P) return;
    psiColeta();
    const f = P.form === 'CERT' ? PsiDados.certFil(Object.assign({}, P.f)) : P.f;
    const chave = PsiDados.modeloChave(P.form, f);
    Tela.mostrarFolhas({ chave, dados: {}, nomeArq: (PsiDados.nomes[chave] || chave) + ' - em branco', titulo: P.def.t + ' (em branco)', branco: true });
  }

  /** "dd-MM-yyyy HH.mm" (o carimbo do nome do PDF). */
  function carimbo() {
    const p = {};
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
    return p.day + '-' + p.month + '-' + p.year + ' ' + p.hour + '.' + p.minute;
  }

  /** Tem coisa digitada? (para avisar antes de sair da página) */
  const temDados = () => !!(P && P.sujo);
  function fechar() { P = null; if (J.el) J.el.innerHTML = ''; }

  const atual = () => (P ? P.form : '');
  return { lista, abrir, fechar, temDados, atual, _teste: { dpLer, dpFam, maskCpf, maskRS } };
})();
