import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.76.1";
const URL_DB = Deno.env.get("SUPABASE_URL")!;
const SECRET = (JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!;
const db = createClient(URL_DB, SECRET, {auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://gavsolucoescontabeis-commits.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const roots:Record<string,string>={"DS CONTÁBIL":"1IqxunIzcO0BmwQex6cnITI_jQbppHV5J","REL GAV":"1mIMb7ZF7vBZi_EEwBl_SASVU1gAtzUJ9"};
const respond=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json",...cors}});
function fail(message:string,status=400):never{throw {message,status}}
function val<T=any>(result:{data:T,error:any}):T{if(result.error){console.error("gav-office-catalog db",result.error.code);fail("Erro ao consultar ou salvar cadastro.",502)}return result.data}
async function googleToken(){
 const client=Deno.env.get("GOOGLE_OAUTH_CLIENT_ID"),secret=Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");
 if(!client||!secret)fail("Credenciais do Drive ainda não configuradas.",409);
 const refresh=val(await db.rpc("gav_read_drive_refresh"));
 if(!refresh)fail("Drive desconectado. Renove a autorização pelo painel administrativo.",409);
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client,client_secret:secret,refresh_token:String(refresh),grant_type:"refresh_token"})});
 if(!r.ok)fail("Autorização do Drive expirada. Renove pela conta GAV.",409);
 const data=await r.json();
 if(!data.access_token)fail("O Google não devolveu uma autorização válida.",502);
 return String(data.access_token);
}
async function drive(path:string,token:string,q:Record<string,string>={}){
 const u=new URL("https://www.googleapis.com/drive/v3/"+path);
 for(const [k,v] of Object.entries(q))u.searchParams.set(k,v);
 const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});
 if(!r.ok)fail("Falha na consulta do Google Drive ("+r.status+").",502);
 return await r.json();
}
async function folders(root:string,token:string){
 const results:any[]=[];let next="";
 do{
  const params:Record<string,string>={q:"'"+root+"' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder'",fields:"nextPageToken,files(id,name,mimeType,parents,trashed)",pageSize:"1000",supportsAllDrives:"true",includeItemsFromAllDrives:"true"};
  if(next)params.pageToken=next;
  const r=await drive("files",token,params);
  results.push(...(r.files||[]));
  if(results.length>3000)fail("Há muitas pastas para conferir automaticamente.",409);
  next=r.nextPageToken||"";
 }while(next);
 return results.filter(f=>f.mimeType==="application/vnd.google-apps.folder"&&f.parents?.includes(root)&&!f.trashed);
}
function digits(v:any){return String(v||"").replace(/\D/g,"")}
function validCnpj(v:string){
 if(v.length!==14||/^(\d)\1+$/.test(v))return false;
 for(const k of [12,13]){
  const w=k===12?[5,4,3,2,9,8,7,6,5,4,3,2]:[6,5,4,3,2,9,8,7,6,5,4,3,2];
  const d=11-(w.reduce((n,weight,i)=>n+Number(v[i])*weight,0)%11);
  if(Number(v[k])!==(d>9?0:d))return false;
 }
 return true;
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 try{
  if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==origin))fail("Origem não permitida.",403);
  const jwt=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
  const {data:{user},error}=await db.auth.getUser(jwt);
  if(error||!user||!user.email_confirmed_at||user.email?.toLowerCase()!=="gavsolucoescontabeis@gmail.com"||!user.app_metadata?.providers?.includes("google"))fail("Somente administrador GAV.",403);
  if(!val(await db.from("gav_admin_users").select("user_id").eq("user_id",user.id).eq("active",true).maybeSingle()))fail("Administrador não autorizado.",403);
  const b=await req.json(),action=String(b.action||""),officeId=String(b.officeId||"");
  const office=val(await db.from("gav_offices").select("id,code,display_name").eq("id",officeId).maybeSingle());
  if(!office||!roots[office.code])fail("Selecione DS CONTÁBIL ou GAV.",400);
  const root=roots[office.code];
  if(action==="list"){
   // Reuse the verified discovery inventory on OAuth failure, never pretend
   // the cached list was freshly retrieved from Google.
   let found:any[]=[],stale=false,warning="";
   const checkedAt=new Date().toISOString();
   const last=val(await db.from("gav_drive_discovery_status")
     .select("last_success_at,last_error").eq("office_id",office.id).maybeSingle());
   try{
    const token=await googleToken();
    found=await folders(root,token);
   }catch(e:any){
    stale=true;
    const cached=val(await db.from("gav_drive_discovered_folders")
     .select("drive_folder_id,folder_name").eq("office_id",office.id)
     .eq("is_present",true).limit(3000));
    found=cached.map((f:any)=>({id:f.drive_folder_id,name:f.folder_name}));
    warning="O Drive não pôde ser consultado agora: "+String(e?.message||"autorização indisponível")+
     ". Exibindo a última relação conhecida; nenhuma pasta foi excluída. "+
     "Para atualizar as pastas e abrir PDFs, use Autorizar / renovar Google Drive.";
   }
   const co=val(await db.from("gav_companies")
    .select("id,code,cnpj,legal_name,folder_label").eq("office_id",office.id));
   const linked=val(await db.from("gav_drive_folders")
    .select("company_id,drive_folder_id").eq("is_active",true));
   const list=found.map((f:any)=>{
    const match=co.find((x:any)=>x.folder_label===f.name);
    const code=f.name.match(/^\s*(\d{1,4})(?:\s|[_.-]|$)/)?.[1]||"";
    return {id:f.id,name:f.name,code,companyId:match?.id||null,hasCnpj:!!match,
     linked:!!match&&linked.some((l:any)=>l.company_id===match.id&&l.drive_folder_id===f.id)};
   }).sort((a:any,b:any)=>Number(!!b.code)-Number(!!a.code)||
    a.name.localeCompare(b.name,"pt-BR",{numeric:true}));
   return respond({office:office.display_name,rootConnected:!stale,
    folderCount:list.length,folders:list,stale,warning,checkedAt,
    lastSuccessAt:stale?(last?.last_success_at||null):checkedAt});
  }
  if(action==="register"){
   const token=await googleToken();
   const folderId=String(b.folderId||""),cnpj=digits(b.cnpj),name=String(b.legalName||"").trim().replace(/\s+/g," ").slice(0,180);
   if(!validCnpj(cnpj))fail("CNPJ inválido. Confira os 14 números.",400);
   if(name.length<2)fail("Informe a razão social/nome da empresa.",400);
   const folder=await drive("files/"+encodeURIComponent(folderId),token,{fields:"id,name,mimeType,parents,trashed",supportsAllDrives:"true"});
   if(folder.mimeType!=="application/vnd.google-apps.folder"||folder.trashed||!folder.parents?.includes(root))fail("A pasta não pertence ao escritório escolhido.",409);
   const code=String(folder.name).match(/^\s*(\d{1,4})(?:\s|[_.-]|$)/)?.[1]||null;
   const byCnpj=val(await db.from("gav_companies").select("id,office_id,folder_label,code,legal_name").eq("cnpj",cnpj).maybeSingle());
   if(byCnpj&&byCnpj.office_id!==office.id)fail("CNPJ já cadastrado em outro escritório. Confira o vínculo.",409);
   if(byCnpj&&byCnpj.folder_label&&byCnpj.folder_label!==folder.name)fail("CNPJ já vinculado a outra pasta. Conferência necessária.",409);
   const byFolder=val(await db.from("gav_companies").select("id,cnpj").eq("office_id",office.id).eq("folder_label",folder.name).maybeSingle());
   if(byFolder&&byFolder.cnpj!==cnpj)fail("Esta pasta já pertence a outro CNPJ.",409);
   if(code){
    const sameCode=val(await db.from("gav_companies").select("id,cnpj").eq("office_id",office.id).eq("code",code));
    if(sameCode.some((c:any)=>c.cnpj!==cnpj))fail("Código repetido neste escritório. Confira antes de cadastrar.",409);
   }
   const otherLink=val(await db.from("gav_drive_folders").select("company_id").eq("drive_folder_id",folder.id).eq("is_active",true));
   if(otherLink.some((l:any)=>l.company_id!==byCnpj?.id))fail("Esta pasta já está vinculada a outra empresa.",409);
   let companyId=byCnpj?.id;
   if(!companyId){
    const company=val(await db.from("gav_companies").insert({office_id:office.id,code,legal_name:name,cnpj,folder_label:folder.name,is_active:true}).select("id").single());
    companyId=company.id;
   }
   val(await db.from("gav_drive_candidates").upsert({company_id:companyId,folder_id:folder.id,expected_parent_id:root,label:folder.name,verified_at:new Date().toISOString()},{onConflict:"company_id"}));
   if(!otherLink.length)val(await db.from("gav_drive_folders").insert({company_id:companyId,drive_folder_id:folder.id,drive_parent_id:root,approved_by:user.id,is_active:true,auto_publish_new:false}));
   val(await db.from("gav_audit_events").insert({actor_user_id:user.id,company_id:companyId,action:"OFFICE_DRIVE_LINK_REGISTERED"}));
   return respond({ok:true,companyId,folder:folder.name,notice:"Empresa vinculada. Documentos antigos NÃO publicados; faça a primeira indexação e confira."});
  }
  fail("Ação não permitida.",400);
 }catch(e:any){return respond({error:String(e.message||"Erro de leitura de pastas")},e.status||500)}
});