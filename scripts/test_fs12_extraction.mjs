// Testes sintéticos sem nomes, CPFs ou valores sigilosos dos clientes.
import {readFileSync} from "node:fs";
import {strict as assert} from "node:assert";
const file=readFileSync(new URL("../fs12-extract.js",import.meta.url),"utf8");
const {parseFolha,parseFgts,centsBR,parseDctf}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(file));

assert.equal(centsBR("1.234,56"),123456);
assert.equal(centsBR("121.202,39"),12120239);
assert.equal(centsBR("0,00"),0);
assert.equal(centsBR("texto"),null);

const folha=parseFolha([
 {page:1,lines:[
  "TOTAL DE VENCIMENTOS ...... 2.289,00 SALARIO LIQUIDO A RECEBER ...... 2.100,00",
  "BASE DE CALCULO FGTS ...... 2.289,00",
  "TOTAL DE VENCIMENTOS 39.474,90",
  "SALARIO LIQUIDO A RECEBER 32.971,07",
  "BASE DE CALCULO INSS EMPR 34.363,61",
  "BASE DE CALCULO FGTS 31.988,47",
  "VALOR DO FGTS DO MES 2.559,06"
 ]},
 {page:18,lines:[
  "TOTAL DE VENCIMENTOS ...... 3.238,00 SALARIO LIQUIDO A RECEBER ...... 2.960,86",
  "TOTAL DE VENCIMENTOS 121.202,39",
  "SALARIO LIQUIDO A RECEBER 84.076,91",
  "BASE DE CALCULO INSS EMPR 91.628,65",
  "BASE DE CALCULO INSS FUNC 88.195,15",
  "BASE DE CALCULO FGTS 89.253,51",
  "VALOR DO FGTS DO MES 7.140,22"
 ]}]);
assert.equal(folha.status,"OK");
assert.equal(folha.totals.vencimentosCents,12120239,"Usar resumo final, nunca somar funcionários ou centros de custo");
assert.equal(folha.totals.baseFgtsCents,8925351);
assert.equal(folha.totals.baseInssEmpCents,9162865);
assert.equal(folha.totals.fgtsCalculadoCents,714022);
assert.equal(folha.page,18);

const fgts=parseFgts([{page:1,lines:[
 "Total FGTS: 2.674,61 0,00 0,00 0,00 2.674,61",
 "Total da Guia: 2.674,61",
 "Pague com PIX"
]}]);
assert.equal(fgts.status,"OK");
assert.equal(fgts.totals.fgtsGuiaCents,267461);

const fgtsMissing=parseFgts([{page:1,lines:["Relatório FGTS sem guia"]}]);
assert.equal(fgtsMissing.status,"NO_TOTAL");

const noTotal=parseFolha([{page:1,lines:["RECIBO INDIVIDUAL", "BASE FGTS 100,00"]}]);
assert.equal(noTotal.status,"NO_TOTAL");

const dctf=parseDctf([{page:1,lines:[
 "1138-01 CP PATRONAL EMPREGADOS 10/2026 3.667,17 3.667,17 0,00",
 "1099-01 CP SEGURADOS 10/2026 177,41 177,41 0,00"
]}]);
assert.equal(dctf.codes.length,1,"Segurados não são contribuição patronal");
assert.equal(dctf.codes[0].debitCents,366717);

console.log("FS12: testes de extração concluídos (sem aprovar critério fiscal).");
