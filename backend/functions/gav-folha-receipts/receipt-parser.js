// Leitura do recibo de pagamento: valores, referências e bases originais.
// Não classifica por código GAV, não calcula tributos. A origem pode ter duas vias.
const money=String.raw`(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}`;
const cents=v=>Number(v.replace(/\./g,"").replace(",",""));
const dig=v=>String(v||"").replace(/\D/g,"");
const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\u00ad/g,"-").replace(/\s+/g," ").trim();
const meses=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
function iso(s){const m=s.match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);if(!m)throw Error("Data inválida");const y=m[3].length===2?"20"+m[3]:m[3];const d=y+"-"+m[2]+"-"+m[1];if(new Date(d+"T12:00:00Z").toISOString().slice(0,10)!==d)throw Error("Data inválida");return d;}
export function parseReceipts(input,{cnpj,year,month,kind}){
 const t=norm(Array.isArray(input)?input.join(" "):input);
 const blocks=t.split(/RECIBO\s+DE\s+PAGAMENTO\s+DE\s+SALARIO/i).slice(1);
 if(!blocks.length)throw Error("Cabeçalho de recibo de salário não localizado.");
 const results=new Map();
 for(const b of blocks){
  const get=(r,msg)=>{const m=b.match(r);if(!m)throw Error(msg);return m[1];};
  const company=dig(get(/CNPJ\s+([\d.\/-]{14,18})/i,"CNPJ ausente."));
  if(company!==cnpj)throw Error("CNPJ do recibo diverge da empresa.");
  const ref=get(/Mes de Referencia\s+([^\s]+)/i,"Competência ausente.");
  let parcela=0;
  if(kind==="13"){const m=ref.match(/^([12])(?:[ªA°º])?P\/(20\d{2})$/i);if(!m||Number(m[2])!==year)throw Error("Parcela do 13º divergente.");parcela=Number(m[1]);}
  else {const m=ref.match(/^([A-Z]{3})\/(20\d{2})$/i);if(!m||meses.indexOf(m[1].toUpperCase())+1!==month||Number(m[2])!==year)throw Error("Competência divergente.");}
  const cpf=dig(get(/CPF\s*:\s*([\d.-]{11,15})/i,"CPF do empregado ausente."));if(cpf.length!==11)throw Error("CPF inválido.");
  const nome=get(/Nome do Funcionario\s+(.+?)\s+CPF\s*:/i,"Nome do empregado ausente.");
  // Alguns PDFs intercalam rótulos/valores. Não exigir adjacência
  // entre o número do recibo e o código do trabalhador.
  const cab=b.split(/Codigo\s+Descricao do Evento/i)[0];
  const idMatch=cab.match(/Num\.?\s*Recibo\s+(\d{2}-\d{2}\.\d{2}-\d{4}-\d{5})/i)||cab.match(/\b(\d{2}-\d{2}\.\d{2}-\d{4}-\d{5})\b/);
  if(!idMatch)throw Error("Número de recibo ausente.");
  const id=idMatch[1];
  const codigoMatch=cab.match(/\bCodigo\s+(\d{5}\s*-\s*\d)\b/i);
  const codigos=[...new Set([...cab.matchAll(/(?:^|\s)(\d{5}\s*-\s*\d)(?=\s|$)/g)].map(m=>m[1].replace(/\s/g,"")))];
  const codigo=codigoMatch?codigoMatch[1].replace(/\s/g,""):codigos.length===1?codigos[0]:"";
  if(!codigo)throw Error("Código do empregado ausente ou ambíguo.");
  const adm=iso(get(/Data de Admissao\s+(\d{2}\/\d{2}\/(?:\d{4}|\d{2}))/i,"Admissão ausente."));
  const pagamento=iso(get(/Dt\s*Pagto\s+(\d{2}\/\d{2}\/(?:\d{4}|\d{2}))/i,"Pagamento ausente."));
  const tab=b.match(/Codigo\s+Descricao do Evento\s+Referencia\s+Vencimentos\s+Descontos\s+(.*?)\s+(?:Banco para Deposito\s+)?TOTAIS\s*:/i);
  if(!tab)throw Error("Tabela de eventos não localizada.");
  const rows=[];let rem=tab[1].trim();
  const row=new RegExp("^([A-Z0-9]{3})\\s+(.+?)\\s+("+money+")\\s+("+money+")(?:\\s+("+money+"))?(?=\\s+[A-Z0-9]{3}\\s+|$)","i");
  while(rem){
   const m=rem.match(row);
   if(!m)throw Error("Linha de evento não reconhecida: "+rem.slice(0,85));
   const values=m[5]?[cents(m[4]),cents(m[5])]:[cents(m[4])];
   rows.push({codigo:m[1].toUpperCase(),descricao:m[2],referencia:m[3],valores:values});
   rem=rem.slice(m[0].length).trim();
  }
  const totals=b.match(new RegExp("TOTAIS\\s*:\\s*("+money+")\\s+("+money+")","i"));
  if(!totals)throw Error("Totais ausentes.");
  const pro=cents(totals[1]),des=cents(totals[2]);
  const liq=cents(get(new RegExp("VALOR LIQUIDO\\s*:\\s*("+money+")","i"),"Líquido ausente."));
  if(pro-des!==liq)throw Error("Totais do recibo não conciliam.");
  const sum=rs=>rs.reduce((s,r)=>s+r.valores.reduce((x,y)=>x+y,0),0);
  if(sum(rows)!==pro+des){
   const info=rows.filter(r=>r.codigo==="997"&&/ACIDENTE DE TRABALHO/i.test(r.descricao));
   if(!info.length||sum(rows)-sum(info)!==pro+des)throw Error("Valores dos eventos não conciliam com os totais do recibo.");
   for(const r of info)r.informativo=true;
  }
  const base=label=>cents(get(new RegExp(label+"\\s+("+money+")","i"),"Base ausente: "+label));
  const r={cnpj,year,month,kind,parcela,cpf,nome,codigo,id,adm,pagamento,rows,pro,des,liq,salario:base("Salario Base"),baseINSS:base("Salario Contrib\\.? INSS"),baseFGTS:base("Base de Calculo FGTS"),fgts:base("Valor FGTS do mes"),baseIRRF:base("Base de Calculo IRRF")};
  const key=cpf+":"+parcela+":"+id;
  if(results.has(key)&&JSON.stringify(results.get(key))!==JSON.stringify(r))throw Error("Duas vias do recibo divergem.");
  results.set(key,r);
 }
 return [...results.values()];
}

// Todas as vias de um documento já foram deduplicadas pelo parser.
// Versões de um mesmo recibo: aceitar a mais recente somente se a identidade
// completa for igual. Nomes de arquivo e valores não autorizam somar folhas.
export function selecionarVersoes(lotes){
 const escolhidos=new Map(),conflitos=new Map(),revisoes=[];
 for(const lote of lotes)for(const r of lote.recibos){
  const k=r.cpf+":"+r.parcela;
  const fonte={id:lote.id,nome:lote.name,modified:lote.modified};
  if(conflitos.has(k))continue;
  const v=escolhidos.get(k);
  if(!v){escolhidos.set(k,{...r,fonte});continue;}
  const {fonte:antiga,...anterior}=v;
  const identidade=["cnpj","year","month","kind","parcela","cpf","adm","codigo","id","pagamento"];
  if(!identidade.every(x=>anterior[x]===r[x])){
   conflitos.set(k,{competencia:r.year+"-"+String(r.month).padStart(2,"0"),empregado:r.nome,codigo:"",motivo:"Recibos diferentes para o mesmo empregado; identidade divergente."});escolhidos.delete(k);continue;
  }
  if(JSON.stringify(anterior)===JSON.stringify(r))continue;
  const dataA=Date.parse(antiga.modified),dataB=Date.parse(fonte.modified);
  if(!Number.isFinite(dataA)||!Number.isFinite(dataB)||dataA===dataB){
   conflitos.set(k,{competencia:r.year+"-"+String(r.month).padStart(2,"0"),empregado:r.nome,codigo:"",motivo:"Versões conflitantes sem data de atualização distinta."});escolhidos.delete(k);continue;
  }
  const novo=dataB>dataA?{...r,fonte}:v;
  revisoes.push({competencia:r.year+"-"+String(r.month).padStart(2,"0"),empregado:r.nome,anterior:dataB>dataA?antiga:fonte,atual:novo.fonte});
  escolhidos.set(k,novo);
 }
 return {recibos:[...escolhidos.values()],ocorrencias:[...conflitos.values()],revisoes};
}
