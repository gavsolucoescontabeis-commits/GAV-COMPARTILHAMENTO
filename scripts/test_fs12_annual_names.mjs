import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseFolha13} from "../fs12-extract.js";
const src=readFileSync(new URL("../backend/functions/gav-fs12/index.ts",import.meta.url),"utf8");
const code=src.slice(src.indexOf("function normalize("),src.indexOf("function kind("))+src.slice(src.indexOf("// Classify annual documents"),src.indexOf("// Explicit payroll inactivity"));
const classify=new Function(code.replace(/:unknown\b|:any\b/g,"")+"\nreturn annualKind;")();
for(const [name,month,expected] of [["RELATÓRIO 2ª PARC 13º 2025.pdf",11,"annual13Report"],["RELATÓRIO 2ª PARC 13º 2025.pdf",13,"annual13Report"],["RELATÓRIOS FOLHA 13º 2025.pdf",12,"annual13Report"],["RELATÓRIO 1ª PARC 13º 2025.pdf",13,null],["RELATÓRIO FOLHA 112025.pdf",11,null],["RELATÓRIO FGTS 13º 2025.pdf",13,null],["DARF INSS 13º2025.pdf",11,"annual13Darf"],["DARF INSS 112025.pdf",11,null],["RELATÓRIO 2ª PARC 13º 2026.pdf",11,null]])assert.equal(classify({file_name:name,relative_path:"X2025/"+month+"2025",year:2025,month,mime_type:"application/pdf"}),expected,name);
assert.equal(parseFolha13([{"page":1,"lines":["IMAGEM DA FOLHA DE PAGAMENTO - 2a. PARCELA 13.SAL/2025","TOTAL DE VENCIMENTOS 7.218,50","BASE DE CALCULO FGTS 4.331,11","VALOR DO FGTS DO MES 346,43"]}],2025).totals.decimo13BrutoCents,721850);
console.log("10 casos anuais aprovados");
