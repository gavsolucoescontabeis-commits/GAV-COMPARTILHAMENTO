import assert from "node:assert/strict";
import {parseCompleteDarf,parseCppDarf} from "../fs12-extract.js";
const fixture=["Código Denominação Principal Multa Juros Total","Composição do Documento de Arrecadação","1082 CONTR PREV DESCONTA SEGURADO-EMPREGADO/AVULSO 364,71 364,71","01 CP SEGURADOS - EMPREGADOS/AVULSO","PA:10/2026 Vencimento:19/11/2026","Totais 364,71 364,71"];
const expected={year:2026,month:10};
assert.deepEqual(parseCppDarf([{lines:fixture}],expected).totals,{cppEmpresaCents:0,cppRatCents:0,cppTotalCents:0});
assert.equal(parseCompleteDarf([{lines:fixture.slice(0,-1)}],expected),null);
assert.equal(parseCompleteDarf([{lines:fixture}],{year:2026,month:9}),null);
assert.equal(parseCompleteDarf([{lines:fixture.map(l=>l.startsWith("Totais")?"Totais 400,00 400,00":l)}],expected),null);
console.log("DARF completo sem DCTFWeb e rejeição de guia incompleta ou divergente: OK");
