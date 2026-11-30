// Testes sintéticos sem nomes, CPFs ou valores sigilosos dos clientes.
import {readFileSync} from "node:fs";
import {strict as assert} from "node:assert";
const file=readFileSync(new URL("../fs12-extract.js",import.meta.url),"utf8");
const {parseFolha,parseFgts,centsBR,parseDctf}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(file));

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

console.log("FS12: testes de extração concluídos (sem aprovar critério fiscal).");
