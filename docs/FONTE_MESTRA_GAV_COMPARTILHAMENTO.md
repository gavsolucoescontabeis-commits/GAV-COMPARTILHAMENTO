# GAV Compartilhar Docs — Fonte Mestra do Projeto
**Referência de continuidade | 29/10/2026 | versão documental 1.1**

> Este é o documento-base para anexar à aba **Fontes** do projeto GAV Compartilhamento e usar como referência para continuar o desenvolvimento. Preserva decisões aprovadas. Não contém credenciais, senhas, tokens, CNPJs ou dados pessoais de clientes.

## 1. Identidade e objetivos

- Produto: **GAV Compartilhar Docs**, da **GAV Soluções Contábeis**.
- Identidade: preto, branco e dourado. Preservar o layout e os botões aprovados; corrigir a presença da marca **GAV Soluções Contábeis**, do **logotipo oficial** e do **leão dourado secundário** sem redesenhar as marcas.
- Logotipo original está no repositório `GAV-Site`, arquivo `NOME E LOGO.jpeg`; leão original: `IMAGEM LEAO.jpeg`. Preferir cópias controladas dos arquivos aprovados, em vez de dependências externas frágeis. Não utilizar equivalentes inventados.
- Objetivo: GAV administra empresas e documentos; cada cliente recebe um endereço web, entra com CNPJ e senha inicialmente e depois pode permanecer conectado por uma sessão segura. Não exige conta Google nem instalação do Drive pelo cliente.
- **Aprovação / não regressão:** preservar funcionalidades, aparências e fluxos já aprovados; alterações aditivas e correções direcionadas. Não recriar projeto nem substituir a interface aprovada por protótipos diferentes.
- Proibir custos recorrentes externos não autorizados. Avaliar limites, verificação OAuth e eventuais custos antes de integrar.

## 2. Onde o aplicativo existe de verdade

- GitHub: `gavsolucoescontabeis-commits/GAV-COMPARTILHAMENTO`; branch `main`; repositório **público** para hospedar no GitHub Pages.
- Site: https://gavsolucoescontabeis-commits.github.io/GAV-COMPARTILHAMENTO/
- Arquivo atual: `index.html`, **interface v0.8.1**. Os dois símbolos oficiais enviados pelo usuário foram transformados em imagens com transparência de fundo, sem redesenhar a arte; arquivos `assets/logo-gav-sem-fundo.svg` e `assets/leao-gav-sem-fundo.svg`.
- Existe pré-cadastro protegido de **18 empresas TTM** em arquivo cifrado no repositório. **Não equivale a autenticação real**. Não copiar nem registrar a chave administrativa neste documento.
- O site atual ainda é **demonstração estática**, com dados e status de teste, leitura local de nomes de arquivos e armazenamento temporário por navegador. **Não está conectado ao Google Drive, não disponibiliza PDFs reais e não deve ser entregue a clientes como portal de produção.**
- A leitura do navegador de grandes raízes, como a pasta TTM com cerca de **97 mil arquivos**, apresentou travamento. A v0.7.3 introduziu leitura seletiva (dependente do navegador), progresso e cancelamento. Essa leitura ainda não é sincronização.
- **Supabase:** em 29/10/2026 foi criado o projeto isolado **GAV Compartilhamento** (ID `kiunegfjbfhvvlkxqvos`, região `sa-east-1`), com custo mensal cotado de zero. Foram aplicadas as migrações de 10 tabelas com RLS e importados 18 cadastros TTM para o banco privado. **Ainda não há usuário administrador de produção, nem login real integrado ao frontend e nem sincronização OAuth do Drive.** Não misturar com Ministério Infantil.

## 3. Pastas reais e estrutura do BAT

- Os arquivos estão no **Google Drive**, visíveis no Windows através do drive mapeado `G:\Meu Drive`. O servidor na internet **não tem acesso direto ao disco G:**; a integração deve ocorrer com Google Drive API autorizada.
- Origens de escritório / raízes aprovadas: **TTM**, **REL GAV** (carteira própria da GAV), **DS CONTÁBIL**, **AVULSOS**.
- TTM e DS CONTÁBIL: empresas organizadas por **código + nome da empresa**; o usuário é responsável pelas respectivas folhas de pagamento.
- REL GAV: empresas próprias da GAV, com escopos de serviço variados, inclusive empresas **sem folha de pagamento**.
- AVULSOS: clientes ocasionais, ex-clientes ou pastas sem código antes do nome. Nunca supor a empresa pelo nome aproximado sem confirmação.
- Estrutura usual por empresa: competência mensal, pastas opcionais `ADM` (admissões), `RES` (rescisões), `FER` (férias); arquivos de folha podem ficar na pasta mensal. Existem anos anteriores arquivados em `X2026`, `X2025`, etc., incluindo décimo terceiro (por exemplo, `1325`). O BAT do usuário realiza arquivamentos anuais; **não modificar, renomear ou mover essas pastas**.
- Nomes dos meses devem aparecer SEMPRE **EM MAIÚSCULAS** (`JANEIRO/2027`, `OUTUBRO/2026`).
- O aplicativo deve exibir **categorias virtuais** em vez de simplesmente espelhar a árvore de pastas: **Admissões**, **Rescisões**, **Férias**, **Folha de Pagamento**, **Guias e Impostos**, **Outros Documentos**. Priorizar ano atual; disponibilizar históricos em consulta própria.
- Classificação automática baseada em caminho, tipo de documento e nome; dúvidas geram **Conferir**, sem liberação automática de arquivo ambíguo.

## 4. Regra fundamental de inclusão

- **Somente empresas explicitamente cadastradas e autorizadas** podem ser indexadas, mesmo que haja muitas outras pastas na raiz de um escritório.
- Para a TTM, as **18 empresas fornecidas pelo usuário** formam a lista inicialmente permitida. Não incluir pastas, arquivos soltos, backups ou outras empresas desconhecidas só por estarem sob `TTM`.
- Uma empresa poderá ser cadastrada com **origem, código (quando existir), nome, CNPJ validado e pasta exata**; impedir duplicidades e exigir conferência de divergências entre código/nome da pasta.
- O usuário **não deve cadastrar de novo** informações que já forneceu. Sempre incorporar dados já recebidos e revisados ao cadastro persistente.
- A importação pelo Drive deve começar por **uma empresa piloto** da lista autorizada (por exemplo, uma empresa da TTM especificamente autorizada), sem expor outros documentos da TTM.
- Distinguir três situações: **empresa cadastrada**, **pasta identificada**, **arquivo publicado**. Uma pasta identificada NÃO significa sincronização ou permissão para o cliente.
- Requisitos de privacidade para arquivos de outro escritório: não habilitar compartilhamento sem as autorizações pertinentes. Por padrão, tudo fica **não publicado**.

## 5. Modelo de serviços por empresa (sem nomes ou dados de clientes)

- TTM e DS CONTÁBIL: carteira principalmente de processamento de folhas de pagamento, com exceções configuráveis.
- REL GAV: **cada empresa tem um conjunto de serviços próprio**, como REINF isolada; folha de condomínio; folha com apuração do Lucro Presumido (PIS, COFINS, IRPJ, CSLL); apuração tributária e parcelamentos sem folha; ou folha e contabilidade com PGDAS a confirmar.
- A relação detalhada entre **nomes de clientes e serviços contratados é informação administrativa interna**. Não deve constar em arquivos de repositório público; ficar somente na fonte privada do projeto / banco com acesso restrito.
- Os módulos de acompanhamento devem variar segundo o serviço confirmado por empresa. Não impor folha, DARF, FGTS, PGDAS ou REINF a todos.
- Pendências desconhecidas devem permanecer **a confirmar**, jamais concluídas ou exigíveis por suposição.

## 6. Painel interno de processamento / fechamento

- Somente na área administrativa GAV, com todas as empresas e filtros por escritório, competência e serviço.
- A competência não é o mês de execução: **folha OUTUBRO/2026 é processada em NOVEMBRO/2026**, normalmente com fechamentos até os dias 12–13 ou depois.
- Status: **Pendente**, **Em andamento**, **Pronta para conferir**, **Concluída**.
- O DARF de INSS pode indicar forte evidência de fechamento, mas **não existe para empresas sem valor a recolher**. Da mesma forma, **FGTS não se aplica a todas**, por exemplo, somente pró-labore. Não presumir a emissão de DARF/FGTS.
- Concluir somente por evidência suficiente e/ou aprovação administrativa configurada para aquela empresa; salvar documentos no Drive não deve confirmar automaticamente uma obrigação equivocada.
- Além da folha, permitir fluxos futuros para **REINF, apuração de tributos, contabilidade, PGDAS e parcelamentos** quando contratados.
- Manter histórico e trilha de alterações de status e responsável.

## 7. Acesso e segurança de produção — obrigatórios

1. **GitHub Pages público pode continuar sendo o frontend**, mas não deve conter segredos, arquivos reais, tokens do Google ou regras de autorização confiadas só ao JavaScript.
2. Backend e banco isolados para GAV Compartilhamento. Planejado: **Supabase Auth + Postgres com RLS**, ou alternativa equivalente comprovadamente segura. Cada usuário autorizado deve acessar apenas seu CNPJ/pastas/documentos; GAV administra todos.
3. O login por CNPJ é **identificador de interface**; a senha deve ser verificada pelo provedor de autenticação seguro, não armazenada em texto simples. Sessão persistente sujeita à expiração e revogação, com recuperação e opção **Sair**.
4. Integração Drive por **OAuth autorizada pelo titular**, no backend. Credenciais e tokens apenas no servidor. Antes de escolher escopos Google, avaliar exigências de verificação e eventuais restrições; selecionar o mínimo possível. Nunca publicar pastas do Drive por links abertos.
5. Indexar **somente IDs das pastas vinculadas a CNPJs explicitamente aprovados**. Usar paginação e sincronização incremental; evitar enumerar todos os 97 mil arquivos pelo navegador.
6. Guardar no banco apenas metadados necessários: origem, identificador da pasta/arquivo Drive, empresa/CNPJ vinculado, competência, categoria, situação de revisão e autorização, datas, hashes/controle de versão quando necessário.
7. Entregar PDFs reais somente após **verificação de usuário, empresa, permissão e situação publicada no servidor**. Prévia e download devem passar por controle de acesso real.
8. Registro de auditoria; proteção contra IDOR/BOLA; revisão de RLS; não reutilizar infraestrutura do Ministério Infantil sem isolamento formal.

## 8. Primeiro teste real — critérios de aceitação

**Empresa piloto:** uma empresa específica da TTM previamente aprovada, a definir no cadastro seguro, sem liberar acessos a clientes externos.

- [ ] Projeto de backend separado criado; falta autenticação administrativa segura e conexão da interface
- [ ] Usuário autoriza acesso técnico à conta Google Drive por OAuth; servidor recebe acesso somente aos dados necessários.
- [ ] CNPJ da empresa piloto vinculado ao **ID real da pasta** no Drive.
- [ ] Indexação dos metadados de **uma única empresa**, incluindo histórico arquivado, sem varrer a TTM inteira.
- [ ] Interface existente preservada e com **GAV Soluções Contábeis + logo oficial + leão secundário** corretamente apresentados.
- [ ] Botões do portal exibem os **documentos reais** por categoria, competência e ano.
- [ ] Teste de visualização e download **de documento autorizado**, com validação de permissão no servidor.
- [ ] Nova pasta/arquivo sincronizado do Drive aparece sem upload manual repetido (com intervalo/atualização claramente informado).
- [ ] Empresa distinta não consegue consultar os arquivos da empresa piloto; logs registram o acesso.
- [ ] Persistência: após fechar/reabrir o navegador, cadastros e índices continuam no banco; nada some porque se fechou uma aba.
- [ ] Nenhum pagamento externo/serviço recorrente ativado sem aprovação.

## 9. Pendências e regras de continuidade

- **Visual**: os originais GAV foram aplicados com fundo transparente na v0.8.1; confirmar aparência no navegador do usuário. **Não redesenhar layout geral**, aprovado provisoriamente.
- **Dados**: TTM tem 18 empresas pré-cadastradas; relações DS CONTÁBIL e REL GAV recebidas em imagens precisam ser revisadas e incorporadas ao banco seguro, sem adivinhar CNPJs e sem publicar carteira em claro no repositório.
- **Cadastro**: tela **Cadastrar nova empresa** já existe na demonstração; na produção precisará gravar no banco.
- **Drive**: conexão OAuth e sincronização verdadeira ainda não foram implementadas; a seleção de pasta atual é somente conferência local.
- **Aprovações**: não importar todo o conteúdo da TTM, não permitir compartilhamento automático de todas as empresas e não confundir arquivo encontrado com arquivo publicado.
- **Qualidade**: testar fluxo real de ponta a ponta antes de convidar clientes; não fazer várias interfaces de demonstração com dados que desaparecem.
- **Fonte de verdade**: combinar este documento com a versão atual do GitHub e com novas instruções explícitas do usuário; em divergências, vale a instrução posterior aprovada.

## 10. Links de referência

- Código atual: https://github.com/gavsolucoescontabeis-commits/GAV-COMPARTILHAMENTO
- Site de teste: https://gavsolucoescontabeis-commits.github.io/GAV-COMPARTILHAMENTO/
- Identidade visual original: https://github.com/gavsolucoescontabeis-commits/GAV-Site
- Referência de escopos OAuth Google Drive: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- Referência de autenticação e autorização: https://supabase.com/docs/guides/auth

---
**Regra final:** priorizar solução funcional real para uma empresa com segurança, persistência e Drive; preservar a interface aprovada e não pedir novamente os dados já fornecidos.

---

## Aditivo 29/10/2026 — Folha unificada e acesso intuitivo (instrução posterior, prevalece sobre descrições antigas)

**Confirmação técnica:** a conta GAV entrou de verdade pelo OAuth Google; a pasta piloto foi vinculada ao Drive e seus PDFs foram indexados com persistência no Supabase. A organização de arquivo e o acesso continuam em **piloto**, sem liberação indiscriminada.

**Regra aprovada de organização:** os PDFs soltos dentro da pasta mensal de folha pertencem à única categoria **Folha de Pagamento**, incluindo relatório de folha, recibos, guias previdenciárias/DARF INSS, FGTS/guia/relatórios, eventos e relatórios do eSocial, DCTFWeb, seus recibos e resumos. Não criar novas subcategorias nem fazer o cliente buscar o INSS e o FGTS entre Guias e Impostos.

As subpastas **ADM**, **RES** e **FER** continuam em categorias separadas. Reservar **Guias e Impostos** para obrigações não relacionadas à folha, como PIS/COFINS, IRPJ/CSLL e parcelamentos. Respeitar a pasta existente do Google Drive, sem mover documentos fisicamente. Arquivos de natureza estranha à empresa exigem conferência administrativa antes de serem publicados.

**Competência:** exibir arquivos agrupados por **mês/ano** (meses sempre em MAIÚSCULAS), inclusive histórico com pasta anual `X2025` e nomes de mês abreviados como `1025` e `1325`. Reclassificar metadados já indexados e aplicar a mesma regra em cada sincronização futura. Não afetar permissões, aprovação, autorização ou publicações anteriores.

**Usabilidade obrigatória:** trabalhadores e administradores de construtoras precisam localizar e anexar PDFs em outros sistemas, sem conhecimento técnico. Cada arquivo tem botões claramente identificados **Visualizar** e **Baixar PDF**. O download deve ocorrer diretamente, sem exigir visualização prévia, mantendo o nome do PDF original. O visualizador deve indicar carregamento, permitir baixar de dentro da prévia e oferecer abertura em nova guia para navegadores que não exibem PDF incorporado. Minimizar cliques, garantir controles acessíveis no celular e mensagens de erro compreensíveis.

**Performance:** em v0.9.1 foi introduzido cache temporário e limitado no navegador e token Google temporário no backend para acessos repetidos, sem links públicos. Auditoria de visualização/download ocorre sem bloquear a transferência. A velocidade do primeiro acesso requer teste real, pois depende do Google Drive, da rede e da verificação segura da hierarquia das pastas.

**Segurança:** todos os PDFs permanecem privados e sua prévia/download exige autorização do usuário e da empresa no servidor. Indexar não é publicar. A publicação ainda depende da GAV e da conferência por arquivo. A demonstração anterior permanece preservada em `?demo=1`.

**Status técnico (v0.9.1):** fonte frontend `portal.js`, CSS `portal-ui.css`, backend `gav-drive-index` e `gav-drive-pdf` atualizados no repositório e funções ativas no Supabase. O uso externo por clientes e o desempenho da versão atual **não foram validados**; não anunciar disponibilidade definitiva.

---

## Aditivo 29/10/2026 — Navegação, marca GAV e publicação automática (v0.9.4)

Decisão do usuário: o portal deve ser **o mais simples possível** para empresários e prestadores da construção civil. O menu **Documentos** foi considerado redundante porque **Início** já apresenta as categorias; removê-lo da navegação. Para cada tarefa o cliente entra em **Início → categoria (Folha, Admissões, Rescisões etc.) → ano/mês** e retorna pelo botão **Voltar** ou por **Início**, sem menus circulares.

**Identidade da GAV:** o leão institucional não pode estar ao lado do nome da empresa selecionada, pois gera a impressão de ser a marca da cliente. Manter o leão exclusivamente na barra lateral de navegação, abaixo das rotinas, com a GAV no cabeçalho.

**Botão da pasta mensal:** posicionar na mesma linha do cabeçalho do mês, **à direita**, como os comandos individuais. Usar **um único botão inteligente**: **Publicar pasta inteira** se houver documentos não publicados; após todos estarem publicados, ele passa a **Revogar pasta inteira**. Não colocar duplicados em segunda linha nem exigir múltiplos cliques de publicação individual.

**Fluxo real desejado:** a GAV salva seus documentos na pasta local já sincronizada com o Google Drive e comunica a empresa cliente para acessar o portal. Não pretende revisar e clicar Publicar para cada arquivo. A autorização não deve ser uma etapa repetitiva: **novos arquivos** na pasta de empresa aprovada são publicados na indexação. Para arquivos que a administração deseja ocultar, **Revogar** mantém o status `BLOQUEADO` mesmo depois de novas sincronizações. A liberação continua restrita ao CNPJ autorizado e não cria links públicos de Drive.

**Segurança na transição:** a nova regra não publica retroativamente os 355 documentos do piloto que já estavam na base, pois existem arquivos cujos nomes sugerem outras empresas. A administração pode publicar competências antigas em lote depois de conferir. O login de clientes ainda exige implantação e teste, independentemente de o documento ter o campo `published_at` preenchido.

**Automação disponível neste momento:** a interface faz nova verificação ao abrir o painel do administrador e a cada 15 minutos **enquanto o portal administrativo estiver aberto**. A consulta manual continua disponível. Não foi implantado monitoramento garantido 24 horas com navegador fechado; a integração de execução agendada sem token exposto requer configuração segura de serviço. Não prometer que o sistema inteiro é automático sem esse último passo.

**Arquivos removidos:** ao sincronizar, arquivos que sumiram da pasta autorizada passam para status `REMOVIDO` e deixam de aparecer. Arquivos que voltam à pasta podem ser reconsiderados sem desrespeitar bloqueios manuais `BLOQUEADO`.

**Não regressão:** preservar layout preto/dourado e logos oficiais, separação Folha × Admissões × Rescisões × Férias × Guias e Impostos, download direto/visualização das imagens e PDFs e controle de permissões backend. Todas as alterações novas são aditivas aos componentes aprovados e não devem transformar a interface em nova demonstração.

---

## Aditivo 29/10/2026 — Publicação automática com painel fechado e botão Baixar (v0.9.5)

O administrador definiu o fluxo cotidiano: gera documento, salva na pasta local do Google Drive sincronizada, e **não precisa abrir o portal nem clicar Publicar** para novos arquivos de pastas autorizadas. O documento se torna disponível ao cliente após a sincronização local → Google Drive → indexação no Supabase, restrito à empresa vinculada.

**Agendamento técnico efetivado:** `pg_cron` + `pg_net` no Supabase a cada **15 minutos**, execução servidor mesmo com navegador fechado. O job ativo `gav-drive-pilot-sync-15m` percorre apenas empresas com `gav_drive_folders.is_active=true` e `auto_publish_new=true`, evitando novos clientes sem vínculo conferido. Headers são montados a partir do Supabase Vault (JWT anon legado apenas como autenticação gateway + segredo interno distinto). A Edge Function `gav-drive-index` mantém `verify_jwt=true`, valida o segredo agendado via RPC acessível apenas ao `service_role`; requisições normais seguem exigindo administrador Google autorizado. **Teste efetivo:** chamada autenticada respondeu HTTP 200 e indexou 400 arquivos de 45 pastas; tentativa com token incorreto respondeu HTTP 403. O cron está ativo no banco, mas a pontualidade dos próximos ciclos e o acesso offline ao Google ainda dependem da infraestrutura e autorização OAuth válidas.

**Visual:** todos os controles de download exibem exclusivamente **Baixar** (independentemente de PDF ou imagem), inclusive dentro do visualizador. Não mostrar `Baixar PDF` e `Baixar imagem` em botões de largura diferente.

**Exceções:** Revogar mantém status `BLOQUEADO`; o sistema não republica por sincronizar. Arquivos removidos da pasta recebem `REMOVIDO` e não aparecem. Documentos históricos anteriores à aprovação automática não foram liberados retroativamente sem conferência, dada a possibilidade de materiais de outras empresas na pasta piloto. A liberação desses arquivos por competência ainda é um ato administrativo excepcional, não uma etapa recorrente para documentos novos.

**Limites conhecidos:** o ciclo não é instantâneo (até o próximo agendamento após o Google Drive concluir o upload), a autorização OAuth pode expirar se projeto Google Cloud estiver no modo Testando e ainda faltam provisionar/testar os primeiros acessos reais dos clientes. Não declarar que o acesso de clientes já está liberado nem expor segredos no GitHub.


## Aditivo 30/10/2026 — Navegação fixa e conferência com visão do cliente
A barra lateral com nome e leão da GAV deve acompanhar toda a rolagem no desktop, mantendo os botões acessíveis. No celular, manter a navegação inferior. A aba administrativa **Início** ganhou **Ver como o cliente**: mostra somente documentos aprovados e publicados segundo a filtragem do backend, sem criar credenciais externas. O administrador pode, por decisão explícita no painel, gerar uma senha temporária de teste somente para a JM Rocha e experimentar o login verdadeiro com CNPJ numa janela anônima; há opção de desativar/excluir esse acesso. Nunca criar usuário de teste sem o clique e confirmação do administrador. Os documentos novos são liberados automaticamente pela sincronização do Drive em cron de 15 minutos; os documentos antigos pendentes não foram liberados em massa. Status do login real de teste não verificado até que o administrador realize o ensaio.

---

## Aditivo 30/10/2026 — TTM e seleção múltipla (v0.10.1)

A carteira cadastrada da TTM tem 18 empresas. As 18 pastas foram encontradas na raiz TTM pelo nome **exato** do cadastro. O sistema ganhou a função protegida de vinculação em lote `gav-folder-expand` e a tela administrativa **Google Drive → Conferir e vincular pastas da TTM**, sem aproximar nomes nem adivinhar empresas. O clique administrativo é necessário para executar as 17 vinculações que ainda não existiam na data do desenvolvimento; não confundir função implantada com importação já finalizada.

Depois da vinculação, o cron autenticado `gav-drive-initial-import-5m` processa **uma empresa verificada de cada vez** sem publicar o acervo inicial. A função `gav-drive-index` foi otimizada para lotes e guarda o total e data da última sincronização em `gav_drive_folders`. Ainda há limites por execução (até 6.000 documentos, 700 subpastas) que devem ser conferidos nos resultados reais; ampliar incrementalmente se necessário. A GAV pode liberar o histórico após conferência explícita e habilitar a publicação automática de novos arquivos individualmente por pasta vinculada. Nunca liberar em massa pastas de outra empresa sem validação.

Os relatórios terão quadradinhos individuais, **Marcar todos** dos arquivos da página atual e **Baixar selecionados**, reunindo PDF/imagens num único ZIP organizado por categoria e mês. Mostrar até 60 por página para não travar o navegador e permitir navegação Anterior/Próximos e filtros. Limite por ZIP de até 60 documentos/180 MB. A função de download deve continuar autenticando cada arquivo no backend, sem gerar links públicos.

Os testes de login CNPJ/senha são preparados por empresa: somente um administrador pode criar um usuário **temporário** com senha forte, verificar a visão do cliente, e depois desativá-lo. Nenhum cliente recebe acesso externo automaticamente. **Ver como o cliente** continua alternativa de prévia sem criar conta. As carteiras DS CONTÁBIL, REL GAV e AVULSOS continuam isoladas e carecem de cadastro/revisão antes de importar.

Regra contínua: preservar os módulos aprovados, a barra lateral fixa, a marca GAV/leão, publicação automática somente quando a pasta está autorizada, e bloqueios manuais persistentes. Continuar diretamente no GitHub/Supabase sem gerar ZIP de instalação.

---

## Aditivo 30/10/2026 — ZIP direto e divisão de escritórios (v0.10.2)

**ZIP direto:** ao escolher documentos para baixar, o ZIP deve abrir com os PDFs/imagens diretamente na raiz, sem árvore de pastas do tipo Folha de Pagamento → ano → mês. O cliente já sabe o que escolheu por categoria e competência. Nomes iguais devem ser preservados por sufixos numéricos como `DARF (2).pdf`, sem perda de extensão, mantendo limites anteriores de volume, arquivos originais e autorização a cada download.

**Hierarquia administrativa:** a GAV administra diversas carteiras e precisa separar **Escritório → Empresa → Documentos**. Quatro escritórios já cadastrados no Supabase: TTM, DS CONTÁBIL, REL GAV, AVULSOS. TTM possui 18 empresas atualmente; os demais ainda precisam de cadastro e vinculação. O painel ganha tela de **Escritórios**, filtro de escritório e seleção de empresa limitada ao escritório escolhido. A tela de Google Drive e a relação de empresas também respeitam o escritório atual. Não mostrar empresa de outro escritório durante a seleção e não preencher a tela de um escritório vazio com documentos da carteira anterior.

**Acesso dos clientes:** não introduzir escolha de escritórios para o cliente final; ele deve visualizar exclusivamente sua empresa por CNPJ e senha. A API envia os dados de escritórios somente ao administrador autenticado. O filtro da UI não substitui as regras de autorização do servidor. Não misturar escritórios nem alterar vínculo de CNPJ automaticamente. A função de vinculação de pastas TTM é usada somente na TTM.

**Identidade e estabilidade:** manter barra preta fixa, marca/leão GAV, downloads individuais e múltiplos, publicação automática de arquivos novos somente nas pastas previamente aprovadas e Revogar persistente. Não regressar a versões antigas da interface.

Estado: v0.10.2 foi publicado no GitHub e o endpoint administrativo de escritórios atualizado. Sintaxe de JavaScript e testes isolados de nomes ZIP e cartões de escritório aprovados; comportamento em navegador real ainda não foi validado nesta etapa.


---
## Aditivo de continuidade — 03/11/2026 · v0.13.8

**Fonte atual:** repositório `gavsolucoescontabeis-commits/GAV-COMPARTILHAMENTO`, branch `main`. Não recomeçar do zero: o portal real já ultrapassou as demonstrações v0.4 e v0.8.1 mencionadas nas seções históricas acima. Preservar layout aprovado, GAV Soluções Contábeis, leão/logos originais e navegação por escritórios TTM, DS CONTÁBIL, GAV/REL GAV e AVULSOS.

**Últimos ajustes em produção de código:** v0.13.6 ajustou filtros da Folha e Relatórios para ano atual/mês anterior quando disponível, com troca manual, e manteve navegação durante sincronização; não alterar o padrão de pasta do décimo terceiro `132026`. V0.13.7 agrupou GPS com recibo DCTFWeb no processamento e atualizou importação do painel. V0.13.8 corrigiu referências de ícones PWA inexistentes, preservando exatamente a arte do leão em novos SVGs quadrados e PNG original como alternativa, e antecipou registro do service worker, para compatibilidade com Chrome. O teste de instalação genuína no Chrome do usuário ainda precisa ser feito. Não chamar um atalho simples de instalação real.

**Proteção do aprovado:** Não alterar regras ou pastas do Drive, administração do Supabase, isolamento por CNPJ, filtros, relatórios, categorias ou layout sem solicitação. Repositório público: nunca publicar documentos privados, CNPJs, tokens ou IDs de pastas.


---
## Continuidade 03/11/2026 — v0.13.9 / atualizações no Windows

O usuário já utiliza o GAV Compartilhamento instalado no computador e quer que receba versões novas sem baixar ou reinstalar. Preservar sempre a mesma URL HTTPS, o mesmo id/escopo do manifesto e a estrutura aprovada. A v0.13.9 fortalece a atualização da navegação via rede sem cache, corrige o número de versão exibido na interface e consulta um `version.json` público sem dados sensíveis. Enquanto o aplicativo estiver aberto, uma versão superior apresenta aviso discreto **Atualizar agora**, sem recarregar a tela durante uso, para proteger navegação, formulários e downloads.

Não confundir instalação do PWA/atalho de URL com arquivo `.html` salvo localmente, que não atualiza. Sem mudanças em documentos Drive, Supabase, RLS, CNPJ, permissões ou processamento GPS/DCTFWeb. Testar no Windows com Chrome/Edge e observar se a versão aparece correta antes de considerar a demanda integralmente validada.


---
## Aditivo 03/11/2026 — v0.13.10

Na aba Processamento manter layout aprovado e GPS sob Recibo DCTFWeb. Formatar coluna FGTS **Mensal** e DARF / **Parcelamento** em duas linhas. Mostrar CNPJ da empresa abaixo da razão social e botão Copiar sem criar coluna. Exibir na área restrita do administrador.

Status Folha **Sem movimento**: o administrador escolhe a competência e registra manualmente, persistindo para as competências seguintes até clicar **Reativar** em competência posterior. Guardar o histórico no Supabase isolado; não confundir essa anotação com envio de obrigações, pagamento ou conclusão. Jair Camargo tem serviço FOLHA confirmado, mas não será marcada automaticamente. Preferência do usuário: usar SETEMBRO/2026 para registrar a condição inicial. Preservar demais serviços, regras de autorização e app PWA sem reinstalação.


### Refinamento v0.13.11 — histórico
Em meses históricos cujo período Sem movimento já terminou, conservar o status para consulta, mas ocultar a ação Reativar (backend devolve `inactivityActive`). Somente a competência sob anotação ainda ativa permite encerrar a faixa. Edge Function implantada como v5 e código sincronizado com o repositório. Sem marcação automática de empresas.


## Retorno visual — 03/11/2026 · v0.13.15

Por solicitação expressa do usuário, o **GAV Compartilhar** retorna ao visual original anterior às atualizações de identidade v0.13.12, v0.13.13 e v0.13.14. Restaurar a aparência preto/dourado da v0.13.11, preservando logotipos originais (GAV e leão), todos os componentes aprovados, autenticação, Drive, processamento, permissões, persistência e PWA.

A versão pública do aplicativo passa a **0.13.15 somente para garantir que o mecanismo de atualização carregue o visual restaurado**. Não reproduzir mudanças de paleta futuras sem nova autorização.


## v0.13.16 — Acesso a várias empresas sob um login (03/11/2026)

O responsável consulta várias empresas numa sessão, alternando o seletor **Empresa para consultar**, preservando o visual original preto/dourado. O administrador gerencia no botão **Acessos** no cadastro ou em **Gerenciar login do cliente → Empresas vinculadas**, podendo adicionar ou retirar autorizações individuais. Com as duas contas de CNPJ ativas e com senhas definitivas, pode conceder reciprocidade (login por ambos os CNPJs).

**Segurança:** autorização expressa e individual da GAV por usuário e empresa persistida em `gav_memberships`; jamais inferida de sócios, nomes ou escritório. Pastas verificadas de ambas as empresas. Não alterar arquivos nem publicação no Drive; API e download de PDF continuam verificando autorização do usuário e empresa. Suspender um login desativa todas as permissões daquela conta, mas não altera logins independentes. Não ativar os pares citados pelo usuário sem confirmação dos cadastros; não expor relações privadas entre clientes no repositório público.


## 03/11/2026 — v0.13.17: notificações Web Push voluntárias

No portal do cliente, a aba **Início** apresenta a preferência **Ativar notificações / Desativar notificações**. Não existe envio via WhatsApp, taxa por mensagem ou instalação extra. O navegador/sistema pede autorização somente após clique do cliente; dispositivo precisa oferecer Web Push (no iPhone, PWA na Tela de Início). Os avisos genéricos podem aparecer com o aplicativo fechado, dependem do sistema/browser e não mostram documento, CNPJ ou dados privados. Assinaturas por usuário/dispositivo são armazenadas apenas no Supabase, protegidas por RLS e checagem de JWT. Vínculos entre empresas continuam individuais. Ao sair da conta, inscrição deste dispositivo é revogada no servidor, sem desabilitar os outros aparelhos.

Após um documento virar `APROVADO` e receber publicação efetiva, trigger enfileira aviso, e função agendada consulta fila e entrega no máximo uma notificação por empresa/ciclo a clientes que tenham optado. Histórico anterior não é reenviado. Chaves VAPID privadas protegidas pelo Vault; nenhuma no GitHub. Layout, logotipos, organização das pastas, sincronização e permissões anteriores preservados.


## 04/11/2026 — v0.13.18: botão Cadastrar esta pasta funcional e visível

Corrigido o comportamento no cadastro de empresas: quando o administrador selecionava **Cadastrar esta pasta** na seção inferior de pastas sem vínculo (como a pasta **RACHID**, sem código), o formulário era renderizado antes da relação de empresas, porém a página permanecia na posição anterior. Isso criava a impressão de que o botão não funcionava. Agora o cadastro aberto recebe rolagem automática e foco no CNPJ. O título mostra a pasta escolhida, mantendo-a selecionada no campo **Pasta do Google Drive**. Pastas já vinculadas ou removidas têm feedback claro. A proteção do cadastro, validação do CNPJ, pasta original do Drive, publicações e identidade preto/dourado permanecem inalteradas.


## 05/11/2026 — v0.13.19: Processamento amplo e conferência de recibos

Somente a tela **Processamento** usa largura integral, ocultando a barra lateral e inferior enquanto aberta. **Voltar ao painel** retorna à navegação normal. A Folha de Pagamento tem nova coluna com indicadores distintos **Recibos** e **Relatório Folha** (verde quando encontrado) e filtros (prontos, falta recibo, falta relatório, obrigações pendentes). Parcelamentos aparecem em quadro separado sem colunas desnecessárias. A visão mostra o total de folhas com os dois documentos, inclusive quando o eSocial está pendente. Fonte: arquivos por empresa/competência já indexados do Drive. Identificação restrita de arquivos `RECIBO/RECIBOS` e `RELATÓRIO FOLHA`, excluindo recibos DCTFWeb, FGTS, vales, certificados, rescisões, férias e admissões. O sistema não pressupõe que recibos encontrados representem transmissão eSocial ou obrigações concluídas. Regras anteriores de DARF, FGTS, DCTFWeb, GPS, Sem Movimento e Parcelamentos preservadas. Nenhum cadastro, pasta ou permissão alterado. Tema preto/dourado mantido fora da página de processamento.


## 05/11/2026 — v0.13.20: indicadores visuais padronizados no Processamento

Somente a visualização da aba **Processamento** foi alterada. A coluna **Recibos / Relatório Folha** agora apresenta um único cartão com status verde somente quando ambos os documentos forem encontrados; se apenas um existir, indica "Incompleto" e qual falta, sem criar duas linhas de cartões. **DARF de INSS, FGTS mensal, DCTFWeb/GPS, DARF de parcelamento e situação das obrigações** usam agora o mesmo cartão retangular, com cores coerentes: verde para encontrado/concluído, amarelo para pendente/incompleto e cinza para sem movimento. Os nomes dos documentos continuam acessíveis no título ao passar o cursor. Sem alterações nas regras de identificação dos documentos, processamento, permissões, Google Drive, eSocial ou nas demais telas. Identidade preto+dourado original mantida fora dos indicadores da tela Processamento.


## 09/11/2026 — v0.13.21: empresas desligadas da carteira

A 010 — LICITAR ENGENHARIA LTDA, TTM, foi desativada no banco; sincronização Drive suspensa, 72 documentos históricos preservados, nenhum acesso de cliente ativo. No cadastro administrativo **Empresas** existe botão **Desativar** com confirmação, que retira empresa da carteira ativa, menus e Processamento, interrompe o Drive sem excluir documentos e suspende acessos vinculados à empresa. Em **Mostrar desativadas** é possível reativar com validação da pasta antiga, mantendo os clientes suspensos até nova autorização. Pastas de empresas desativadas não reaparecem na lista de pastas sem vínculo. A operação usa RPC transacional privada, auditoria e checagem de administrador, sem alterar outras empresas e sem excluir arquivos do Drive.


---
## GAV Compartilhar v0.13.22 — Alocações da TTM (10/11/2026)

Aba nova **Alocações** exclusiva das empresas TTM: importar código e nome dos empregados por empresa e competência, inicialmente a partir de **Relatório Folha 102026.pdf**, sem CPF ou valores. Primeira importação: 75 empregados em 12 empresas e catálogo inicial de 10 CNOs identificados nos departamentos, sempre no Supabase isolado. Não criar funcionários fictícios para relatórios faltantes; não reutilizar empregados de outra competência/empresa.

Campos: dias trabalhados, faltas, CNO da obra e nome da obra. Permitir múltiplas obras por empregado, faltas na linha 1; não predefinir dias/faltas. CNO cadastrado buscável por número parcial e lista completa; nome da obra automático. CNO ainda não cadastrado pode ser informado com 12 dígitos e nome da obra, salvo no catálogo comum de obras da TTM. Sem CNO, permitir nome manual quando necessário; jamais inventar número.

Autorização em `gav-allocations`: JWT válido, empresa ativa, office=TTM, admin GAV ou membership do cliente ativo sem pendência de troca obrigatória de senha. Nenhum acesso cruzado de empregados/alocações entre CNPJs. Três tabelas com RLS e sem concessões `anon`/`authenticated`: `gav_allocation_employees`, `gav_allocation_worksites`, `gav_allocation_lines`. Não alterar PDFs originais nem outras funcionalidades. Importações de folhas posteriores ou que faltavam exigem novo processamento, sem sobrescrever lançamentos dos usuários.


---
## Aditivo v0.13.23 — 10/11/2026: liberação e relatórios da TTM

No cadastro/edição de empresa TTM, selecionar **Disponibilizar Alocações: Sim/Não**, com padrão Não. Não habilitar automaticamente construtoras nem empresas do outro escritório.
O banco armazena gav_companies.allocations_enabled (boolean, NOT NULL, DEFAULT false); somente administrador GAV pode alterá-lo no cadastro. A função gav-allocations verifica a flag no servidor antes de qualquer leitura/gravação e a ação enabledCompanies só expõe IDs autorizados ao usuário logado.
Quando empresa fica Não, o histórico dos empregados, obras, lançamentos e períodos permanece intacto. O menu é exibido apenas quando existe empresa autorizada. Clientes vinculados à empresa e sem bloqueio de senha podem editar, sempre com isolamento por empresa.
Relatório mensal por obra: CNO, nome obra, código/nome empregado, dias trabalhados, faltas, totais por obra e geral, empregados sem lançamento, empresa e competência. Abrir impressão/Salvar em PDF e exportar CSV para Excel com proteção contra fórmulas. O relatório só considera alocações já salvas no banco, atualizadas pelo botão Atualizar ou por nova abertura da aba.
Manter segurança, layout aprovado, Drive, PDFs de origem e identidade azul-marinho + vinho + dourado.


## v0.13.24 — Diagnóstico e correção da sincronização Google Drive (11/11/2026)

- Foi verificado que o agendador executava a cada 15 minutos, porém o Google rejeitava o refresh token; respostas HTTP 409: `Reconecte a conta Google.` e tentativas manuais de leitura geravam Drive 403. A última sincronização geral concluída era 09/11/2026, 16h30 BRT. Nenhum documento original foi excluído.
- A autorização offline do Google Drive **não é mais sobrescrita por logins Google comuns**. O navegador só envia novo refresh token após o administrador clicar expressamente em **Autorizar / renovar Google Drive**, com `drive.readonly`, `access_type=offline` e `prompt=consent`.
- No servidor, a ação administrativa `connectDrive` valida a troca do refresh token e uma consulta à API do Google Drive antes de salvar o segredo. Erros de permissão são apresentados sem persistir credenciais inválidas.
- No Processamento, indicador baseado no estado real de pastas automáticas (sincronização atrasada após 40 minutos), com última data de sucesso e botão **Autorizar / renovar Google Drive**.
- A reconexão demanda autorização interativa do administrador na conta Google; não pode ser concluída apenas pelo código. Após autorização, o agendamento existente retoma na próxima rodada de 15 minutos.
- Caso a configuração de consentimento OAuth do Google Cloud esteja no estado `Testing` (a confirmar no Cloud Console), os refresh tokens com escopo Drive podem expirar em sete dias; avaliar publicação `In production`/verificação da aplicação conforme requisitos do Google.

---

## v0.13.25 — Justificativas da Folha: INSS zerado / FGTS sem guia (13/11/2026)

- Controle de Processamento da Folha: em **DARF de INSS**, botão **Marcar INSS zerado** quando a guia não for localizada (por exemplo, compensação de retenções). Em **FGTS mensal**, botão **Marcar FGTS sem guia** quando não houver recolhimento, como em folha somente de pró-labore.
- Marcação **manual, explícita e reversível**; exige confirmação do administrador, registra a empresa, competência, tipo, responsável e data de atualização no banco. Um botão **Desfazer** restaura pendência se nenhum documento for localizado. A marcação não é automática nem permanente entre competências.
- Situações diferenciadas visualmente: **Encontrado** = documento existente no Drive; **Justificado** = informação administrativa sem guia; **Pendente** = documento não localizado nem justificativa. Uma justificativa nunca é apresentada como PDF encontrado, documento pago ou obrigação transmitida.
- O fechamento documental permanece com os critérios aprovados: DCTFWeb, GPS ou par INSS+FGTS, admitindo exclusivamente nesta última combinação que INSS zerado substitua o DARF e FGTS sem guia substitua a guia mensal. Quando realmente não existe documento nem justificativa, a obrigação permanece pendente.
- **Sem movimento** é independente. Parcelamentos, recibos da Folha e regras de detecção de arquivos do Google Drive não foram alterados.
- Backend: \`gav-processing-summary\` ação protegida \`setObligationException\`; somente administrador GAV autenticado e ativo, verificando escritório, empresa, competência e serviço FOLHA confirmado.
- Tabela \`gav_processing_obligation_exceptions\` com RLS, sem permissões anônimas nem para clientes; permite reversão sem apagar o histórico de data e responsável. Nenhuma empresa foi marcada automaticamente.

---

## v0.13.26 — Indicadores interativos e verdes no Controle de Processamento (13/11/2026)

- Refinamento **somente visual/interativo** do Controle da Folha. Os próprios retângulos de **DARF de INSS** e **FGTS mensal** agora são botões acessíveis: clicar no retângulo pendente oferece confirmar `INSS zerado` ou `FGTS sem guia`; depois de salvar, **o retângulo inteiro fica verde**, com o nome da justificativa e a indicação de que foi registrada pela GAV.
- Clicar novamente no retângulo verde permite **desfazer** a justificativa, mediante confirmação, restaurando a indicação Pendente caso nenhum documento tenha sido localizado.
- **Sem segundo botão abaixo do retângulo**. Uma guia efetivamente encontrada continua verde como `✓ Encontrado` e não oferece uma marcação manual desnecessária.
- Uma justificativa ativa com documento posteriormente localizado continua podendo ser desfeita, sem ocultar o arquivo de origem.
- Mantém totalmente a segurança por empresa/competência, o backend `setObligationException`, os critérios de conclusão das obrigações, o fluxo de sincronização e o restante da interface aprovados. **Nenhuma alteração de banco de dados ou de arquivos do Google Drive**.

---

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

---

## v0.13.29 — Experiência de empregados por empresa (23/11/2026)

- Nova aba **Experiência** para cada cliente autenticado e também administração GAV. A consulta retorna exclusivamente empregados de empresas autorizadas no login via gav_memberships; função `gav-experience` verifica empresa ativa, usuário e senha definitiva. CPF e salário não são compartilhados.
- Importadas as datas de admissão e rescisão dos relatórios `RELATÓRIO FOLHA 102026.pdf` existentes no Drive, relacionados aos arquivos já indexados pela GAV. 206 linhas de empregados únicas, incluindo desligamentos, em 28 relatórios; fonte original rastreada por `source_document_id`.
- A contagem de dias é **inclusiva**: admissão = dia 1; vencimentos estimados no dia 45 (admissão +44) e no dia 90 (admissão +89). Não confundir previsão com contrato de experiência efetivamente firmado; folha isolada não contém modalidade contratual. Campos `contract_status` e dias individuais permitem futura conferência manual antes de declarar um prazo confirmado.
- Interface sem formulário de cliente, com busca por empregado/código, status visuais, **Em andamento**, **Próximos 30 dias**, **Todos** e **Histórico**. Rescindidos ou prazos de referência encerrados permanecem visíveis apenas em Todos/Histórico.
- Dados restritos por empresa na API, com RLS sem leitura direta por cliente; nenhuma informação da TTM aparece no acesso de empresa da DS Contábil, e vice-versa. O login que tem várias empresas autorizadas pode alternar sem misturar listas.
- Esta carga inicial usa outubro de 2026. Para contratos admitidos depois da competência processada, será necessária nova carga a partir de relatórios de folha posteriores; o botão `Atualizar consulta` relê o banco, não realiza extração automática de um PDF novo. Não prometer atualização de novos empregados sem implementar importação automatizada.

---

## v0.13.30 — Experiência integrada em Meus Documentos (24/11/2026)

- Corrigido o problema de carregamento que apresentava `Módulo de experiência indisponível`: `experience.js` agora exporta `createExperience` como módulo ECMAScript e `portal.js` **importa diretamente** a função, deixando de depender de um global opcional `window.GavExperience` que podia não existir na sessão. Uma falha de carregamento não é mais escondida por fallback genérico.
- Removido o atalho independente de **Experiência** da barra lateral e da navegação móvel. A consulta está **dentro da empresa selecionada → Meus Documentos → Categorias**, como **sétimo cartão** junto às seis categorias originais.
- O conjunto de sete cartões fica em **uma única linha**, mais compacto, sem criar segunda fileira. Em telas pequenas é possível deslizar horizontalmente na mesma fileira, mantendo textos legíveis.
- Ao clicar, a própria consulta exibe um botão **Voltar aos meus documentos**. O mecanismo continua usando a empresa selecionada e preserva a autorização individual do cliente no `gav-experience`. Nenhuma publicação de PDF é necessária para abrir a consulta da empresa.
- Banco verificado: 206 empregados de 28 empresas referentes à folha de outubro/2026, com 21 rescisões identificadas. O cálculo 45+45 é uma projeção, e a base não se atualiza automaticamente a partir de novas folhas até a importação mensal estar implementada.
- Mantidos os módulos Processamento, Google Drive, Alocações e documentos existentes, além das regras de acesso. A entrada para a consulta foi testada por código; o acesso real com login de cliente ainda requer validação interativa.

---

## v0.13.31 — Recuperação do portal após falha de carregamento (24/11/2026)

- Removida a dependência obrigatória do arquivo adicional `experience.js` na inicialização. A função de Experiência foi incorporada ao `portal.js`; o módulo principal não precisa mais buscar esse arquivo adicional para abrir. Isso evita uma falha total por indisponibilidade do novo arquivo.
- Mantidos o sétimo cartão Experiência na mesma linha de Meus Documentos, cálculos e autorização individual por empresa; nenhuma alteração nos documentos, cadastros ou banco.
- Versionado o `index.html` para carregar `portal.js?v=0.13.31`, impedindo reaproveitamento da importação anterior. `experience.js` permanece no repositório como fonte original, porém não é importado pelo site.
- A causa específica no navegador do usuário ainda precisa de confirmação pelo console de erros; esta correção elimina a dependência nova introduzida na v0.13.30 que podia bloquear todo o portal.

---

## v0.13.32 — Consulta de Experiência sem aviso de rodapé (25/11/2026)

- Removida a caixa **Importante** situada abaixo da lista de empregados, inclusive o texto orientando procurar a contabilidade.
- Mantidos integralmente os cálculos inclusivos 45 + 45 dias, admissões, rescisões, filtros, autenticação e acesso por empresa. Nenhuma alteração no banco ou nos documentos.
- Atualizada também a fonte independente `experience.js`, ainda que o portal utilize a versão integrada em `portal.js`.

---

## v0.13.33 — Controle da Folha: 13º 1ª parcela e Sem movimento (25/11/2026)

- Na competência **13º**, se existir recibo da **1ª parcela** (nome com "1ª PARC" ou "PRIMEIRA PARCELA") e não existir relatório de folha correspondente, o retângulo **Recibos / Relatório Folha** fica **azul** e informa **"◐ Incompleto" + "✓ Recibo da 1ª parcela salvo"**. É distinguível das pendências amarelas, sem declarar que a segunda parcela já existe.
- Quando existirem recibo e relatório, continua o indicador verde "Encontrados" aprovado; quando não houver recibo da primeira parcela reconhecido, permanecem os critérios e cores anteriores. Nenhuma marcação manual adicional.
- Ao registrar **Sem movimento** para a empresa/competência, todos os indicadores da linha ficam **verdes**, incluindo Recibos/Relatório, INSS, FGTS, DCTFWeb/GPS e Situação das obrigações, com o texto explícito **"✓ Sem movimento"**. A linha também tem fundo verde-claro e o botão **Reativar** permanece operacional.
- **Sem movimento não cria documentos, não gera nem confirma pagamentos e não altera o status do banco:** continua `SEM_MOVIMENTO` para preservar a trilha administrativa e o controle diferenciado. A mudança é somente de apresentação. Ao reativar, a conferência volta às evidências existentes.
- Regra de sincronização com Drive, classificação de PDF, outras competências, obrigações, permissões de clientes e módulos aprovados não alterados.

---

## v0.13.34 — Texto do status da experiência (26/11/2026)

- Substituído **“Prazo de referência encerrado”** por **“Prazo de experiência encerrado”** na consulta individual dos clientes, sem alteração dos critérios de contagem, datas, rescisões, filtros, permissões e documentos.
- Atualizadas ambas as fontes (`portal.js` integrado e `experience.js` histórico) para manter consistência.

---

## v0.13.35 — Google Drive: diagnóstico de credencial expirada e relação preservada (30/11/2026)

- Confirmado por chamada autenticada do agendamento: o Google respondeu **invalid_grant** ao pedido de renovação do refresh token guardado no servidor. O mesmo refresh token atende DS Contábil, REL GAV e TTM. Última descoberta bem-sucedida em 26/11/2026; desde então o inventário continuou no banco.
- A Edge Function \`gav-folder-watch\` agora identifica o código de erro \`invalid_grant\` / \`invalid_client\` sem registrar nem expor credenciais ou detalhes sensíveis do Google.
- A Edge Function \`gav-office-catalog\` continua verificando o admin GAV e faz consulta ao Google quando autorizada. Se o Google não fornecer token ou recusar a consulta, devolve **a última relação verificada**, por escritório, com \`stale=true\`, \`warning\`, data da última consulta bem-sucedida e data da tentativa atual. **Nunca** informa que o Drive foi atualizado quando só mostrou cache. No registro de nova pasta ainda exige token válido e verificação direta do Google.
- A interface **Atualizar relação do Drive** mostra aviso persistente de erro com data e link de **Autorizar / renovar Google Drive**; impede que o clique pareça sem efeito, e preserva a relação antiga mesmo se a consulta falhar. Quando a consulta direta funciona, indica o momento do sucesso.
- Nada muda nos cadastros, documentos, permissões, experiência, folha ou demais módulos. Clientes continuam com listagens do banco, mas **abrir ou baixar PDFs originais do Drive depende de uma credencial Google válida**. Esta versão não afirma restaurar PDFs sem nova autorização.
- A correção duradoura do refresh token é **externa ao Supabase/GitHub**: verificar o status \`Google Auth Platform → Audience → Publishing status\` do projeto de origem do OAuth. Para aplicativos OAuth externos em \`Testing\`, o Google impõe expiração do refresh token em 7 dias; mudar a \`In production\` evita especificamente esse prazo, mas o Google pode exigir verificação de escopo e tokens ainda podem ser revogados por outros motivos. **Status do projeto Google Cloud ainda não inspecionado; hipótese não confirmada.** Depois de alterar a configuração, o titular da conta GAV deve consentir mais uma vez em \`Autorizar / renovar Google Drive\`.
