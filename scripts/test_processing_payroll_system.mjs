import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../portal-processing.js",import.meta.url),"utf8");
const frontend=readFileSync(new URL("../portal.js",import.meta.url),"utf8");
const backend=readFileSync(new URL("../backend/functions/gav-processing-summary/index.ts",import.meta.url),"utf8");
const css=readFileSync(new URL("../portal-ui.css",import.meta.url),"utf8");
const {buildProcessingPage}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(source));
const months=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ","13º"];
const dummy=(id,checked)=>({
 id,code:checked?"101":"102",legalName:checked?"Empresa Alfa":"Empresa Beta",
 cnpj:"12345678000190",serviceKey:"FOLHA",serviceLabel:"Folha",
 payrollSystemGav:checked,status:"PENDENTE",reason:"Documentos pendentes",evidence:{},obligationExceptions:{}
});
const checkedId="00000000-0000-4000-8000-000000000001";
const uncheckedId="00000000-0000-4000-8000-000000000002";
const data={loaded:true,total:2,concluded:0,pending:2,companies:[
 dummy(checkedId,true),dummy(uncheckedId,false)
]};
const html=buildProcessingPage({
 data,officeLabel:()=>"Escritório de teste",officePicker:()=>"",
 processingYear:2026,processingMonth:11,filter:"all",M:months,
 esc:x=>String(x).replace(/&/g,"&amp;").replace(/"/g,"&quot;"),
 fmt:x=>x,title:(h,s)=>h+s
});
assert.ok(html.includes("Sistema<small>GAV Folha RH</small>"),"Cabeçalho visível na folha");
const checked=html.match(new RegExp("<input[^>]*data-gav-payroll-id=\\\""+checkedId+"\\\"[^>]*>"))?.[0];
const unchecked=html.match(new RegExp("<input[^>]*data-gav-payroll-id=\\\""+uncheckedId+"\\\"[^>]*>"))?.[0];
assert.ok(checked&&/\bchecked\b/.test(checked),"Empresa marcada continua marcada");
assert.ok(unchecked&&!/\bchecked\b/.test(unchecked),"Outra empresa permanece desmarcada");
assert.equal((html.match(/data-gav-payroll-id=/g)||[]).length,2,"Uma caixa por folha");
assert.ok(frontend.includes("setPayrollSystemGav"),"Evento de gravação conectado");
assert.ok(frontend.includes('input.disabled=true;'),"Evitar duplo clique durante gravação");
assert.ok(frontend.includes("input.checked=previous"),"Reverter visualmente erro de gravação");
assert.ok(backend.includes('body.action==="setPayrollSystemGav"'),"Rota específica no servidor");
assert.ok(backend.includes('.eq("service_key","FOLHA")'),"Validar escopo folha no servidor");
assert.ok(backend.includes('payrollSystemGav:c.payroll_system_gav===true'),"Devolver marcação gravada no resumo");
assert.ok(!/payrollSystemGav.*concluded=/.test(backend),"Marcador não altera cálculos de conclusão");
assert.ok(css.includes(".gav-process-gav-mark"),"Caixa com estilo compacto");
console.log("Processamento: Sistema GAV por empresa, renderização, autorização e reversão de erro — OK.");

const classifySource=backend.slice(backend.indexOf("function processingName("),backend.indexOf("// DARF mensal de parcelamento"));
const classify=new Function('function normalized(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g," ").trim()}\n'+classifySource+"\nreturn {evidence,payrollArtifactEvidence,processingInactivePeriod,contentEvidence};")();
for(const [file_name,month,want] of [["ReciboDCTFWEB 2ª PARC 13º 2026.pdf",13,"dctf"],["Recibo_DCTFWEB 13º SALARIO.pdf",13,"dctf"],["DARFINSS 2ª PARC 13º 2026.pdf",13,"darf"],["FGTS 2ª PARC 13º 2026.pdf",13,"fgts"],["RELATÓRIO FGTS 2ª PARC 13º 2026.pdf",13,null],["DeclaracaoCompleta_DCTFWEB 13º 2026.pdf",13,null],["ReciboDCTFWEB 112026.pdf",11,"dctf"],["ReciboDCTFWEB 102026.pdf",11,null]])assert.equal(classify.evidence({file_name,relative_path:"132026",mime_type:"application/pdf"},2026,month),want);
const annualMark=[{company_id:"x",service_key:"FOLHA",start_year:2026,start_month:13,end_year:null}];
assert.ok(classify.processingInactivePeriod(annualMark,"x","FOLHA",2026,13));
assert.equal(classify.processingInactivePeriod(annualMark,"x","FOLHA",2027,1),null);
assert.equal(classify.processingInactivePeriod(annualMark,"x","FOLHA",2026,12),null);
assert.equal(classify.contentEvidence("Recibo de Entrega da Declaração de Débitos e Créditos Tributários Federais - DCTFWeb CNPJ/CPF 19.870.395/0001-01 Período de apuração 2026",2026,13,"19870395000101"),"dctf");
assert.equal(classify.contentEvidence("Recibo de Entrega da Declaração de Débitos e Créditos Tributários Federais - DCTFWeb CNPJ/CPF 19.870.395/0001-01 Período de apuração 2026",2026,12,"19870395000101"),null);
console.log("Processamento: nomes concatenados, conteúdo e inatividade anual isolada — OK.");

assert.equal(classify.payrollArtifactEvidence({file_name:"Recibo DCTWEB 13º 2026.pdf",relative_path:"132026",mime_type:"application/pdf"},2026,13),null);
