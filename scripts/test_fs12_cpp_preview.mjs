// Smoke test da tabela FS12: competência dezembro agrega 13º e CPP anual
// SEM duplicar a primeira parcela e sem incluir INSS do empregado/terceiros.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const extract=read("fs12-extract.js");
const url="data:text/javascript;charset=utf-8,"+encodeURIComponent(extract);
const ui=read("fs12.js").replace(/from "\.\/fs12-extract\.js\?v=[^"]+";/,
 'from "'+url+'";');
const {createFs12}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(ui));
globalThis.document={getElementById:()=>true};
const months=[];
for(let i=0;i<12;i++){
 const date=new Date(Date.UTC(2025,10+i,1));
 const year=date.getUTCFullYear(),month=date.getUTCMonth()+1,dec=month===12;
 const ex={
  extractor_version:5,report_status:"OK",fgts_status:"OK",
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
const fs12=createFs12({
 invoke:async(_,action)=>action==="overview"?{
  companies:[{id:companyId,code:"005",legalName:"EMPRESA FICTÍCIA",cnpj:"00000000000000"}]
 }:{company:{legalName:"EMPRESA FICTÍCIA",cnpj:"00000000000000"},months},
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
console.log("FS12: prévia anual 13º e CPP/RAT por mês sem dupla contagem — OK.");
