import assert from "node:assert/strict";
import {parseCompleteDarf,parseCppDarf} from "../fs12-extract.js";
const fixture=["Código Denominação Principal Multa Juros Total","Composição do Documento de Arrecadação","1082 CONTR PREV DESCONTA SEGURADO-EMPREGADO/AVULSO 364,71 364,71","01 CP SEGURADOS - EMPREGADOS/AVULSO","PA:10/2026 Vencimento:19/11/2026","Totais 364,71 364,71"];
const expected={year:2026,month:10};
assert.deepEqual(parseCppDarf([{lines:fixture}],expected).totals,{cppEmpresaCents:0,cppRatCents:0,cppTotalCents:0});
assert.equal(parseCompleteDarf([{lines:fixture.slice(0,-1)}],expected),null);
assert.equal(parseCompleteDarf([{lines:fixture}],{year:2026,month:9}),null);
assert.equal(parseCompleteDarf([{lines:fixture.map(l=>l.startsWith("Totais")?"Totais 400,00 400,00":l)}],expected),null);
console.log("DARF completo sem DCTFWeb e rejeição de guia incompleta ou divergente: OK");

// Layout SENDA real: código, principal e total podem cair em linhas separadas.
// Dados abaixo são sintéticos; nenhum CPF, CNPJ ou dado sigiloso de cliente.
const heading=["Composição do Documento de Arrecadação","Código Denominação Principal Multa Juros Total"];
const part=(code,description,values,sub="01",pa="10/2026")=>[code+" "+description,values,sub+" CP CONTRIBUICAO","PA:"+pa+" Vencimento:19/11/2026"];
const guide=(parts,totals)=>[{lines:[...heading,...parts.flat(),"Totais",totals,"SENDA Página 1/1"]}];
const check=(pages,values,period=expected)=>{
 const r=parseCppDarf(pages,period);assert.equal(r.status,"OK");assert.deepEqual(r.totals,values);
};
const zero={cppEmpresaCents:0,cppRatCents:0,cppTotalCents:0};
check(guide([part("1099","CP DESCONTADA SEGURADO","100,00 2,00 102,00")],"100,00 2,00 102,00"),zero);
check(guide([part("1082","CP SEGURADOS","100,00 100,00"),part("1138","CPP EMPRESA","200,00 200,00")],"300,00 300,00"),{cppEmpresaCents:20000,cppRatCents:0,cppTotalCents:20000});
check(guide([part("1646","RAT","25,00 25,00"),part("2910","OUTRAS ENTIDADES","50,00 50,00")],"75,00 75,00"),{cppEmpresaCents:0,cppRatCents:2500,cppTotalCents:2500});
check(guide([part("1138","CPP EMPRESA","100,00 100,00","01"),part("1138","CPP EMPRESA","50,00 50,00","04")],"150,00 150,00"),{cppEmpresaCents:15000,cppRatCents:0,cppTotalCents:15000});
check(guide([part("1082","CP SEGURADOS","100,00 100,00","21","2026")],"100,00 100,00"),zero,{year:2026,month:13});
assert.equal(parseCppDarf(guide([part("1099","CP SEGURADOS","100,00 100,00")],"101,00 101,00"),expected).status,"NO_TOTAL");
assert.equal(parseCppDarf([{lines:[...heading,...part("1099","CP SEGURADOS","100,00 100,00"),"Totais","SENDA Página 1/1"]}],expected).status,"NO_TOTAL");
assert.equal(parseCppDarf(guide([part("1099","CP SEGURADOS","100,00 100,00","01","09/2026")],"100,00 100,00"),expected).status,"NO_TOTAL");
console.log("FS12: DARF com total deslocado, segurados, multa, patronal sem RAT, RAT sem patronal, terceiros e 13º — OK");
