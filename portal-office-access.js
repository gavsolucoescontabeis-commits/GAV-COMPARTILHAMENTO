/* Administração individual dos logins dos escritórios TTM e DS.
   A permissão é validada no banco e no servidor, nunca neste componente. */
export function createOfficeAccess({invoke,esc,refresh,toast,offices}){
 let users=[],loading=false,error="",credential=null;
 let folhaStatus=null,folhaToken="",folhaBusy=false,folhaMessage="",folhaSeq=0;
 let fiscalStatus=null,fiscalToken="",fiscalBusy=false,fiscalMessage="",fiscalSeq=0;
 const allowed=()=>offices().filter(o=>["TTM","DS CONTÁBIL"].includes(o.code));
 const officeName=id=>offices().find(o=>o.id===id)?.display_name||"Escritório";
 function fiscalPanel(){
  const status=fiscalStatus===null?"Status ainda não consultado.":fiscalStatus.authorized?"Autorização gerada — válida para todas as empresas ativas.":"Não autorizado.";
  return '<div class="card card-pad" style="margin:15px 0">'+
   '<div class="gav-access-user"><div class="gav-access-details"><strong>GAV Fiscal</strong><small>'+esc(status)+'</small>'+
   '<p class="subtle">Acesso técnico somente para consulta dos Resumos de Créditos da DCTFWeb. Uma autorização para todas as empresas. Não depende do FS12.</p>'+
   '<p class="subtle">A autorização gerada não comprova que o Fiscal já foi conectado neste computador.</p></div></div>'+
   '<div class="gav-access-actions"><button type="button" data-fiscal-access="generate" class="btn btn-dark btn-small" '+(fiscalBusy?'disabled':'')+'>'+(fiscalStatus?.authorized?'Gerar nova autorização':'Autorizar GAV Fiscal')+'</button>'+
   '<button type="button" data-fiscal-access="revoke" class="btn btn-line btn-small" '+(fiscalBusy||!fiscalStatus?.authorized?'disabled':'')+'>Revogar acesso</button>'+
   '<button type="button" data-fiscal-access="status" class="btn btn-line btn-small" '+(fiscalBusy?'disabled':'')+'>Consultar situação</button></div>'+
   (fiscalToken?'<div class="gav-access-credential"><strong>Autorização pronta — copie antes de sair</strong><p class="subtle">Cole no GAV Fiscal → Créditos previdenciários → Conexão. Não envie a terceiros. A autorização anterior foi substituída.</p>'+
    '<input type="text" id="gav-fiscal-integration-token" class="input" readonly autocomplete="off" spellcheck="false" value="'+esc(fiscalToken)+'">'+
    '<div class="gav-access-actions"><button type="button" data-fiscal-access="copy" class="btn btn-dark btn-small">Copiar autorização</button><button type="button" data-fiscal-access="hide" class="btn btn-line btn-small">Ocultar</button></div></div>':"")+
   (fiscalMessage?'<p role="status">'+esc(fiscalMessage)+'</p>':"")+'</div>';
 }
 async function fiscalAction(action){
  if(fiscalBusy)return;
  const seq=++fiscalSeq;fiscalBusy=true;fiscalMessage="";refresh();
  try{
   const data=await invoke("gav-fiscal-credit",action,{});
   if(seq!==fiscalSeq)return;
   if(action==="authorize"){
    if(!/^gavf_[a-f0-9]{64}$/.test(data.token||""))throw Error("Autorização inválida.");
    fiscalToken=data.token;fiscalStatus={authorized:true};fiscalMessage="Copie a autorização e cole no GAV Fiscal. Configuração única.";
   }else if(action==="revoke"){
    fiscalToken="";fiscalStatus={authorized:false};fiscalMessage="Acesso revogado.";
   }else{fiscalStatus={authorized:data.authorized===true,issuedAt:data.issuedAt||null};}
  }catch(e){if(seq===fiscalSeq){fiscalMessage=String(e?.message||"Não foi possível consultar a integração.");if(action==="authorization-status")fiscalStatus=null;}}
  finally{if(seq===fiscalSeq){fiscalBusy=false;refresh();}}
 }
 function folhaPanel(){
  const status=folhaStatus===null?"Status ainda não consultado.":folhaStatus.authorized?"Autorização gerada — piloto: Condomínio Ouro Negro.":"Não autorizado.";
  return '<div class="card card-pad" style="margin:15px 0">'+
   '<div class="gav-access-user"><div class="gav-access-details"><strong>GAV Folha</strong><small>'+esc(status)+'</small>'+
   '<p class="subtle">Acesso técnico de leitura dos recibos de pagamento do Condomínio Ouro Negro. Não altera documentos nem interfere no Fiscal.</p>'+
   '<p class="subtle">A autorização gerada não comprova que o Folha já foi conectado neste computador.</p></div></div>'+
   '<div class="gav-access-actions"><button type="button" data-folha-access="generate" class="btn btn-dark btn-small" '+(folhaBusy?'disabled':'')+'>'+(folhaStatus?.authorized?'Gerar nova autorização':'Autorizar GAV Folha')+'</button>'+
   '<button type="button" data-folha-access="revoke" class="btn btn-line btn-small" '+(folhaBusy||!folhaStatus?.authorized?'disabled':'')+'>Revogar acesso</button>'+
   '<button type="button" data-folha-access="status" class="btn btn-line btn-small" '+(folhaBusy?'disabled':'')+'>Consultar situação</button></div>'+
   (folhaToken?'<div class="gav-access-credential"><strong>Autorização pronta — copie antes de sair</strong><p class="subtle">Cole no GAV Folha → Folha de pagamento → Conectar Compartilhamento. Não envie a terceiros. A autorização anterior foi substituída.</p>'+
    '<input type="text" id="gav-folha-integration-token" class="input" readonly autocomplete="off" spellcheck="false" value="'+esc(folhaToken)+'">'+
    '<div class="gav-access-actions"><button type="button" data-folha-access="copy" class="btn btn-dark btn-small">Copiar autorização</button><button type="button" data-folha-access="hide" class="btn btn-line btn-small">Ocultar</button></div></div>':"")+
   (folhaMessage?'<p role="status">'+esc(folhaMessage)+'</p>':"")+'</div>';
 }
 async function folhaAction(action){
  if(folhaBusy)return;
  const seq=++folhaSeq;folhaBusy=true;folhaMessage="";refresh();
  try{
   const data=await invoke("gav-folha-receipts",action,{});
   if(seq!==folhaSeq)return;
   if(action==="authorize"){
    if(!/^gavp_[a-f0-9]{64}$/.test(data.token||""))throw Error("Autorização inválida.");
    folhaToken=data.token;folhaStatus={authorized:true};folhaMessage="Copie a autorização e cole no GAV Folha. Configuração única.";
   }else if(action==="revoke"){
    folhaToken="";folhaStatus={authorized:false};folhaMessage="Acesso revogado.";
   }else{folhaStatus={authorized:data.authorized===true,issuedAt:data.issuedAt||null};}
  }catch(e){if(seq===folhaSeq){folhaMessage=String(e?.message||"Não foi possível consultar a integração.");if(action==="authorization-status")folhaStatus=null;}}
  finally{if(seq===folhaSeq){folhaBusy=false;refresh();}}
 }
 function page(){
  const opts=allowed();
  let out='<div class="gav-office-access"><div class="page-head"><div><div class="eyebrow">ADMINISTRAÇÃO GAV · PERMISSÕES INDIVIDUAIS</div>'+
   '<h1>Usuários e acessos</h1><p>Permissões dos escritórios e integrações entre os sistemas GAV.</p></div></div><h2 class="block-title" style="margin-top:15px">Integrações GAV</h2>'+fiscalPanel()+folhaPanel()+
   '<div class="gav-access-note">Acesso por escritório: o usuário autorizado pode consultar as empresas atuais e futuras do seu escritório. Não há acesso aos demais escritórios, ao Processamento ou à administração GAV. Documentos apenas publicados; FS12 é um levantamento preliminar.</div>'+
   '<div class="card card-pad" style="margin:15px 0"><h3 class="block-title">Usuários dos escritórios</h3><p class="subtle">Cadastrar um usuário</p>'+
   '<form id="gav-office-create"><div class="gav-access-form"><label>Escritório<select class="input" id="gav-office-id" required>'+
    opts.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.display_name)+'</option>').join("")+'</select></label>'+
   '<label>E-mail individual de acesso<input class="input" id="gav-office-email" type="email" maxlength="254" autocomplete="off" required placeholder="usuario@escritorio.com.br"></label></div>'+
   '<div class="gav-access-checks"><label><input type="checkbox" id="gav-office-docs" checked> Central de Documentos</label>'+
   '<label><input type="checkbox" id="gav-office-fs12" checked> Módulo FS12</label></div>'+
   '<div class="gav-access-actions"><button type="submit" class="btn btn-dark" '+(loading?'disabled':'')+'>Cadastrar e gerar convite</button></div></form>'+
   '<p class="subtle">Gere um convite individual de uso único, válido por 7 dias. O usuário cria a própria senha. Envie pelo WhatsApp ou copie a mensagem pronta.</p></div>';
  if(error)out+='<div class="gav-access-error" role="alert">'+esc(error)+'</div>';
  if(credential?.inviteUrl)out+='<div class="gav-access-credential" role="status"><strong>Convite de acesso pronto</strong>'+
   '<p>Usuário: <strong>'+esc(credential.email)+'</strong></p><p><code style="overflow-wrap:anywhere;user-select:all">'+esc(credential.inviteUrl)+'</code></p>'+
   '<p>Válido por 7 dias, de uso único. Envie somente ao titular.</p>'+
   '<div class="gav-access-actions"><button type="button" class="btn btn-dark btn-small" data-access="send-invite">Enviar pelo WhatsApp</button>'+
   '<button type="button" class="btn btn-line btn-small" data-access="copy-invite">Copiar convite</button>'+
   '<button type="button" class="btn btn-line btn-small" data-access="dismiss">Fechar</button></div></div>';
  else if(credential)out+='<div class="gav-access-credential" role="status"><strong>Credencial criada/renovada — exibição única</strong>'+
   '<p>Usuário: <strong>'+esc(credential.email)+'</strong></p>'+
   '<p>Senha provisória: <code>'+esc(credential.password)+'</code></p>'+
   '<p>Na entrada, escolha "Acesso dos escritórios". A senha precisa ser alterada pelo próprio usuário.</p>'+
   '<button type="button" class="btn btn-line btn-small" data-access="dismiss">Ocultar senha</button></div>';
  out+='<div class="card card-pad" style="margin-top:15px"><div class="gav-access-head"><h3 class="block-title">Usuários autorizados</h3>'+
    '<button type="button" data-access="refresh" class="btn btn-line btn-small" '+(loading?'disabled':'')+'>Atualizar lista</button></div>';
  if(loading&&!users.length)out+='<p>Consultando usuários…</p>';
  if(!users.length&&!loading)out+='<p class="subtle">Nenhum login de escritório foi criado ainda.</p>';
  for(const u of users){
   const active=u.active===true;
   out+='<div class="gav-access-user"><div class="gav-access-details"><strong>'+esc(u.email)+'</strong>'+
     '<small>'+esc(officeName(u.office_id))+' · '+(active?(u.password_change_required?'Aguardando ativação':'Ativo'):'Suspenso')+'</small>'+
     '<div class="gav-access-checks"><label><input type="checkbox" data-access-fs12="'+esc(u.user_id)+'" '+
      (u.can_fs12?'checked ':'')+(!active||loading?'disabled ':'')+'> FS12 liberada</label>'+
      '<span>Documentos: '+(u.can_documents?'liberados':'bloqueados')+'</span></div></div>'+
     '<div class="gav-access-actions"><button class="btn btn-line btn-small" type="button" data-access="toggle" data-id="'+esc(u.user_id)+'" '+
     (loading?'disabled':'')+'>'+(active?'Suspender':'Reativar')+'</button>'+
     '<button class="btn btn-line btn-small" type="button" data-access="invite" data-id="'+esc(u.user_id)+'" '+
     (loading||!active?'disabled':'')+'>'+(u.password_change_required?'Gerar convite de acesso':'Renovar acesso por convite')+'</button></div></div>';
  }
  return out+'</div></div>';
 }
 async function run(fn){
  loading=true;error="";refresh();
  try{await fn()}catch(e){error=e?.message||"Não foi possível atualizar o usuário.";toast(error);}
  finally{loading=false;refresh();}
 }
 async function load(){
  // Senhas provisórias existem apenas na tela imediatamente após a criação ou renovação.
  // Ao sair e voltar ao menu, descarta qualquer credencial exibida anteriormente.
  credential=null;
  fiscalToken="";fiscalMessage="";fiscalStatus=null;fiscalSeq++;fiscalBusy=false;
  folhaToken="";folhaMessage="";folhaStatus=null;folhaSeq++;folhaBusy=false;
  await Promise.all([run(async()=>{const data=await invoke("gav-office-access","list");users=data.users||[];}),fiscalAction("authorization-status"),folhaAction("authorization-status")]);
 }
 function attach(root){
  root.querySelectorAll("[data-fiscal-access]").forEach(button=>button.addEventListener("click",async()=>{
   const action=button.dataset.fiscalAccess;
   if(action==="copy"&&fiscalToken){
    try{await navigator.clipboard.writeText(fiscalToken);fiscalMessage="Autorização copiada. Cole no GAV Fiscal.";toast(fiscalMessage);refresh();}
    catch{const input=root.querySelector("#gav-fiscal-integration-token");input?.focus();input?.select();toast("Selecione e pressione Ctrl+C.");}
    return;
   }
   if(action==="hide"){fiscalToken="";fiscalMessage="Autorização ocultada. Para gerar outra, a anterior será substituída.";refresh();return;}
   if(action==="status"){void fiscalAction("authorization-status");return;}
   if(action==="generate"){
    if(!window.confirm(fiscalStatus?.authorized?"Gerar outra autorização? O acesso anterior deixará de funcionar.":"Autorizar o GAV Fiscal para consultar o Resumo de Créditos de todas as empresas ativas?"))return;
    fiscalToken="";void fiscalAction("authorize");
   }
   if(action==="revoke"&&window.confirm("Revogar o acesso do GAV Fiscal para todas as empresas?"))void fiscalAction("revoke");
  }));

  root.querySelectorAll("[data-folha-access]").forEach(button=>button.addEventListener("click",async()=>{
   const action=button.dataset.folhaAccess;
   if(action==="copy"&&folhaToken){
    try{await navigator.clipboard.writeText(folhaToken);folhaMessage="Autorização copiada. Cole no GAV Folha.";toast(folhaMessage);refresh();}
    catch{const input=root.querySelector("#gav-folha-integration-token");input?.focus();input?.select();toast("Selecione e pressione Ctrl+C.");}
    return;
   }
   if(action==="hide"){folhaToken="";folhaMessage="Autorização ocultada. Para gerar outra, a anterior será substituída.";refresh();return;}
   if(action==="status"){void folhaAction("authorization-status");return;}
   if(action==="generate"){
    if(!window.confirm(folhaStatus?.authorized?"Gerar outra autorização? O acesso anterior deixará de funcionar.":"Autorizar o GAV Folha para consultar os recibos do Condomínio Ouro Negro?"))return;
    folhaToken="";void folhaAction("authorize");
   }
   if(action==="revoke"&&window.confirm("Revogar o acesso do GAV Folha para o condomínio?"))void folhaAction("revoke");
  }));

  root.querySelector("#gav-office-create")?.addEventListener("submit",e=>{
   e.preventDefault();
   const officeId=root.querySelector("#gav-office-id")?.value||"",
    email=root.querySelector("#gav-office-email")?.value?.trim()||"",
    canDocuments=!!root.querySelector("#gav-office-docs")?.checked,
    canFs12=!!root.querySelector("#gav-office-fs12")?.checked;
   if(!canDocuments){toast("A Central de Documentos deve estar habilitada.");return;}
   credential=null;
   void run(async()=>{
    credential=await invoke("gav-office-access","create",{officeId,email,canDocuments,canFs12});
    const listed=await invoke("gav-office-access","list");users=listed.users||[];
    toast("Acesso criado. Convite pronto para enviar.");
   });
  });
  root.querySelectorAll("[data-access]").forEach(button=>button.addEventListener("click",()=>{
   const action=button.dataset.access,id=button.dataset.id;
   if(action==="dismiss"){credential=null;refresh();return}
   if(action==="refresh"){void load();return}
   if(["send-invite","copy-invite"].includes(action)&&credential?.inviteUrl){
    const msg="*GAV Soluções Contábeis*\n\nSeu acesso individual ao portal do escritório está disponível.\n\n*Ativar meu acesso:*\n"+credential.inviteUrl+"\n\nInforme seu e-mail de acesso e crie sua senha pessoal. Convite individual de uso único, válido por 7 dias.";
    if(action==="send-invite"){window.open("https://wa.me/?text="+encodeURIComponent(msg),"_blank","noopener,noreferrer");return;}
    void navigator.clipboard.writeText(msg).then(()=>toast("Convite copiado."),()=>toast("Não foi possível copiar. Selecione o link exibido."));return;
   }
   const u=users.find(u=>u.user_id===id);
   if(!u)return;
   if(action==="toggle"){
    const next=!u.active;
    if(!window.confirm((next?"Reativar":"Suspender")+" o acesso de "+u.email+"?"))return;
    void run(async()=>{
     await invoke("gav-office-access","setActive",{userId:id,active:next});
     users=(await invoke("gav-office-access","list")).users||[];
    });return;
   }
   if(action==="invite"){
    if(!u.password_change_required&&!window.confirm("Renovar o acesso de "+u.email+"? A senha atual deixará de funcionar e o usuário deverá criar outra pelo convite."))return;
    credential=null;
    void run(async()=>{
     credential=await invoke("gav-office-access","issueInvite",{userId:id});
     toast("Convite pronto para enviar.");
     users=(await invoke("gav-office-access","list")).users||[];
    });
   }
  }));
  root.querySelectorAll("[data-access-fs12]").forEach(box=>box.addEventListener("change",e=>{
   const input=e.currentTarget,id=input.dataset.accessFs12,
    u=users.find(u=>u.user_id===id),old=!!u?.can_fs12;
   if(!u){input.checked=false;return}
   input.disabled=true;
   void run(async()=>{
    await invoke("gav-office-access","setPermissions",{userId:id,canDocuments:true,canFs12:input.checked});
    users=(await invoke("gav-office-access","list")).users||[];
   }).then(()=>{if(error){const same=root.querySelector('[data-access-fs12="'+id+'"]');if(same){same.checked=old;same.disabled=false;}}});
  }));
 }
 return {page,load,attach};
}
