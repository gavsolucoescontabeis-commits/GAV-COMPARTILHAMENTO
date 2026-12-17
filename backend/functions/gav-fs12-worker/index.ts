import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.76.1";
import {getDocumentProxy} from "npm:unpdf@0.12.2";
import {groupPdfTextItems,identifyFs12Pdf,FS12_IDENTITY_VERSION} from "./fs12-extract.js";
import {readFs12Row,fs12PendingGroups,fs12GroupStale,fs12GroupHasDocs} from "./fs12.js";
const db=createClient(Deno.env.get("SUPABASE_URL")!,(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!,{auth:{persistSession:false,autoRefreshToken:false}});
const reply=(body:any,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const get=(r:any)=>{if(r.error)throw Error("Consulta interna indisponível");return r.data;};
async function googleToken(){
 const client=Deno.env.get("GOOGLE_OAUTH_CLIENT_ID"),secret=Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET"),refresh=get(await db.rpc("gav_read_drive_refresh"));
 if(!client||!secret||!refresh)throw Error("Drive não autorizado");
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client,client_secret:secret,refresh_token:refresh,grant_type:"refresh_token"})});
 if(!r.ok)throw Error("Drive não autorizado");return (await r.json()).access_token;
}
async function info(id:string,token:string){
 const u=new URL("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(id));u.searchParams.set("fields","id,parents,trashed,mimeType,size,modifiedTime");
 const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});if(!r.ok)throw Error("Metadados indisponíveis");return await r.json();
}

// A tick reads one document group for one company. A DB lease prevents overlapping workers.
const groupKeys:Record<string,string[]>={report:["report","receipt"],fgts:["fgts","fgtsDetail"],cpp:["dctf","darf"],annual:["annual13Report","annual13Receipt"],cpp13:["annual13Dctf","annual13FiscalReceipt","annual13Darf"]};
const order=["report","fgts","cpp","annual","cpp13"];
async function signature(m:any,group:string){
 const d=m.documents||{};
 // Reprocessar uma vez só as pendências da CPP com o leitor corrigido.
 const value=(group==="cpp"||group==="cpp13"?"v2-cpp|":group==="report"?"v2-report|":"v1|")+(groupKeys[group]||[]).flatMap(k=>(d[k]||[]).map((x:any)=>k+":"+x.id+":"+String(x.modifiedAt||""))).sort().join("|");
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)))).map(n=>n.toString(16).padStart(2,"0")).join("");
}
const currentPa=()=>{
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).formatToParts(new Date());
 return parts.find(p=>p.type==="year")!.value+"-"+parts.find(p=>p.type==="month")!.value;
};
async function fs12(action:string,body:any,headers:Headers){
 const jwt=headers.get("authorization"),internal=headers.get("x-gav-internal-token");
 const key=headers.get("apikey");
 if(!jwt||!internal)throw Error("Agendamento sem autenticação");
 const response=await fetch(Deno.env.get("SUPABASE_URL")+"/functions/v1/gav-fs12",{method:"POST",headers:{"Content-Type":"application/json","Authorization":jwt,"x-gav-internal-token":internal,...(key?{apikey:key}:{})},body:JSON.stringify({action,...body})});
 if(!response.ok){await response.body?.cancel();throw Error("FS12 HTTP "+response.status);}
 return response.json();
}
async function readPages(documentId:string,type:string,companyId:string,access:string){
 const doc=get(await db.from("gav_documents").select("id,company_id,drive_file_id,drive_folder_link_id,drive_modified_at,mime_type,year,month").eq("id",documentId).eq("company_id",companyId).eq("review_status","APROVADO").not("published_at","is",null).eq("mime_type","application/pdf").maybeSingle());
 if(!doc)throw Error("Drive: documento não autorizado");
 const folder=get(await db.from("gav_drive_folders").select("drive_folder_id").eq("id",doc.drive_folder_link_id).eq("company_id",companyId).eq("is_active",true).maybeSingle());
 if(!folder)throw Error("Drive: pasta não autorizada");
 let node=await info(doc.drive_file_id,access);
 if(node.trashed||node.mimeType!=="application/pdf"||!node.modifiedTime||Date.parse(node.modifiedTime)!==Date.parse(doc.drive_modified_at))throw Error("Drive: documento alterado; aguardar indexação");
 if(!Number.isFinite(Number(node.size))||Number(node.size)>15000000)throw Error("Documento acima do limite de 15 MB da leitura automática");
 let parents=node.parents||[],valid=false;
 const seen=new Set<string>();
 for(let n=0;n<24&&parents.length;n++){if(parents.includes(folder.drive_folder_id)){valid=true;break;}const id=parents.find((x:string)=>!seen.has(x));if(!id)break;seen.add(id);node=await info(id,access);if(node.trashed)break;parents=node.parents||[];}
 if(!valid)throw Error("Drive: documento fora da pasta vinculada");
 const response=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(doc.drive_file_id)+"?alt=media",{headers:{Authorization:"Bearer "+access}});
 if(!response.ok)throw Error("Drive: transferência indisponível");
 const data=new Uint8Array(await response.arrayBuffer());
 if(data.length>15000000)throw Error("Documento acima do limite automático");
 const pdf=await getDocumentProxy(data,{isEvalSupported:false,disableFontFace:true,useSystemFonts:false});
 try{
  if(type==="receipt"&&pdf.numPages>150)throw Error("Recibos acima de 150 páginas");
  if(type==="dctf"&&pdf.numPages>30)throw Error("DCTFWeb acima de 30 páginas");
  const nums=type==="dctf"||type==="receipt"?Array.from({length:pdf.numPages},(_,i)=>i+1):
   type==="fgtsDetail"?Array.from({length:Math.min(pdf.numPages,30)},(_,i)=>i+1):
   (type==="report"||type==="identify")?(pdf.numPages<=6?Array.from({length:pdf.numPages},(_,i)=>i+1):[...new Set([1,2,pdf.numPages-2,pdf.numPages-1,pdf.numPages])]):
   Array.from({length:Math.min(pdf.numPages,4)},(_,i)=>i+1);
  const pages=[];
  for(const n of nums){
   const page=await pdf.getPage(n),txt=await page.getTextContent();
   const viewport=["fgtsDetail","dctf","darf"].includes(type)?page.getViewport({scale:1}):null;
   const lines=groupPdfTextItems(txt.items,viewport);
   const stream=["dctf","report","identify"].includes(type)?txt.items.map((it:any)=>String(it.str||"")).filter(Boolean):null;
   const visual=type==="identify"?groupPdfTextItems(txt.items,page.getViewport({scale:1})):null;
   pages.push({page:n,lines,stream,visual});
  }
  return pages;
 }finally{await pdf.destroy();}
}
Deno.serve(async req=>{
 let lease:string|null=null;
 let attempts:Record<string,any>={};
 let pa="";
 try{
  const token=req.headers.get("x-gav-internal-token")||"";
  if(req.method!=="POST"||token.length<40||token.length>150||get(await db.rpc("gav_validate_drive_scheduler",{p_token:token}))!==true)return reply({error:"Não autorizado"},403);
  const body=await req.json();
  if(body.action!=="run")return reply({error:"Ação inválida"},400);
  const preferred=typeof body.companyId==="string"&&/^[a-f0-9-]{36}$/i.test(body.companyId)?body.companyId:null;
  const claimed=get(await db.rpc("gav_fs12_worker_claim",{p_preferred_company:preferred}));
  const claim=Array.isArray(claimed)?claimed[0]:claimed;
  if(!claim?.company_id)return reply({ok:true,state:"IDLE"});
  lease=claim.lease_token;pa=currentPa();
  attempts=claim.pa===pa?claim.attempts||{}:{};
  const companyId=claim.company_id;
  const data=await fs12("company",{companyId,pa,leaseToken:lease},req.headers);
  const months=Array.isArray(data.months)?data.months:[];
  let job:any=null;
  const pendingAnnualYears=new Set(months.filter((m:any)=>m.month===12&&fs12PendingGroups(m).some((g:string)=>g==="annual"||g==="cpp13")).map((m:any)=>m.year));
  // Current factor-R period first, additional consultation month last.
  for(const m of [...months.filter((x:any)=>x.inFactorR!==false),...months.filter((x:any)=>x.inFactorR===false)]){
   const pending=new Set(fs12PendingGroups(m));
   // Se a folha foi marcada sem movimento, só investigar PDFs novos, sem
   // modificar a marca; um documento classificado é evidência de retomada.
   const unknown=m.documents?.unidentified||[];
   if(m.noMovement!==true){
   for(const group of order){
    if(!fs12GroupHasDocs(m,group)||(!pending.has(group)&&!fs12GroupStale(m,group,false)))continue;
    if(group==="fgts"&&!(m.documents?.fgts||[]).length)continue;
    const key=m.key+"/"+group,sig=await signature(m,group),previous=attempts[key];
    // Completed read attempts are retried only for changed source files; transient errors retry after 15 minutes.
    if(previous?.sig===sig&&(previous.state==="DONE"||Date.now()-Date.parse(previous.at)<15*60000))continue;
    job={m,group,key,sig};break;
   }
   }
   if(!job&&(pending.size||m.noMovement===true||(m.month===11&&pendingAnnualYears.has(m.year)))){
    for(const doc of unknown){
     const key="identity/"+doc.id,sig="v"+FS12_IDENTITY_VERSION+"|"+String(doc.modifiedAt),prior=attempts[key];
     if(prior?.sig===sig&&Date.now()-Date.parse(prior.at)<15*60000)continue;
     job={m,group:"identity",key,sig,doc};break;
    }
   }
   if(job)break;
  }
  if(!job){
   get(await db.rpc("gav_fs12_worker_finish",{p_token:lease,p_pa:pa,p_attempts:attempts,p_continue:false,p_status:"CONCLUIDO"}));
   lease=null;return reply({ok:true,state:"COMPANY_DONE",companyId});
  }
  attempts[job.key]={sig:job.sig,at:new Date().toISOString(),state:"RUNNING"};
  if(get(await db.rpc("gav_fs12_worker_attempt",{p_token:lease,p_pa:pa,p_attempts:attempts}))!==true)throw Error("Lease expirado");
  const access=await googleToken();
  if(job.group==="identity"){
   try{
    const doc=job.doc;
    const pages=await readPages(doc.id,"identify",companyId,access);
    const expected={year:doc.year,month:doc.month,cnpj:data.company.cnpj,legalName:data.company.legalName};
    let kind=identifyFs12Pdf(pages,expected);
    if(kind==="none")kind=identifyFs12Pdf(pages.map(p=>({...p,lines:p.visual||p.lines})),expected);
    if(get(await db.rpc("gav_fs12_worker_valid_lease",{p_token:lease}))!==true)throw Error("Lease expirado");
    // Confere novamente a versão indexada antes da gravação.
    const current=get(await db.from("gav_documents").select("id,drive_modified_at,year,month").eq("id",doc.id).eq("company_id",companyId).eq("review_status","APROVADO").not("published_at","is",null).maybeSingle());
    if(!current||Date.parse(current.drive_modified_at)!==Date.parse(doc.modifiedAt)||current.year!==doc.year||current.month!==doc.month)throw Error("Drive: arquivo alterado durante identificação");
    get(await db.from("gav_fs12_pdf_identity").upsert({document_id:doc.id,company_id:companyId,year:doc.year,month:doc.month,drive_modified_at:doc.modifiedAt,kind,detector_version:FS12_IDENTITY_VERSION,updated_at:new Date().toISOString()},{onConflict:"document_id"}));
    delete attempts[job.key]; // A identificação definitiva está no banco, não na fila temporária.
    get(await db.rpc("gav_fs12_worker_finish",{p_token:lease,p_pa:pa,p_attempts:attempts,p_continue:true,p_status:"OK"}));
    lease=null;return reply({ok:true,state:"IDENTIFIED",kind,period:job.m.key});
   }catch(err){
    attempts[job.key]={sig:job.sig,at:new Date().toISOString(),state:"RETRY"};
    get(await db.rpc("gav_fs12_worker_finish",{p_token:lease,p_pa:pa,p_attempts:attempts,p_continue:true,p_status:"ERROR"}));
    lease=null;return reply({ok:false,state:"IDENTITY_RETRY"});
   }
  }
  const read=await readFs12Row({m:job.m,groups:[job.group],targetCompany:companyId,expectedCompany:data.company,readPages:(id:string,type:string,c:string)=>readPages(id,type,c,access),isDriveFailure:(e:any)=>/Drive|Google|token|401|403|409/.test(e?.message||"")});
  if(get(await db.rpc("gav_fs12_worker_valid_lease",{p_token:lease}))!==true)throw Error("Lease expirado");
  const saved=await fs12("saveExtractionBatch",{companyId,pa,leaseToken:lease,rows:[read]},req.headers);
  const statusKey:Record<string,string>={report:"reportStatus",fgts:"fgtsStatus",cpp:"cppDarfStatus",annual:"decimo13Status",cpp13:"cpp13Status"};
  const state=String((read as any)[statusKey[job.group]]||"NO_TOTAL");
  attempts[job.key]={sig:job.sig,at:new Date().toISOString(),state:state==="ERROR"?"RETRY":"DONE"};
  if(get(await db.rpc("gav_fs12_worker_finish",{p_token:lease,p_pa:pa,p_attempts:attempts,p_continue:true,p_status:state}))!==true)throw Error("Não foi possível finalizar a etapa");
  lease=null;return reply({ok:true,state:"PROCESSED",companyId,period:job.m.key,group:job.group,readStatus:state,saved:saved.saved});
 }catch(e){
  if(lease){try{await db.rpc("gav_fs12_worker_finish",{p_token:lease,p_pa:pa,p_attempts:attempts,p_continue:false,p_status:"ERRO"});}catch(_){}}
  console.warn("FS12 automático: falha em etapa de processamento");
  return reply({ok:false,state:"ERROR",error:String(e?.message||"Falha automática").slice(0,120)},502);
 }
});
