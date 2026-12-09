import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.76.1";
import {getDocumentProxy} from "npm:unpdf@0.12.2";
import {parseCreditSummary,nameOk,readReceiptIdentity,parseDctfCompensations} from "./credit-summary.js";
const db=createClient(Deno.env.get("SUPABASE_URL")!,(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!,{auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://gavsolucoescontabeis-commits.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json"}});
const deny=(message:string,status=400):never=>{throw {message,status};};
const get=(r:any)=>{if(r.error)deny("Consulta ao Compartilhamento indisponível.",502);return r.data;};
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(n=>n.toString(16).padStart(2,"0")).join("");
const active=async(id:string)=>!!get(await db.from("gav_admin_users").select("user_id").eq("user_id",id).eq("active",true).maybeSingle());
async function admin(req:Request){
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
 if(!token)deny("Entre na administração GAV.",401);
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.email?.toLowerCase()!=="gavsolucoescontabeis@gmail.com"||!user.email_confirmed_at||!user.app_metadata?.providers?.includes("google")||!await active(user.id))deny("Administração GAV não autorizada.",403);
 return user!.id;
}
async function device(req:Request){
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
 if(!/^gavf_[a-f0-9]{64}$/.test(token))deny("Autorize o GAV Fiscal no Compartilhamento.",401);
 const row=get(await db.from("gav_fiscal_credit_access").select("owner_id").eq("token_hash",await hash(token)).maybeSingle());
 if(!row||!await active(row.owner_id))deny("Acesso revogado. Autorize novamente.",401);
}
async function googleToken(){
 const client=Deno.env.get("GOOGLE_OAUTH_CLIENT_ID"),secret=Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET"),refresh=get(await db.rpc("gav_read_drive_refresh"));
 if(!client||!secret||!refresh)deny("Drive não autorizado.",409);
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client!,client_secret:secret!,refresh_token:refresh,grant_type:"refresh_token"})});
 if(!r.ok)deny("Conexão do Drive precisa ser renovada.",409);
 return (await r.json()).access_token;
}
async function info(id:string,token:string){
 const u=new URL("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(id));u.searchParams.set("fields","id,parents,trashed,mimeType,size,modifiedTime");
 const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});if(!r.ok)throw Error("Metadados do documento indisponíveis.");return r.json();
}
async function readDoc(doc:any,companyId:string,access:string){
 const folder=get(await db.from("gav_drive_folders").select("drive_folder_id").eq("id",doc.drive_folder_link_id).eq("company_id",companyId).eq("is_active",true).maybeSingle());
 if(!folder)throw Error("Pasta não autorizada.");
 let node=await info(doc.drive_file_id,access);
 if(node.trashed||node.mimeType!=="application/pdf"||!node.modifiedTime||Date.parse(node.modifiedTime)!==Date.parse(doc.drive_modified_at))throw Error("Documento alterado; aguardar indexação.");
 if(!Number.isFinite(Number(node.size))||Number(node.size)>3000000)throw Error("Resumo acima do limite de leitura.");
 let parents=node.parents||[],valid=false;const seen=new Set<string>();
 for(let n=0;n<24&&parents.length;n++){if(parents.includes(folder.drive_folder_id)){valid=true;break;}const id=parents.find((x:string)=>!seen.has(x));if(!id)break;seen.add(id);node=await info(id,access);if(node.trashed)break;parents=node.parents||[];}
 if(!valid)throw Error("Documento fora da pasta vinculada.");
 const r=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(doc.drive_file_id)+"?alt=media",{headers:{Authorization:"Bearer "+access}});
 if(!r.ok)throw Error("PDF indisponível.");
 const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>3000000)throw Error("PDF acima do limite.");
 const pdf=await getDocumentProxy(bytes,{isEvalSupported:false,disableFontFace:true,useSystemFonts:false});
 try{if(pdf.numPages>10)throw Error("Resumo acima de 10 páginas.");const lines:string[]=[],visual:string[]=[];for(let n=1;n<=pdf.numPages;n++){const page=await pdf.getPage(n);const content=await page.getTextContent();const viewport=page.getViewport({scale:1});const pos:any[]=[];for(const item of content.items)if("str" in item){lines.push(String(item.str));const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);pos.push({x,y,s:String(item.str)});}pos.sort((a,b)=>a.y-b.y||a.x-b.x);const groups:any[]=[];for(const item of pos){let line=groups.at(-1);if(!line||Math.abs(line.y-item.y)>2.3){line={y:item.y,parts:[]};groups.push(line);}line.parts.push(item);}visual.push(...groups.map(line=>line.parts.sort((a:any,b:any)=>a.x-b.x).map((x:any)=>x.s).join(" ")));}return {lines,visual};}finally{await pdf.destroy();}
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 try{
  if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==origin))deny("Origem não autorizada.",403);
  const b=await req.json();
  if(b.action==="authorize"||b.action==="revoke"||b.action==="authorization-status"){
   const owner_id=await admin(req);
   if(b.action==="authorization-status"){
    const row=get(await db.from("gav_fiscal_credit_access").select("issued_at").eq("owner_id",owner_id).maybeSingle());
    return reply({authorized:!!row,issuedAt:row?.issued_at||null});
   }
   if(b.action==="revoke"){get(await db.from("gav_fiscal_credit_access").delete().eq("owner_id",owner_id));return reply({ok:true});}
   const token="gavf_"+Array.from(crypto.getRandomValues(new Uint8Array(32))).map(n=>n.toString(16).padStart(2,"0")).join("");
   get(await db.from("gav_fiscal_credit_access").upsert({owner_id,token_hash:await hash(token),issued_at:new Date().toISOString()},{onConflict:"owner_id"}));
   return reply({token});
  }
  await device(req);
  if(b.action==="status")return reply({ok:true});
  if(b.action!=="month"&&b.action!=="compensations")deny("Ação não autorizada.");
  const cnpj=String(b.cnpj||""),year=Number(b.year),month=Number(b.month);
  if(!/^\d{14}$/.test(cnpj)||!Number.isInteger(year)||year<2021||year>2100||!Number.isInteger(month)||month<1||month>12)deny("CNPJ ou competência inválida.");
  const company=get(await db.from("gav_companies").select("id").eq("cnpj",cnpj).eq("is_active",true).maybeSingle());
  if(!company)deny("Empresa não localizada no Compartilhamento.",404);
  const all=get(await db.from("gav_documents").select("id,drive_file_id,drive_folder_link_id,file_name,relative_path,drive_modified_at,review_status").eq("company_id",company.id).eq("year",year).eq("month",month).eq("mime_type","application/pdf").not("review_status","in",'("REMOVIDO","BLOQUEADO")').limit(1001));
  const pending=(reason:string)=>reply({status:"PENDENTE",cnpj,year,month,reason});
  if(all.length>1000)return pending("Competência com muitos documentos; conferir índice.");
  if(b.action==="compensations"){
   const monthly=(d:any)=>!/(?:^|[^A-Z0-9])(?:13[º°O]?|DECIMO TERCEIRO)(?:[^A-Z0-9]|$)/i.test(String(d.relative_path||"").normalize("NFD").replace(/[\u0300-\u036f]/g,""));
   const docs=all.filter((d:any)=>monthly(d)&&/DECLARACAO[\s_-]*COMPLETA.*DCTF/i.test(String(d.file_name).normalize("NFD").replace(/[\u0300-\u036f]/g,"")));
   if(!docs.length)return pending("Declaração completa DCTFWeb não localizada.");
   if(docs.length>10)return pending("Muitas versões da declaração; conferir.");
   const access=await googleToken(),found:any[]=[];
   for(const doc of docs){
    try{const page=await readDoc(doc,company.id,access);let r=parseDctfCompensations(page.lines,{cnpj,year,month});if(r.status!=="OK")r=parseDctfCompensations(page.visual,{cnpj,year,month});if(r.status!=="OK")return pending(r.reason||"Declaração não validada.");found.push({...r,sourceUrl:"https://drive.google.com/file/d/"+encodeURIComponent(doc.drive_file_id)+"/view"});}
    catch(err){return pending(String(err?.message||"Falha de leitura da declaração."));}
   }
   found.sort((a,b)=>b.transmission.localeCompare(a.transmission));
   const first=found[0];
   if(found.some(r=>(r.receipt===first.receipt||r.transmission===first.transmission)&&(r.receipt!==first.receipt||r.transmission!==first.transmission||r.compensationCents!==first.compensationCents||JSON.stringify(r.processes)!==JSON.stringify(first.processes))))return pending("Declarações conflitantes.");
   const receipts=all.filter((d:any)=>monthly(d)&&/RECIBO.*DCTF/i.test(String(d.file_name)));
   if(receipts.length>10)return pending("Muitas versões do recibo.");
   for(const doc of receipts){
    try{const page=await readDoc(doc,company.id,access);const r=readReceiptIdentity(page.lines,{cnpj,year,month})||readReceiptIdentity(page.visual,{cnpj,year,month});if(!r||r.transmission>first.transmission||(r.transmission===first.transmission&&r.receipt.replace(/^0+/,"")!==first.receipt.replace(/^0+/,"")))return pending("Recibo não conferido ou declaração completa desatualizada.");}
    catch{return pending("Não foi possível conferir o recibo.");}
   }
   return reply(first);
  }
  const docs=all.filter((d:any)=>nameOk(d.file_name)&&!/(?:^|[^A-Z0-9])(?:13[º°O]?|DECIMO TERCEIRO)(?:[^A-Z0-9]|$)/i.test(String(d.relative_path||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")));
  if(!docs.length)return pending("Resumo de Créditos não localizado no índice.");
  if(docs.length>10)return pending("Muitas versões do resumo; revisar documentos.");
  const access=await googleToken();const rows:any[]=[];
  for(const doc of docs){
   try{const page=await readDoc(doc,company.id,access);let result=parseCreditSummary(page.lines,{cnpj,year,month});if(result.status!=="OK")result=parseCreditSummary(page.visual,{cnpj,year,month});if(result.status!=="OK")return pending(result.reason||"Resumo não validado.");rows.push({...result,sourceId:doc.id,sourceName:doc.file_name,sourceUrl:"https://drive.google.com/file/d/"+encodeURIComponent(doc.drive_file_id)+"/view"});}
   catch(e){return pending(String(e?.message||"Falha de leitura do resumo."));}
  }
  rows.sort((a,b)=>b.transmission.localeCompare(a.transmission));
  const first=rows[0];
  if(rows.some(r=>(r.receipt===first.receipt||r.transmission===first.transmission)&&["receipt","transmission","reportedCents","linkedCents","balanceCents"].some(k=>r[k]!==first[k])))return pending("Resumos conflitantes; conferir retificação.");
  // A newer receipt without corresponding summary invalidates the old balance.
  const receipts=all.filter((d:any)=>/RECIBO.*DCTF/i.test(String(d.file_name))&&!/(?:^|[^A-Z0-9])(?:13[º°O]?|DECIMO TERCEIRO)(?:[^A-Z0-9]|$)/i.test(String(d.relative_path||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")));
  if(receipts.length>10)return pending("Muitas versões do recibo; conferir retificação.");
  for(const doc of receipts){
   try{
    const page=await readDoc(doc,company.id,access);
    const r=readReceiptIdentity(page.lines,{cnpj,year,month})||readReceiptIdentity(page.visual,{cnpj,year,month});
    if(!r)return pending("Recibo não validado; não confirmar saldo de eventual versão anterior.");
    if(r.transmission>first.transmission||(r.transmission===first.transmission&&r.receipt.replace(/^0+/,"")!==first.receipt.replace(/^0+/,"")))return pending("Existe recibo mais recente ou conflitante. Aguardando o Resumo de Créditos correspondente.");
   }catch(e){return pending("Não foi possível conferir a versão do recibo: "+String(e?.message||"falha de leitura"));}
  }
  return reply(first);
 }catch(e){return reply({error:String(e?.message||"Consulta indisponível.").slice(0,200)},e?.status||502);}
});
