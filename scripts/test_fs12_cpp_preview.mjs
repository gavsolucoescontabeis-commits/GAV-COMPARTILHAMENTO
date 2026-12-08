// Smoke test da tabela FS12: competência dezembro agrega 13º e CPP anual
// SEM duplicar a primeira parcela e sem incluir INSS do empregado/terceiros.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const extract=read("fs12-extract.js");
const url="data:text/javascript;charset=utf-8,"+encodeURIComponent(extract);
const formula="data:text/javascript;charset=utf-8,"+encodeURIComponent(read("fs12-formula.js"));
const ui=read("fs12.js").replace(/from "\.\/fs12-extract\.js\?v=[^"]+";/,
 'from "'+url+'";').replace(/from "\.\/fs12-formula\.js\?v=[^"]+";/,
 'from "'+formula+'";');
const {createFs12}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(ui));
globalThis.document={getElementById:()=>true};
const months=[];
for(let i=0;i<12;i++){
 const date=new Date(Date.UTC(2025,10+i,1));
 const year=date.getUTCFullYear(),month=date.getUTCMonth()+1,dec=month===12;
 const ex={
  extractor_version:6,report_status:"OK",fgts_status:"OK",
  report_totals:{vencimentosCents:100000,fgtsCalculadoCents:8000},
  fgts_totals:{fgtsGuiaCents:8000},
  report_sources:[],fgts_detail_status:"NO_FILE",
  cpp_darf_status:"OK",
  cpp_darf_totals:{cppEmpresaCents:20000,cppRatCents:1000,cppTotalCents:21000},
  decimo13_status:dec?"OK":"NO_FILE",
  decimo13_totals:dec?{decimo13BrutoCents:25000}:{},
  cpp_13_status:dec?"OK":"NO_FILE",
  cpp_13_totals:dec?{cppEmpresaCents:5000,cppRatCents:250,cppTotalCents:5250}:{},
 };
 months.push({year,month,documents:{
  report:[],receipt:[],fgts:[],fgtsDetail:[],darf:[],
  annual13Report:[],annual13Darf:[],additional13:[]
 },extraction:ex});
}
const officeId="11111111-1111-4111-8111-111111111111";
const companyId="22222222-2222-4222-8222-222222222222";
let savedExpression=null;
const fs12=createFs12({
 now:()=>new Date("2026-11-30T15:00:00Z"),
 invoke:async(_,action,payload)=>{
  if(action==="overview")return {
   companies:[{id:companyId,code:"005",legalName:"EMPRESA FICTÍCIA",cnpj:"00000000000000"}]
  };
  if(action==="saveFormula"){
   assert.equal(payload.pa,"2026-11");
   assert.equal(payload.companyId,companyId);
   savedExpression=payload.expression;
   return {ok:true,expression:savedExpression};
  }
  if(action==="company")return {company:{legalName:"EMPRESA FICTÍCIA",cnpj:"00000000000000"},
   months,formula:savedExpression};
  throw Error("Ação inesperada: "+action);
 },
 esc:x=>String(x).replace(/&/g,"&amp;").replace(/"/g,"&quot;"),
 context:()=>({offices:[{id:officeId,display_name:"REL GAV"}],officeId,admin:true}),
 refresh:()=>{},toast:()=>{}
});
await fs12.load();
const html=fs12.page();
const november=html.match(/<tr><td><strong>NOV\/2025<\/strong>[\s\S]*?<\/tr>/)?.[0];
const december=html.match(/<tr><td><strong>DEZ\/2025<\/strong>[\s\S]*?<\/tr>/)?.[0];
assert.ok(november&&december,"Duas competências devem ser exibidas");
assert.ok(november.includes("R$&nbsp;")||november.includes("R$"),"Valores em reais");
assert.ok(december.includes("1.250,00"),"Dezembro com salário mensal + 13º bruto integral");
assert.ok(december.includes("250,00"),"Parte empresa mensal+anual: 200+50");
assert.ok(december.includes("12,50"),"RAT mensal+anual: 10+2,50");
assert.ok(december.includes("52,50"),"CPP anual de 13º identificada como parte do total");
assert.ok(december.includes("262,50"),"Total CPP empresa+RAT, incluindo 13º uma única vez");
assert.ok(november.includes("210,00"),"Novembro não deve receber CPP da folha anual do 13º");
assert.ok(!november.includes("262,50"),"Anual não pode contaminar novembro");
assert.ok(!html.includes("Levantamento documental, não PGDAS-D definitivo"),
 "Não mostrar aviso fiscal repetitivo");
assert.ok(!html.includes("<strong>Fontes:</strong>"),
 "Não mostrar rodapé explicativo de fontes");
assert.ok(!html.includes("<th>FS12 final</th>"),
 "Remover coluna final sem valores");


// Layout solicitado: 13 colunas, sem a conferência FGTS, base INSS de
// recibos e FGTS calculado. A operação interna da extração não muda.
const table=html.match(/<table>[\s\S]*?<\/table>/)?.[0];
assert.ok(table,"Tabela de 12 competências renderizada");
const thead=table.match(/<thead>[\s\S]*?<\/thead>/)?.[0]||"";
assert.equal((thead.match(/<th>/g)||[]).length,14,"Tabela deve ter 14 colunas");
for(const heading of ["Competência","Vencimentos mensais","13º integral (dez.)",
 "Total vencimentos + 13º","Base FGTS","Base INSS empresa",
 "FGTS mensal","FGTS 13º","FGTS total","CPP empresa","RAT","CPP 13º","CPP total",
 "Total PGDAS-D"]){
 assert.ok(thead.includes("<th>"+heading+"</th>"),"Coluna exigida: "+heading);
}
for(const removed of ["INSS (base dos recibos)","FGTS calculado",
 "Conferência FGTS","FS12 final","FGTS mensal na guia"]){
 assert.ok(!thead.includes(removed),"Coluna removida da tabela: "+removed);
}
assert.equal((november.match(/<td\b/g)||[]).length,14,"Novembro alinhado aos cabeçalhos");
assert.equal((december.match(/<td\b/g)||[]).length,14,"Dezembro alinhado aos cabeçalhos");
const total=table.match(/<tr class="fs12-total">[\s\S]*?<\/tr>/)?.[0];
assert.equal((total?.match(/<td\b/g)||[]).length,14,"Total alinhado aos cabeçalhos");
assert.ok(november.includes("1.290,00"),"PGDAS padrão: 1000 + 80 FGTS + 210 CPP");
assert.ok(december.includes("1.592,50"),"PGDAS padrão dezembro inclui 13º e CPP do 13º");
assert.ok(total.includes("15.782,50"),"PGDAS dos 12 meses segue a fórmula");
const compact=ui.match(/min-width:(\d+)px;table-layout:fixed/)?.[1];
assert.ok(compact&&Number(compact)<=1300,"Diminuir a rolagem horizontal");
assert.ok(ui.includes("tr.fs12-total td small{display:block;"),"Contagem de competências em linha separada para não sobrepor os totais");
assert.ok(ui.includes("td:first-child{text-align:left;width:74px"),
 "Coluna Competência deve ficar compacta");
assert.ok(total?.includes("<span>TOTAL</span><span>12 MESES</span>"),
 "Total dos 12 meses deve aparecer em duas linhas, TOTAL / 12 MESES");
assert.ok(ui.includes("tr.fs12-total td{")&&ui.includes("border-left:1px solid #b0c3cf"),
 "Linha total deve ter divisórias verticais por coluna");
assert.ok(ui.includes("tr.fs12-total td:nth-child(10)")&&ui.includes("border-left:2px solid #55758b"),
 "Grupos de colunas devem ter separadores reforçados");
assert.ok(!ui.includes("thead th:nth-child(2)")&&!ui.includes("tbody td:nth-child(2)"),
 "Nenhuma divisória vertical nas competências e no cabeçalho");
// A exportação CSV também precisa ter o MESMO número de colunas.
let blobExport=null,csvClick=null;
const prevDocument=globalThis.document;
const create=URL.createObjectURL,revoke=URL.revokeObjectURL;
const oldTimeout=globalThis.setTimeout;
try{
 URL.createObjectURL=(blob)=>{blobExport=blob;return "blob:test-fs12"};
 URL.revokeObjectURL=()=>{};
 globalThis.setTimeout=()=>0;
 globalThis.document={
  getElementById:()=>true,
  createElement:()=>({href:"",download:"",click:()=>{},remove:()=>{}}),
  body:{appendChild:()=>{}}
 };
 fs12.attach({
  querySelector:()=>null,
  querySelectorAll:()=>[{dataset:{fs:"csv"},addEventListener:(_,cb)=>{csvClick=cb}}]
 });
 assert.equal(typeof csvClick,"function","Exportação CSV conectada");
 csvClick();
 assert.ok(blobExport,"Exportação gerou arquivo");
 const csvText=await blobExport.text();
 const csvRows=csvText.trim().replace(/^\uFEFF/,"").split("\r\n")
  .map(x=>x.split(";"));
 assert.equal(csvRows.length,14,"CSV com cabeçalho, 12 competências e total");
 assert.ok(csvRows.every(row=>row.length===14),"CSV deve ter 14 colunas em todas as linhas");
assert.ok(csvRows[0].at(-1).includes("Total PGDAS-D"),"Total PGDAS-D no CSV");
assert.ok(csvRows.at(-1).at(-1).includes("15782,50"),"Total PGDAS-D calculado na exportação");
 assert.ok(csvRows[0].join(" ").includes("FGTS mensal (R$)"),"Coluna FGTS mensal no CSV");
 assert.ok(!csvRows[0].join(" ").includes("FGTS calculado"),"CSV sem FGTS calculado");
 assert.ok(!csvRows[0].join(" ").includes("Base INSS recibos"),"CSV sem base dos recibos");
}finally{
 URL.createObjectURL=create;URL.revokeObjectURL=revoke;
 globalThis.setTimeout=oldTimeout;globalThis.document=prevDocument;
}



// Configuração personalizável e persistida por usuário/empresa/PA (mock da API):
// botão Configurar -> campo manual -> Salvar -> recarregar a empresa.
let openFormula,saveFormula,manualChange;
fs12.attach({
 querySelector:selector=>selector==="#fs12-formula-input"?
  {addEventListener:(_event,fn)=>{manualChange=fn;}}:null,
 querySelectorAll:selector=>selector==="[data-fs]"?[
  {dataset:{fs:"formula"},addEventListener:(_event,fn)=>{openFormula=fn;}},
  {dataset:{fs:"save-formula"},addEventListener:(_event,fn)=>{saveFormula=fn;}}
 ]:[]
});
assert.equal(typeof openFormula,"function");
openFormula();
const formulaPanel=fs12.page();
assert.ok(formulaPanel.includes('id="fs12-formula-input"'));
assert.ok(formulaPanel.includes("TOTAL_VENCIMENTOS + FGTS_TOTAL + CPP_TOTAL"));
assert.equal(typeof manualChange,"function");
manualChange({target:{value:"CPP_EMPRESA + RAT"}});
saveFormula();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(savedExpression,"CPP_EMPRESA + RAT","Fórmula personalizada persistida no servidor");
const pgdasUi=fs12.page();
assert.ok(pgdasUi.includes("2.572,50"),"Novo total calcula 12xCPP mensal + CPP13");
await fs12.load();
assert.ok(fs12.page().includes("2.572,50"),"Fórmula persiste ao recarregar o período/empresa");

console.log("FS12: prévia anual 13º e CPP/RAT por mês sem dupla contagem — OK.");


// Impressão: usa a empresa, apuração e fórmula efetivamente carregadas.
let printClick,reportHtml="",printCalls=0,closeCalls=0;
const printEvents={};
const prevWindow=globalThis.window;
try{
 globalThis.window={open:()=>({opener:{},document:{
  open:()=>{},write:html=>{reportHtml=html;},close:()=>{},
  getElementById:id=>({addEventListener:(_event,fn)=>{printEvents[id]=fn;}})
 },focus:()=>{},print:()=>{printCalls++;},close:()=>{closeCalls++;}})};
 fs12.attach({querySelector:()=>null,querySelectorAll:sel=>sel==="[data-fs]"?[{
  dataset:{fs:"print"},addEventListener:(_event,fn)=>{printClick=fn;}
 }]:[]});
 assert.equal(typeof printClick,"function");
 assert.ok(fs12.page().includes('data-fs="print"'));
 printClick();
 assert.ok(reportHtml.includes("@page{size:A4 landscape"));
 assert.ok(reportHtml.includes("EMPRESA FICTÍCIA"));
 assert.ok(reportHtml.includes("CPP_EMPRESA + RAT"));
 assert.ok(reportHtml.includes("2.572,50"),"Impressão utiliza a fórmula salva");
 assert.ok(reportHtml.includes("NOV/2025 a OUT/2026"));
 assert.ok(reportHtml.includes("11/2026"));
 assert.ok(!reportHtml.includes("Reprocessar valores dos 12 meses"));
 assert.ok(reportHtml.includes("Imprimir / Salvar PDF"));
 assert.equal((reportHtml.match(/<thead><tr>[\s\S]*?<\/tr><\/thead>/)?.[0].match(/<th>/g)||[]).length,14);
 printEvents["fs12-print-confirm"]();
 assert.equal(printCalls,1);
 printEvents["fs12-print-close"]();
 assert.equal(closeCalls,1);
}finally{globalThis.window=prevWindow;}
console.log("FS12: impressão isolada, período, fórmula e comandos de impressão — OK.");

const {fs12FgtsNotDue,fs12PendingReasons,buildFs12PrintDocument}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(ui));
const pro={month:10,extraction:{report_status:"OK",report_totals:{vencimentosCents:847555,baseFgtsCents:0,fgtsCalculadoCents:0},fgts_status:"NO_FILE"},documents:{}};
assert.equal(fs12FgtsNotDue(pro),true);
assert.equal(fs12PendingReasons(pro,["FGTS_TOTAL","FGTS_MENSAL","FGTS_13"]).length,0);
assert.equal(fs12FgtsNotDue({...pro,extraction:{}}),false);
assert.equal(fs12FgtsNotDue({...pro,documents:{fgts:[{}]}}),false);
assert.equal(fs12FgtsNotDue({...pro,extraction:{...pro.extraction,report_totals:{vencimentosCents:614883,baseFgtsCents:174983,fgtsCalculadoCents:13998}}}),false);
const fakeRows=[{month:12,label:"DEZ/2025",values:{pgdas:null},issues:[{reason:"Motivo interno"}]}];
assert.ok(!buildFs12PrintDocument({rows:fakeRows}).includes("Motivo interno"));
const summary=buildFs12PrintDocument({pa:"2026-12",mode:"totals",totals:{pgdas:{sum:1578250,count:12}}});
assert.ok(summary.includes("A4 portrait")&&summary.includes("15.782,50")&&summary.includes("<th>Competência</th>"));
assert.ok(buildFs12PrintDocument({mode:"totals",totals:{pgdas:{sum:500000,count:11}}}).includes("Não concluído"));
console.log("FS12: impressão resumida e FGTS zero documental — OK.");

assert.equal(fs12PendingReasons({noMovement:true},["TOTAL_VENCIMENTOS","FGTS_TOTAL","CPP_TOTAL"]).length,0);
const monthRows=Array.from({length:12},(_,n)=>({label:"MÊS "+(n+1),month:n+1,values:{pgdas:n===0?0:100000}}));
const monthPrint=buildFs12PrintDocument({rows:monthRows,mode:"totals",pa:"2026-12",totals:{pgdas:{sum:1100000,count:12}}});
assert.ok(monthPrint.includes("MÊS 12")&&monthPrint.includes("11.000,00")&&monthPrint.includes("Resumo dos 12 meses")&&monthPrint.includes("Total PGDAS-D (R$)"));
console.log("FS12: impressão mensal PGDAS-D e supressão de pendências sem movimento — OK.");

const {fs12PendingGroups,fs12GroupHasDocs}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(ui));
const full={report_status:"OK",report_totals:{vencimentosCents:100000,baseFgtsCents:100000,baseInssEmpCents:100000,fgtsCalculadoCents:8000},fgts_status:"OK",fgts_totals:{fgtsGuiaCents:8000},fgts_detail_status:"VERIFIED",fgts_detail_totals:{fgtsMensalGuiaCents:8000,fgts13GuiaCents:0},cpp_darf_status:"OK",cpp_darf_totals:{cppEmpresaCents:0,cppRatCents:0,cppTotalCents:0}};
assert.deepEqual(fs12PendingGroups({month:1,extraction:full}),[]);
assert.deepEqual(fs12PendingGroups({month:1,noMovement:true}),[]);
const only13={month:12,extraction:{...full,cpp_13_status:"OK",cpp_13_totals:{cppEmpresaCents:0,cppRatCents:0,cppTotalCents:0},decimo13_status:"NO_FILE"},documents:{annual13Report:[{}]}};
assert.deepEqual(fs12PendingGroups(only13),["annual"]);
assert.equal(fs12GroupHasDocs(only13,"annual"),true);
assert.equal(fs12GroupHasDocs(only13,"report"),false);
console.log("FS12: atualização manual restrita a grupos pendentes — OK.");

const extraMonth={...months[0],year:2025,month:10,inFactorR:false,extraction:{...months[0].extraction,report_totals:{vencimentosCents:999999},cpp_darf_totals:{cppEmpresaCents:999999,cppRatCents:0,cppTotalCents:999999}}};
months.unshift(extraMonth);
await fs12.load();
const thirteen=fs12.page();
assert.ok(thirteen.includes("OUT/2025")&&thirteen.includes("Mês adicional de consulta"));
assert.ok(thirteen.match(/<tr class="fs12-total">[\s\S]*?<\/tr>/)?.[0].includes("2.572,50"),"Mês adicional não entra na soma dos doze meses");
const extraPrint=buildFs12PrintDocument({mode:"totals",pa:"2026-12",rows:[{label:"NOV/2025",month:11,inFactorR:false,values:{pgdas:999999}},...monthRows],totals:{pgdas:{sum:1100000,count:12}}});
assert.ok(extraPrint.includes("NOV/2025 *")&&extraPrint.includes("12/12")&&extraPrint.includes("não integra o total"));
console.log("FS12: 13 competências para consulta e 12 para o Fator R — OK.");

const {readFs12Row}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(ui));
const sharedRow=await readFs12Row({m:{year:2026,month:10,extraction:{report_status:"OK",report_totals:{vencimentosCents:12345},report_source_kind:"REPORT",report_sources:[{id:"old"}],report_document_id:"old"},documents:{darf:[{id:"darf",name:"DARF INSS 102026.pdf"}]}},groups:["cpp"],targetCompany:companyId,isDriveFailure:()=>false,readPages:async(id,type)=>{assert.equal(id,"darf");assert.equal(type,"darf");return [{lines:["Código Denominação Principal Multa Juros Total","Composição do Documento de Arrecadação","1082 CONTR PREV DESCONTA SEGURADO-EMPREGADO/AVULSO 364,71 364,71","01 CP SEGURADOS - EMPREGADOS/AVULSO","PA:10/2026 Vencimento:19/11/2026","Totais 364,71 364,71"]}]}});
assert.equal(sharedRow.cppDarfStatus,"OK");
assert.equal(sharedRow.cppDarfTotals.cppTotalCents,0);
assert.equal(sharedRow.reportTotals.vencimentosCents,12345);
assert.deepEqual(sharedRow.processedGroups,["cpp"]);
console.log("FS12: leitor compartilhado pelo portal e servidor — OK.");
