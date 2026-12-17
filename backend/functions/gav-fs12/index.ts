import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.76.1";

const db=createClient(Deno.env.get("SUPABASE_URL")!,
 (JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!,
 {auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://gavsolucoescontabeis-commits.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const reply=(result:unknown,status=200)=>new Response(JSON.stringify(result),{status,headers:{...headers,"Content-Type":"application/json"}});
const deny=(message:string,status=400):never=>{throw {message,status};};
function checked(result:any):any{
 if(result.error){console.error("gav-fs12 database",result.error.code);deny("Falha ao consultar o levantamento FS12.",502);}
 return result.data;
}
function periods(pa:string){
 if(!/^(?:202[1-9]|20[3-9][0-9]|2100)-(?:0[1-9]|1[0-2])$/.test(pa))deny("Período de apuração inválido.",400);
 const [year,month]=pa.split("-").map(Number);
 const result:{year:number;month:number;key:string;inFactorR:boolean}[]=[];
 for(let offset=13;offset>=1;offset--){
  const date=new Date(Date.UTC(year,month-1-offset,1));
  const y=date.getUTCFullYear(),m=date.getUTCMonth()+1;
  result.push({year:y,month:m,key:String(y)+"-"+String(m).padStart(2,"0"),inFactorR:offset<=12});
 }
 return result;
}
function normalize(value:unknown){
 return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g," ").trim();
}
function kind(doc:any):"report"|"receipt"|"darf"|"fgts"|"fgtsDetail"|"dctf"|null{
 if(doc.mime_type!=="application/pdf")return null;
 const name=normalize(doc.file_name),path=normalize(doc.relative_path);
 if(/\b(RESCISAO|RESCISORIO|FERIAS|ADMISSAO|PARCELAMENTO|ATRASO|MULTA|CONSIGNADO)\b/.test(name))return null;
 if(/\b(RES|RESCISOES|FER|FERIAS|ADM|ADMISSOES)\b/.test(path))return null;
 const dated=name.match(/\b(0[1-9]|1[0-2])(20\d{2})\b/);
 if(dated&&(Number(dated[1])!==doc.month||Number(dated[2])!==doc.year))return null;
 if(/\b(DARF|GPS)\b/.test(name)&&(/\b(INSS|DCTF|DCTFWEB|PREVIDENCIARIO|PREVIDENCIA|FOLHA|GPS)\b/.test(name)||/^DARF \d{6} PDF$/.test(name)))return "darf";
 if(/\b(DCTFWEB|DCTF WEB|DCTF|RESUMO ?(?:DE )?(?:CREDITOS|DEBITOS)|TOTAL CONTRIB)\b|\bDECLARACAO ?COMPLETA ?DCTF ?WEB\b/.test(name))return "dctf";
 if(/\b(DARF|GPS)\b/.test(name)&&
   /\b(INSS|DCTF|PREVIDENCIARIO|PREVIDENCIA|FOLHA|GPS)\b/.test(name))return "darf";
 // Detalhamento da guia FGTS Digital permite distinguir tipo 11 (mensal)
 // e tipo 12 (13º). Não é a mesma coisa que a guia de recolhimento.
 if(doc.category==="FOLHA"&&/\bFGTS\b/.test(name)&&
   /\b(RELATORIOS?|DETALHAMENTO|ANALITICO)\b/.test(name))
   return "fgtsDetail";
 if(/\b(FGTS|GRF)\b/.test(name)&&!/\b(RELATORIOS?|EXTRATO|RESUMO|ANALITICO|RECIBOS?)\b/.test(name))return "fgts";
 // Recibos salariais devem corresponder ao mês do documento, nunca somar o
 // recibo de dezembro arquivado por engano na pasta de novembro.
 if(doc.category==="FOLHA"&&/\b(RECIBOS?|HOLERITES?|CONTRACHEQUES?)\b/.test(name)&&
   !/\b(13|DECIMO TERCEIRO|FERIAS|RESCISAO|ADIANTAMENTO|PARCELA|PARC|VT|VA|VALE|TRANSPORTE|ALIMENTACAO|CERTIFICADOS?|INSS|DARF|ESOCIAL|E SOCIAL|IMPOSTO|TRIBUTO|WEB)\b/.test(name)){
  const match=name.match(/\b(0?[1-9]|1[0-2])(20\d{2})\b/);
  if(!match||(Number(match[1])===doc.month&&Number(match[2])===doc.year))return "receipt";
 }
 if(doc.category==="FOLHA"&&/\b(FOLHA)\b/.test(name)&&
   /\b(RELATORIOS?|RESUMO|FECHAMENTO|TOTAL|FOLHA DE PAGAMENTO)\b/.test(name)&&
   !/\b(RECIBOS?|DARF|FGTS|DCTF|ESOCIAL|13|DECIMO TERCEIRO)\b/.test(name)){
  const match=name.match(/\b(0[1-9]|1[0-2])(20\d{2})\b/);
  if(!match||(Number(match[1])===doc.month&&Number(match[2])===doc.year))return "report";
 }
 return null;
}
// Classify annual documents: file name or annual folder; PDF content is always checked.
function annualIdentity(doc:any){
 const name=normalize(doc.file_name),year=Number(doc.year);
 const numeric=name.match(/\b13\s*(?:O|A|SALARIO|SAL)?\s*(20\d{2}|\d{2})\b/);
 const words=/\b(?:DECIMO\s*TERCEIRO|TREZE|13\s*(?:O|A|SALARIO|SAL)|13)\b/.test(name);
 if(numeric&&Number(numeric[1].length===2?"20"+numeric[1]:numeric[1])!==year)return false;
 if(!numeric&&words){
  const namedYear=name.match(/\b(20\d{2})\b/);
  if(namedYear&&Number(namedYear[1])!==year)return false;
 }
 return !!numeric||words||Number(doc.month)===13;
}
function annualKind(doc:any){
 if(doc.mime_type!=="application/pdf"||!annualIdentity(doc))return null;
 const name=normalize(doc.file_name),path=normalize(doc.relative_path);
 if(/\b(RES|RESCISAO|RESCISOES|FER|FERIAS|ADM|ADMISSOES)\b/.test(path)||
    /\b(RESCISAO|RESCISORIO|FERIAS|CONSIGNADO|PARCELAMENTO|ATRASO|MULTA)\b/.test(name))return null;
 const first=/\b(?:1\s*[AO]?\s*(?:PARC(?:ELA)?|13)|PRIMEIRA\s*PARC(?:ELA)?|ADIANTAMENTO)\b/.test(name)||/\bFOLHA\s+1\s+13(?:20\d{2}|\d{2})\b/.test(name);
 if(/\bDARF\b/.test(name))return "annual13Darf";
 if(/\bRECIBOS?\b/.test(name)&&/\bDCTF(?:WEB| WEB)?\b/.test(name))return "annual13FiscalReceipt";
 if(/\bRESUMO ?(?:DE )?DEBITOS\b|\bDECLARACAO ?COMPLETA|\bRELATORIOS? DCTF/.test(name))return "annual13Dctf";
 if(first||/\bFGTS\b/.test(name))return null;
 if(/\b(RECIBOS?|HOLERITES?|CONTRACHEQUES?)\b/.test(name))return "annual13Receipt";
 if(/\b(RELATORIOS?|RESUMO|FOLHA)\b/.test(name)&&!/\b(DCTF|DCTFWEB|ESOCIAL|DARF|RECIBOS?)\b/.test(name))return "annual13Report";
 return null;
}

// Explicit payroll inactivity, bounded by the first later evidence of activity.
// Return only dates/status, not hidden file names or internal notes.
function fs12Inactivity(months:any[],marks:any[],docs:any[],extracts:any[]){
 const ordinal=(y:any,m:any)=>Number(y)*12+Number(m)-1;
 const keyOf=(n:any)=>Math.floor(n/12)+"-"+String(n%12+1).padStart(2,"0");
 const activity=new Set<number>();
 for(const doc of docs){
  if(["REMOVIDO","BLOQUEADO"].includes(doc.review_status))continue;
  const name=normalize(doc.file_name);
  if(/\bSEM\s+(?:MOVIMENTO|MOV|FOLHA)\b/.test(name))continue;
  if(doc.contentKind?.startsWith("annual13")||annualIdentity(doc)){
   if(doc.contentKind?.startsWith("annual13")||annualKind(doc))activity.add(ordinal(doc.year,12));
   continue;
  }
  if(["report","receipt","darf","fgts","fgtsDetail"].includes(doc.contentKind||kind(doc)||"")&&Number(doc.month)>=1&&Number(doc.month)<=12)
   activity.add(ordinal(doc.year,doc.month));
 }
 for(const ex of extracts){
  const groups=[ex.report_totals,ex.fgts_totals,ex.cpp_darf_totals,ex.decimo13_totals,ex.cpp_13_totals];
  if(groups.some(g=>Object.entries(g||{}).some(([k,n])=>k!=="receiptCount"&&typeof n==="number"&&n>0)))
   activity.add(ordinal(ex.year,ex.month));
 }
 const result=new Map<string,string>();
 for(const mark of marks){
  if(Number(mark.start_month)===13)continue;
  const start=ordinal(mark.start_year,mark.start_month);
  const end=mark.end_year!=null&&mark.end_month!=null?ordinal(mark.end_year,mark.end_month):Infinity;
  const first=[...activity].filter(n=>n>=start).sort((a,b)=>a-b)[0]??Infinity;
  for(const m of months){
   const n=ordinal(m.year,m.month);
   if(n>=start&&n<=end&&n<first)result.set(m.key,keyOf(start));
  }
 }
 return result;
}

async function authorized(req:Request){
 if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==origin))
  deny("Origem não autorizada.",403);
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
 if(!token)deny("Entre na sua conta GAV.",401);
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)deny("Sessão inválida.",401);
 const owner=user.email?.toLowerCase()==="gavsolucoescontabeis@gmail.com"&&
  !!user.email_confirmed_at&&!!user.app_metadata?.providers?.includes("google");
 if(owner){
  const admin=checked(await db.from("gav_admin_users").select("user_id")
   .eq("user_id",user.id).eq("active",true).maybeSingle());
  if(admin)return {user,isAdmin:true,officeId:null,companyIds:[] as string[]};
 }
 if(user.app_metadata?.gav_account_kind==="client"&&
    user.app_metadata?.gav_password_change_required!==true){
  const memberships=checked(await db.from("gav_memberships")
   .select("company_id,password_change_required").eq("user_id",user.id)
   .eq("active",true).eq("fs12_enabled",true));
  const eligible=memberships.filter((m:any)=>!m.password_change_required).map((m:any)=>String(m.company_id));
  if(eligible.length)return {user,isAdmin:false,officeId:null,companyIds:eligible};
 }
 const grant=checked(await db.from("gav_office_users")
  .select("office_id,can_documents,can_fs12,password_change_required")
  .eq("user_id",user.id).eq("active",true).maybeSingle());
 if(!grant||user.app_metadata?.gav_account_kind!=="office"||
  !grant.can_documents||!grant.can_fs12||grant.password_change_required||
  user.app_metadata?.gav_password_change_required===true)
  deny("Acesso à FS12 não autorizado para este usuário.",403);
 return {user,isAdmin:false,officeId:String(grant.office_id),companyIds:[] as string[]};
}
async function pageDocuments(companyId:string,years:number[],isAdmin:boolean){
 const docs:any[]=[];
 for(let page=0;page<20;page++){
  const batch=checked(await db.from("gav_documents")
   .select("id,file_name,mime_type,relative_path,category,year,month,review_status,published_at,drive_modified_at")
   .eq("company_id",companyId).in("year",years)
   .in("category",["FOLHA","GUIAS_IMPOSTOS","OUTROS"])
   .range(page*500,page*500+499).order("id"));
  docs.push(...(isAdmin?batch:batch.filter((d:any)=>d.review_status==="APROVADO"&&!!d.published_at)));
  if(batch.length<500)return docs;
 }
 deny("Acervo muito extenso. Divida a consulta antes de aprovar valores.",409);
}
// Classificação factual gravada exclusivamente pelo leitor do servidor.
async function pdfIdentities(companyId:string,years:number[]){
 const result=new Map<string,any>();
 for(let page=0;page<20;page++){
  const batch=checked(await db.from("gav_fs12_pdf_identity").select("document_id,drive_modified_at,kind,detector_version,year,month")
   .eq("company_id",companyId).in("year",years).or("detector_version.eq.2,and(detector_version.eq.1,kind.neq.none)").order("document_id").range(page*500,page*500+499));
  for(const entry of batch)result.set(entry.document_id,entry);
  if(batch.length<500)break;
 }
 return result;
}
function identityMatches(doc:any,identities:Map<string,any>){
 const entry=identities.get(doc.id);
 return entry&&entry.year===doc.year&&entry.month===doc.month&&Date.parse(entry.drive_modified_at)===Date.parse(doc.drive_modified_at)?entry.kind:null;
}
function identityManifestKind(type:string){
 if(["dctfComplete","dctfSummary","dctfReceipt"].includes(type))return "dctf";
 if(["annual13DctfComplete","annual13DctfSummary"].includes(type))return "annual13Dctf";
 return type;
}
function identityCandidate(doc:any){
 // O nome não participa da elegibilidade. Categoria e pasta somente
 // delimitam o acervo da folha e excluem dossiês de admissão/rescisão/férias.
 return doc.mime_type==="application/pdf"&&doc.review_status==="APROVADO"&&!!doc.published_at&&!!doc.drive_modified_at&&
  ["FOLHA","GUIAS_IMPOSTOS","OUTROS"].includes(doc.category)&&!/\b(RES|RESCISOES|FER|FERIAS|ADM|ADMISSOES)\b/.test(normalize(doc.relative_path));
}
function monthRecords(rows:any[],months:any[]){
 const saved=new Map(rows.map((r:any)=>[Number(r.year)+"-"+String(r.month).padStart(2,"0"),r]));
 return months.map(period=>{
  const entry=saved.get(period.key)||null;
  return {...period,entry};
 });
}
function totalCents(rows:any[],months:any[]){
 const map=new Map(rows.map((r:any)=>[r.year+"-"+String(r.month).padStart(2,"0"),r]));
 let total=0;
 for(const month of months.filter(m=>m.inFactorR!==false)){
  const r=map.get(month.key);
  if(!r||!r.remunerations_checked||!r.cpp_checked||!r.fgts_checked||
   [r.remunerations_cents,r.cpp_cents,r.fgts_cents].some((v:any)=>v===null||v===undefined))return null;
  total+=Number(r.remunerations_cents)+Number(r.cpp_cents)+Number(r.fgts_cents);
 }
 return total;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 try{
  const body=await req.json();
  const internal=req.headers.get("x-gav-internal-token");
  const automated=internal!==null;
  let access:any;
  if(automated){
   if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==origin)||
      internal.length<40||internal.length>150||checked(await db.rpc("gav_validate_drive_scheduler",{p_token:internal}))!==true)
     deny("Agendamento não autorizado.",403);
   if(!["company","saveExtractionBatch"].includes(String(body.action||""))||body.previewCompanyId)
     deny("Ação automática não permitida.",403);
   const scopedId=String(body.companyId||"");
   if(!/^[a-f0-9-]{36}$/i.test(scopedId))deny("Empresa inválida.",400);
   const lease=String(body.leaseToken||"");
   if(!/^[a-f0-9-]{36}$/i.test(lease)||!checked(await db.from("gav_fs12_worker_lock").select("singleton").eq("singleton",true).eq("current_company_id",scopedId).eq("lease_token",lease).gt("lease_until",new Date().toISOString()).maybeSingle()))deny("Execução automática sem trava válida.",403);
   const link=checked(await db.from("gav_drive_folders").select("id,auto_publish_new")
     .eq("company_id",scopedId).eq("is_active",true).limit(1).maybeSingle());
   if(!link)deny("Empresa sem pasta vinculada.",403);
   if(!link.auto_publish_new&&!checked(await db.from("gav_drive_candidates").select("company_id").eq("company_id",scopedId).not("verified_at","is",null).limit(1).maybeSingle()))
     deny("Pasta não verificada para processamento automático.",403);
   access={user:{id:null},isAdmin:false,officeId:null,companyIds:[scopedId]};
  }else access=await authorized(req);
  let user=access.user;
  const currentParts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).formatToParts(new Date());
  const currentPa=currentParts.find(p=>p.type==="year")!.value+"-"+currentParts.find(p=>p.type==="month")!.value;
  const action=String(body.action||""),pa=String(body.pa||currentPa);
  const months=periods(pa),keys=new Set(months.map(m=>m.key)),years=[...new Set(months.map(m=>m.year))];
  const companies=checked(await db.from("gav_companies")
   .select("id,office_id,code,cnpj,legal_name,is_active").eq("is_active",true).order("legal_name"));
  const previewId=String(body.previewCompanyId||"");
  if(previewId){
   if(!access.isAdmin||!["overview","company"].includes(action))deny("Prévia somente para consulta administrativa.",403);
   const company=companies.find((c:any)=>c.id===previewId);
   if(!company)deny("Empresa não cadastrada ou inativa.",404);
   const grants=checked(await db.from("gav_memberships").select("user_id")
    .eq("company_id",previewId).eq("active",true).eq("fs12_enabled",true));
   let client=null;
   for(const grant of grants){
    const result=await db.auth.admin.getUserById(grant.user_id);
    if(result.error)deny("Falha ao conferir o login do cliente.",502);
    const candidate=result.data.user;
    if(candidate?.app_metadata?.gav_account_kind==="client"&&
       candidate.app_metadata.gav_company_id===previewId&&
       !candidate.app_metadata.gav_test_account&&
       candidate.email?.toLowerCase()==="cliente-"+company.cnpj+"@acesso.gavsolucoescontabeis.com.br"){
     client=candidate;break;
    }
   }
   if(!client)deny("FS12 não liberada para este login de cliente.",403);
   // Simulação após definição da senha, sem modificar a conta ou gravar dados.
   access={user:client,isAdmin:false,officeId:null,companyIds:[previewId]};
   user=client;
  }
  if(action==="overview"){
   const officeId=access.isAdmin?String(body.officeId||""):String(access.officeId||"");
   const scoped=companies.filter((c:any)=>access.isAdmin?(!officeId||c.office_id===officeId):
     access.officeId?c.office_id===access.officeId:access.companyIds.includes(c.id));
   if(officeId&&!checked(await db.from("gav_offices").select("id").eq("id",officeId).maybeSingle()))
    deny("Escritório inválido.",404);
   if(!scoped.length)return reply({pa,months,companies:[]});
   const saved=checked(await db.from("gav_fs12_monthly")
    .select("company_id,year,month,remunerations_cents,cpp_cents,fgts_cents,remunerations_checked,cpp_checked,fgts_checked")
    .in("company_id",scoped.map((c:any)=>c.id)).in("year",years).limit(5000));
   const overview=scoped.map((c:any)=>{
    const rows=saved.filter((r:any)=>r.company_id===c.id&&keys.has(r.year+"-"+String(r.month).padStart(2,"0")));
    const factorKeys=new Set(months.filter(m=>m.inFactorR).map(m=>m.key));
    const verified=rows.filter((r:any)=>factorKeys.has(r.year+"-"+String(r.month).padStart(2,"0"))&&r.remunerations_checked&&r.cpp_checked&&r.fgts_checked).length;
    return {id:c.id,officeId:c.office_id,code:c.code,cnpj:c.cnpj,legalName:c.legal_name,
     verifiedMonths:verified,totalCents:totalCents(rows,months)};
   });
   return reply({pa,months,companies:overview});
  }
  const companyId=String(body.companyId||"");
  const company=companies.find((c:any)=>c.id===companyId);
  if(!company)deny("Empresa não cadastrada ou inativa.",404);
  if(!access.isAdmin&&!(access.officeId?company.office_id===access.officeId:
    access.companyIds.includes(company.id)))
   deny("Empresa fora do escopo autorizado.",403);
  if(action==="company"){
   const marks=checked(await db.from("gav_processing_inactivity").select("start_year,start_month,end_year,end_month").eq("company_id",companyId).eq("service_key","FOLHA"));
   const relevant=marks.filter((mark:any)=>Number(mark.start_month)!==13&&Number(mark.start_year)*12+Number(mark.start_month)<=months.at(-1)!.year*12+months.at(-1)!.month&&
    (mark.end_year==null||mark.end_month==null||Number(mark.end_year)*12+Number(mark.end_month)>=months[0].year*12+months[0].month));
   const earliest=Math.min(...years,...relevant.map((mark:any)=>Number(mark.start_year)));
   const activityYears=Array.from({length:Math.max(...years)-Math.max(2021,earliest)+1},(_,n)=>Math.max(2021,earliest)+n);
   const annualMarks=marks.filter((m:any)=>Number(m.start_month)===13&&m.end_year===null&&years.includes(Number(m.start_year)));
   const allForActivity=await pageDocuments(companyId,relevant.length?activityYears:years,relevant.length>0||annualMarks.length>0||access.isAdmin);
   const identities=await pdfIdentities(companyId,relevant.length?activityYears:years);
   const all=access.isAdmin?allForActivity:allForActivity.filter((doc:any)=>doc.review_status==="APROVADO"&&!!doc.published_at);
   const eligible=new Set([...keys,...months.filter(m=>m.month===12).flatMap(m=>[String(m.year)+"-11",String(m.year)+"-12",String(m.year)+"-13"])]);
   const manifest:any={};
   for(const p of months)manifest[p.key]={report:[],receipt:[],darf:[],fgts:[],fgtsDetail:[],dctf:[],
     unidentified:[],additional13:[],annual13Report:[],annual13Receipt:[],annual13Darf:[],annual13Dctf:[],annual13FiscalReceipt:[]};
   for(const doc of all){
    const dateKey=String(doc.year)+"-"+String(doc.month).padStart(2,"0");
    if(doc.review_status==="REMOVIDO"||doc.review_status==="BLOQUEADO")continue;
    const detected=identityMatches(doc,identities);
    const actual=detected&&detected!=="none"?identityManifestKind(detected):null;
    const annual=actual?.startsWith("annual13")?actual:(!detected?annualKind(doc):null);
    if(annual||(!detected&&annualIdentity(doc))){
     const target=manifest[String(doc.year)+"-12"];
     if(target&&doc.mime_type==="application/pdf"){
      const entry={id:doc.id,name:doc.file_name,year:doc.year,month:doc.month,modifiedAt:doc.drive_modified_at,retified:/\b(RET|RETIFICADO|RETIFICADOS|RETIFICACAO)\b/.test(normalize(doc.relative_path))};
      if(target.additional13.length<100)target.additional13.push(entry);
      if(annual&&target[annual]?.length<100)target[annual].push({...entry,contentKind:detected||undefined});
      if(!annual&&!detected&&identityCandidate(doc))target.unidentified.push(entry);
     }
     continue;
    }
    if(!keys.has(dateKey))continue;
    const type=actual||(!detected||detected==="none"?kind(doc):null);
    const entry={id:doc.id,name:doc.file_name,year:doc.year,month:doc.month,modifiedAt:doc.drive_modified_at};
    if(!type){
     if(!detected&&identityCandidate(doc))manifest[dateKey].unidentified.push(entry);
     continue;
    }
    if(!manifest[dateKey]?.[type]||manifest[dateKey][type].length>=30)continue;
    manifest[dateKey][type].push({...entry,contentKind:detected||undefined});
    if(type==="dctf"&&!detected&&identityCandidate(doc)&&!/DECLARACAO\s*COMPLETA|RESUMO\s*(?:DE\s*)?DEBITOS|RECIBO/.test(normalize(doc.file_name)))manifest[dateKey].unidentified.push(entry);
   }
   for(const period of months){
    const known=manifest[period.key].report;
    known.sort((a:any,b:any)=>Number(b.contentKind==="report")-Number(a.contentKind==="report")||String(b.modifiedAt||"").localeCompare(String(a.modifiedAt||"")));
    const unknown=manifest[period.key].unidentified;
    unknown.sort((a:any,b:any)=>Number(/RELAT|FOLHA|RESUMO|RECIB|DARF|FGTS|DCTF/.test(normalize(b.name)))-Number(/RELAT|FOLHA|RESUMO|RECIB|DARF|FGTS|DCTF/.test(normalize(a.name)))||String(b.modifiedAt||"").localeCompare(String(a.modifiedAt||"")));
    const list=manifest[period.key].annual13Report;
    list.sort((a:any,b:any)=>Number(!!b.retified)-Number(!!a.retified)||Number(/\b(?:2\s*A?\s*PARC(?:ELA)?|SEGUNDA PARCELA)\b/.test(normalize(b.name)))-Number(/\b(?:2\s*A?\s*PARC(?:ELA)?|SEGUNDA PARCELA)\b/.test(normalize(a.name)))||String(b.modifiedAt||"").localeCompare(String(a.modifiedAt||"")));
   }
   const saved=checked(await db.from("gav_fs12_monthly").select("*").eq("company_id",companyId).in("year",years));
   const manualRows=checked(await db.from("gav_fs12_manual_values").select("year,month,values_cents").eq("company_id",companyId).in("year",years));
   const manualMap=new Map(manualRows.map((r:any)=>[r.year+"-"+String(r.month).padStart(2,"0"),r.values_cents]));
   const extracts=checked(await db.from("gav_fs12_extractions").select("*").eq("company_id",companyId).in("year",relevant.length?activityYears:years));
   const classifiedActivity=allForActivity.map((d:any)=>({...d,contentKind:identityMatches(d,identities)}));
   const inactivity=fs12Inactivity(months,relevant,classifiedActivity,extracts);
   const extracted=new Map(extracts.map((r:any)=>[r.year+"-"+String(r.month).padStart(2,"0"),r]));
   const annualNoMovement=(p:any)=>{
    if(p.month!==12||!marks.some((m:any)=>Number(m.start_month)===13&&Number(m.start_year)===p.year&&m.end_year===null))return false;
    const ex=extracted.get(p.key) as any;
    return !allForActivity.some((doc:any)=>Number(doc.year)===p.year&&!["REMOVIDO","BLOQUEADO"].includes(doc.review_status)&&(!!annualKind(doc)||String(identityMatches(doc,identities)||"").startsWith("annual13")))&&![ex?.decimo13_totals,ex?.cpp_13_totals].some(g=>Object.values(g||{}).some(n=>typeof n==="number"&&n>0));
   };
   const formula=automated?null:checked(await db.from("gav_fs12_formulas").select("expression")
    .eq("user_id",user.id).eq("company_id",companyId).eq("pa",pa).maybeSingle());
   return reply({pa,company:{id:company.id,legalName:company.legal_name,cnpj:company.cnpj,officeId:company.office_id},
    months:monthRecords(saved,months).map((p:any)=>({...p,documents:manifest[p.key],extraction:extracted.get(p.key)||null,manualValues:manualMap.get(p.key)||{},noMovement:inactivity.has(p.key),noMovementSince:inactivity.get(p.key)||null,annualNoMovement:annualNoMovement(p)})),
    totalCents:totalCents(saved,months),formula:formula?.expression||null,
    note:"Os valores extraídos automaticamente não são cálculos FS12 aprovados e não comprovam pagamento."});
  }
  if(action==="saveManualValues"){
   if(!access.isAdmin||automated||body.previewCompanyId)deny("Somente administrador GAV.",403);
   const year=Number(body.year),month=Number(body.month),values=body.values;
   const key=year+"-"+String(month).padStart(2,"0");
   if(!keys.has(key)||!values||typeof values!=="object"||Array.isArray(values))deny("Competência ou valores inválidos.",400);
   const fields=new Set(["v","v13","bfg","binss","fgtsGuide","fgtsMensal","fgts13","cppEmployer","cppRat","cpp13"]);
   const clean:Record<string,number>={};
   for(const [k,v] of Object.entries(values)){
    if(!fields.has(k)||!Number.isSafeInteger(v)||Number(v)<0||Number(v)>999999999999)deny("Valor manual inválido.",400);
    clean[k]=Number(v);
   }
   checked(await db.from("gav_fs12_manual_values").upsert({
    company_id:companyId,year,month,values_cents:clean,updated_by:user.id,updated_at:new Date().toISOString()
   },{onConflict:"company_id,year,month"}).select("company_id").single());
   return reply({ok:true});
  }
  if(action==="saveFormula"){
   // A autorização da empresa é feita ANTES da seleção da ação, inclusive
   // para clientes e escritórios; a preferência pertence ao próprio usuário.
   const expression=String(body.expression||"").trim().toUpperCase();
   if(!expression||expression.length>240)deny("Fórmula inválida ou muito extensa.",400);
   const allowed=new Set(["VENCIMENTOS","DECIMO_TERCEIRO","TOTAL_VENCIMENTOS",
    "BASE_FGTS","BASE_INSS","FGTS_MENSAL","FGTS_13","FGTS_TOTAL",
    "CPP_EMPRESA","RAT","CPP_13","CPP_TOTAL"]);
   const tokens=expression.match(/[A-Z_][A-Z0-9_]*|\d+(?:[.,]\d+)?|[()+*/-]/g)||[];
   if(tokens.length>120||tokens.some(t=>/^[A-Z_]/.test(t)&&!allowed.has(t))||
      tokens.join("")!==expression.replace(/\s/g,""))
    deny("Use somente campos conhecidos, números e operadores matemáticos.",400);
   checked(await db.from("gav_fs12_formulas").upsert({
    user_id:user.id,company_id:companyId,pa,expression,updated_at:new Date().toISOString()
   },{onConflict:"user_id,company_id,pa"}).select("user_id").single());
   return reply({ok:true,expression});
  }
  if(action==="saveExtractionBatch"){
   const rows=body.rows;
   if(!Array.isArray(rows)||!rows.length||rows.length>12)deny("Lote de extrações inválido.",400);
   const allowed=["vencimentosCents","baseFgtsCents","baseInssEmpCents","baseInssFuncCents",
    "fgtsCalculadoCents","liquidoCents","receiptCount"];
   const safeTotals=(data:any,fields:string[])=>{
    if(!data||typeof data!=="object"||Array.isArray(data))return {};
    const result:Record<string,number|null>={};
    for(const field of fields){
     if(!Object.hasOwn(data,field))continue;
     const v=data[field];
     if(v!==null&&(!Number.isSafeInteger(v)||v<0||v>999999999999))
      deny("Valor extraído inválido.",400);
     result[field]=v;
    }
    return result;
   };
   const statuses=["OK","NO_TOTAL","ERROR","NO_FILE"];
   const normalized:any[]=[];
   const ids:string[]=[];
   const seen=new Set<string>();
   for(const item of rows){
    const y=Number(item.year),m=Number(item.month);
    const key=y+"-"+String(m).padStart(2,"0");
    if(!keys.has(key)||seen.has(key))deny("Competência duplicada ou fora do período.",400);
    seen.add(key);
    if(!statuses.includes(item.reportStatus)||!statuses.includes(item.fgtsStatus))
     deny("Status da leitura inválido.",400);
    const reportId=item.reportDocumentId||null,fgtsId=item.fgtsDocumentId||null,
     fgtsDetailId=item.fgtsDetailDocumentId||null,detailStatus=String(item.fgtsDetailStatus||"NO_FILE"),
     annualReportId=item.decimo13DocumentId||null,
     cppDarfId=item.cppDarfDocumentId||null,cpp13DarfId=item.cpp13DarfDocumentId||null,
     annualStatus=String(item.decimo13Status||"NO_FILE"),
     cppStatus=String(item.cppDarfStatus||"NO_FILE"),
     cpp13Status=String(item.cpp13Status||"NO_FILE");
    if(!statuses.includes(annualStatus)||!["OK","PARTIAL",...statuses.filter(x=>x!=="OK")].includes(cppStatus)||
       !["OK","PARTIAL",...statuses.filter(x=>x!=="OK")].includes(cpp13Status))
     deny("Status da folha anual ou da CPP inválido.",400);
    if(m!==12&&(annualReportId||cpp13DarfId||annualStatus!=="NO_FILE"||
      cpp13Status!=="NO_FILE"))deny("13º somente na competência dezembro.",400);
    const annualTotals=safeTotals(item.decimo13Totals,["decimo13BrutoCents"]);
    const cppTotals=safeTotals(item.cppDarfTotals,["cppEmpresaCents","cppRatCents","cppTotalCents"]);
    const cpp13Totals=safeTotals(item.cpp13Totals,["cppEmpresaCents","cppRatCents","cppTotalCents"]);
    const validCpp=(status:string,totals:any,id:any)=>{
     if(status!=="OK")return;
     if(!id||!Number.isSafeInteger(totals.cppEmpresaCents)||
        !Number.isSafeInteger(totals.cppRatCents)||
        totals.cppTotalCents!==totals.cppEmpresaCents+totals.cppRatCents)
      deny("CPP/RAT sem discriminação ou soma válida.",400);
    };
    validCpp(cppStatus,cppTotals,cppDarfId);
    validCpp(cpp13Status,cpp13Totals,cpp13DarfId);
    if(annualStatus==="OK"&&(!annualReportId||
       !Number.isSafeInteger(annualTotals.decimo13BrutoCents)))
      deny("13º anual sem comprovante ou valor bruto.",400);
    if(!["NO_FILE","UNVERIFIED","VERIFIED","ERROR"].includes(detailStatus))
     deny("Status do detalhamento FGTS inválido.",400);
    const detailTotals=safeTotals(item.fgtsDetailTotals,
     ["fgtsMensalGuiaCents","fgts13GuiaCents","fgtsDetalheTotalCents"]);
    if(detailStatus==="VERIFIED"){
     if(!fgtsDetailId||item.fgtsStatus!=="OK"||!fgtsId||
      [detailTotals.fgtsMensalGuiaCents,detailTotals.fgts13GuiaCents,detailTotals.fgtsDetalheTotalCents]
       .some((v)=>!Number.isSafeInteger(v))||
      detailTotals.fgtsMensalGuiaCents+detailTotals.fgts13GuiaCents!==detailTotals.fgtsDetalheTotalCents||
      detailTotals.fgtsDetalheTotalCents!==(item.fgtsTotals?.fgtsPrincipalCents??item.fgtsTotals?.fgtsGuiaCents))
       deny("A discriminação do FGTS não confere com a guia.",400);
    }
    if(item.fgtsTotals?.fgtsPrincipalCents!==undefined){
     const v=safeTotals(item.fgtsTotals,["fgtsGuiaCents","fgtsPrincipalCents","fgtsRescisorioCents","fgtsIndenizacaoCents","fgtsEncargosCents"]);
     if(!["fgtsGuiaCents","fgtsPrincipalCents","fgtsRescisorioCents","fgtsIndenizacaoCents","fgtsEncargosCents"].every(k=>Number.isSafeInteger(v[k]))||
       v.fgtsPrincipalCents!==v.fgtsGuiaCents-v.fgtsRescisorioCents-v.fgtsIndenizacaoCents-v.fgtsEncargosCents)deny("Composição FGTS inválida.",400);
    }
    const sourceKind=String(item.reportSourceKind||"NONE");
    if(!["NONE","REPORT","RECEIPTS"].includes(sourceKind))
     deny("Origem documental inválida.",400);
    const sourceIds=item.reportSourceIds||[];
    if(!Array.isArray(sourceIds)||sourceIds.length>40||
      sourceIds.some((v:any)=>typeof v!=="string"||!/^[a-f0-9-]{36}$/i.test(v))||
      new Set(sourceIds).size!==sourceIds.length)
     deny("Fontes documentais inválidas.",400);
    if(sourceKind==="RECEIPTS"&&(!reportId||!sourceIds.includes(reportId)))
     deny("Recibos sem origem validada.",400);
    if(sourceKind==="REPORT"&&reportId&&!sourceIds.includes(reportId))
     deny("Resumo da folha sem origem validada.",400);
    for(const id of sourceIds)ids.push(id);
    for(const id of [reportId,fgtsId,fgtsDetailId,annualReportId,cppDarfId,cpp13DarfId]){
     if(id!==null&&(!/^[a-f0-9-]{36}$/i.test(String(id))))deny("Identificador de PDF inválido.",400);
     if(id)ids.push(id);
    }
    if(item.reportStatus==="OK"&&!reportId||item.fgtsStatus==="OK"&&!fgtsId)
     deny("Leitura sem documento de origem.",400);
    const reportReason=String(item.reportReason||"").slice(0,500);
    const fgtsReason=String(item.fgtsReason||"").slice(0,500);
    normalized.push({company_id:companyId,year:y,month:m,report_document_id:reportId,
     report_status:item.reportStatus,report_totals:safeTotals(item.reportTotals,allowed),
     report_reason:reportReason,report_source_kind:sourceKind,report_sources:sourceIds.map((id:string)=>({id})),
     fgts_document_id:fgtsId,fgts_status:item.fgtsStatus,
     fgts_totals:safeTotals(item.fgtsTotals,["fgtsGuiaCents","fgtsPrincipalCents","fgtsRescisorioCents","fgtsIndenizacaoCents","fgtsEncargosCents"]),
     fgts_reason:fgtsReason,fgts_detail_document_id:fgtsDetailId,
     fgts_detail_status:detailStatus,fgts_detail_totals:detailTotals,
     decimo13_document_id:annualReportId,decimo13_status:annualStatus,
     decimo13_totals:annualTotals,decimo13_reason:String(item.decimo13Reason||"").slice(0,500),
     cpp_darf_document_id:cppDarfId,cpp_darf_status:cppStatus,
     cpp_darf_totals:cppTotals,cpp_darf_reason:String(item.cppDarfReason||"").slice(0,500),
     cpp_13_darf_document_id:cpp13DarfId,cpp_13_status:cpp13Status,
     cpp_13_totals:cpp13Totals,cpp_13_reason:String(item.cpp13Reason||"").slice(0,500),
     extractor_version:6,updated_by:user.id,updated_via:automated?"AUTOMATICO":"PORTAL",updated_at:new Date().toISOString()});
   }
   const previous=checked(await db.from("gav_fs12_extractions").select("*").eq("company_id",companyId).in("year",[...new Set(normalized.map(r=>r.year))]));
   const prior=new Map(previous.map((r:any)=>[r.year+"-"+r.month,r]));
   for(const item of rows){
    const old:any=prior.get(Number(item.year)+"-"+Number(item.month));
    if(Object.hasOwn(item,"expectedUpdatedAt")&&String(item.expectedUpdatedAt??"")!==String(old?.updated_at??""))
     deny("Outra sessão atualizou esta competência. Atualize a consulta para continuar.",409);
   }
   const groups=[
    {status:"report_status",good:"OK",fields:["report_document_id","report_modified_at","report_status","report_totals","report_reason","report_source_kind","report_sources"]},
    {status:"fgts_status",good:"OK",fields:["fgts_document_id","fgts_modified_at","fgts_status","fgts_totals","fgts_reason","fgts_detail_document_id","fgts_detail_modified_at","fgts_detail_status","fgts_detail_totals"]},
    {status:"cpp_darf_status",good:"OK",fields:["cpp_darf_document_id","cpp_darf_modified_at","cpp_darf_status","cpp_darf_totals","cpp_darf_reason"]},
    {status:"decimo13_status",good:"OK",fields:["decimo13_document_id","decimo13_modified_at","decimo13_status","decimo13_totals","decimo13_reason"]},
    {status:"cpp_13_status",good:"OK",fields:["cpp_13_darf_document_id","cpp_13_darf_modified_at","cpp_13_status","cpp_13_totals","cpp_13_reason"]}
   ];
   for(const old of previous)for(const g of groups){
    for(const k of g.fields)if(k.endsWith("_document_id")&&old[k])ids.push(old[k]);
    if(g.status==="report_status")for(const d of old.report_sources||[])if(d.id)ids.push(d.id);
   }
   const unique=[...new Set(ids)];
   const documents=unique.length?checked(await db.from("gav_documents")
    .select("id,company_id,year,month,mime_type,file_name,relative_path,review_status,published_at,drive_modified_at")
    .eq("company_id",companyId).in("id",unique)):[];
   const annualIdentities=await pdfIdentities(companyId,years);
   for(const row of normalized){
    const old:any=prior.get(row.year+"-"+row.month);
    const kept=new Set<string>();
    if(old)for(const g of groups){
     const sources=g.fields.filter(k=>k.endsWith("_document_id")).map(k=>old[k]).filter(Boolean);
     if(g.status==="report_status")for(const d of old.report_sources||[])if(d.id)sources.push(d.id);
     const hidden=!access.isAdmin&&sources.some(id=>!documents.some((d:any)=>d.id===id&&d.review_status==="APROVADO"&&d.published_at));
     const failed=old[g.status]===g.good&&row[g.status]!==g.good;
     const lostDetail=g.status==="fgts_status"&&old.fgts_detail_status==="VERIFIED"&&row.fgts_detail_status!=="VERIFIED"&&old.fgts_document_id===row.fgts_document_id&&old.fgts_totals?.fgtsGuiaCents===row.fgts_totals?.fgtsGuiaCents;
     const same=g.fields.filter(k=>!k.endsWith("_modified_at")&&k!=="report_sources").every(k=>JSON.stringify(row[k]??null)===JSON.stringify(old[k]??null))&&
      (g.status!=="report_status"||JSON.stringify((row.report_sources||[]).map((d:any)=>d.id).sort())===JSON.stringify((old.report_sources||[]).map((d:any)=>d.id).sort()));
     const item=rows.find((v:any)=>Number(v.year)===row.year&&Number(v.month)===row.month);
     const groupName=({report_status:"report",fgts_status:"fgts",cpp_darf_status:"cpp",decimo13_status:"annual",cpp_13_status:"cpp13"} as Record<string,string>)[g.status];
     const processed=Array.isArray(item?.processedGroups)&&item.processedGroups.includes(groupName);
     if(hidden||failed||lostDetail||(same&&!processed)){for(const k of g.fields){row[k]=old[k];kept.add(k);}}
    }
    if(!kept.has("report_sources"))row.report_sources=row.report_sources.map((source:any)=>{
     const doc=documents.find((d:any)=>d.id===source.id);
     if(!doc||doc.year!==row.year||doc.month!==row.month||
       doc.mime_type!=="application/pdf"||
       (!access.isAdmin&&(doc.review_status!=="APROVADO"||!doc.published_at)))
      deny("Origem documental fora da competência ou não autorizada.",403);
     return {id:source.id,modifiedAt:doc.drive_modified_at||null};
    });
    for(const which of ["report","fgts","fgts_detail","cpp_darf"]){
     const id=row[which+"_document_id"];
     if(kept.has(which+"_document_id"))continue;
     if(!id){row[which+"_modified_at"]=null;continue;}
     const doc=documents.find((d:any)=>d.id===id);
     if(!doc||doc.year!==row.year||doc.month!==row.month||doc.mime_type!=="application/pdf"||
      (!access.isAdmin&&(doc.review_status!=="APROVADO"||!doc.published_at)))
      deny("Arquivo inválido ou de outra competência.",403);
     row[which+"_modified_at"]=doc.drive_modified_at||null;
    }
    for(const which of ["decimo13","cpp_13_darf"]){
     const id=row[which+"_document_id"];
     if(kept.has(which+"_document_id"))continue;
     if(!id){row[which+"_modified_at"]=null;continue;}
     const doc=documents.find((d:any)=>d.id===id);
     if(row.month!==12||!doc||doc.year!==row.year||
       !(which==="decimo13"?["annual13Report","annual13Receipt"].includes((identityManifestKind(identityMatches(doc,annualIdentities)||"")||annualKind(doc))||""):["annual13Darf","annual13Dctf"].includes((identityManifestKind(identityMatches(doc,annualIdentities)||"")||annualKind(doc))||""))||
       doc.mime_type!=="application/pdf"||
       (!access.isAdmin&&(doc.review_status!=="APROVADO"||!doc.published_at)))
      deny("13º fora da competência anual ou documento não autorizado.",403);
     row[which+"_modified_at"]=doc.drive_modified_at||null;
    }
   }
   for(const row of normalized){
    const old:any=prior.get(row.year+"-"+row.month);
    if(old){
     const result=checked(await db.from("gav_fs12_extractions").update(row)
      .eq("company_id",companyId).eq("year",row.year).eq("month",row.month).eq("updated_at",old.updated_at).select("company_id"));
     if(result.length!==1)deny("Outra sessão atualizou esta competência. Atualize a consulta para continuar.",409);
    }else checked(await db.from("gav_fs12_extractions").insert(row).select("company_id"));
   }
   return reply({ok:true,saved:normalized.length});
  }
  if(action==="save"){
   if(!access.isAdmin)deny("A revisão fiscal só pode ser confirmada pela administração GAV.",403);
   const y=Number(body.year),m=Number(body.month),key=y+"-"+String(m).padStart(2,"0");
   if(!keys.has(key))deny("A competência não pertence à FS12 selecionada.",400);
   const money=(v:any)=>{
    if(v===null||v===""||v===undefined)return null;
    if(!Number.isSafeInteger(v)||v<0||v>999999999999)return deny("Valor monetário inválido.",400);
    return v;
   };
   const rem=money(body.remunerationsCents),cpp=money(body.cppCents),fgts=money(body.fgtsCents);
   const checkFlags=[body.remunerationsChecked,body.cppChecked,body.fgtsChecked];
   if(checkFlags.some((v:any)=>typeof v!=="boolean"))deny("Conferência inválida.",400);
   if((checkFlags[0]&&rem===null)||(checkFlags[1]&&cpp===null)||(checkFlags[2]&&fgts===null))
    deny("Valores não preenchidos não podem ser marcados como conferidos.",400);
   const note=String(body.note||"").trim();
   if(note.length>1500)deny("Observação muito longa.",400);
   if(checkFlags.some(Boolean)&&!note)deny("Registre a origem ou a justificativa da conferência.",400);
   const source=body.sourceDocuments&&typeof body.sourceDocuments==="object"?body.sourceDocuments:{};
   const ids=[source.report,source.darf,source.fgts].filter(Boolean);
   if(ids.some((id:any)=>typeof id!=="string"||!/^[a-f0-9-]{36}$/i.test(id)))deny("Documento de origem inválido.",400);
   if(ids.length){
    const links=checked(await db.from("gav_documents").select("id,year,month")
     .eq("company_id",companyId).in("id",ids));
    if(ids.some((id:string)=>!links.some((d:any)=>d.id===id&&
      ((d.year===y&&d.month===m)||(d.year===y&&d.month===13&&m===12)))))
      deny("Documento não corresponde à empresa e ao mês.",403);
   }
   const record={
    company_id:companyId,year:y,month:m,
    remunerations_cents:rem,cpp_cents:cpp,fgts_cents:fgts,
    remunerations_checked:checkFlags[0],cpp_checked:checkFlags[1],fgts_checked:checkFlags[2],
    note,source_documents:{report:source.report||null,darf:source.darf||null,fgts:source.fgts||null},
    updated_by:user.id,updated_at:new Date().toISOString()
   };
   checked(await db.from("gav_fs12_monthly").upsert(record,{onConflict:"company_id,year,month"}).select("company_id").single());
   return reply({ok:true,year:y,month:m});
  }
  deny("Ação não reconhecida.",400);
 }catch(e:any){return reply({error:String(e?.message||"Falha na FS12.")},e?.status||500);}
});
