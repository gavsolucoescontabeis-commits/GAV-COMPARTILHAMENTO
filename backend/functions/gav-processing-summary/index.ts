import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.76.1";
import {getDocumentProxy} from "npm:unpdf@0.12.2";

const database=createClient(
  Deno.env.get("SUPABASE_URL")!,
  (JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!,
  {auth:{persistSession:false,autoRefreshToken:false}}
);
const origin="https://gavsolucoescontabeis-commits.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const respond=(payload:unknown,status=200)=>new Response(JSON.stringify(payload),{status,headers:{...cors,"Content-Type":"application/json"}});
function fail(message:string,status=400):never{throw {message,status}}
function check<T=any>(r:{data:T,error:any}):T{
 if(r.error){console.error("gav-processing query",r.error.code);fail("Não foi possível consultar o processamento.",502)}
 return r.data;
}
function normalized(value:any):string{
 return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g," ").trim();
}

function processingName(value){
 return normalized(String(value||"").replace(/\.(pdf|png|jpg|jpeg|webp)$/i,""))
 .replace(/\bRECIBOS?(?=DCTF|CTFWEB|DEENTREGA|DEPAGAMENTO|\d)/g,m=>m+" ")
 .replace(/\bDCTF\s*WEB(?=RECIBO|\d)/g,"DCTFWEB ")
 .replace(/\bDCTF\s+WEB\b/g,"DCTFWEB")
 .replace(/\bRELATORIOS?(?=FOLHA|FGTS|\d)/g,m=>m+" ")
 .replace(/\bDARF(?=INSS|DCTF|PREVIDENCIARIO|PREVIDENCIA|FOLHA|PARCELAMENTO)/g,"DARF ")
 .replace(/\bGUIA(?=FGTS)/g,"GUIA ")
 .replace(/\b(FGTS|FOLHA|GPS)(?=\d)/g,"$1 ")
 .replace(/\bDECIMOTERCEIRO\b/g,"DECIMO TERCEIRO");
}
function annualName(n){
 return /\b(?:13(?:\s*(?:O|A|SALARIO|SAL))?(?:\s*(?:20\d{2}|\d{2}))?|DECIMO TERCEIRO|TREZE)\b/.test(n);
}
function firstAnnual(n){
 return /\b(?:1\s*[AO]?\s*PARC(?:ELA)?|PRIMEIR[AO]\s*PARC(?:ELA)?|ADIANTAMENTO)\b/.test(n);
}
function sameCompetence(name,year,month){
 const n=processingName(name);
 const six=n.match(/(?:^|\s)(0[1-9]|1[0-3])(20\d{2})(?=\s|$)/);
 const four=!six&&n.match(/(?:^|\s)(0[1-9]|1[0-3])(\d{2})(?=\s|$)/);
 const pair=n.match(/(?:^|\s)(0[1-9]|1[0-3])\s+(20\d{2})(?=\s|$)/);
 const m=six||four||pair;
 if(m&&(Number(m[1])!==month||Number(m[2])+(m[2].length===2?2000:0)!==year))return false;
 if(annualName(n)){
  if(month!==13)return false;
  const y=n.match(/\b20\d{2}\b/);
  if(y&&Number(y[0])!==year)return false;
 }
 return true;
}
function safePath(doc){
 return !normalized(doc.relative_path).split(" ").some(v=>["RES","RESCISAO","RESCISOES","FER","FERIAS","ADM","ADMISSAO","ADMISSOES"].includes(v));
}
function evidence(doc,year,month){
 if(doc.mime_type&&!["application/pdf","image/jpeg","image/png","image/webp"].includes(doc.mime_type))return null;
 const n=processingName(doc.file_name);
 if(!safePath(doc)||!sameCompetence(doc.file_name,year,month))return null;
 if(/\b(RESCISAO|RESCISORIO|FERIAS|PARCELAMENTO|ATRASO|ATRASADO|MULTA|MAED)\b/.test(n))return null;
 if(/\b(RELATORIOS?|PLANILHA|EXTRATO|RESUMO|CALCULO|PROJECAO|SIMULACAO|DECLARACAO COMPLETA|DECLARACAOCOMPLETA)\b/.test(n))return null;
 if(month!==13&&/\bPARCELA\b/.test(n))return null;
 if(month===13&&firstAnnual(n))return null;
 if(/^GPS\b/.test(n)&&/(?:^|\s)(?:0[1-9]|1[0-3])\s*(?:20\d{2}|\d{2})(?=\s|$)/.test(n))return "gps";
 if(/\bRECIBOS?\b.*\bDCTFWEB\b|\bDCTFWEB\b.*\bRECIBOS?\b/.test(n))return "dctf";
 if(/\bDARF\s+(?:DCTFWEB\s+)?(?:INSS|INNS|INSSS|PREVIDENCIARIO|PREVIDENCIA|FOLHA)\b/.test(n))return "darf";
 if(/^(?:FGTS\b|GUIA\s+(?:DE\s+RECOLHIMENTO\s+DO\s+|DO\s+)?FGTS\b|GRF\b|COMPROVANTE\s+(?:DE\s+)?(?:PAGAMENTO\s+)?FGTS\b)/.test(n))return "fgts";
 return null;
}
function payrollArtifactEvidence(doc,year,month){
 if(doc.mime_type&&!["application/pdf","image/jpeg","image/png","image/webp"].includes(doc.mime_type))return null;
 const n=processingName(doc.file_name);
 if(!safePath(doc)||!sameCompetence(doc.file_name,year,month))return null;
 if(/(?:DCTF|DCTWEB|DCTFWE|CTFWEB|DTCTF|DTCF|DCFT|DCTFW|DCTFWEB)/.test(n.replace(/\s/g,"")))return null;
 if(/\b(DCTF\w*|CTFWEB|WEB|ESOCIAL|E SOCIAL|FGTS|INSS|GPS|DARF|GRF|CERTIFICADOS?|VT|VA|VALE|TRANSPORTE|ALIMENTACAO|RESCISAO|RESCISORIO|FERIAS|ADMISSAO|ADMISSOES|PARCELAMENTO|ATRASO|MULTA|MAED|IMPOSTO|TRIBUTO|CONSIGNADO)\b/.test(n))return null;
 if(month!==13&&/\bPARCELA\b/.test(n))return null;
 if(/^RECIBOS?\b/.test(n))return "payrollReceipt";
 if(/^(?:RELATORIOS?|RESUMO)\b.*\bFOLHA\b/.test(n)||/^FOLHA\s+(?:DE\s+)?PAGAMENTO\b/.test(n))return "payrollReport";
 // Relatórios sem a palavra folha exigem conferência pelo conteúdo.
 return null;
}
function processingInactivePeriod(periods,companyId,serviceKey,year,month){
 if(serviceKey!=="FOLHA")return null;
 const target=year*13+month;
 return periods.find(p=>p.company_id===companyId&&p.service_key===serviceKey&&
 (month===13?Number(p.start_month)===13&&Number(p.start_year)===year&&p.end_year===null:
 Number(p.start_month)!==13&&Number(p.start_year)*13+Number(p.start_month)<=target&&
 (p.end_year===null||target<Number(p.end_year)*13+Number(p.end_month))))||null;
}
function contentCandidate(doc,year,month){
 if(doc.mime_type!=="application/pdf"||!safePath(doc)||!sameCompetence(doc.file_name,year,month))return false;
 const n=processingName(doc.file_name);
 if(/\b(RESCISAO|RESCISORIO|FERIAS|PARCELAMENTO|ATRASO|MULTA|MAED|VALE|CERTIFICADOS?|CONSIGNADO)\b/.test(n))return false;
 return /RECIB|RECBO|RECI[BV]|DCTF|DCTWEB|CTFWEB|DTCF|DCFT|RELAT|FOLHA|HOLERIT|DARF|FGTS|GPS|DECLARAC/.test(n);
}
function contentEvidence(raw,year,month,cnpj){
 const n=normalized(raw);
 const header=n.slice(0,1100);
 const compact=header.replace(/\s/g,"");
 const id=String(cnpj||"").replace(/\D/g,"");
 const sameCnpj=id.length===14&&compact.includes(id);
 const pa=header.match(/\bPERIODO\s+DE\s+APURACAO\s+(?:(0?[1-9]|1[0-2])\s+)?(20\d{2})\b/);
 if(/\bRECIBO DE ENTREGA DA DECLARACAO DE DEBITOS E CREDITOS TRIBUTARIOS FEDERAIS\s+DCTF\s*WEB\b/.test(header)){
  if(sameCnpj&&pa&&Number(pa[2])===year&&(month===13?!pa[1]:Number(pa[1])===month))return "dctf";
  return null;
 }
 // Do not mistake tax declarations or guides for salary receipts.
 if(/\b(DCTF\s*WEB|FGTS DIGITAL|DOCUMENTO DE ARRECADACAO|GUIA DE RECOLHIMENTO)\b/.test(header))return null;
 if(month===13){
  if(!new RegExp("\\b13\\s*(?:SAL|SALARIO)\\s*"+year+"\\b").test(header)&&!new RegExp("\\b2\\s*[APO]?\\s*P\\s*"+year+"\\b").test(header))return null;
  if(!/\b2\s*[AO]?\s*(?:PARCELA|PARC|P)\b/.test(header))return null;
 }else{
  const match=header.match(/\b(?:MES PAGTO|MES DE PAGAMENTO|COMPETENCIA|MES|FOLHA DE PAGAMENTO)\s+(0?[1-9]|1[0-2])\s+(20\d{2})\b/);
  if(!match||Number(match[1])!==month||Number(match[2])!==year)return null;
 }
 if(/\bIMAGEM DA FOLHA DE PAGAMENTO\b/.test(header)&&/\bTOTAL DE VENCIMENTOS\b/.test(n))return "payrollReport";
 if(/\bRECIBO DE PAGAMENTO DE SALARIO\b/.test(header)&&/\bTOTAL(?:IS)?\b/.test(n))return "payrollReceipt";
 return null;
}

// DARF mensal de parcelamento: aceita arquivo sem competência no nome somente quando
// indexado na pasta da competência. Documento atrasado/de outro mês não fecha o período.
function installmentEvidence(doc:any,year:number,month:number):boolean{
 if(doc.mime_type && !["application/pdf","image/jpeg","image/png","image/webp"].includes(doc.mime_type))return false;
 const filename=normalized(doc.file_name),path=normalized(doc.relative_path);
 if(!/^DARF (?:PARCELAMENTO|PARC)\b/.test(filename))return false;
 if(/\b(ATRASO|ATRASADO|ATRASADA|RESCISAO|RESCISORIO|RELATORIO|EXTRATO|RESUMO|SIMULACAO)\b/.test(filename))return false;
 if(path.split(" ").some((v:string)=>["RES","RESCISAO","RESCISOES","FER","FERIAS","ADM","ADMISSAO","ADMISSOES"].includes(v)))return false;
 const six=filename.match(/(?:^|\s)(0[1-9]|1[0-3])(20\d{2})(?=\s|$)/);
 const four=!six&&filename.match(/(?:^|\s)(0[1-9]|1[0-3])(\d{2})(?=\s|$)/);
 const identified=six?{month:Number(six[1]),year:Number(six[2])}:four?{month:Number(four[1]),year:2000+Number(four[2])}:null;
 if(identified&&(identified.month!==month||identified.year!==year))return false;
 return true;
}

async function googleToken(){
 const client=Deno.env.get("GOOGLE_OAUTH_CLIENT_ID"),secret=Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET"),refresh=check(await database.rpc("gav_read_drive_refresh"));
 if(!client||!secret||!refresh)fail("Drive não autorizado.",409);
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client!,client_secret:secret!,refresh_token:refresh,grant_type:"refresh_token"})});
 if(!r.ok)fail("Conexão do Drive precisa ser renovada.",409);
 return (await r.json()).access_token;
}
async function info(id:string,token:string){
 const u=new URL("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(id));u.searchParams.set("fields","id,parents,trashed,mimeType,size,modifiedTime");
 const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});if(!r.ok)throw Error("Metadados do documento indisponíveis.");return r.json();
}
async function readDoc(doc:any,companyId:string,access:string){
 const folder=check(await database.from("gav_drive_folders").select("drive_folder_id").eq("id",doc.drive_folder_link_id).eq("company_id",companyId).eq("is_active",true).maybeSingle());
 if(!folder)throw Error("Pasta não autorizada.");
 let node=await info(doc.drive_file_id,access);
 if(node.trashed||node.mimeType!=="application/pdf"||!node.modifiedTime||Date.parse(node.modifiedTime)!==Date.parse(doc.drive_modified_at))throw Error("Documento alterado; aguardar indexação.");
 if(!Number.isFinite(Number(node.size))||Number(node.size)>3000000)throw Error("PDF acima do limite de leitura.");
 let parents=node.parents||[],valid=false;const seen=new Set<string>();
 for(let n=0;n<24&&parents.length;n++){if(parents.includes(folder.drive_folder_id)){valid=true;break;}const id=parents.find((x:string)=>!seen.has(x));if(!id)break;seen.add(id);node=await info(id,access);if(node.trashed)break;parents=node.parents||[];}
 if(!valid)throw Error("Documento fora da pasta vinculada.");
 const r=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(doc.drive_file_id)+"?alt=media",{headers:{Authorization:"Bearer "+access}});
 if(!r.ok)throw Error("PDF indisponível.");
 const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>3000000)throw Error("PDF acima do limite.");
 const pdf=await getDocumentProxy(bytes,{isEvalSupported:false,disableFontFace:true,useSystemFonts:false});
 try{const lines:string[]=[],visual:string[]=[];for(let n=1;n<=1;n++){const page=await pdf.getPage(n);const content=await page.getTextContent();const viewport=page.getViewport({scale:1});const pos:any[]=[];for(const item of content.items)if("str" in item){lines.push(String(item.str));const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);pos.push({x,y,s:String(item.str)});}pos.sort((a,b)=>a.y-b.y||a.x-b.x);const groups:any[]=[];for(const item of pos){let line=groups.at(-1);if(!line||Math.abs(line.y-item.y)>2.3){line={y:item.y,parts:[]};groups.push(line);}line.parts.push(item);}visual.push(...groups.map(line=>line.parts.sort((a:any,b:any)=>a.x-b.x).map((x:any)=>x.s).join(" ")));}return {lines,visual};}finally{await pdf.destroy();}
}

const contentCache=new Map<string,string|null>();
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 try{
  if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==origin))fail("Origem não permitida.",403);
  const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
  if(!token)fail("Acesso administrativo necessário.",401);
  const {data:{user},error}=await database.auth.getUser(token);
  if(error||!user||user.email?.toLowerCase()!=="gavsolucoescontabeis@gmail.com"||
    !user.email_confirmed_at||!user.app_metadata?.providers?.includes("google"))fail("Apenas a administração GAV.",403);
  const admin=check(await database.from("gav_admin_users").select("user_id").eq("user_id",user.id).eq("active",true).maybeSingle());
  if(!admin)fail("Acesso administrativo inativo.",403);
  const body=await req.json();
  if(!["summary","markWithoutMovement","resumeMovement","setObligationException","setPayrollSystemGav"].includes(body.action))fail("Ação inválida.",400);
  const officeId=String(body.officeId||"");
  const year=Number(body.year),month=Number(body.month);
  if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(month)||month<1||month>13)fail("Competência inválida.",400);
  const office=check(await database.from("gav_offices").select("id,code,display_name").eq("id",officeId).maybeSingle());
  if(!office)fail("Escritório não encontrado.",404);
  // Marcador permanente do sistema usado para a folha: independe de mês ou ano.
  // Não interfere nas regras de conclusão, obrigações, folha ou documentos.
  if(body.action==="setPayrollSystemGav"){
   const companyId=String(body.companyId||"");
   const enabled=body.enabled;
   if(typeof enabled!=="boolean")fail("Marcação Sistema GAV inválida.",400);
   const company=check(await database.from("gav_companies")
     .select("id,payroll_system_gav").eq("id",companyId).eq("office_id",officeId)
     .eq("is_active",true).maybeSingle());
   if(!company)fail("Empresa não encontrada neste escritório.",404);
   const folha=check(await database.from("gav_services").select("company_id")
     .eq("company_id",companyId).eq("service_key","FOLHA")
     .eq("scope_status","CONFIRMADO").maybeSingle());
   if(!folha)fail("Esta empresa não possui Folha confirmada no controle.",409);
   const saved=check(await database.from("gav_companies").update({payroll_system_gav:enabled})
     .eq("id",companyId).eq("office_id",officeId).eq("is_active",true)
     .select("id,payroll_system_gav").single());
   return respond({ok:true,companyId:saved.id,enabled:saved.payroll_system_gav});
  }
  if(body.action==="setObligationException"){
   const companyId=String(body.companyId||"");
   const obligation=String(body.obligation||"");
   const active=body.active;
   if(!["INSS","FGTS"].includes(obligation)||typeof active!=="boolean")
    fail("Selecione DARF INSS zerado ou FGTS sem guia.",400);
   const company=check(await database.from("gav_companies").select("id")
    .eq("id",companyId).eq("office_id",officeId).eq("is_active",true).maybeSingle());
   if(!company)fail("Empresa não encontrada neste escritório.",404);
   const folha=check(await database.from("gav_services").select("company_id")
    .eq("company_id",companyId).eq("service_key","FOLHA")
    .eq("scope_status","CONFIRMADO").maybeSingle());
   if(!folha)fail("Esta empresa não possui Folha confirmada no controle.",409);
   const reason=obligation==="INSS"?"DARF_ZERADO":"SEM_GUIA";
   check(await database.from("gav_processing_obligation_exceptions").upsert({
     company_id:companyId,year,month,obligation,reason,active,updated_by:user.id,
     updated_at:new Date().toISOString()
   },{onConflict:"company_id,year,month,obligation"}).select("obligation").single());
   return respond({ok:true,obligation,active,year,month});
  }
  if(body.action==="markWithoutMovement"||body.action==="resumeMovement"){
   const companyId=String(body.companyId||"");
   const company=check(await database.from("gav_companies")
      .select("id,legal_name").eq("id",companyId).eq("office_id",officeId).eq("is_active",true).maybeSingle());
   if(!company)fail("Empresa não encontrada neste escritório.",404);
   const service=check(await database.from("gav_services").select("service_key")
      .eq("company_id",companyId).eq("service_key","FOLHA").eq("scope_status","CONFIRMADO").maybeSingle());
   if(!service)fail("A empresa não possui Folha confirmada.",409);
   let activeQuery=database.from("gav_processing_inactivity").select("id,start_year,start_month").eq("company_id",companyId).eq("service_key","FOLHA").is("end_year",null);
   activeQuery=month===13?activeQuery.eq("start_month",13).eq("start_year",year):activeQuery.neq("start_month",13);
   const active=check(await activeQuery.maybeSingle());
   if(body.action==="markWithoutMovement"){
     if(active)fail("O serviço já está marcado sem movimento. Use Reativar quando houver movimento.",409);
     check(await database.from("gav_processing_inactivity").insert({
       company_id:companyId,service_key:"FOLHA",start_year:year,start_month:month,
       note:"Sem movimento informado pela administração GAV",created_by:user.id
     }).select("id").single());
     return respond({ok:true,status:"SEM_MOVIMENTO",startYear:year,startMonth:month});
   }
   if(!active)fail("Não existe marcação ativa de sem movimento para esta empresa.",409);
   if(year*13+month < Number(active.start_year)*13+Number(active.start_month))
      fail("A retomada deve ocorrer na competência inicial ou em uma posterior.",409);
   check(await database.from("gav_processing_inactivity").update({
      end_year:year,end_month:month,ended_by:user.id,ended_at:new Date().toISOString()
   }).eq("id",active.id).is("end_year",null).select("id").single());
   return respond({ok:true,status:"RETOMADO",endYear:year,endMonth:month});
  }
  const companyRows=check(await database.from("gav_companies").select("id,code,legal_name,cnpj,payroll_system_gav").eq("office_id",officeId).eq("is_active",true).order("code"));
  const ids=companyRows.map((c:any)=>c.id);
  if(!ids.length)return respond({officeId,year,month,companies:[],total:0,concluded:0,pending:0});
  const synchronizedFolders=check(await database.from("gav_drive_folders")
    .select("company_id,last_synced_at")
    .in("company_id",ids).eq("is_active",true).eq("auto_publish_new",true));
  const staleLimit=Date.now()-40*60*1000;
  const recentDates=synchronizedFolders.map((x:any)=>x.last_synced_at).filter(Boolean).sort();
  const driveSync={
    autoFolders:synchronizedFolders.length,
    staleFolders:synchronizedFolders.filter((x:any)=>!x.last_synced_at||new Date(x.last_synced_at).getTime()<staleLimit).length,
    lastSyncedAt:recentDates.at(-1)||null
  };
  const services=check(await database.from("gav_services").select("company_id,service_key").in("service_key",["FOLHA","PARCELAMENTOS"]).eq("scope_status","CONFIRMADO").in("company_id",ids));
  const selectedCompanies=companyRows.flatMap((c:any)=>services.filter((service:any)=>service.company_id===c.id).map((service:any)=>({...c,serviceKey:service.service_key})));
  if(!selectedCompanies.length)return respond({officeId,year,month,companies:[],total:0,concluded:0,pending:0});
  const selected=[...new Set(selectedCompanies.map((c:any)=>c.id))];
  const exceptions=check(await database.from("gav_processing_obligation_exceptions")
   .select("company_id,obligation,updated_at").in("company_id",selected)
   .eq("year",year).eq("month",month).eq("active",true).limit(1500));
  const exceptionsByCompany=new Map<string,any>();
  for(const ex of exceptions){
   if(!exceptionsByCompany.has(ex.company_id))exceptionsByCompany.set(ex.company_id,{});
   exceptionsByCompany.get(ex.company_id)[ex.obligation]={active:true,updatedAt:ex.updated_at};
  }
  const inactivePeriods=check(await database.from("gav_processing_inactivity")
     .select("company_id,service_key,start_year,start_month,end_year,end_month")
     .in("company_id",selected).eq("service_key","FOLHA"));
  const activePeriod=(companyId:string,serviceKey:string)=>processingInactivePeriod(inactivePeriods,companyId,serviceKey,year,month);
  const found:any[]=[];
  for(let page=0;page<30;page++){
   const results=check(await database.from("gav_documents")
     .select("id,company_id,file_name,mime_type,relative_path,year,month,review_status,drive_file_id,drive_folder_link_id,drive_modified_at")
     .in("company_id",selected).eq("year",year).eq("month",month)
     .in("review_status",["PENDENTE","APROVADO"])
     .order("id").range(page*500,page*500+499));
   found.push(...results);
   if(results.length<500)break;
   if(page===29)fail("Muitos documentos para esta competência. Faça a conferência em partes.",409);
  }
  const identityByDocument=new Map<string,any>();
  for(let page=0;page<20;page++){
   const entries=check(await database.from("gav_fs12_pdf_identity").select("document_id,company_id,drive_modified_at,kind,year,month")
    .in("company_id",selected).eq("year",year).eq("month",month).or("detector_version.eq.2,and(detector_version.eq.1,kind.neq.none)").order("document_id").range(page*500,page*500+499));
   for(const entry of entries)identityByDocument.set(entry.document_id,entry);
   if(entries.length<500)break;
  }
  const cachedKind=(d:any)=>{
   const entry=identityByDocument.get(d.id);
   return entry&&entry.company_id===d.company_id&&entry.year===d.year&&entry.month===d.month&&Date.parse(entry.drive_modified_at)===Date.parse(d.drive_modified_at)?entry.kind:null;
  };
  const cachedPayroll=(kind:string)=>kind==="report"||kind==="annual13Report"?"payrollReport":kind==="receipt"||kind==="annual13Receipt"?"payrollReceipt":null;
  const cachedFiscal=(kind:string)=>kind==="darf"||kind==="annual13Darf"?"darf":kind==="fgts"?"fgts":kind==="dctfReceipt"||kind==="annual13FiscalReceipt"?"dctf":null;
  const evidenceByCompany=new Map<string,any>();
  for(const d of found){
   const identified=cachedKind(d);
   const typeForPeriod=identified&&((month===13)===String(identified).startsWith("annual13"))?identified:null;
   const kind=cachedFiscal(typeForPeriod)||evidence(d,year,month);
   const installment=installmentEvidence(d,year,month);
   const payroll=cachedPayroll(typeForPeriod)||payrollArtifactEvidence(d,year,month);
   if(!kind&&!installment&&!payroll)continue;
   if(!evidenceByCompany.has(d.company_id))evidenceByCompany.set(d.company_id,{darf:null,fgts:null,dctf:null,gps:null,parcelamento:null,payrollReceipt:null,payrollReport:null});
   const flags=evidenceByCompany.get(d.company_id);
   if(kind&&!flags[kind])flags[kind]={id:d.id,name:d.file_name,...(cachedFiscal(typeForPeriod)?{identifiedBy:"CONTEUDO"}:{})};
   if(installment&&!flags.parcelamento)flags.parcelamento={id:d.id,name:d.file_name};
   if(payroll&&(!flags[payroll]||(month===13&&firstAnnual(processingName(flags[payroll].name))&&!firstAnnual(processingName(d.file_name)))))flags[payroll]={id:d.id,name:d.file_name,...(cachedPayroll(typeForPeriod)?{identifiedBy:"CONTEUDO"}:{})};
  }
  const lookup=new Map(companyRows.map((c:any)=>[c.id,c]));
  const unresolved=found.filter(d=>!cachedKind(d)&&contentCandidate(d,year,month)&&!evidence(d,year,month)&&!payrollArtifactEvidence(d,year,month)&&!installmentEvidence(d,year,month));
  let access="",reads=0,contentChecked=0;
  const deadline=Date.now()+14000;
  for(const d of unresolved){
   const flags=evidenceByCompany.get(d.company_id)||{darf:null,fgts:null,dctf:null,gps:null,parcelamento:null,payrollReceipt:null,payrollReport:null};
   const n=processingName(d.file_name);
   const fiscalCandidate=/DCTF|DCTWEB|CTFWEB|DTCF|DCFT|DECLARAC|RECIB|RECBO/.test(n);
   const salaryCandidate=/RECIB|RECBO|RELAT|FOLHA|HOLERIT/.test(n);
   if(!(fiscalCandidate&&!flags.dctf)&&!(salaryCandidate&&(!flags.payrollReceipt||!flags.payrollReport)))continue;
   const key=d.id+":"+d.drive_modified_at+":"+year+":"+month;
   let kind=contentCache.get(key);
   if(kind===undefined){
    if(reads>=5||Date.now()>deadline)continue;
    reads++;
    try{
     access=access||await googleToken();
     const pdf=await readDoc(d,d.company_id,access);
     const c=lookup.get(d.company_id);
     kind=contentEvidence(pdf.lines.join(" "),year,month,c?.cnpj)||contentEvidence(pdf.visual.join(" "),year,month,c?.cnpj);
     if(contentCache.size>=500)contentCache.delete(contentCache.keys().next().value!);
     contentCache.set(key,kind);
    }catch(_e){continue;}
   }
   contentChecked++;
   if(kind&&!flags[kind]){flags[kind]={id:d.id,name:d.file_name,identifiedBy:"CONTEUDO"};evidenceByCompany.set(d.company_id,flags);}
  }
  const companies=selectedCompanies.map((c:any)=>{
   const records=evidenceByCompany.get(c.id)||{darf:null,fgts:null,dctf:null,gps:null,parcelamento:null,payrollReceipt:null,payrollReport:null};
   const parcelService=c.serviceKey==="PARCELAMENTOS";
   const exception=exceptionsByCompany.get(c.id)||{};
   const inssZero=!!exception.INSS?.active;
   const fgtsNoGuide=!!exception.FGTS?.active;
   // Mantém as formas de conclusão já aprovadas; justificativas substituem somente
   // a guia correspondente, na competência e empresa expressamente marcadas.
   const concluded=parcelService?!!records.parcelamento:
     !!records.gps||!!records.dctf||
     ((!!records.darf||inssZero)&&(!!records.fgts||fgtsNoGuide));
   const withoutMovement=activePeriod(c.id,c.serviceKey);
   const reason=withoutMovement?
      "Sem movimento registrado pela GAV desde "+String(withoutMovement.start_month).padStart(2,"0")+"/"+withoutMovement.start_year+" (controle interno)":
     parcelService?
      (records.parcelamento?"DARF de parcelamento da competência localizado":"DARF de parcelamento da competência não localizado"):
     records.gps?"GPS da competência localizada":
     records.dctf?"Recibo de entrega da DCTFWeb localizado":
     ((!!records.darf||inssZero)&&(!!records.fgts||fgtsNoGuide))?
      (inssZero||fgtsNoGuide?
       (inssZero?"DARF de INSS zerado registrado":"DARF de INSS localizado")+
       " + "+(fgtsNoGuide?"FGTS sem guia registrado":"FGTS mensal localizado")+
       " (controle administrativo)":
       "DARF de INSS e guia mensal do FGTS localizados"):
     "Faltam documentos para o fechamento documental";
   return {id:c.id,code:c.code,legalName:c.legal_name,cnpj:c.cnpj,serviceKey:c.serviceKey,
     serviceLabel:parcelService?"Parcelamentos":"Folha",
     payrollSystemGav:c.payroll_system_gav===true,
     status:withoutMovement?"SEM_MOVIMENTO":concluded?"CONCLUIDA":"PENDENTE",
     inactivityActive:!!withoutMovement&&withoutMovement.end_year===null,
     reason,evidence:records,obligationExceptions:exception,
     payrollPrepared:!parcelService&&!!records.payrollReceipt&&!!records.payrollReport};
  });
  return respond({officeId,year,month,companies,total:companies.length,
    concluded:companies.filter((c:any)=>c.status==="CONCLUIDA").length,
    pending:companies.filter((c:any)=>c.status==="PENDENTE").length,
    withoutMovement:companies.filter((c:any)=>c.status==="SEM_MOVIMENTO").length,
    payrollPrepared:companies.filter((c:any)=>c.serviceKey==="FOLHA"&&c.status!=="SEM_MOVIMENTO"&&c.payrollPrepared).length,
    payrollTotal:companies.filter((c:any)=>c.serviceKey==="FOLHA"&&c.status!=="SEM_MOVIMENTO").length,
    checkedDocuments:found.length,contentChecked,driveSync});
 }catch(e:any){return respond({error:String(e?.message||"Falha ao conferir o processamento.")},e?.status||500)}
});