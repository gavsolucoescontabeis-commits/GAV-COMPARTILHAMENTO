# GAV Compartilhar Docs — Portal seguro

**Versão atual: v0.13.35 · Google Drive: falha OAuth identificada e consulta com cache sinalizado**

**Acesso permanente:** https://gavsolucoescontabeis-commits.github.io/GAV-COMPARTILHAMENTO/

O projeto continua na branch `main`. Não é necessário instalar ZIP. A demonstração visual anterior (`v0.8.1`) está preservada em `?demo=1`. O ambiente real usa Supabase isolado, não o sistema Ministério Infantil.

## O que já está implementado e comprovado

- Login administrativo pelo Google **realmente utilizado e registrado** no Supabase. Um administrador foi autenticado com sucesso.
- Google Drive API/OAuth autorizados; a pasta-piloto JM Rocha foi verificada, vinculada e indexada; PDFs reais foram localizados e um arquivo original chegou a ser aberto no navegador.
- Login por CNPJ e senha desenhado para clientes; **ainda não há cliente externo habilitado**. Não é sistema de acesso público.
- RLS/isolamento por empresa e por usuário, funções protegidas `gav-portal-api`, `gav-drive-index` e `gav-drive-pdf`; leitura de PDF exige autorização no servidor e permanência dentro da pasta vinculada.
- Indexação **não publica automaticamente** arquivos descobertos. A administração pode conferir, publicar e revogar documentos individualmente.
- O banco possui as empresas TTM e os metadados da empresa piloto; os documentos continuam com status de publicação pendente.

## Nova regra definitiva — Folha de Pagamento (29/10/2026)

A aba **Folha de Pagamento** reúne todos os arquivos da pasta mensal, sem fragmentar os mesmos documentos entre Guias e Impostos e Outros: folha, recibos, eSocial, DCTFWeb, relatórios, INSS/DARF previdenciário, FGTS/guia e relatórios. A pasta mensal continua organizada por **mês/ano**, com o nome do mês em MAIÚSCULAS.

As subpastas explícitas **ADM/RES/FER** ficam separadas como Admissões, Rescisões e Férias. A categoria **Guias e Impostos** recebe tributos que não são da folha, por exemplo PIS/COFINS, IRPJ/CSLL e parcelamentos. Documentos efetivamente não classificados e materiais de outras naturezas continuam em Outros Documentos para conferência. Atenção a arquivos que possam mencionar outras empresas: conferir antes de publicar.

Essa classificação foi aplicada aos metadados já indexados e implementada na função de próximas sincronizações. Não altera ou move os PDFs no Google Drive.

## Visualização e download (v0.9.1)

Cada PDF tem dois botões visíveis: **Visualizar** e **Baixar PDF**. A prévia mostra uma mensagem de carregamento, abre o PDF original no portal e contém botões para download e abertura em outra guia. A ação de download salva o PDF com seu nome original, sem exigir visualização anterior; é adequada a anexação posterior em sistemas das construtoras.

O frontend reutiliza por curto prazo os PDFs abertos na sessão (cache limitado e esvaziado na troca de empresa/logout). A função de PDF evita renovações desnecessárias de token Google quando ainda válido e registra auditoria sem bloquear a resposta. **A velocidade real ainda precisa ser retestada pelo usuário.** O backend não usa links públicos do Google Drive.

## Arquivos

- `index.html` — entrada e identidade visual oficial, sem substituir a versão demonstrativa anterior.
- `portal.js` — autenticação e interface segura, filtros mensais, prévia e download.
- `portal-ui.css` — estilos de botões fáceis e prévia responsiva (desktop/celular).
- `backend/functions/gav-portal-api/index.ts` — identificação de usuário, permissões, pastas e aprovação de documentos.
- `backend/functions/gav-drive-index/index.ts` — classificação/sincronização real e segura.
- `backend/functions/gav-drive-pdf/index.ts` — entrega de PDF original com validação de permissão.
- `backend/SCHEMA_PILOTO_PREPARACAO.sql` — esquema inicial; alterações posteriores foram aplicadas no Supabase isolado.
- `docs/FONTE_MESTRA_GAV_COMPARTILHAMENTO.md` — referência de continuidade; instruções aditivas posteriores prevalecem sobre descrições antigas.

## Pendências de validação

1. Testar a interface v0.9.1 no navegador, especialmente download/visualização em computador e celular.
2. Conferir antes de qualquer publicação se o documento da pasta realmente pertence à empresa correspondente.
3. Concluir emissão segura de contas/senhas de clientes e testar o isolamento entre CNPJs.
4. Resolver o ciclo de renovação OAuth quando o Google Cloud estiver em estado **Testando** (credenciais offline podem expirar em sete dias) antes de abrir o uso contínuo.
5. Incorporar os demais escritórios sem liberar pastas por aproximação de nomes ou CNPJ.

**Segurança:** não incluir arquivo JSON do Google, client secret, refresh token, service role, dados de clientes ou documentos reais neste repositório público. Não cobrar serviços externos sem aprovação.


## Mudanças de 29/10/2026 — v0.9.4

- Menu redundante **Documentos** retirado. O acesso é por **Início → categoria → competência**. O botão **Voltar** retorna ao Início.
- Leão institucional da GAV movido da área com o nome da empresa cliente para a **barra lateral**, abaixo da navegação.
- Na tela de categoria, a ação **Publicar pasta inteira** está agora **no lado direito do cabeçalho do mês**. Se todos os arquivos estiverem liberados, o mesmo botão vira **Revogar pasta inteira**, sem botão duplicado em outra linha.
- **Publicação automática de novos arquivos:** o registro `gav_drive_folders.auto_publish_new` está ativado apenas para a pasta-piloto aprovada. Arquivos novos indexados entram como `APROVADO` + `published_at` preenchido. Um arquivo revogado pela GAV recebe `BLOQUEADO`, e a sincronização **não** o republica.
- **Sem publicação retroativa:** o acervo indexado antes da mudança continua com as autorizações anteriores. A GAV poderá liberar um mês de cada vez, se necessário, após conferência.
- **Exclusões:** ao verificar que um arquivo existente foi removido/movido para fora da pasta vinculada, a sincronização o marca como `REMOVIDO` e revoga acesso; a API deixa de exibi-lo.
- **Sincronização quando o administrador estiver usando o portal:** verificação automática ao abrir a sessão GAV e, enquanto a aba estiver aberta, a cada 15 minutos; existe botão de verificação imediata. **Agora existe agendamento servidor a cada 15 minutos**, com credenciais armazenadas no Supabase Vault e chamada autenticada protegida, mesmo que o painel GAV esteja fechado. A primeira chamada teste foi recebida com HTTP 200. Não é sincronização instantânea; depende da cópia dos arquivos no Google Drive e do próximo ciclo de leitura.
- **Não confundir autorização do documento com habilitação do login do cliente:** o piloto continua sem credenciais de clientes externos.

**Nota de implantação:** Supabase Auth, RLS e Edge Functions continuam com verificação de permissão. O `pg_cron` e o `pg_net` chamam `gav-drive-index` com autenticação por JWT anon legado e segredo interno separado armazenados no Supabase Vault; `verify_jwt=true` permanece habilitado, e o token interno é validado em função RPC concedida somente ao `service_role`. O job `gav-drive-pilot-sync-15m` se aplica apenas às empresas com pasta ativa e `auto_publish_new=true`. Nunca colocar tokens do Vault ou chaves de serviço neste repositório público.

## Ajustes da v0.9.5

- Todos os botões de transferência mostram somente **Baixar** (PDF ou imagem), mantendo o texto alinhado.
- Verificação automática do Drive no servidor a cada 15 minutos usando `pg_cron` e `pg_net`; o cron consulta somente empresas habilitadas com `auto_publish_new=true`.
- Teste técnico da chamada programada simulada: **HTTP 200**, 400 arquivos encontrados em 45 subpastas no piloto, nenhum arquivo novo nessa rodada, nenhuma remoção. Há 355 PDFs e 45 JPGs no índice, e os JPGs novos foram publicados automaticamente.
- A cada novo arquivo, a indexação já grava o documento como aprovado e publicado para a empresa autorizada; **Revogar** marca bloqueio persistente. Documento já removido da pasta é ocultado na próxima indexação.
- Para proteger históricos que já existiam antes dessa política, a publicação em massa do acervo antigo ainda não foi realizada; a administração pode liberar uma competência de cada vez.
- A atualização depende da sincronização local do Google Drive com a nuvem e da validade da autorização offline. Uma configuração OAuth em modo `Testando` pode exigir renovação do consentimento.

**Estado importante:** o download pelo navegador e a navegação dos clientes finais ainda necessitam de teste prático. Nenhuma conta cliente foi criada neste piloto.


## Ajustes de 30/10/2026
A barra lateral GAV permanece fixa durante a rolagem no computador. O administrador dispõe de **Ver como o cliente**, mostrando somente documentos aprovados e publicados, sem criar uma conta. Para teste real, o painel também permite gerar e desativar credenciais temporárias para a JM Rocha, após confirmação explícita; nenhum usuário é gerado automaticamente. O teste verdadeiro de login ainda depende da execução no navegador. Novos arquivos continuam sendo liberados automaticamente na próxima sincronização, enquanto o histórico pendente precisa de conferência.

## Implementação de 30/10/2026 — v0.10.1

**Download múltiplo:** quadradinho ao lado de cada documento; **Marcar todos** seleciona os arquivos **da página atual** (60 por página), com filtros de competência e botões Anterior/Próximos. **Baixar selecionados** gera um único ZIP com pastas por categoria e competência, mantendo os documentos originais PDF/JPG/PNG/WebP. Limites por lote: até 60 arquivos e 180 MB, para evitar travamentos. A biblioteca `fflate@0.8.3` é carregada somente durante a operação, e cada arquivo continua sujeito à autorização individual no backend. Validação sintática feita; teste prático completo no navegador ainda necessário.

**Expansão TTM:** as 18 empresas estavam cadastradas no Supabase. A consulta ao Drive confirmou a existência de 18 pastas com nomes **exatamente iguais** aos `folder_label` existentes, sob a raiz aprovada. Foi criada a Edge Function protegida `gav-folder-expand`, com conferência e botão administrativo **Conferir e vincular pastas da TTM**. O botão vincula apenas correspondências exatas, com pasta diretamente contida na raiz autorizada. A nova associação **não publica os documentos antigos**. No momento da implantação do código, apenas a JM Rocha já tinha o vínculo no banco; as demais empresas **aguardavam o acionamento do botão administrativo**. Nunca afirmar que todas já foram importadas sem conferir o estado atual.

**Indexação inicial:** job `gav-drive-initial-import-5m` foi ativado no Supabase; a cada cinco minutos procura uma pasta vinculada e verificada sem importação concluída e solicita uma indexação autenticada. O job não fica varrendo a raiz inteira de 97 mil arquivos: processa cada pasta de empresa individualmente. Cada pasta mantém `last_synced_at` e `last_indexed_count` no banco. A função `gav-drive-index` passou a inserir metadados em lotes para reduzir custos de consultas. O limite técnico atual é até 6 mil documentos e 700 subpastas por empresa em uma única execução; erros e empresas acima desse limite precisam de uma solução incremental própria antes de declarar importação completa. Não mover ou renomear arquivos no Google Drive.

**Publicação:** importações iniciais das demais empresas entram como **pendentes**, até a GAV conferir o acervo. Existe a opção administrativa **Liberar histórico após conferência**; a confirmação exige a empresa correta. O botão **Ativar novos automáticos**, disponível após a primeira sincronização concluída, habilita a publicação automática de documentos **futuros**. Documentos bloqueados ou excluídos continuam bloqueados. O cron normal `gav-drive-pilot-sync-15m` faz sincronizações de empresas autorizadas com `auto_publish_new=true`.

**Teste de clientes:** todas as empresas vinculadas podem ter um **login temporário de teste** criado pelo administrador por ação confirmada no painel. A credencial é específica para cada CNPJ, gera senha forte no servidor, não dá acesso às outras empresas e pode ser desativada. A opção **Ver como o cliente** permite prévia filtrada sem criar usuário. Os clientes externos não receberam credenciais automaticamente.

**Escopo:** expansão desta fase é a carteira TTM já cadastrada. As carteiras DS CONTÁBIL, REL GAV e AVULSOS não podem ser liberadas por nomes aproximados: exigem cadastro e revisão de CNPJ e pasta, conservando o isolamento por escritório.

**Segurança:** este repositório é público. Não inserir IDs de pastas privadas, CNPJs de clientes, tokens Vault, refresh tokens ou arquivos reais neste README. O backend guarda apenas metadados necessários e valida autorização a cada download.

## Ajustes de 30/10/2026 — v0.10.2

- **ZIP sem subpastas:** a exportação múltipla contém PDFs e imagens diretamente na raiz do ZIP, sem repetir categorias, ano e mês que o usuário já selecionou no portal. Em caso de nomes iguais, adicionar ` (2)`, ` (3)`, etc. antes da extensão para preservar todos os arquivos originais. Limites anteriores de 60 arquivos/180 MB permanecem; download individual, filtro por competência e permissões do servidor preservados.
- **Separação por escritório (admin):** a API `gav-portal-api` entrega `offices` ao administrador autenticado, da tabela `gav_offices`, sem enviar essa listagem aos clientes. A interface inclui item lateral **Escritórios**, cards para escolher o escritório, seleção de **Escritório** antes de **Empresa**, listagem de empresas restrita ao escritório selecionado e seção Google Drive igualmente filtrada.
- Os escritórios registrados são TTM (18 empresas), DS CONTÁBIL, REL GAV e AVULSOS (estes três atualmente sem empresas vinculadas). A seleção vazia exibe orientação, sem herdar empresa de outro escritório. O escritório selecionado fica na sessão do navegador e é limpo ao sair.
- **Atenção:** esta implementação organiza as empresas já cadastradas; não importa pastas dos três escritórios vazios nem cria CNPJs desconhecidos. A carteira TTM conserva seu fluxo de sincronização no servidor e o botão de vincular pastas TTM aparece somente no contexto TTM.
- **Não regressão:** o cliente continua enxergando somente sua empresa, sem lista de escritórios; barra lateral preta/dourada, leão GAV, publicação automática das pastas aprovadas, prévia e botão de baixar permanecem iguais.

Validação técnica: sintaxe JS verificada, quatro cartões de escritório renderizados em teste isolado, ZIP plano testado logicamente com nomes repetidos. Navegação e download reais ainda requerem teste em navegador.


## Estado de continuidade — 03/11/2026 · v0.13.8

A v0.13.6 implementou preferência de filtros pelo ano atual e mês anterior conforme os documentos presentes, com seleção manual de outras competências, e impediu redesenho da tela durante sincronização. O 13º permanece na pasta `132026`, sem alterar sincronização. A v0.13.7 já havia incluído o agrupamento de GPS com recibos DCTFWeb no processamento.

Nesta v0.13.8, as referências a ícones PNG inexistentes no manifesto foram corrigidas: ícones SVG quadrados 192/512 baseados diretamente na arte original do leão (sem redesenho) mais PNG original de 160 px como alternativa. O registro do service worker ocorre cedo, antes da importação assíncrona do frontend. Links de favicon e Apple icon passaram a apontar para imagens existentes. **O Chrome ainda requer teste prático de instalação real.** Não houve alteração de documentos, permissões, sincronização Drive, dados, interface aprovada ou processamento.


## v0.13.9 — Atualização do aplicativo instalado sem reinstalar

O GAV Compartilhamento é um PWA e mantém o mesmo endereço HTTPS e identidade de instalação. Ao abrir novamente ele deve carregar a versão atual pela rede, sem precisar baixar arquivos ou reinstalar. O service worker agora usa navegação com `cache: no-store`, sem armazenar PDFs, tokens ou dados do usuário. Os módulos e estilos receberam identificadores de versão para evitar respostas antigas de cache.

O módulo exibe sua **versão real** na barra lateral e no cabeçalho. O arquivo estático `version.json` é consultado ao iniciar, quando o usuário retorna ao aplicativo e a cada 4 minutos. Se uma versão nova estiver disponível enquanto o portal estiver aberto, surge um aviso discreto **Atualização disponível → Atualizar agora**; o portal não recarrega sozinho durante consulta, edição ou download. Essa opção atualiza a página com parâmetro de versão para evitar HTML antigo. Nenhum acesso, documento, banco ou regra de sincronização foi alterado. **Ainda é necessário testar o comportamento no PWA do Windows**, inclusive após a distribuição do GitHub Pages. Se o usuário estiver abrindo um arquivo HTML local e não o site HTTPS, ele não recebe atualizações.


## v0.13.10 — Ajustes de Processamento

- CNPJ verdadeiro abaixo do nome da empresa no Processamento, com botão **Copiar**, sem coluna adicional. Copia os 14 dígitos.
- Cabeçalhos **FGTS Mensal** e **DARF / Parcelamento** em duas linhas. Recibo DCTFWeb continua agrupado com GPS na mesma coluna.
- Status **Sem movimento** disponível manualmente para folha pendente, desde competência escolhida até reativação. Não conta como concluída nem pendente; os períodos permanecem salvos no Supabase privado e a situação volta a ser acompanhada ao clicar Reativar na competência desejada.
- **Nenhuma empresa foi marcada sem movimento automaticamente**. Para Jair Camargo, a administração pode selecionar SETEMBRO/2026 e marcar, se desejar; a situação prossegue até reativação. Isto é controle administrativo e não comprova envio de declarações.
- Atualização disponibilizada via PWA v0.13.10: fechar e abrir o aplicativo instalado, sem reinstalar.


### Refinamento v0.13.11
O histórico de competências sem movimento permanece visível após uma reativação. O botão Reativar somente é exibido para a faixa ainda ativa, evitando reativar novamente períodos já encerrados. O serviço do Supabase `gav-processing-summary` foi atualizado para a versão 5, sem mexer nos documentos ou permissões.


## v0.13.22 — Alocações TTM (10/11/2026)

- Aba **Alocações** para as empresas TTM, por empresa e competência. Admin GAV visualiza todas as empresas da TTM; cliente autenticado acessa apenas as empresas a que está vinculado.
- Importação inicial dos relatórios de **outubro/2026**: 75 empregados em 12 empresas, preservando código e nome. Dez CNOs identificados na Folha cadastrados no catálogo, que pode ser ampliado manualmente.
- Dias trabalhados, faltas, CNO e obra: o usuário preenche e salva, sem deduzir números a partir da folha. É possível dividir um empregado entre várias obras no mês, sem duplicar faltas.
- Buscar CNO por parte do número ou selecionar na lista; nome da obra preenchido automaticamente para CNO cadastrado. CNO novo de 12 dígitos e nome são registrados ao salvar.
- Empresa/competência sem relatório importado fica sem empregados; não preencher com outras folhas. Importações futuras devem ser revisadas ao disponibilizar novos relatórios.
- Banco Supabase isolado com tabelas `gav_allocation_employees`, `gav_allocation_worksites`, `gav_allocation_lines`, RLS e acesso exclusivo pela função protegida `gav-allocations`.
- Nenhum CPF, salário, valor ou base da Folha foi importado. PDFs originais continuam intactos no Drive. Preservar identidade visual GAV (azul-marinho, vinho e dourado) e todos os módulos aprovados.


## v0.13.23 — Alocações opcionais e relatório mensal por obra (10/11/2026)

- Campo **Disponibilizar Alocações — Sim/Não** no cadastro da empresa TTM, com padrão Não. O administrador ativa somente as empresas que precisam. A desativação preserva o histórico e bloqueia acesso no servidor.
- O cliente salva dias, faltas, CNO e obra no mesmo banco que o administrador consulta. O administrador atualiza a aba para trazer os dados mais recentes; não há atualização em tempo real sem reconsulta.
- Relatório **por obra, empresa e competência**, com código e nome do empregado, dias trabalhados e faltas, subtotais por obra, total geral e empregados sem lançamentos.
- **Relatório / PDF** permite impressão ou salvar como PDF pelo navegador; **Exportar para Excel (CSV)** baixa as informações salvas em formato com separador ponto e vírgula, UTF-8 e proteção contra fórmulas.
- Somente registros salvos entram no relatório, sem somar faltas duas vezes quando o mesmo empregado está em obras diferentes. Documentos originais, permissões de outros módulos e identidade GAV são preservados.


## v0.13.24 — Diagnóstico e correção da sincronização Google Drive (11/11/2026)

- Foi verificado que o agendador executava a cada 15 minutos, porém o Google rejeitava o refresh token; respostas HTTP 409: `Reconecte a conta Google.` e tentativas manuais de leitura geravam Drive 403. A última sincronização geral concluída era 09/11/2026, 16h30 BRT. Nenhum documento original foi excluído.
- A autorização offline do Google Drive **não é mais sobrescrita por logins Google comuns**. O navegador só envia novo refresh token após o administrador clicar expressamente em **Autorizar / renovar Google Drive**, com `drive.readonly`, `access_type=offline` e `prompt=consent`.
- No servidor, a ação administrativa `connectDrive` valida a troca do refresh token e uma consulta à API do Google Drive antes de salvar o segredo. Erros de permissão são apresentados sem persistir credenciais inválidas.
- No Processamento, indicador baseado no estado real de pastas automáticas (sincronização atrasada após 40 minutos), com última data de sucesso e botão **Autorizar / renovar Google Drive**.
- A reconexão demanda autorização interativa do administrador na conta Google; não pode ser concluída apenas pelo código. Após autorização, o agendamento existente retoma na próxima rodada de 15 minutos.
- Caso a configuração de consentimento OAuth do Google Cloud esteja no estado `Testing` (a confirmar no Cloud Console), os refresh tokens com escopo Drive podem expirar em sete dias; avaliar publicação `In production`/verificação da aplicação conforme requisitos do Google.


## v0.13.25 — Justificativas da Folha: INSS zerado / FGTS sem guia (13/11/2026)

- Controle de Processamento da Folha: em **DARF de INSS**, botão **Marcar INSS zerado** quando a guia não for localizada (por exemplo, compensação de retenções). Em **FGTS mensal**, botão **Marcar FGTS sem guia** quando não houver recolhimento, como em folha somente de pró-labore.
- Marcação **manual, explícita e reversível**; exige confirmação do administrador, registra a empresa, competência, tipo, responsável e data de atualização no banco. Um botão **Desfazer** restaura pendência se nenhum documento for localizado. A marcação não é automática nem permanente entre competências.
- Situações diferenciadas visualmente: **Encontrado** = documento existente no Drive; **Justificado** = informação administrativa sem guia; **Pendente** = documento não localizado nem justificativa. Uma justificativa nunca é apresentada como PDF encontrado, documento pago ou obrigação transmitida.
- O fechamento documental permanece com os critérios aprovados: DCTFWeb, GPS ou par INSS+FGTS, admitindo exclusivamente nesta última combinação que INSS zerado substitua o DARF e FGTS sem guia substitua a guia mensal. Quando realmente não existe documento nem justificativa, a obrigação permanece pendente.
- **Sem movimento** é independente. Parcelamentos, recibos da Folha e regras de detecção de arquivos do Google Drive não foram alterados.
- Backend: \`gav-processing-summary\` ação protegida \`setObligationException\`; somente administrador GAV autenticado e ativo, verificando escritório, empresa, competência e serviço FOLHA confirmado.
- Tabela \`gav_processing_obligation_exceptions\` com RLS, sem permissões anônimas nem para clientes; permite reversão sem apagar o histórico de data e responsável. Nenhuma empresa foi marcada automaticamente.


## v0.13.26 — Indicadores interativos e verdes no Controle de Processamento (13/11/2026)

- Refinamento **somente visual/interativo** do Controle da Folha. Os próprios retângulos de **DARF de INSS** e **FGTS mensal** agora são botões acessíveis: clicar no retângulo pendente oferece confirmar `INSS zerado` ou `FGTS sem guia`; depois de salvar, **o retângulo inteiro fica verde**, com o nome da justificativa e a indicação de que foi registrada pela GAV.
- Clicar novamente no retângulo verde permite **desfazer** a justificativa, mediante confirmação, restaurando a indicação Pendente caso nenhum documento tenha sido localizado.
- **Sem segundo botão abaixo do retângulo**. Uma guia efetivamente encontrada continua verde como `✓ Encontrado` e não oferece uma marcação manual desnecessária.
- Uma justificativa ativa com documento posteriormente localizado continua podendo ser desfeita, sem ocultar o arquivo de origem.
- Mantém totalmente a segurança por empresa/competência, o backend `setObligationException`, os critérios de conclusão das obrigações, o fluxo de sincronização e o restante da interface aprovados. **Nenhuma alteração de banco de dados ou de arquivos do Google Drive**.


## v0.13.27 — Descoberta automática de pastas no Drive (19/11/2026)

- Separada a **descoberta de pastas novas** da sincronização dos documentos das empresas já vinculadas. Um novo agendamento `gav-drive-folder-discovery-5m` executa a cada 5 minutos no servidor, escaneando exclusivamente as três raízes aprovadas de TTM, DS Contábil e REL GAV. Nada é automaticamente cadastrado como empresa e nenhum documento é publicado ou removido por essa descoberta.
- Edge Function `gav-folder-watch` verifica o token interno existente via RPC `gav_validate_drive_scheduler`, renova a credencial Google Drive e lista as pastas-filhas diretamente na raiz de cada escritório, com paginação e conferência de parentesco.
- Registro do resultado nas tabelas protegidas `gav_drive_discovered_folders` e `gav_drive_discovery_status`: nome, ID do Drive, último momento encontrado, presente/ausente, data da última descoberta bem-sucedida e mensagem de falha quando houver. Erro de conexão nunca apaga o inventário anterior, cadastros ou arquivos. Apenas administrador autenticado pode consultar o catálogo pelo endpoint protegido `gav-company-admin`.
- `gav-company-admin` usa inventário atualizado recentemente (até 8 minutos) e consulta direta o Drive em caso de lista desatualizada ou atualização manual. Se o Google estiver indisponível, mostra a última lista bem-sucedida com aviso explícito de que novas pastas podem não aparecer.
- A tela **Empresas** da carteira selecionada agora mostra **Última conferência do Drive**, a periodicidade da detecção automática, e se atualiza de 60 em 60 segundos enquanto aberta e visível. Ao entrar na tela ou clicar **Atualizar pastas do Drive**, consulta imediatamente o Google. Nunca interromper cadastro em andamento para atualizar a tela.
- Teste inicial no servidor em 19/11/2026, 17h41 BRT: **16 pastas da DS Contábil** detectadas; `039 IATZAKI`, `JESSICA` e `Norte Sul Balancas` ficaram sem vínculo ativo de empresa. O CNPJ/razão social ainda devem ser validados ao cadastrar.
- Uma tentativa de conexão inicial falhou, a repetição obteve resposta 200 e listou pastas; portanto, não afirmar conexão Google permanentemente quebrada. Se falhas de renovação ocorrerem a cada 7 dias, verificar o status **Testing** na seção Audience do OAuth do Google Cloud; escopo Google Drive pode levar à expiração de refresh tokens em testes. Mudança para In production poderá exigir verificações, conforme políticas do Google.


## v0.13.28 — Cadastro de empresas com vínculo seguro e integração à Folha

- Corrigido o conflito de código causado por empresas desativadas: `gav_companies` agora exige código único somente entre empresas ATIVAS do mesmo escritório. A antiga mantém seu código e histórico; o CNPJ continua globalmente único.
- `gav_save_company_with_folder`: operação única, transacional e restrita ao service_role, que grava cadastro, pasta aprovada, serviço FOLHA e auditoria. Qualquer falha desfaz tudo sem deixar empresa parcial.
- O cadastro de empresas novas da DS Contábil já traz a opção **Incluir no Controle de Processamento da Folha** marcada. É possível desmarcar. Para empresas existentes, o formulário reflete o estado já confirmado da Folha, sem mudança silenciosa.
- Em caso de erro ao Salvar, o formulário mantém CNPJ, razão social, código, pasta e configuração da Folha. O erro aparece junto dos campos; o usuário não perde seu trabalho.
- Após cadastro confirmado, o portal atualiza a lista de Empresas e indexa o Drive. Se a indexação falhar, o cadastro continua salvo e o aplicativo explica qual etapa deve ser repetida. A marcação do serviço de Folha permite aparecer no Processamento mesmo que ainda não haja documentos indexados.
- Nenhum registro de empresa foi criado ou alterado manualmente para contornar o problema.


## v0.13.29 — Experiência de empregados por empresa (23/11/2026)

- Nova aba **Experiência** para cada cliente autenticado e também administração GAV. A consulta retorna exclusivamente empregados de empresas autorizadas no login via gav_memberships; função `gav-experience` verifica empresa ativa, usuário e senha definitiva. CPF e salário não são compartilhados.
- Importadas as datas de admissão e rescisão dos relatórios `RELATÓRIO FOLHA 102026.pdf` existentes no Drive, relacionados aos arquivos já indexados pela GAV. 206 linhas de empregados únicas, incluindo desligamentos, em 28 relatórios; fonte original rastreada por `source_document_id`.
- A contagem de dias é **inclusiva**: admissão = dia 1; vencimentos estimados no dia 45 (admissão +44) e no dia 90 (admissão +89). Não confundir previsão com contrato de experiência efetivamente firmado; folha isolada não contém modalidade contratual. Campos `contract_status` e dias individuais permitem futura conferência manual antes de declarar um prazo confirmado.
- Interface sem formulário de cliente, com busca por empregado/código, status visuais, **Em andamento**, **Próximos 30 dias**, **Todos** e **Histórico**. Rescindidos ou prazos de referência encerrados permanecem visíveis apenas em Todos/Histórico.
- Dados restritos por empresa na API, com RLS sem leitura direta por cliente; nenhuma informação da TTM aparece no acesso de empresa da DS Contábil, e vice-versa. O login que tem várias empresas autorizadas pode alternar sem misturar listas.
- Esta carga inicial usa outubro de 2026. Para contratos admitidos depois da competência processada, será necessária nova carga a partir de relatórios de folha posteriores; o botão `Atualizar consulta` relê o banco, não realiza extração automática de um PDF novo. Não prometer atualização de novos empregados sem implementar importação automatizada.


## v0.13.30 — Experiência integrada em Meus Documentos (24/11/2026)

- Corrigido o problema de carregamento que apresentava `Módulo de experiência indisponível`: `experience.js` agora exporta `createExperience` como módulo ECMAScript e `portal.js` **importa diretamente** a função, deixando de depender de um global opcional `window.GavExperience` que podia não existir na sessão. Uma falha de carregamento não é mais escondida por fallback genérico.
- Removido o atalho independente de **Experiência** da barra lateral e da navegação móvel. A consulta está **dentro da empresa selecionada → Meus Documentos → Categorias**, como **sétimo cartão** junto às seis categorias originais.
- O conjunto de sete cartões fica em **uma única linha**, mais compacto, sem criar segunda fileira. Em telas pequenas é possível deslizar horizontalmente na mesma fileira, mantendo textos legíveis.
- Ao clicar, a própria consulta exibe um botão **Voltar aos meus documentos**. O mecanismo continua usando a empresa selecionada e preserva a autorização individual do cliente no `gav-experience`. Nenhuma publicação de PDF é necessária para abrir a consulta da empresa.
- Banco verificado: 206 empregados de 28 empresas referentes à folha de outubro/2026, com 21 rescisões identificadas. O cálculo 45+45 é uma projeção, e a base não se atualiza automaticamente a partir de novas folhas até a importação mensal estar implementada.
- Mantidos os módulos Processamento, Google Drive, Alocações e documentos existentes, além das regras de acesso. A entrada para a consulta foi testada por código; o acesso real com login de cliente ainda requer validação interativa.

## v0.13.31 — Recuperação do portal após falha de carregamento (24/11/2026)

- Removida a dependência obrigatória do arquivo adicional `experience.js` na inicialização. A função de Experiência foi incorporada ao `portal.js`; o módulo principal não precisa mais buscar esse arquivo adicional para abrir. Isso evita uma falha total por indisponibilidade do novo arquivo.
- Mantidos o sétimo cartão Experiência na mesma linha de Meus Documentos, cálculos e autorização individual por empresa; nenhuma alteração nos documentos, cadastros ou banco.
- Versionado o `index.html` para carregar `portal.js?v=0.13.31`, impedindo reaproveitamento da importação anterior. `experience.js` permanece no repositório como fonte original, porém não é importado pelo site.
- A causa específica no navegador do usuário ainda precisa de confirmação pelo console de erros; esta correção elimina a dependência nova introduzida na v0.13.30 que podia bloquear todo o portal.

## v0.13.32 — Consulta de Experiência sem aviso de rodapé (25/11/2026)

- Removida a caixa **Importante** situada abaixo da lista de empregados, inclusive o texto orientando procurar a contabilidade.
- Mantidos integralmente os cálculos inclusivos 45 + 45 dias, admissões, rescisões, filtros, autenticação e acesso por empresa. Nenhuma alteração no banco ou nos documentos.
- Atualizada também a fonte independente `experience.js`, ainda que o portal utilize a versão integrada em `portal.js`.


## v0.13.33 — Controle da Folha: 13º 1ª parcela e Sem movimento (25/11/2026)

- Na competência **13º**, se existir recibo da **1ª parcela** (nome com "1ª PARC" ou "PRIMEIRA PARCELA") e não existir relatório de folha correspondente, o retângulo **Recibos / Relatório Folha** fica **azul** e informa **"◐ Incompleto" + "✓ Recibo da 1ª parcela salvo"**. É distinguível das pendências amarelas, sem declarar que a segunda parcela já existe.
- Quando existirem recibo e relatório, continua o indicador verde "Encontrados" aprovado; quando não houver recibo da primeira parcela reconhecido, permanecem os critérios e cores anteriores. Nenhuma marcação manual adicional.
- Ao registrar **Sem movimento** para a empresa/competência, todos os indicadores da linha ficam **verdes**, incluindo Recibos/Relatório, INSS, FGTS, DCTFWeb/GPS e Situação das obrigações, com o texto explícito **"✓ Sem movimento"**. A linha também tem fundo verde-claro e o botão **Reativar** permanece operacional.
- **Sem movimento não cria documentos, não gera nem confirma pagamentos e não altera o status do banco:** continua `SEM_MOVIMENTO` para preservar a trilha administrativa e o controle diferenciado. A mudança é somente de apresentação. Ao reativar, a conferência volta às evidências existentes.
- Regra de sincronização com Drive, classificação de PDF, outras competências, obrigações, permissões de clientes e módulos aprovados não alterados.

## v0.13.34 — Texto do status da experiência (26/11/2026)

- Substituído **“Prazo de referência encerrado”** por **“Prazo de experiência encerrado”** na consulta individual dos clientes, sem alteração dos critérios de contagem, datas, rescisões, filtros, permissões e documentos.
- Atualizadas ambas as fontes (`portal.js` integrado e `experience.js` histórico) para manter consistência.


## v0.13.35 — Google Drive: diagnóstico de credencial expirada e relação preservada (30/11/2026)

- Confirmado por chamada autenticada do agendamento: o Google respondeu **invalid_grant** ao pedido de renovação do refresh token guardado no servidor. O mesmo refresh token atende DS Contábil, REL GAV e TTM. Última descoberta bem-sucedida em 26/11/2026; desde então o inventário continuou no banco.
- A Edge Function \`gav-folder-watch\` agora identifica o código de erro \`invalid_grant\` / \`invalid_client\` sem registrar nem expor credenciais ou detalhes sensíveis do Google.
- A Edge Function \`gav-office-catalog\` continua verificando o admin GAV e faz consulta ao Google quando autorizada. Se o Google não fornecer token ou recusar a consulta, devolve **a última relação verificada**, por escritório, com \`stale=true\`, \`warning\`, data da última consulta bem-sucedida e data da tentativa atual. **Nunca** informa que o Drive foi atualizado quando só mostrou cache. No registro de nova pasta ainda exige token válido e verificação direta do Google.
- A interface **Atualizar relação do Drive** mostra aviso persistente de erro com data e link de **Autorizar / renovar Google Drive**; impede que o clique pareça sem efeito, e preserva a relação antiga mesmo se a consulta falhar. Quando a consulta direta funciona, indica o momento do sucesso.
- Nada muda nos cadastros, documentos, permissões, experiência, folha ou demais módulos. Clientes continuam com listagens do banco, mas **abrir ou baixar PDFs originais do Drive depende de uma credencial Google válida**. Esta versão não afirma restaurar PDFs sem nova autorização.
- A correção duradoura do refresh token é **externa ao Supabase/GitHub**: verificar o status \`Google Auth Platform → Audience → Publishing status\` do projeto de origem do OAuth. Para aplicativos OAuth externos em \`Testing\`, o Google impõe expiração do refresh token em 7 dias; mudar a \`In production\` evita especificamente esse prazo, mas o Google pode exigir verificação de escopo e tokens ainda podem ser revogados por outros motivos. **Status do projeto Google Cloud ainda não inspecionado; hipótese não confirmada.** Depois de alterar a configuração, o titular da conta GAV deve consentir mais uma vez em \`Autorizar / renovar Google Drive\`.


## v0.13.36 — FS12 Simples Nacional (30/11/2026)

- Novo item administrativo **FS12 · Simples**, não visível a clientes, para os PA **11/2026** (11/2025 a 10/2026) e **12/2026** (12/2025 a 11/2026), conforme Manual PGDAS-D 8.2.
- O módulo lista empresas ativas de todos os escritórios; **não presume automaticamente que todas sejam optantes do Simples**. Oferece seleção de escritório, empresa e mês, panorama da carteira, status de 12 conferências mensais e CSV.
- Usa o inventário do Supabase para localizar relatórios de fechamento da folha, DARFs previdenciários e guias de FGTS. Arquivos da competência 13º aparecem apenas como evidência auxiliar em dezembro, sem dupla contagem.
- Botão **Ler PDF** recupera cada documento individual pelo mecanismo já protegido do portal, extrai texto no navegador (PDF.js) e exibe trechos para conferência. **Nenhum valor extraído é automaticamente aprovado**. Há opção de abrir o PDF original.
- Novo endpoint `gav-fs12` valida usuário GAV administrativo Google, com vínculo ativo no banco, antes de qualquer acesso ou gravação; sem acesso para clientes. Tabela `gav_fs12_monthly` mantém valores e conferências mensais auditáveis, com RLS e sem permissões `anon`/`authenticated`. Originais continuam no Drive.
- Valores informados manualmente usam centavos inteiros. O total acumulado aparece apenas após **todas as três parcelas (remunerações, CPP, FGTS) serem revisadas nos doze meses**, com nota justificativa. Para empresas sem movimento, a conferência de valores zerados também exige justificativa; não se assume ausência de CPP.
- **Limitações importantes:** uma guia emitida não é prova de pagamento; retenções, compensações e CPP no DAS exigem conferência. A classificação pelo nome pode não reconhecer todos os leiautes; PDF escaneado pode não conter texto extraível. Sem confirmar o regime Simples por empresa e sem arquivo real validado, **não considerar a FS12 homologada**.
- **Bloqueio atual conhecido:** Google OAuth reportou `invalid_grant` na v0.13.35. Leitura original de PDFs depende de nova autorização pela GAV; o inventário permanece consultável.
- Não altera documentos, permissões, sincronização, relatórios, clientes nem configurações de escritórios. Nenhuma transmissão ao PGDAS-D.



## v0.13.37 — Leitura automática da FS12 e quadro único dos 12 meses (30/11/2026)

- A interface administrativa FS12 passa a mostrar **12 competências e valores extraídos automaticamente em uma tabela**, sem exigir abrir ou digitar os PDFs um por um. O usuário escolhe escritório, empresa e PA; a primeira consulta lê em lote os documentos indexados e salva **extratos preliminares** para futuras consultas.
- PA 11/2026 utiliza 11/2025 a 10/2026; PA 12/2026 utiliza 12/2025 a 11/2026. Os documentos da competência 13º aparecem como evidências auxiliares, **sem somá-los automaticamente enquanto o critério de rubricas não for homologado**.
- Campos exibidos: **Total de vencimentos** do resumo geral da folha, **base de FGTS**, **base de INSS da empresa**, **FGTS calculado na folha**, **valor do FGTS da guia**; somatório de cada coluna no intervalo com indicação de quantos dos doze meses foram encontrados.
- **Não é FS12 fiscal aprovada**: remuneração efetivamente paga pode diferir de vencimentos e bases; guia do FGTS não comprova pagamento; **CPP e total FS12 ficam “a definir” até confirmação legal**, especialmente nos casos com retenções, PER/DCOMP e CPP no DAS.
- O parser de folha privilegia o **último resumo geral do arquivo**, ignorando totais individuais e de alocações das páginas anteriores. A diferença entre FGTS calculado e FGTS da guia é sinalizada. Extração sem resumo legível ou arquivo ausente fica pendente; o sistema nunca supõe zero.
- Novos arquivos: `fs12-extract.js` (parser puro e testável), `scripts/test_fs12_extraction.mjs` (testes de regressão com dados fictícios). O GitHub Actions verifica o parser, o portal e publica o extrator.
- Nova tabela `gav_fs12_extractions` privada e endpoint `gav-fs12.saveExtractionBatch` autenticado. Não modifica a tabela de valores homologados `gav_fs12_monthly` e não altera o processamento do cliente.
- A leitura em lote usa o endpoint PDF já autorizado do portal; **se OAuth do Drive estiver expirado, aparece aviso e não inventa números**. Reprocessamento permite atualizar 12 meses quando novos arquivos são sincronizados.


## v0.13.38 — Processamento lembra a última competência (30/11/2026)

- O **ano/mês** selecionado no módulo Processamento é salvo no armazenamento local do navegador (`gav-processing-last-competence`) assim que o usuário altera a seleção.
- A escolha é global para **todos os escritórios**, preservada após trocar de escritório, voltar ao painel, atualizar a página ou fechar e reabrir o portal no mesmo navegador. Ao acessar pela primeira vez, continua a usar o mês anterior como padrão, até a primeira escolha explícita.
- Aceita o mês 13 (décimo terceiro); preferências inválidas ou indisponibilidade do armazenamento não impedem o funcionamento, e o fallback segue intacto.
- Testes automatizados: `scripts/test_processing_competence.mjs`, validados no workflow GitHub Pages. Não modifica obrigações, documentos, Drive, cálculo FS12, acessos ou banco de dados.


## v0.13.39 — Sistema GAV na tabela de Processamento (01/12/2026)

- Novo **checkbox "Sistema GAV" por empresa**, visível somente no Processamento administrativo, na tabela da Folha. Identifica empresas cuja folha já é preparada no GAV Folha RH, evitando processamento duplicado em outro sistema.
- **Marcação permanente por empresa**, independente de ano e competência. Ao mudar de escritório, mês, atualizar ou entrar novamente, a opção permanece no banco de dados. Pode desmarcar quando necessário.
- Gravação protegida pela função administrativa \`gav-processing-summary\`, com validação de usuário, empresa, escritório e serviço FOLHA confirmado; confirmação visual apenas após resposta do servidor. Nenhuma configuração ou dado é enviado ao aplicativo GAV Folha RH.
- Pequena redução nos botões, cartões e espaçamentos para acomodar a nova coluna sem prejudicar o restante do controle.
- Não altera regras existentes de obrigações, FGTS, DARF, DCTFWeb, sem movimento, situação da folha, classificação de arquivos, separação de escritórios ou acessos de clientes. Todas as empresas começam desmarcadas até a administração indicá-las.
- Teste \`scripts/test_processing_payroll_system.mjs\` integrado à publicação GitHub Pages.


## v0.13.40 — Acessos individuais de TTM, DS e clientes à FS12 (01/12/2026)
- Novo tipo de usuário de escritório com senha e e-mail individuais. A administração GAV cadastra pessoas em **Usuários**, escolhe TTM ou DS, e libera Documentos/FS12. Novas empresas no mesmo escritório ficam acessíveis em leitura. Não permite Processamento, gestão administrativa ou outras carteiras.
- O usuário é criado no Supabase Auth, com senha provisória exibida uma vez; no primeiro login ele deve alterá-la. O administrador pode suspender, reativar, renovar senha ou alterar a permissão FS12. Nenhum usuário real foi criado sem e-mail fornecido.
- Central de Documentos: empresas ativas do escritório, selecionáveis pelo usuário, somente com documentos publicados; segurança aplicada em gav-portal-api e gav-drive-pdf.
- FS12: acesso restrito pelo servidor à carteira autorizada. Clientes por CNPJ só acessam FS12 depois de liberação individual no botão Gerenciar login do cliente. A revisão fiscal e transmissão ao PGDAS-D não são disponibilizadas a esses usuários.
- Permissões em gav_office_users e gav_memberships.fs12_enabled, privadas com RLS e sem acesso direto do navegador.
- Login dos escritórios: opção separada Acesso dos escritórios — TTM / DS Contábil. Login de clientes por CNPJ e Google administrador mantidos.
- Funções novas/alteradas: gav-office-access, gav-portal-api, gav-drive-pdf e gav-fs12; UI portal-office-access.js; testes scripts/test_office_access.mjs.
- A homologação operacional exige testar logins reais de TTM, DS e um cliente autorizado. Não há credenciais criadas sem autorização individual.


## v0.13.41 — FS12: recibos como fonte alternativa e atualização do Drive (01/12/2026)
- A FS12 continua priorizando o Relatório da Folha, mas agora tenta **Recibos de Pagamento de Salário** do mesmo mês quando o resumo estiver ausente ou ilegível.
- Total de vencimentos, base FGTS, salário de contribuição do INSS e FGTS calculado são extraídos separadamente; **a base do INSS do trabalhador nunca é identificada como CPP patronal**.
- Arquivos de recibo com o mês errado no nome (por exemplo, recibo 122025 arquivado em 112025), recibos do 13º, férias, rescisão e adiantamentos não entram no total mensal de salário.
- Os recibos são deduplicados por identificação e competência, incluindo duas vias repetidas do mesmo PDF. Divergências entre vias ou identificação ausente geram pendência, não soma presumida.
- A origem do levantamento (`REPORT`, `RECEIPTS`, `NONE`) e os IDs/datas dos PDFs são guardados em gav_fs12_extractions.report_source_kind/report_sources, para detectar mudanças e disparar nova leitura. O servidor valida origem, empresa e competência.
- Botão **Atualizar documentos**, quando utilizado pelo administrador GAV, reindexa a pasta da empresa no Google Drive antes de atualizar a tabela da FS12. Para outros perfis somente recarrega dados já indexados.
- A nova coluna **INSS (base dos recibos)** é informativa, não substitui a base patronal. Valores extraídos de recibos recebem a indicação **Recibos (conferir)**. CPP e FS12 homologada continuam aguardando critério fiscal confirmado.
- O script scripts/test_fs12_extraction.mjs cobre recibos repetidos, funcionários diferentes, competência errada e valores divergentes, além dos testes anteriores.


## v0.13.42 — FGTS: separar mensal e 13º na FS12 (01/12/2026)
- A comparação antiga entre FGTS calculado do mês e total da guia foi retirada por produzir falsos alertas quando o FGTS do 13º vem na mesma guia.
- O módulo reconhece o documento **RELATÓRIO FGTS** mensal no acervo, abre o resumo por tipo de valor e extrai os códigos 11 (FGTS mensal) e 12 (FGTS do 13º). Apenas marca como discriminação comprovada quando ambos somam exatamente o total da guia e coincidem com o detalhamento.
- No quadro FS12 aparecem separados FGTS mensal calculado, FGTS mensal identificado na guia, FGTS de 13º identificado na guia e total da guia. O CSV preserva a mesma distinção.
- Quando não há detalhamento verificável, a diferença entre guia total e folha mensal será **Composição a conferir**, não Divergência. Com detalhamento válido, somente uma diferença entre o mensal da folha e o mensal discriminado na guia gera **Conferir FGTS mensal**.
- Guia emitida não comprova pagamento. Nenhuma parcela da FS12 definitiva nem rubricas fiscais serão homologadas automaticamente com base nessa leitura.
- Os arquivos da composição são rastreados por documento e modificação na tabela gav_fs12_extractions, com releitura automática das competências antigas na primeira consulta sob esta versão.
- Testes de regressão adicionados: mensal+13º; falta de discriminação; total incompatível; duplicação de páginas de categorias não confundida com detalhamento.



## v0.13.43 — Leitura correta do detalhamento FGTS Digital girado (01/12/2026)

- Diagnóstico em PDF real A.S. Corato novembro/2025: documento do FGTS Digital tem página **girada 90°**. O extrator anterior agrupava os textos pelo eixo original e montava colunas como linhas, falhando na discriminação apesar de o documento trazer **tipo 11 (mensal)** e **tipo 12 (13º)**.
- Correção: ao ler `fgtsDetail`, converter coordenadas PDF.js por `page.getViewport({scale:1}).convertToViewportPoint(...)` e agrupar pela posição visual. Os demais documentos mantêm sua leitura anterior.
- Falso alerta não reaparece após nova extração: valores do detalhamento só são marcados conferidos quando mensal + 13º correspondem exatamente ao total da guia. Outras rubricas desconhecidas permanecem sem confirmação automática.
- `extractor_version=4` invalida o cache antigo `UNVERIFIED` na primeira abertura da FS12. **Não exige digitação nem reabrir individualmente os PDFs**.
- Teste automatizado reproduz coordenadas PDF de página girada em 90° e exige leitura das linhas de mensal/13º em vez das colunas.



## v0.13.44 — FS12: 13º integral, CPP parte empresa e RAT separados (01/12/2026)

- Folha mensal e **13º bruto anual** exibidos separadamente; resumo da segunda parcela da folha anual é associado exclusivamente à competência **dezembro**. A primeira parcela, descontada na folha anual, **não é adicionada novamente**. Total mensal + 13º é uma referência DOCUMENTAL, não FS12 fiscal concluída.
- **CPP previdenciária apurada** extraída dos DARFs: **código 1138** (contribuição patronal empresa) e **código 1646** (GILRAT/RAT ajustado pelo FAP). O total é a soma dos dois PRINCIPAIS. INSS do segurado 1082 e contribuições de terceiros não são incluídos.
- Na competência dezembro, os componentes **mensal e anual do 13º** de cada código são agregados para uma única totalização documental, com a parcela anual visível em **CPP 13º incluída**; esta última não deve ser novamente somada ao total.
- **Não calcular RAT presumindo 1%, 2% ou 3%** quando o documento não discriminar 1646; sem 1138/1646 a totalização é incompleta (—), e não zero.
- 13º anual 2025 está indexado em `X2025/132025`, recuperado pela própria empresa e ligado apenas a dezembro/2025; o aplicativo não requer nova organização de pastas.
- O cálculo de FS12 definitivo baseado em **valores efetivamente recolhidos**, e a CPP dentro de DAS/atividades tributadas em anexos diferentes, permanecem sujeitos à validação fiscal e não se confundem com esse levantamento de valores APURADOS.
- Persistência versionada no Supabase (`gav_fs12_extractions`), referências individuais para relatórios e DARFs, validação estrita de escopo e de `month=13` no servidor. `extractor_version=5` refaz a leitura dos meses ao abrir a FS12.
- Testes: `scripts/test_fs12_extraction.mjs` e `scripts/test_fs12_cpp_preview.mjs`, incluindo 1138/1646, exclusão de segurados/terceiros, competência errada, RAT ausente, 13º sem dupla contagem e composição de dezembro na tabela/CSV.


## v0.13.45 — CPP sem campos vazios quando os DARFs têm linhas desalinhadas (01/12/2026)

- Diagnóstico na empresa 005 A.S. Corato: o indexador encontrava DARF mensal e anual, porém o PDF agrupa código/descrição (1138 e 1646) em altura diferente dos valores de principal (≈2 pontos). `parseCppDarf` exigia código e quantia na MESMA linha e gravava `NO_TOTAL`, com CPP e RAT nulos.
- Extrator atualizado para identificar o código e obter o PRINCIPAL das linhas imediatamente associadas, delimitando subrubricas, outros códigos e competência. Não usa INSS 1082 nem terceiros; não estima RAT ou FAP quando ausente.
- `extractor_version=6` permite reprocessamento automático dos dados gravados com o parser antigo. DARF mensal e DARF anual do 13º são lidos separadamente; o anual entra na composição de dezembro, sem duplicar valores.
- Interface compacta: removido o banner "não PGDAS-D definitivo", a legenda extensa "Fontes", avisos de documentos auxiliares e rodapé repetitivo, bem como a coluna "FS12 final" que estava sempre vazia. Mantida a situação de leitura e os controles de reprocessamento.
- Exportação CSV alinhada às colunas reais da tabela; testes de regressão com DARF de código e valores em linhas separadas e composição em dezembro.

## v0.13.46 — FS12: tabela compacta, foco nos valores do levantamento (01/12/2026)

- Reduzida a tabela de 16 para **13 colunas**, removendo **Conferência FGTS**, **INSS (base dos recibos)** e **FGTS calculado**.
- Mantidos **Competência**, **Vencimentos mensais**, **13º integral**, **Total de vencimentos + 13º**, **Base FGTS**, **Base INSS empresa**, **FGTS mensal**, **FGTS 13º**, **FGTS total**, **CPP empresa**, **RAT**, **CPP 13º** e **CPP total**.
- Os três valores FGTS exibidos provêm do levantamento documental da guia: mensal e 13º do detalhamento quando verificados; FGTS total da guia.
- Largura mínima do quadro reduzida de 1.870 px para **1.250 px**, com tabela compacta, primeira coluna de 90 px, células menores, alinhamento mantido e rolagem horizontal somente quando necessário.
- Exportação CSV espelha os mesmos 13 campos (cabeçalho, competências e total), sem colunas antigas.
- **Sem alterações** na extração, nos cálculos, nos acessos ou na persistência da FS12. Reprocessamento não é necessário para aplicar o novo layout.
- Testes automatizados validam 13 cabeçalhos, 13 campos por linha e no CSV, exemplos de CPP mensal/13º e redução do espaço horizontal.


## v0.13.47 — Visibilidade dos totais de 12 meses (01/12/2026)

- Na célula de total da primeira coluna aparecem, em linhas distintas, **TOTAL** e **12 MESES**.
- Largura da coluna Competência reduzida de 82 para **74 px** e largura mínima da tabela de 1220 para **1200 px**.
- Mantidas as divisórias verticais em todas as células dos totais, com separadores mais fortes nos grupos de vencimentos, bases, FGTS e CPP.
- Sem alteração de cálculos, informações ou exportação. Teste de regressão para o rótulo, largura e separadores.


## v0.13.48 — Total PGDAS-D com fórmula configurável e linha de totais destacada (01/12/2026)

- Acrescentada a 14ª coluna **Total PGDAS-D**, com valor por competência e soma dos 12 meses.
- Padrão inicial: `TOTAL_VENCIMENTOS + FGTS_TOTAL + CPP_TOTAL`. Total dos vencimentos já soma o 13º em dezembro; total FGTS agrega as parcelas da guia; total CPP agrega parte empresa e RAT/13º sem repetir valores.
- Em **Configurar Total PGDAS-D**, selecionar qualquer combinação de campos da tabela por checkboxes ou editar manualmente uma expressão com operadores `+ - * /` e parênteses, inclusive multiplicadores e valores numéricos. O formulário alerta sobre componentes contados em duplicidade, sem impor critério fiscal.
- Motor de expressões seguro em `fs12-formula.js` (sem `eval`), com valores monetários em centavos, verificação de sintaxe e campos permitidos; se um campo da fórmula não estiver disponível na competência, exibe `—`, não zero. O total dos 12 meses informa `N/12` quando incompleto.
- A fórmula é **individual e persistida por usuário, empresa e PA** em `gav_fs12_formulas`; cada cliente/escritório configura a própria fórmula sem sobrescrever a de outro usuário. Acesso permitido exclusivamente na Edge `gav-fs12` com autorização da empresa e RLS no banco.
- A exportação CSV acrescenta o valor calculado com a fórmula do usuário e só exporta o total dos 12 meses como completo se todos estiverem disponíveis.
- Os separadores verticais dos cabeçalhos e das competências foram removidos; permanecem somente na **linha TOTAL / 12 MESES**, entre cada célula e com destaque para grupos.
- Nota na área de edição: cálculo baseado em dados do acervo; não confundir encargos apurados com efetivamente recolhidos conforme o Manual oficial PGDAS-D.
- CI: `scripts/test_fs12_formula.mjs` valida a fórmula, permissões de campos, dupla contagem e casos ausentes; `scripts/test_fs12_cpp_preview.mjs` cobre exibição, 14 colunas, CSV, salvamento e restauração após recarregar a FS12. Os demais testes de extração permanecem intactos.
