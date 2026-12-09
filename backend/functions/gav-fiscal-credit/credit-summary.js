// Directly reads the official DCTFWeb Resumo de Créditos. No derived balance.
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
const digits=s=>String(s??"").replace(/\D/g,"");
const nameOk=name=>/\bRESUMO\s*(?:DE\s*)?CREDITOS\b/.test(norm(String(name).replace(/[_-]/g," ").replace(/CREDITOS(?=\d)/i,"CREDITOS ")));
export {nameOk};
export function parseCreditSummary(lines,{cnpj,year,month}){
 const text=norm(lines.join(" ")),fail=reason=>({status:"PENDENTE",reason});
 if(!/\bRESUMO DE CREDITOS\s*[-–]?\s*DCTF\s*WEB\b/.test(text))return fail("Resumo de Créditos não identificado.");
 const header=text.match(/\bCNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\s*\/?\s*\d{4}\s*-?\s*\d{2})(?!\d)/);
 if(!header||digits(header[1])!==cnpj)return fail("CNPJ divergente.");
 const p=month===13?String(year):"0?"+month+"\\s*/\\s*"+year;
 if(!new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s*:?\\s*"+p+"\\b").test(text))return fail("Competência divergente.");
 const rec=text.match(/\bNUMERO DO RECIBO\s*:?\s*(\d{10,})\b/);
 const when=text.match(/\bTRANSMISSAO\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}:\d{2}:\d{2})/);
 if(!rec||!when)return fail("Recibo ou transmissão não identificado.");
 if(!/VALOR INFORMADO\s*\/\s*IMPORTADO\s+VALOR VINCULADO A DEBITO\s+SALDO DISPONIVEL/.test(text))return fail("Colunas do resumo não identificadas.");
 const label=/\bRETENCAO\s+(?:DA\s+)?LEI\s+9\.?711\s*\/\s*98\s+OU\s+ADIANTAMENTO DE RETENCAO\b/g;
 const hits=[...text.matchAll(label)];
 if(hits.length!==1)return fail("Linha específica de retenção ausente ou ambígua.");
 const money="(\\d{1,3}(?:\\.\\d{3})+,\\d{2}|\\d+,\\d{2})";
 const amounts=text.slice(hits[0].index+hits[0][0].length).match(new RegExp("^\\s*"+money+"\\s+"+money+"\\s+"+money+"(?!\\d)"));
 if(!amounts)return fail("Valores da linha não identificados.");
 const v=amounts.slice(1).map(x=>Number(digits(x)));
 if(!v.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=999999999999))return fail("Valor inválido.");
 return {status:"OK",cnpj,year,month,reportedCents:v[0],linkedCents:v[1],balanceCents:v[2],receipt:rec[1],transmission:when[3]+"-"+when[2]+"-"+when[1]+"T"+when[4]};
}

export function readReceiptIdentity(lines,{cnpj,year,month}){
 const text=norm(lines.join(" "));
 if(!/RECIBO DE ENTREGA DA DECLARACAO/.test(text))return null;
 const header=text.match(/\bCNPJ(?:\s*\/\s*CPF)?\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\s*\/?\s*\d{4}\s*-?\s*\d{2})(?!\d)/);
 if(!header||digits(header[1])!==cnpj||!new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s*:?\\s*0?"+month+"\\s*/\\s*"+year+"\\b").test(text))return null;
 const rec=text.match(/\bN[º°O.]?\s*DO RECIBO DE ENTREGA\s*:?\s*(\d{10,})\b/);
 const when=text.match(/\bSERPRO\s+EM\s+(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}:\d{2}:\d{2})/);
 return rec&&when?{receipt:rec[1],transmission:when[3]+"-"+when[2]+"-"+when[1]+"T"+when[4]}:null;
}

export function parseDctfCompensations(lines,{cnpj,year,month}){
 const text=norm(lines.join(" ")),fail=reason=>({status:"PENDENTE",reason});
 if(!/\bDECLARACAO COMPLETA\s*[-–]?\s*DCTF\s*WEB\b/.test(text))return fail("Declaração completa não identificada.");
 const head=text.split(/DEBITO APURADO E CREDITO VINCULADO/)[0];
 const id=head.match(/\bCNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\s*\/?\s*\d{4}\s*-?\s*\d{2})(?!\d)/);
 if(!id||digits(id[1])!==cnpj||!new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s*:?\\s*0?"+month+"\\s*/\\s*"+year+"\\b").test(head))return fail("CNPJ ou competência divergente.");
 const rec=head.match(/\bNUMERO DO RECIBO\s*:?\s*(\d{10,})\b/),when=head.match(/\bTRANSMISSAO\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}:\d{2}:\d{2})/);
 if(!rec||!when)return fail("Recibo ou transmissão não identificado.");
 const money="(\\d{1,3}(?:\\.\\d{3})+,\\d{2}|\\d+,\\d{2})";
 const blocks=text.split(/DEBITO APURADO E CREDITO VINCULADO/).slice(1);
 if(!blocks.length)return fail("Blocos de débitos não identificados.");
 const totals=[],entries=new Map();
 for(const block of blocks){
  const cut=block.search(/\bCOMPENSACOES\b/),part=cut>=0?block.slice(0,cut):block;
  if(!/\bCODIGO DA RECEITA\s*:?\s*\d{4}\s*[-–]\s*\d{2}\b/.test(part)||!new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s+(?:DO\\s+)?DEBITO\\s*:?\\s*0?"+month+"\\s*/\\s*"+year+"\\b").test(part)||!new RegExp("\\bSALDO A PAGAR\\s*:?\\s*"+money).test(part))return fail("Bloco de débito incompleto.");
  const matches=[...part.matchAll(new RegExp("\\bCOMPENSACAO\\s*:\\s*"+money,"g"))];
  if(matches.length>1||(/\bCOMPENSACAO\b/.test(part)&&!matches.length))return fail("Compensação sem valor discriminado.");
  for(const m of matches)totals.push(Number(digits(m[1])));
 }
 const processPattern=new RegExp("\\bNUMERO DO PROCESSO\\s*:?\\s*(\\d{5}\\.\\d{5}\\.\\d{6}\\.\\d\\.\\d\\.\\d{2}-\\d{4})\\s+TIPO\\s*:?\\s*DCOMP\\s+VALOR\\s*:?\\s*"+money,"g");
 const sections=[...text.matchAll(processPattern)];
 for(const m of sections){
  const amount=Number(digits(m[2]));if(!Number.isSafeInteger(amount)||amount<=0||amount>999999999999)return fail("Valor DComp inválido.");
  if(entries.has(m[1]))return fail("Número de DComp repetido; conferir documento.");
  entries.set(m[1],amount);
 }
 const total=totals.reduce((a,b)=>a+b,0),listed=[...entries.values()].reduce((a,b)=>a+b,0);
 if(!Number.isSafeInteger(total)||total!==listed||totals.some(x=>x<=0)||(/\bCOMPENSACOES\b/.test(text)&&!sections.length))return fail("Valores de compensação e processos não conciliados.");
 return {status:"OK",cnpj,year,month,receipt:rec[1],transmission:when[3]+"-"+when[2]+"-"+when[1]+"T"+when[4],compensationCents:total,processes:[...entries].map(([number,amountCents])=>({number,amountCents}))};
}
