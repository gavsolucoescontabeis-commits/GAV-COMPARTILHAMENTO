/* GAV: leitura independente do Fator R. Valores em centavos.
 * Apenas declaração completa transmitida; nunca inferir retenção pelo DARF.
 * Nenhum dado de cliente ou credencial é incluído neste módulo.
 */
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
const digits=s=>String(s??"").replace(/\D/g,"");
const moneyPattern="(?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2}";
const cents=s=>{if(!new RegExp("^"+moneyPattern+"$").test(s||""))return null;const n=Number(s.replace(/\D/g,""));return Number.isSafeInteger(n)&&n>=0&&n<=999999999999?n:null;};
const values=(s,re)=>[...s.matchAll(re)];
const moneyAt=(s,label)=>{const m=values(s,new RegExp(label+"\\s*:?\\s*(?:R\\$\\s*)?("+moneyPattern+")(?!\\d)","g"));return m.length===1?cents(m[0][1]):null;};
export function parseDctfRetention(pages,{cnpj,year,month}={}){
 const expected=digits(cnpj),y=Number(year),m=Number(month),annual=m===13;
 const fail=reason=>({status:"PENDENTE",reason,cnpj:expected,year:y,month:m});
 if(!/^\d{14}$/.test(expected)||!Number.isInteger(y)||y<2021||y>2100||!Number.isInteger(m)||m<1||m>13)return fail("CNPJ ou competência inválida.");
 const text=norm((pages||[]).flatMap(p=>p.lines||[]).join(" "));
 if(!/\bDECLARACAO COMPLETA\s*[-–]?\s*DCTF\s*WEB\b/.test(text))return fail("Declaração completa DCTFWeb não identificada.");
 const anchor=/DEBITO APURADO\s+E\s+CREDITO VINCULADO/;
 const cut=text.search(anchor);
 if(cut<0)return fail("Blocos de débitos não localizados; não presumir retenção zero.");
 const head=text.slice(0,cut);
 const id=head.match(/\bCNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\s*\/?\s*\d{4}\s*-?\s*\d{2})(?!\d)/);
 if(!id||digits(id[1])!==expected)return fail("CNPJ da declaração não corresponde à empresa.");
 const period=annual?String(y):"0?"+m+"\\s*/\\s*"+y;
 if(!new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s*:?\\s*"+period+"\\b").test(head))return fail("Declaração de outra competência.");
 if(annual&&new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s*:?\\s*\\d{1,2}\\s*/\\s*"+y+"\\b").test(head))return fail("Declaração mensal não serve para 13º.");
 const receipt=head.match(/\b(?:NUMERO DO RECIBO|N[Oº°.]?\s*DO RECIBO DE ENTREGA)\s*:?\s*(\d{10,})\b/);
 const when=head.match(/\bTRANSMISSAO\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}:\d{2}:\d{2})/);
 if(!receipt||!when)return fail("Número do recibo e transmissão não comprovados.");
 const transmission=when[3]+"-"+when[2]+"-"+when[1]+"T"+when[4];
 const blocks=text.slice(cut).split(/DEBITO APURADO\s+E\s+CREDITO VINCULADO/).slice(1);
 const codeCount=values(text,/\bCODIGO\s+DA\s+RECEITA\s*:?\s*\d{4}\s*[-–]\s*\d{2}\b/g).length;
 if(!blocks.length||blocks.length!==codeCount)return fail("Quantidade de blocos e códigos de receita não confere.");
 const seen=new Set(),totals={debitCents:0,retentionCents:0,advance13Cents:0,otherCreditsCents:0,payableCents:0};
 for(const block of blocks){
  const code=block.match(/\bCODIGO\s+DA\s+RECEITA\s*:?\s*(\d{4})\s*[-–]\s*(\d{2})\b/);
  if(!code||!new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s+(?:DO\\s+)?DEBITO\\s*:?\\s*"+period+"\\b").test(block))return fail("Código ou PA de débito incompatível.");
  if(annual?code[2]!=="21":code[2]==="21")return fail("Débito mensal/anual incompatível.");
  const debit=moneyAt(block,"\\bDEBITO APURADO"),payable=moneyAt(block,"\\bSALDO A PAGAR");
  if(debit===null||payable===null||payable>debit)return fail("Débito ou saldo ilegível.");
  const debitMatch=block.match(new RegExp("\\bDEBITO APURADO\\s*:?\\s*(?:R\\$\\s*)?("+moneyPattern+")"));
  const end=block.search(/\bSALDO A PAGAR\b/);
  const creditText=block.slice(debitMatch.index+debitMatch[0].length,end);
  const retLabel=/\bRETENCAO\s+(?:DA\s+)?LEI\s+9\.?711\s*\/\s*98\b/g;
  const advLabel=/\bADIANTAMENTO\s+(?:DE|DA)\s+RETENCAO\b/g;
  const retMatches=values(creditText,retLabel),advMatches=values(creditText,advLabel);
  if(retMatches.length>1||advMatches.length>1)return fail("Retenção repetida no mesmo débito.");
  const ret=retMatches.length?moneyAt(creditText,"\\bRETENCAO\\s+(?:DA\\s+)?LEI\\s+9\\.?711\\s*/\\s*98"):0;
  const adv=advMatches.length?moneyAt(creditText,"\\bADIANTAMENTO\\s+(?:DE|DA)\\s+RETENCAO"):0;
  if(ret===null||adv===null||(annual?ret!==0:adv!==0))return fail("Dedução de retenção incompatível.");
  // Toda diferença deve estar explicitamente discriminada entre débito e saldo.
  // Outros créditos NÃO entram como retenção.
  const credits=values(creditText,new RegExp("("+moneyPattern+")(?!\\d)","g")).map(x=>cents(x[1]));
  const diff=debit-payable;
  if(credits.some(x=>x===null)||credits.reduce((a,b)=>a+b,0)!==diff||ret+adv>diff)return fail("Débito, créditos e saldo não reconciliados.");
  const sig=block.slice(0,end)+":"+payable;
  if(seen.has(sig))return fail("Bloco de débito duplicado; revisar documento.");
  seen.add(sig);
  totals.debitCents+=debit;totals.retentionCents+=ret;totals.advance13Cents+=adv;
  totals.otherCreditsCents+=diff-ret-adv;totals.payableCents+=payable;
 }
 if(Object.values(totals).some(v=>!Number.isSafeInteger(v)||v>999999999999))return fail("Totais fora do limite.");
 return {status:"OK",cnpj:expected,year:y,month:m,receipt:receipt[1],transmission,blocks:blocks.length,...totals};
}
export async function readGavRetentionPeriod({docs,readPages,cnpj,year,month}){
 const pending=reason=>({cnpj:digits(cnpj),year,month,status:"PENDENTE",reason});
 const candidates=(docs||[]).filter(d=>/DECLARACAO\s*COMPLETA/.test(norm(d.name)));
 if(!candidates.length)return pending("Declaração completa não localizada.");
 const rows=[];
 for(const d of candidates){
  try{
   const pages=await readPages(d.id,"dctf");
   let result=parseDctfRetention(pages,{cnpj,year,month});
   if(result.status!=="OK")result=parseDctfRetention(pages.map(p=>({...p,lines:p.stream||p.lines})),{cnpj,year,month});
   if(result.status!=="OK")return pending("Uma declaração não pôde ser validada; não usar possível versão anterior: "+result.reason);
   rows.push({...result,sourceId:String(d.id||""),sourceModifiedAt:String(d.modifiedAt||"")});
  }catch(e){return pending("Falha na leitura da declaração; não presumir zero.");}
 }
 rows.sort((a,b)=>b.transmission.localeCompare(a.transmission));
 const first=rows[0];
 const same=rows.filter(x=>x.transmission===first.transmission||x.receipt===first.receipt);
 const keys=["receipt","transmission","debitCents","retentionCents","advance13Cents","otherCreditsCents","payableCents","blocks"];
 if(same.some(x=>keys.some(k=>x[k]!==first[k])))return pending("Declarações conflitantes para o mesmo recibo ou horário.");
 return first;
}
export async function buildGavRetentionExport({cnpj,months,readPages}){
 const rows=[];
 for(const m of months||[]){
  rows.push(await readGavRetentionPeriod({docs:m.documents?.dctf,readPages,cnpj,year:m.year,month:m.month}));
  if(m.month===12)rows.push(await readGavRetentionPeriod({docs:m.documents?.annual13Dctf,readPages,cnpj,year:m.year,month:13}));
 }
 return {schema:"gav-retencoes-dctfweb/v1",cnpj:digits(cnpj),generatedAt:new Date().toISOString(),rows};
}
