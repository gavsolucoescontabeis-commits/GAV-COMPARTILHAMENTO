import assert from "node:assert/strict";
import {parseCppDctf,parseFgts} from "../fs12-extract.js";
const pages=[{"page":1,"lines":["RELATÓRIO RESUMO DE DÉBITOS - DCTFWeb","Período de Apuração 08/2026 Número do Recibo","Débito Valor Original Créditos Vinculados Saldo Devedor","1138-01 CP PATRONAL - EMPREGADOS/AVULSOS 08/2026 1.275,63 1.275,63 0,00","1646-01 CP PATRONAL - GILRAT AJUSTADO 08/2026 382,68 382,68 0,00","2985-04 CPRB 08/2026 1.215,93 861,74 354,19"]}];
assert.equal(parseCppDctf(pages,{year:2026,month:8}).totals.cppTotalCents,165831);
assert.equal(parseCppDctf(pages,{year:2026,month:7}).status,"NO_TOTAL");
assert.equal(parseFgts([{lines:["Total FGTS: 448,05 0,00 0,00 24,78 472,83"]}]).totals.fgtsPrincipalCents,44805);
console.log("Casos de recuperação aprovados.");
