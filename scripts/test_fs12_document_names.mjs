import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const fs=readFileSync(new URL("../backend/functions/gav-fs12/index.ts",import.meta.url),"utf8");
const processing=readFileSync(new URL("../backend/functions/gav-processing-summary/index.ts",import.meta.url),"utf8");
const chunk=(source,start,end)=>source.slice(source.indexOf(start),source.indexOf(end));
const js=s=>s.replace(/:unknown\b|:any\b|:number\b|:string\b/g,"").replace(/\):(?:"[^"]+"\|)*"[^"]+"\|null\s*\{/g,"){");
const classify=new Function(js(chunk(fs,"function normalize(","// Classify annual documents"))+"\nreturn kind;")();
const processingClassify=new Function(js(chunk(processing,"function normalized(","function evidence("))+js(chunk(processing,"function payrollArtifactEvidence(","// DARF mensal"))+"\nreturn payrollArtifactEvidence;")();
const doc=name=>({file_name:name,relative_path:"082026",mime_type:"application/pdf",category:"FOLHA",month:8,year:2026});
const cases=[
 ["RELATÓRIO FOLHA 082026.pdf","report","payrollReport"],
 ["RELATÓRIOS FOLHA 082026.pdf","report","payrollReport"],
 ["RELATORIOS FOLHA 082026.pdf","report","payrollReport"],
 ["relatorio folha 082026.pdf","report","payrollReport"],
 ["RECIBO 082026.pdf","receipt","payrollReceipt"],
 ["RECIBOS 082026.pdf","receipt","payrollReceipt"],
 ["RECIBOS BATISTA 082026.pdf","receipt","payrollReceipt"],
 ["RECIBOS VALE ALIMENTAÇÃO 082026.pdf",null,null],
 ["RECIBOS VALE TRANSPORTE 082026.pdf",null,null],
 ["RECIBOS 092026.pdf",null,null],
 ["RELATÓRIOS FOLHA 092026.pdf",null,null],
 ["RECIBOS DCTF WEB 082026.pdf","dctf",null],
 ["RELATÓRIOS FGTS 082026.pdf","fgtsDetail",null],
 ["FGTS 082026.pdf","fgts",null],
 ["RELATÓRIO CONSIGNADO FGTS 082026.pdf",null,null]
];
for(const [name,expected,other] of cases){
 assert.equal(classify(doc(name)),expected,name+" (FS12)");
 assert.equal(processingClassify(doc(name),2026,8),other,name+" (Processamento)");
}
assert.equal(classify({...doc("RECIBOS 082026.pdf"),relative_path:"082026/FER"}),null);
console.log("16 casos de classificação aprovados em FS12 e Processamento.");
