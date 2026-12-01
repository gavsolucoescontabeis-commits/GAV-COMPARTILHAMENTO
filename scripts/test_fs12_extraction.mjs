// Testes sintéticos sem nomes, CPFs ou valores sigilosos dos clientes.
import {readFileSync} from "node:fs";
import {strict as assert} from "node:assert";
const file=readFileSync(new URL("../fs12-extract.js",import.meta.url),"utf8");
const {parseFolha,parseFgts,centsBR,parseDctf,parseRecibos,parseFgtsDetalhe,groupPdfTextItems,parseFolha13,parseCppDarf}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(file));

assert.equal(centsBR("1.234,56"),123456);
assert.equal(centsBR("142.345,67"),14234567);
assert.equal(centsBR("0,00"),0);
assert.equal(centsBR("texto"),null);

const folha=parseFolha([
 {page:1,lines:[
  "TOTAL DE VENCIMENTOS ...... 2.289,00 SALARIO LIQUIDO A RECEBER ...... 2.100,00",
  "BASE DE CALCULO FGTS ...... 2.289,00",
  "TOTAL DE VENCIMENTOS 48.474,90",
  "SALARIO LIQUIDO A RECEBER 32.971,07",
  "BASE DE CALCULO INSS EMPR 38.363,61",
  "BASE DE CALCULO FGTS 35.988,47",
  "VALOR DO FGTS DO MES 2.559,06"
 ]},
 {page:18,lines:[
  "TOTAL DE VENCIMENTOS ...... 3.238,00 SALARIO LIQUIDO A RECEBER ...... 2.960,86",
  "TOTAL DE VENCIMENTOS 142.345,67",
  "SALARIO LIQUIDO A RECEBER 84.076,91",
  "BASE DE CALCULO INSS EMPR 94.321,00",
  "BASE DE CALCULO INSS FUNC 88.195,15",
  "BASE DE CALCULO FGTS 92.468,42",
  "VALOR DO FGTS DO MES 7.397,47"
 ]}]);
assert.equal(folha.status,"OK");
assert.equal(folha.totals.vencimentosCents,14234567,"Usar resumo final, nunca somar funcionários ou centros de custo");
assert.equal(folha.totals.baseFgtsCents,9246842);
assert.equal(folha.totals.baseInssEmpCents,9432100);
assert.equal(folha.totals.fgtsCalculadoCents,739747);
assert.equal(folha.page,18);

const fgts=parseFgts([{page:1,lines:[
 "Total FGTS: 2.921,37 0,00 0,00 0,00 2.921,37",
 "Total da Guia: 2.921,37",
 "Pague com PIX"
]}]);
assert.equal(fgts.status,"OK");
assert.equal(fgts.totals.fgtsGuiaCents,292137);

const fgtsMissing=parseFgts([{page:1,lines:["Total da Guia: 500,00", "Relatório FGTS sem guia"]}]);
assert.equal(fgtsMissing.status,"NO_TOTAL");

const noTotal=parseFolha([{page:1,lines:["RECIBO INDIVIDUAL", "BASE FGTS 100,00"]}]);
assert.equal(noTotal.status,"NO_TOTAL");
const semResumo=parseFolha([{page:1,lines:["TOTAL DE VENCIMENTOS ...... 2.289,00"]}]);
assert.equal(semResumo.status,"NO_TOTAL","Não tratar apenas um total individual como total da empresa");

const dctf=parseDctf([{page:1,lines:[
 "1138-01 CP PATRONAL EMPREGADOS 10/2026 4.123,45 4.123,45 0,00",
 "1099-01 CP SEGURADOS 10/2026 177,41 177,41 0,00"
]}]);
assert.equal(dctf.codes.length,1,"Segurados não são contribuição patronal");
assert.equal(dctf.codes[0].debitCents,412345);



// Fallback de recibos com duas vias iguais do mesmo funcionário.
// Valores são inteiramente fictícios (não há dados de empregados reais nos testes).
const fakeReceipt=(id,totals="1.234,56 234,56",period="Nov/2025")=>[
 "RECIBO DE PAGAMENTO DE SALÁRIO Mês de Referência",
 period,
 "Folha 01 Empresa Empresa Teste Ltda",
 "Num.Recibo "+id,
 "Código "+id.slice(-5),
 "Nome do Funcionário FUNCIONÁRIO FICTÍCIO",
 "Código Descrição do Evento Referência Vencimentos Descontos",
 "Banco para Depósito TOTAIS: "+totals,
 "VALOR LÍQUIDO: 1.000,00",
 "Salário Contrib. INSS",
 "1.234,56",
 "Base de Cálculo FGTS",
 "1.234,56",
 "Valor FGTS do mês",
 "98,76"
];
const employeeOne=fakeReceipt("00-01.01-0000-00001");
const employeeTwo=fakeReceipt("00-01.01-0000-00002");
const parsedReceipts=parseRecibos([{
 id:"11111111-1111-4111-8111-111111111111",name:"RECIBO 112025.pdf",pages:[
  {page:1,lines:employeeOne},{page:2,lines:employeeOne},
  {page:3,lines:employeeTwo},{page:4,lines:employeeTwo}
 ]
}],{year:2025,month:11});
assert.equal(parsedReceipts.status,"OK");
assert.equal(parsedReceipts.totals.receiptCount,2,"Duas vias de cada funcionário não devem quadruplicar valores");
assert.equal(parsedReceipts.totals.vencimentosCents,246912);
assert.equal(parsedReceipts.totals.baseFgtsCents,246912);
assert.equal(parsedReceipts.totals.baseInssFuncCents,246912);
assert.equal(parsedReceipts.totals.fgtsCalculadoCents,19752);
assert.equal(parsedReceipts.totals.baseInssEmpCents,undefined,"Base individual não é CPP");
assert.equal(parsedReceipts.sources.length,1,"PDF de origem rastreável");

const wrongMonth=parseRecibos([{
 id:"22222222-2222-4222-8222-222222222222",name:"RECIBO 112025.pdf",
 pages:[{page:1,lines:fakeReceipt("00-01.01-0000-00003","1.234,56 234,56","Dez/2025")}]
}],{year:2025,month:11});
assert.equal(wrongMonth.status,"NO_TOTAL","Recibo de dezembro em pasta de novembro não pode contaminar valores");
const conflicting=parseRecibos([{
 id:"33333333-3333-4333-8333-333333333333",name:"RECIBO 112025.pdf",pages:[
  {page:1,lines:employeeOne},
  {page:2,lines:fakeReceipt("00-01.01-0000-00001","9.999,00 234,56")}
 ]
}],{year:2025,month:11});
assert.equal(conflicting.status,"NO_TOTAL","Duas vias diferentes do mesmo recibo exigem conferência");
const withoutReceipt=parseRecibos([{
 id:"44444444-4444-4444-8444-444444444444",name:"FGTS 112025.pdf",pages:[
  {page:1,lines:["Total FGTS 4.000,00"]}
 ]
}],{year:2025,month:11});
assert.equal(withoutReceipt.status,"NO_TOTAL","Base FGTS da guia não vira automaticamente salário");


// Documento FGTS Digital por tipo de valor; números inventados para os testes.
const detailPages=[{page:4,lines:[
 "Apuração Tipo de Valor Base Remuneração Total Qtd. Trabalhadores",
 "11/2025 11 - FGTS mensal 1 900,00 72,00 0,00 0,00 0,00 0,00 0,00 72,00",
 "11/2025 12 - FGTS 13° salário 1 60,00 4,80 0,00 0,00 0,00 0,00 0,00 4,80",
 "Total FGTS 960,00 76,80 0,00 0,00 0,00 0,00 0,00 76,80"
]}];
const detail=parseFgtsDetalhe(detailPages,7680);
assert.equal(detail.status,"VERIFIED","Mensal mais 13º deve coincidir com o total da guia");
assert.equal(detail.totals.fgtsMensalGuiaCents,7200);
assert.equal(detail.totals.fgts13GuiaCents,480);
assert.equal(detail.totals.fgtsDetalheTotalCents,7680);
// Se o documento não discriminar ou houver multas/juros/outras rubricas,
// não atribuir a diferença ao FGTS mensal.
assert.equal(parseFgtsDetalhe([{page:1,lines:[
 "FGTS total 76,80 sem discriminação"
]}],7680).status,"UNVERIFIED");
assert.equal(parseFgtsDetalhe(detailPages,8280).status,"UNVERIFIED",
 "O total da guia diferente das parcelas conhecidas nunca gera falsa confirmação");
// Mesmo nome de tipo de valor repetido em resumo de categoria não deve somar duas vezes.
const nonDetail=[{page:2,lines:[
 "Total FGTS 960,00 76,80",
 "11/2025 11 - FGTS mensal 1 900,00 72,00"
]}];
assert.equal(parseFgtsDetalhe(nonDetail,7680).status,"UNVERIFIED");



// Simula a leitura por LINHAS VISUAIS de um PDF FGTS Digital girado 90°:
// cabeçalho fragmentado em duas linhas, 11=mensal, 12=13º e totais ao fim.
// Valores fictícios; reproduz a ESTRUTURA, nunca os dados do cliente.
const rotatedRows=[{
 page:4,lines:[
 "RELAÇÃO DE TIPOS DE VALOR",
 "ESTABELECIMENTO: 00.000.000/0000-00",
 "COMP. QTD. BASE REMUNERAÇÃO FGTS MENSAL FGTS RESCISÓRIO JUROS",
 "TIPO DE VALOR MULTA TOTAL",
 "APURAÇÃO TRABALHADORES TOTAL NA GUIA",
 "11/2025 11 - FGTS mensal 1 1.500,00 120,00 0,00 0,00 0,00 0,00 0,00 120,00",
 "11/2025 12 - FGTS 13° salário 1 100,00 8,00 0,00 0,00 0,00 0,00 0,00 8,00",
 "TOTAL FGTS 1.600,00 128,00 0,00 0,00 0,00 0,00 0,00 128,00"
 ]}];
const rotatedResult=parseFgtsDetalhe(rotatedRows,12800);
assert.equal(rotatedResult.status,"VERIFIED","Tabela do PDF girado, ordenada visualmente, deve permitir fechamento");
assert.equal(rotatedResult.totals.fgtsMensalGuiaCents,12000);
assert.equal(rotatedResult.totals.fgts13GuiaCents,800);



// Simulação de coordenadas de página girada 90°, a causa do falso alerta.
// Na origem, as colunas não compartilham Y. No viewport elas viram duas
// linhas de competência + uma linha total, como no PDF FGTS Digital.
const mockViewport={convertToViewportPoint:(x,y)=>[y,700-x]};
const mockItems=[];
const addVisualRow=(visualY,parts)=>{
 for(const [visualX,str] of parts){
  mockItems.push({str,transform:[1,0,0,1,700-visualY,visualX]});
 }
};
addVisualRow(110,[[250,"Relação de Tipos de Valor"]]);
addVisualRow(115,[[160,"Tipo de Valor"],[360,"Total"]]);
addVisualRow(131,[
 [10,"11/2025"],[110,"11 - FGTS mensal"],[250,"1"],
 [310,"1.500,00"],[390,"120,00"],[460,"0,00"],[510,"0,00"],[560,"0,00"],[610,"120,00"]]);
addVisualRow(143,[
 [10,"11/2025"],[110,"12 - FGTS 13° salário"],[250,"1"],
 [310,"100,00"],[390,"8,00"],[460,"0,00"],[510,"0,00"],[560,"0,00"],[610,"8,00"]]);
addVisualRow(154,[
 [225,"Total FGTS"],[310,"1.600,00"],[390,"128,00"],
 [460,"0,00"],[510,"0,00"],[560,"0,00"],[610,"128,00"]]);
const sortedRotated=groupPdfTextItems(mockItems,mockViewport);
assert.ok(sortedRotated.some(l=>/11\/2025 11 - FGTS mensal 1 1\.500,00 120,00/.test(l)),
 "Colunas do PDF girado devem formar linhas visuais");
const verifiedRotated=parseFgtsDetalhe([{page:4,lines:sortedRotated}],12800);
assert.equal(verifiedRotated.status,"VERIFIED",
 "Falso alerta de composição para PDF girado 90 graus");
assert.equal(verifiedRotated.totals.fgtsMensalGuiaCents,12000);
assert.equal(verifiedRotated.totals.fgts13GuiaCents,800);



// Cálculo documental CPP/GILRAT a partir de DARFs emitidos: não comprova
// pagamento. Valores fictícios e códigos iguais aos oficiais (1138/1646).
const normalDarf={page:1,lines:[
 "DOCUMENTO DE ARRECADAÇÃO DE RECEITAS FEDERAIS",
 "Novembro/2025 19/12/2025",
 "Código Denominação Principal Multa Juros Total",
 "1082 CONTR PREV DESCONTA SEGURADO-EMPREGADO/AVULSO 75,00 75,00",
 "1138 CONTRIB PREVIDENCIÁRIA EMPRESA/EMPREGADOR 200,00 200,00",
 "01 CP PATRONAL - EMPREGADOS/AVULSOS",
 "PA:11/2025 Vencimento:19/12/2025",
 "1646 CONTRIB PREV RISCO AMBIENTAL/APOSENT ESPECIAL 10,00 10,00",
 "01 CP PATRONAL - GILRAT AJUSTADO",
 "PA:11/2025 Vencimento:19/12/2025",
 "2910 OUTRAS ENTIDADES E FUNDOS 45,00 45,00",
 "Totais 330,00 330,00"
]};
const cppNormal=parseCppDarf([normalDarf],{year:2025,month:11});
assert.equal(cppNormal.status,"OK","DARF mensal deve identificar os dois códigos");
assert.deepEqual(cppNormal.totals,{
 cppEmpresaCents:20000,cppRatCents:1000,cppTotalCents:21000
},"INSS do empregado e terceiros não integram CPP+RAT");
assert.equal(parseCppDarf([normalDarf],{year:2025,month:12}).status,"NO_TOTAL",
 "Nunca considerar DARF de novembro na competência dezembro");
const annualDarf={page:1,lines:[
 "Documento de Arrecadação de Receitas Federais",
 "13º salário",
 "Período de Apuração 2025",
 "1082 CONTR PREV DESCONTA SEGURADO 18,75 18,75",
 "21 CP SEGURADOS - 13 SALÁRIO",
 "1138 CONTRIB PREVIDENCIÁRIA EMPRESA/EMPREGADOR 50,00 50,00",
 "21 CP PATRONAL - EMPREGADOS - 13 SALÁRIO",
 "1646 CONTRIB PREV RISCO AMBIENTAL/APOSENT ESPECIAL 2,50 2,50",
 "21 CP PATRONAL - GILRAT AJUSTADO - 13 SALÁRIO",
 "Totais 71,25 71,25"
]};
const cpp13=parseCppDarf([annualDarf],{year:2025,month:13});
assert.equal(cpp13.status,"OK","DARF anual de 13º deve ser aceito isoladamente");
assert.equal(cpp13.totals.cppEmpresaCents,5000);
assert.equal(cpp13.totals.cppRatCents,250);
assert.equal(cpp13.totals.cppTotalCents,5250);
assert.equal(parseCppDarf([annualDarf],{year:2025,month:11}).status,"NO_TOTAL",
 "Documento anual nunca deve ser confundido com DARF mensal");
const noRat=parseCppDarf([{page:1,lines:[
 "Novembro/2025","1138 CONTRIB PREVIDENCIÁRIA EMPRESA/EMPREGADOR 300,00 300,00"
]}],{year:2025,month:11});
assert.equal(noRat.status,"PARTIAL");
assert.equal(noRat.totals.cppRatCents,null,"RAT ausente não vira zero estimado");
assert.equal(noRat.totals.cppTotalCents,null,"Não totalizar patronal com RAT não identificado");
const annualPayroll={page:2,lines:[
 "IMAGEM DA FOLHA DE PAGAMENTO - TOTAIS - 2A. PARCELA 13.SAL/2025",
 "200 2A. PARCELA 13. SALARIO 3,00 250,00 C",
 "973 DESCONTO DA 1A.PARCELA 0,00 83,33 D",
 "TOTAL DE VENCIMENTOS 250,00",
 "TOTAL DE DESCONTOS 102,08",
 "BASE DE CALCULO INSS EMPR 250,00",
 "BASE DE CALCULO FGTS 166,67",
 "VALOR DO FGTS DO MES 13,33"
]};
const annualSalary=parseFolha13([annualPayroll],2025);
assert.equal(annualSalary.status,"OK");
assert.equal(annualSalary.totals.decimo13BrutoCents,25000,
 "Valor integral bruto, não somente a segunda parcela líquida nem 1ª+2ª repetida");
assert.equal(parseFolha13([annualPayroll],2026).status,"NO_TOTAL","Ano da folha anual deve coincidir");
assert.equal(parseFolha13([{page:1,lines:["TOTAL DE VENCIMENTOS 250,00"]}],2025).status,"NO_TOTAL",
 "Não confundir folha normal com folha anual de 13º");



// Regressão dos PDFs DARF: em certas guias a linha do código/descrição
// está 2 pontos acima das colunas PRINCIPAL/TOTAL; o agrupamento PDF.js
// devolve dois textos em linhas diferentes, embora na página pareçam uma linha.
const brokenDarf={page:1,lines:[
 "Documento de Arrecadação de Receitas Federais",
 "Novembro/2025 19/12/2025",
 "Código Denominação Principal Multa Juros Total",
 "1082 CONTR PREV DESCONTA SEGURADO-EMPREGADO/AVULSO",
 "75,00 75,00",
 "01 CP SEGURADOS - EMPREGADOS",
 "PA:11/2025 Vencimento:19/12/2025",
 "1138 CONTRIB PREVIDENCIÁRIA EMPRESA/EMPREGADOR",
 "200,00 200,00",
 "01 CP PATRONAL - EMPREGADOS/AVULSOS",
 "PA:11/2025 Vencimento:19/12/2025",
 "1646 CONTRIB PREV RISCO AMBIENTAL/APOSENT ESPECIAL",
 "10,00 10,00",
 "01 CP PATRONAL - GILRAT AJUSTADO",
 "PA:11/2025 Vencimento:19/12/2025",
 "Totais 285,00 285,00"
]};
const brokenParsed=parseCppDarf([brokenDarf],{year:2025,month:11});
assert.equal(brokenParsed.status,"OK","Não perder CPP se o código e o valor estiverem em linhas distintas");
assert.deepEqual(brokenParsed.totals,{cppEmpresaCents:20000,cppRatCents:1000,cppTotalCents:21000});
const broken13={page:1,lines:[
 "Documento de Arrecadação de Receitas Federais",
 "13º salário 2025",
 "1082 CONTR PREV DESCONTA SEGURADO",
 "18,75 18,75",
 "21 CP SEGURADOS - EMPREGADOS/AVULSOS - 13 SALÁRIO",
 "1138 CONTRIB PREVIDENCIÁRIA EMPRESA/EMPREGADOR",
 "50,00 50,00",
 "21 CP PATRONAL - EMPREGADOS/AVULSOS - 13 SALÁRIO",
 "1646 CONTRIB PREV RISCO AMBIENTAL/APOSENT ESPECIAL",
 "2,50 2,50",
 "21 CP PATRONAL - GILRAT AJUSTADO - 13 SALÁRIO",
 "Totais 71,25 71,25"
]};
const broken13Parsed=parseCppDarf([broken13],{year:2025,month:13});
assert.equal(broken13Parsed.status,"OK","No 13º os códigos também podem estar acima das quantias");
assert.deepEqual(broken13Parsed.totals,{cppEmpresaCents:5000,cppRatCents:250,cppTotalCents:5250});
assert.equal(parseCppDarf([broken13],{year:2025,month:12}).status,"NO_TOTAL",
 "DARF anual não pode contaminar a competência mensal");
const noAdjacentAmount=parseCppDarf([{page:1,lines:[
 "Novembro/2025",
 "1138 CONTRIB PREVIDENCIÁRIA EMPRESA/EMPREGADOR",
 "01 CP PATRONAL - EMPREGADOS",
 "PA:11/2025",
 "1646 CONTRIB PREV RISCO AMBIENTAL",
 "10,00 10,00"
]}],{year:2025,month:11});
assert.equal(noAdjacentAmount.status,"PARTIAL",
 "Nunca capturar o valor da linha 1646 como se fosse principal 1138");
assert.equal(noAdjacentAmount.totals.cppEmpresaCents,null);

console.log("FS12: testes de folha, recibos, FGTS, CPP e 13º concluídos (sem homologar critério fiscal).");
