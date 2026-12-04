# Pincel Mágico — roadmap

> **Estado atual (03/12/2026)**: além da camada demonstrativa, o repositório já contém a camada operacional real (24 migrations Postgres/RLS/RPCs validadas em PGlite, 24 API Routes server-side, autenticação via membership Supabase e workspaces conectados de Gestão, Secretaria, Financeiro e Docência). Nada disso está ligado a um projeto Supabase hospedado. As seções mais antigas abaixo descrevem o estágio em que foram escritas; a referência canônica do estado atual é `docs/PLATFORM-ARCHITECTURE.md`.

## Objetivo

Entregar o site institucional e protótipos funcionais dos setores escolares (Aluno, Docente, Família, Secretaria, Direção, Financeiro, Biblioteca e Operações) para apresentação e validação com a direção. O foco é exclusivamente o Centro Educacional Pincel Mágico.

## Diretrizes

- Preservar o conceito visual aprovado e a fotografia real da fachada.
- Não inventar informações institucionais nem apresentar conteúdo demonstrativo como dado oficial.
- Os dados fictícios são permitidos nos portais de demonstração, desde que claramente identificados e sem dados pessoais reais.
- Prioridade atual: estrutura funcional, regras de domínio e SSOT demonstrativo; autenticação/backend reais permanecem separados e não conectados.
- Não criar botões sem ação; controles demonstrativos devem funcionar localmente.
- Não conectar banco remoto nem publicar sem autorização explícita.

## Estado verificado

- [x] Site institucional em /pincelmagico.
- [x] Rotas demonstrativas /pincelmagico/portal/aluno e /pincelmagico/portal/docente.
- [x] Navegação interna entre áreas dos dois portais.
- [x] Portal do Aluno: atividades, busca, marcar atividade concluída, comunicados, calendário e materiais; página inicial prioriza tarefas pendentes pelo prazo.
- [x] Portal do Docente: turmas demonstrativas, atividades, acompanhamento, comunicados, agenda escolar e publicação de materiais.
- [x] Publicação de atividades e materiais vinculada à turma selecionada.
- [x] Comunicados com público por turma ou todas as turmas, com migração compatível dos avisos antigos.
- [x] Portal do Aluno: materiais e eventos filtrados pela turma demonstrativa e calendário com prazos e eventos coletivos; datas exibidas com dia, mês e ano em elementos semânticos.
- [x] Dados de demonstração compartilhados no navegador por localStorage e sincronizados entre abas, com validação de atividades e eventos persistidos.
- [x] Migração dos materiais antigos sem turma para a turma demonstrativa padrão.
- [x] Avisos explícitos de que os dados são fictícios e não oficiais.
- [x] Ações repetidas dos portais identificam o item associado para leitores de tela; o estado de salvamento é anunciado por região de status.
- [x] Site institucional e portais oferecem link de salto para o conteúdo principal, exibido ao receber foco; os alvos aceitam foco de teclado.
- [x] Formulários de novas atividades e eventos recebem datas iniciais relativas ao dia local, sem valores fixos que envelhecem.
- [x] Navegação institucional muda para menu compacto até 1050 px, evitando comprimir os oito links no cabeçalho em tablets e notebooks estreitos; ao fechar com Esc, o foco retorna ao botão do menu. Revisão visual no navegador ainda pendente.
- [x] Links de acesso aos portais incluídos no site institucional.
- [x] Workflow GitHub Actions configurado para testes, TypeScript e build em pushes na main e pull requests.
- [x] Vinte e dois testes unitários de normalização, migração, filtragem por turma, seleção de atividades pendentes, datas locais e validação de datas/horários de eventos.
- [x] Workflow #68 aprovado no commit `9688a0c`: testes, TypeScript e build de produção aprovados após adicionar links de salto acessíveis nos três ambientes.
- [x] Workflow #64 aprovado no commit `22b929f`: testes, TypeScript e build de produção aprovados após correção da devolução do foco ao fechar o menu pelo teclado.
- [x] Workflow #62 aprovado no commit `f3fc29d`: testes, TypeScript e build de produção aprovados após ajuste do breakpoint responsivo do cabeçalho institucional.
- [x] Workflow #60 aprovado no commit `9134ebb`: 46 testes (0 falhas), TypeScript e build de produção aprovados em Node 24.22.3; inclui datas iniciais relativas ao dia local nos formulários.
- [x] Workflow #57 aprovado no commit `73c6e06`: testes, TypeScript e build de produção aprovados após a inclusão da remoção de comunicados.

### Histórico de validação

O commit `f228f88` foi validado pelo workflow #18 com 30 testes, TypeScript e build aprovados. Após atualizar as actions para v7 e Node 24, o commit `6b0ee3d` foi validado pelo workflow #19. O commit `42be96c` foi validado pelo workflow #26 com 35 testes. A versão anterior, no commit `fcdd1dd`, foi validada pelo workflow #31 com 37 testes. A versão anterior, no commit `3268758`, foi validada pelo workflow #38 com 39 testes. A versão anterior, no commit `067c71d`, foi validada pelo workflow #46 com 44 testes. A versão atual, no commit `8e8aa25`, foi validada pelo workflow #54: `npm ci`, 44 testes (0 falhas), TypeScript e build de produção concluíram com sucesso em Node 24.22.3. O build gerou as rotas institucional, aluno e docente; não houve aviso de runtime Node 20.

## Estado operacional da demonstração (02/12/2026)

- [x] Projeto Vercel existente conectado ao repositório `ordaxos-admin/pincel-magico-site`; previews de staging são gerados com branch e SHA explícitos.
- [x] Preview da `main` verificado: https://pincel-magico-site-pgi7uvkrk-ordaxsystems.vercel.app; deployment `dpl_2Di9CdTz9HKjaZhBxQVazrxKhDem`, commit `5fd2e0097716614d3afb540e0db1c05d2ad5fcd3`, estado `READY`; build, TypeScript e rotas concluídos.
- [x] Site institucional, Portal do Aluno e Portal do Docente conferidos visualmente em desktop; correção de imagens e ícones validada nas capturas.
- [ ] Revisão visual responsiva em celular/tablet adiada por prioridade do usuário; retomar depois da conclusão dos fluxos funcionais.
- [x] Último staging READY: `dpl_F6XcVScCbz2qdrhcZijkbmnfEcRJ`, commit `791bb2deb53729a7f295edcd35afa988f3e14dfa`; URL base: https://pincel-magico-site-3q1sgbgvz-ordaxsystems.vercel.app.
- [x] GitHub Actions #81 aprovado em revisão anterior; não é usado como evidência de validação do HEAD atual.
- [ ] Não promover o staging para produção nem alterar domínios sem autorização explícita.

## Evolução funcional concluída nesta rodada (02/12/2026)

- [x] Portal do Docente: editar atividades, comunicados, materiais e eventos existentes, preservando os identificadores.
- [x] Portal do Docente: confirmar exclusão de atividades, comunicados, materiais e eventos para evitar remoção acidental.
- [x] Portal do Docente: confirmar a restauração dos dados de exemplo; limpar formulários, filtros e estados de edição ao restaurar.
- [x] Acompanhamento docente: taxa de conclusão calculada com base nas atividades reais da turma selecionada, sem percentuais fixos.
- [x] Acompanhamento docente: contabilizar atividades atrasadas por data local, excluindo tarefas concluídas e registros inválidos.
- [x] Portal do Aluno: mostrar o status de prazo de cada atividade (pendente, atrasada ou concluída).
- [x] Atualizações de registros usam atualizadores funcionais do estado React para preservar alterações rápidas e concorrentes.
- [x] Dados fictícios permanecem no armazenamento local do navegador e são sincronizados entre abas; nenhuma autenticação/backend foi introduzida.
- [x] Filtros de atividade por todas, pendentes, atrasadas e concluídas no Portal do Aluno e do Docente; podem ser combinados com busca e turma.
- [x] Portal do Docente: exportar CSV das atividades válidas da turma selecionada, com prazo e situação calculada; o arquivo não inclui nomes ou dados pessoais de estudantes.
- [x] Suíte global atual: 61 testes, incluindo regras de domínio escolar, persistência demonstrativa, filtros por situação e exportação CSV.
- [x] HEAD `791bb2d`: `npm test` com 61 aprovados e 0 falhas, `npm run typecheck` sem erros e `npm run build` concluído com código 0 no checkout local sincronizado.
- [x] Vercel staging READY no mesmo HEAD `791bb2deb53729a7f295edcd35afa988f3e14dfa`; build Next.js concluiu e gerou as rotas institucional, aluno e docente.

## Próxima evolução do frontend

1. [x] Corrigir os fluxos de publicação, edição, exclusão e acompanhamento dos portais demonstrativos.
2. [ ] Continuar a validação funcional com a direção, usando exclusivamente dados fictícios.
3. [ ] Fazer a revisão visual responsiva de celular/tablet após fechar os fluxos funcionais.
4. Manter o escopo enxuto; contratos de domínio podem ser preparados localmente, mas backend/autenticação reais exigem etapa própria.

## Fora do escopo desta etapa

- Login, autenticação e permissões reais.
- Backend, banco de dados ou integração com sistemas escolares.
- Dados reais de estudantes, responsáveis ou docentes.
- Multi-escola, SaaS, diretório público, marketplace.
- Cobranças e pagamentos reais, integrações financeiras e aplicativos nativos.

## Separação entre demonstração e operação real

As rotas de portal são demonstrações abertas, sem privacidade ou segurança de produção. localStorage é apenas armazenamento local do navegador e não constitui backend. Antes de usar dados reais ou disponibilizar serviços escolares, será necessário um projeto separado de autenticação, persistência, autorização, auditoria e LGPD.

## Expansão dos setores escolares

- [x] Criar áreas demonstrativas de Direção/Gestão, Secretaria, Coordenação Pedagógica e Família/Responsável.
- [x] Organizar módulos demonstrativos de matrículas, estudantes, equipe, turmas, frequência, planejamento pedagógico, atividades, financeiro, biblioteca, patrimônio, comunicação, documentos e relatórios.
- [x] Integrar os novos acessos à página institucional.
- [x] Manter os registros fictícios no navegador, com aviso explícito de que não são dados oficiais.
- [ ] Criar autenticação real e autorização por perfil/registro antes de qualquer uso operacional.
- [ ] Persistência central de produção, autenticação/RLS, auditoria server-side e Storage privado. Contratos locais de auditoria hash-chain e metadados privados já foram implementados; não substituem backend de produção.
- [ ] Aprovar fluxos reais de matrículas, frequência, avaliação, financeiro e comunicação com a direção.
- [ ] Validar acessibilidade, conteúdo e experiência dos novos ambientes com a escola.

A expansão atual é um protótipo funcional local. Permite simular lançamentos e recebimentos, mas não realiza pagamentos/cobranças reais, envio de mensagens, assinatura de documentos ou registro oficial de frequência e matrícula.
## Expansão dos perfis e setores (02/12/2026)

- [x] Criar portais demonstrativos separados para Direção/Gestão, Secretaria, Coordenação Pedagógica, Família/Responsável, Financeiro, Biblioteca e Operações/Infraestrutura.
- [x] Acrescentar modelo de nove papéis com permissões por domínio e escopo de turma/estudante.
- [x] Restringir a política de domínio de docente/coordenação às turmas atribuídas; aluno e responsável precisam de vínculo explícito ao estudante.
- [x] Adicionar testes de autorização por papel, vínculo, estado e isolamento entre escolas.
- [x] Corrigir o envio demonstrativo de mensagens pela Família; permitir criar lançamentos financeiros e itens do acervo nos respectivos perfis.
- [ ] Integrar autenticação de servidor e RLS no banco dedicado da escola.
- [ ] Validar o fluxo dos setores com a direção e substituir os dados fictícios apenas após aprovação e controles de privacidade.

- [x] Preservação dos registros exclusivos da antiga área operacional e deduplicação por ID durante migração; o Portal pedagógico prevalece em colisões.

## Validação integrada SSOT (02/12/2026)

- [x] Gravação idempotente do snapshot canônico: não executar `localStorage.setItem` quando o conteúdo não mudou, evitando eventos de armazenamento redundantes entre abas.
- [x] Migração de primeira instalação corrigida: defaults de tarefas e comunicados são aplicados quando não existe fonte antiga; coleções vazias explicitamente salvas em legado continuam vazias.
- [x] Testes de regressão para primeira instalação, coleções legadas intencionalmente vazias, leituras/gravações sem alteração e uma única gravação quando há mudança real.
- [x] Suíte completa: 78 testes aprovados, 0 falhas; `npm run typecheck` aprovado e `git diff --check` limpo.
- [x] Build final de produção `npm run build -- --webpack` concluído após a correção de defaults, com código 0 em Next.js 16.4.6.
- [x] Smoke HTTP local: 200 na página institucional, nos portais de Aluno e Docente e nos sete setores; rota desconhecida retorna 404.
- [x] Smoke responsivo em 4 áreas (institucional, aluno, docente e gestão) e 3 larguras (390, 768 e 1366 px): sem overflow horizontal do documento; menus móveis usam rolagem horizontal intencional.
- [x] Sincronização real entre duas abas após hidratação: aluno recebeu a tarefa criada no docente e sua remoção; 2 eventos de storage, 0 gravações de eco na aba receptora; três tarefas de seed mantidas.
- [x] Ampliar o envelope canônico `operations` com planos de mensalidade, recebimentos, períodos letivos, disciplinas, avaliações e notas, preservando a coleção antiga de cobranças.
- [x] Mensalidades: planos por estudante, valor, desconto/bolsa, competência, vencimento, geração idempotente e cálculo de saldo.
- [x] Recebimentos: aceitar pagamento parcial/integral, manter histórico e impedir baixa maior que o saldo.
- [x] Avaliações: cadastrar disciplina, turma, período, data e peso; nota única por estudante/avaliação, com atualização sem duplicação.
- [x] Boletim: médias ponderadas por disciplina e geral, com pendências explícitas para avaliações sem nota.
- [x] Integrar lançamento de avaliações ao Portal do Docente e consulta do boletim ao Portal do Aluno; Família/Responsável consulta apenas o estudante demonstrativo vinculado.
- [x] Incluir permissões de domínio para avaliação, notas e boletim; professor/coordenação precisam de escopo de turma e aluno/responsável precisam do vínculo exato ao estudante.
- [x] Suíte validada: 93 testes aprovados, 0 falhas; TypeScript aprovado e `git diff --check` limpo.
- [ ] Confirmar critérios oficiais de cálculo, aprovação, recuperação, faltas e fechamento de período com a direção; não foram presumidos.
- [ ] Revisão visual detalhada permanece adiada por prioridade do usuário.
- [x] Build de produção Next.js 16.4.6/Webpack concluído após a integração acadêmica e financeira, código 0.
- [x] E2E no Chrome isolado contra o build de produção: geração de 2 mensalidades em 2027-01, repetição idempotente sem duplicar, recebimento parcial de R$ 100 com saldo R$ 380, criação de avaliação pelo docente, lançamento de nota 8,2, leitura do boletim pelo aluno e consulta do histórico pela família.
- [x] Persistência do teste integrada pelo mesmo envelope canônico e pela mesma origem; a atualização feita pelo docente foi lida pelo aluno e pela família.
- [x] Cadastro central de turmas com ID estável, etapa, ano, turno, sala, capacidade e estado; rejeita duplicidade de ID/nome por ano e bloqueia inativação enquanto existirem estudantes ativos vinculados.
- [x] Cadastro curricular central de disciplinas por etapa e carga horária; novas avaliações e atividades escolhem disciplinas ativas e preservam referências históricas.
- [x] Vincular estudante, matrícula, atividade, material e avaliação a IDs de turma, mantendo `className` para compatibilidade de dados anteriores.
- [x] Separar a entrega de atividade por estudante: uma entrega por tarefa/estudante, com status, data e feedback; atualizar uma entrega não altera colegas nem a tarefa compartilhada.
- [x] Acompanhamento docente calculado a partir dos estudantes ativos da turma e das entregas individuais, sem contagens fixas de estudantes.
- [x] Chamada diária com um registro por estudante/data, estados presente/falta/falta justificada/atrasado, correção sem duplicar e histórico de datas anteriores.
- [x] Fluxo de matrícula: pré-matrícula → análise → documentos → conferência → efetivação. Efetivação exige checklist completo, turma ativa e capacidade; cria estudante vinculado e grava o vínculo de volta na matrícula.
- [x] Compatibilidade de matrículas antigas que possuem apenas texto documental como `2 de 4` ou `4 de 4`.
- [x] Testes de domínio adicionados para turma/capacidade, disciplina, matrícula e efetivação, frequência por data e entrega individual; persistência SSOT cobre entrega, turma, matrícula, estudante e financeiro no mesmo envelope.
- [x] Contrato de metadados de documentos privados: chave tenant-scoped, recibo privado, MIME/tamanho allowlist, estados e permissões; coleção canônica operations.documents.
- [ ] Upload/storage real e conferência documental permanecem pendentes; o checklist de matrícula continua demonstrativo.
- [ ] Confirmar com a direção lista documental oficial, política de transferência, calendário e critérios de promoção/reprovação; não foram inventados.
- [x] E2E Chrome isolado: entrega individual no Portal do Aluno gravada no snapshot canônico e refletida no acompanhamento do Docente (1/1, 100%), sem alterar o estado da tarefa compartilhada.
- [x] E2E Chrome isolado: chamada diária alterada para "Falta" persistida por estudante, turma e data, preservando a entrega individual.
- [x] E2E Chrome isolado: cadastro de disciplina e turma com capacidade realizado pelos formulários da Direção e confirmado no store canônico.
- [x] E2E Edge headless com perfil temporário: pré-matrícula → análise → 4/4 documentos → conferência → efetivação; estudante vinculado à turma e persistido no SSOT após reload, sem duplicação nem exceções JS.
- [ ] Integração de banco, autenticação de servidor, RLS e auditoria server-side pendentes. A trilha local hash-chain é verificável, mas não inviolável; nenhum dado real nem cobrança real deve entrar no protótipo.
- [ ] Revisão visual continua adiada por prioridade do usuário.
- [ ] Alterações continuam locais no branch de trabalho; ainda não foram enviadas, integradas ou implantadas.

## Validação final de integração (02/12/2026)

- [x] `npm run typecheck` aprovado após centralizar a resolução de turmas por profissional (`getClassesAssignedToStaff`).
- [x] Suíte completa: 133 testes aprovados, 0 falhas; `npm run typecheck` aprovado e `git diff --check` sem erros.
- [x] Build Next.js 16.4.6/Webpack final concluído com código 0 e `BUILD_ID` presente (`XETHxE3z3BuqvZnjS0se2`).
- [x] Smoke HTTP no build final: página institucional e 9 rotas de portal com HTTP 200; rota desconhecida com HTTP 404.
- [x] Testes E2E headless com perfil temporário isolado; processo e perfil de teste encerrados ao final.
- [x] Fluxo browser completo da Secretaria verificado: checklist documental, efetivação, vínculo de estudante/turma e persistência após recarga.
- [ ] Persistência real, autenticação de servidor, RLS, auditoria server-side e upload privado permanecem pendentes; manter somente dados fictícios neste protótipo.
- [ ] Publicação/merge/push ainda não autorizados; branch local continua alinhada ao remoto e sem commits novos.


## Contratos estruturais locais (02/12/2026)

- [x] SSOT demonstrativo ampliado com operations.documents e operations.auditEvents; escola identificada pelo slug canônico pincelmagico.
- [x] Trilha local SHA-256 encadeada, allowlist de eventos/metadata, verificação de cadeia, filtros por papel/tenant e guard append-only no store.
- [x] Registro metadata-only de documentos privados, chaves de objeto tenant-scoped, recibo de upload privado, limites de MIME/tamanho, estados de revisão/arquivamento e política de acesso.
- [x] E2E completo da Secretaria validado; 30 testes direcionados dos contratos aprovados.
- [ ] localStorage não é backend seguro; implementar autenticação, RLS, persistência central, auditoria server-side e Supabase Storage privado antes de uso real.
- [ ] Nenhuma alteração foi enviada, integrada ou publicada; manter as alterações no checkout local até autorização.

## Fundacao relacional SSOT e seguranca — execucao local (02/12/2026)

- [x] Instalar Supabase CLI e inicializar a estrutura local sem vincular um projeto remoto.
- [x] Criar dez migrations versionadas com UUIDs, school_id, FKs compostas e dominios de secretaria, organizacao, equipe, pedagogia, financeiro, comunicacao e operacoes.
- [x] Habilitar RLS nas 57 tabelas publicas; criar 117 politicas com escopo por escola, perfil e vinculo.
- [x] Criar seed idempotente da escola Pincel Magico e 13 etapas piloto G2-G5 e 1o-9o ano, pendentes de confirmacao formal da direcao.
- [x] Criar bucket privado de documentos com limite e MIME permitidos; acesso familiar somente a documentos verificados.
- [x] Criar Auth SSR com getClaims(), membership ativo e bloqueio de rotas sem configuracao/identidade.
- [x] Criar RPCs transacionais para cobranca, confirmacao de recebimento, aprovacao e liquidacao de contas a pagar.
- [x] Adicionar test:db ao GitHub Actions para aplicar migrations, conferir RLS e testar transacoes financeiras em Postgres embutido.
- [x] Validacao local: 10 migrations; 57/57 tabelas com RLS; 117 politicas; tenant membership RLS; usuario sem membership sem acesso; RPC sem ator negada; pagamento confirmado, excesso revertido e despesa liquidada.
- [ ] Provisionar e aprovar projeto Supabase exclusivo da escola, conferir plano, custo, backups e credenciais.
- [ ] Aplicar migrations no projeto dedicado somente apos confirmar o destino.
- [ ] Validar Auth, RLS, Storage e isolamento com usuarios de teste no Supabase real.
- [ ] Implementar repositorios transacionais server-side para cada portal e substituir localStorage em producao.
- [ ] Integrar upload privado, auditoria server-side e notificacoes.
- [ ] Integrar provedor de pagamentos, estornos, extratos e conciliacao bancaria.
- [ ] Confirmar calendarios, documentos, criterios pedagogicos, regras financeiras e relatorios com a direcao.
- [ ] Homologar os nove perfis e fluxos completos antes de inserir qualquer dado oficial.

Nenhuma migration foi executada em banco hospedado; nao houve commit, push ou deploy.

## Atualizacao SSOT - transacao de matricula (02/12/2026)

- [x] Completar a 11a migration: `confirm_school_enrollment` como RPC transacional no Postgres.
- [x] Exigir `school_settings.enrollment.required_document_types` configurado pela direcao; nao existe lista obrigatoria presumida no codigo.
- [x] Conferir etapa, ano letivo, turma ativa, data de inicio e capacidade sob bloqueio da linha da turma.
- [x] Criar estudante ou reativar/revincular estudante existente com validacao de nome e data de nascimento.
- [x] Exigir pelo menos um responsavel legal ativo e criar os vinculos familiares, respeitando o responsavel financeiro e o contato principal.
- [x] Transferir documentos verificados do protocolo para o cadastro do estudante; documentos pendentes permanecem ligados ao protocolo.
- [x] Fechar o vinculo anterior da turma e manter historico datado na rematricula.
- [x] Garantir idempotencia: repetir a mesma confirmacao nao cria estudante nem vinculo duplicado.
- [x] Bloquear o perfil Financeiro de confirmar matricula.
- [x] Criar `scripts/test-school-enrollment-rpc.mjs` com nove cenarios transacionais.
- [x] Expandir `npm run test:db` para executar schema/RLS, operacoes financeiras e matricula; o CI ja chama esse comando antes do typecheck/build.

Estado atualizado do esquema (validado em 02/12/2026): 13 migrations; 57 tabelas publicas; RLS em 57/57; 118 politicas. Testes transacionais de matricula passaram nos nove cenarios no Postgres embutido (PGlite). Isso ainda nao substitui Supabase hospedado, Auth real ou Storage real. Nenhuma migration foi aplicada remotamente; sem dados pessoais reais, commit, push ou deploy.

## API da Secretaria e politica de documentos (02/12/2026)

- [x] Criar repositorio server-only da fila de matriculas, detalhe, contatos e documentos.
- [x] Criar `GET /api/enrollments`, `GET /api/enrollments/[enrollmentId]` e `POST /api/enrollments` com consulta por school_id e membership ativo.
- [x] Criar `GET/PUT /api/enrollments/requirements`; Direcao configura a lista documental e Secretaria apenas consulta.
- [x] Adicionar politica RLS dedicada para a Secretaria ler somente `enrollment.required_document_types`; alteracao continua exclusiva da Direcao.
- [x] Bloquear endpoints com 503 explicito quando a base oficial nao esta configurada; nenhum dado local/demo e tratado como registro oficial.
- [x] Validar migrations e RLS: 13 migrations, 57 tabelas protegidas, 118 politicas; financeiro e nove cenarios de matricula aprovados em PGlite local.
- [x] TypeScript aprovado; build Webpack deve incluir fila, detalhe e politica documental.

### Proxima etapa
- [ ] Integrar a tela da Secretaria a esses endpoints quando o Supabase dedicado estiver provisionado.
- [ ] Provisionar o projeto Supabase exclusivo, inserir credenciais protegidas e testar Auth/RLS/Storage reais.
- [ ] Homologar com a Direcao a lista de documentos obrigatorios antes de ativar confirmacoes oficiais.

### Enrollment class allocation
- Added a server-only class-options query scoped to the enrollment school, academic year and education stage.
- Occupancy and vacancies are calculated from dated active roster placements; an existing student is excluded from its own capacity count.
- Added `GET /[school]/api/enrollments/[enrollmentId]/classes`, restricted to Direction/Secretariat memberships and `private, no-store` responses.
- Final class availability is revalidated transactionally by `confirm_school_enrollment`; the options endpoint is advisory and never substitutes for the RPC.

### Secretariat document review
- Added private, 60-second signed document preview for active Direction/Secretariat membership; raw storage object keys are not exposed.
- Added verify/reject endpoint for received enrollment documents, with allowlisted rejection reason, reviewer identity and timestamp.
- The server performs a conditional update from `received` only, so stale or duplicate review attempts cannot overwrite a completed review.
- Enrollment details now expose active/inactive contact state; confirmation requires an active legal guardian, matching the transaction guard.

### Academic setup and approval governance
- Added migration 12: the 13 initial stage rows become inactive until Direction records an explicit approval actor and timestamp.
- Database triggers block active classes and student placements attached to stages that have not been approved.
- Added Direction-only APIs for listing stages/years/classes, creating planned academic years, approving stage definitions and creating classes.
- Connected the live Direction portal to a configuration workspace for these actions. The UI does not invent dates, class sections, capacities, shifts or approvals.
- Added local Postgres tests proving unapproved stages cannot receive active classes and approved stages can.

### Academic calendar and year activation
- Added migration 13 with transactions to create non-overlapping academic terms and open a planned year only after valid periods are configured.
- Supports bimesters, trimesters, semesters, annual or custom periods without imposing an assumed institutional calendar.
- Annual periods are exclusive. Period dates must be contained by the school year, and period sequence is allocated under the year row lock.
- Opening is atomic: the academic year and its planned periods switch to `open` together; the calendar is immutable through the current setup workflow after opening.
- Added Direction APIs and UI to create periods, inspect their order and dates, and open the year.
- Added seven Postgres scenarios for calendar readiness, dates/overlaps, least privilege, atomic activation, and annual-period exclusivity.

### Student registry and class lifecycle
- Added migration 14: placement metadata records operator, reason and predecessor for an auditable dated history.
- Removed direct authenticated placement writes. Initial enrollment remains the canonical transactional path; all later class movements require the transfer RPC.
- Added a row-locked class transfer transaction with active student, active class, open year, approved stage, effective-date and capacity checks. The previous placement closes one day before the new placement; the student stage changes atomically.
- Added registry/list/detail, date-aware destination-class options, transfer and private-document preview APIs.
- Added Secretariat workspace navigation between Matrículas and Estudantes with individual records, guardians, documents, class history and movement controls.
- Added nine Postgres scenarios proving transfer history, identity/reason, retry safety, capacity rollback, date validation, status/role denial and direct-write RLS blocking.

### Student identity, guardian governance and departure
- Migration 16 adds a row-locking database guard: active recurring billing plans cannot be created or reactivated for a student whose institutional record is closed.
- Added migration 15 for actor-attributed student profile updates, shared school-contact/guardian management and atomic student departure, plus migration 16 for financial closeout.
- Direct authenticated mutations of `students`, `school_contacts` and `student_guardians` are no longer allowed; writes are routed through tenant-scoped RPCs.
- Active students retain at least one active legal guardian and one active primary guardian. A primary guardian must be active and legally responsible; switching primary is atomic.
- Student exit supports external transfer, withdrawal/inactivation, graduation and cancellation. The date, reason, notes and operator are recorded while the dated class placement and active/suspended recurring billing plans are closed transactionally; documents, issued receivables, confirmed payments, allocations, reversals and academic history remain intact.
- Added API routes and connected the operations to the student detail screen; local demo data is not promoted to official records.
- Added 15 PGlite scenarios for identity, guardian governance, student exit, recurring billing closeout, audit history, payment/receivable preservation and refusal to reactivate plans for closed students.
### Financeiro: consulta institucional canônica
- Added migration 17 with `public.get_school_finance_overview`, a tenant-scoped, Finance/Direção-only read model. It returns bounded lists of plans, receivables, payments, payables, cash accounts and cash movements; student/vendor fields are limited to display names.
- Contract and receivable balances are derived from the billing plan and allocation/reversal ledgers. Cash position is derived from opening balances and cash transactions; the browser does not calculate official totals.
- Added `GET /[school]/api/finance`, `school-finance.ts` and the production `SchoolFinanceWorkspace`. The Finance portal no longer renders the not-ready placeholder in live mode.
- Secretariat and cross-tenant access are denied by the RPC; Finance and Direction read only their own school. UI exposes the current read-only scope and never falls back to local demo data.
- Added a dedicated PGlite test with 17 assertions for calculations, display labels, tenant isolation and role separation.### Financeiro: conciliação bancária
- Migration 19 adds idempotent bank statement import (up to 1,000 lines per batch) and append-only one-to-one reconciliation against existing cashbook entries.
- Imported line identifiers cannot be reused with changed date, amount, description or reference; repeated identical batches are safe and skip duplicates.
- Matching requires the same cash account, signed direction, exact amount and a date difference of at most seven calendar days. It never creates or edits cash transactions.
- Added `GET/POST /[school]/api/finance/bank-reconciliation`, typed server service, CSV import panel, candidate matching and matched/unmatched views.
- `scripts/test-school-bank-reconciliation-rpc.mjs` covers import idempotency, rollback on identifier conflict, invalid lines/accounts, match constraints, one-to-one behavior, RLS and tenant isolation (27 assertions).### Financeiro: estornos com autorização segregada
- Migration 20 adds immutable reversal decisions and approval links. Finance/Direction can request a partial reversal against a confirmed payment allocation; the request reserves the amount immediately to prevent concurrent over-refunds.
- A different active Direction operator must approve or reject. Self-approval is denied. An approval appends a confirmed reversal record and a refund cash outflow in one transaction; rejection records the decision and releases the reservation.
- The original receipt, allocation and payment history are preserved. Charge balances are recalculated from confirmed allocations less confirmed reversals.
- Added `GET/POST /[school]/api/finance/reversals`, typed service operations, pending approvals, available refundable balances, and recent decision history in the Finance portal.
- `scripts/test-school-payment-reversal-rpc.mjs` covers eight scenarios and 24 assertions, including amount reservations, segregated approval, repeated approval, rejection, refund cashbook and tenant isolation.
## Financeiro — ciclo de vida de cobranças e contratos (03/12/2026)

- [x] Anulação transacional de cobrança emitida sem alocação de recebimento; exige motivo, preserva os livros e grava evento imutável.
- [x] Bloquear anulação de cobrança com qualquer histórico de alocação; o caminho correto para devolver dinheiro continua sendo o fluxo de estorno aprovado pela Direção.
- [x] Suspender, retomar e encerrar contratos por RPC exclusiva da Direção, com motivo obrigatório e histórico anterior/novo append-only; retomada só volta a gerar mensalidades a partir da próxima competência integral, sem retroativos.
- [x] Encerramento contratual limitado ao primeiro dia de competência futura; define ends_on no dia anterior para não gerar mensalidade na competência encerrada.
- [x] Integrar serviço, API e interface do Financeiro; sem alteração manual de valores de cobranças já emitidas; a elegibilidade usa a existência de alocação histórica, inclusive após estorno integral.
- [x] Validar o ciclo de vida financeiro: 11 cenários/27 assertions; suíte completa atualizada para 23 migrations, 60/60 tabelas públicas com RLS e 113 políticas, incluindo frequência institucional.
- [x] Build Next.js 16.4.6/Webpack aprovado após a integração, incluindo TypeScript concluído em 10,2 s; geração das rotas concluída.
- [ ] Manter migrations locais até configurar e aprovar o projeto Supabase exclusivo da escola. Nenhuma migration remota, commit, push ou deploy foi executado.

## Frequência institucional — chamada transacional e portal docente (03/12/2026)

- [x] Migration 22: chamada por sessão de aula, exatamente um registro por estudante do roster datado e atribuição válida de professor/substituto.
- [x] Correções com justificativa obrigatória e trilha append-only com ator e valores anterior/novo.
- [x] Bloquear writes diretos em attendance_records e lesson_sessions; gravação oficial somente pela RPC transacional.
- [x] Migration 23: RPCs de leitura para turmas permitidas por profissional/data e workspace completo com período, disciplina, profissionais, estudantes e chamadas existentes.
- [x] Serviço server-only e GET/POST /[school]/api/academic/attendance, derivados da sessão e do membership ativo.
- [x] Conectar /[school]/portal/docente ao diário autenticado e manter o modo demo separado.
- [x] Teste PGlite da frequência: 9 cenários e 34 assertions; migrations/RLS/RPC completo aprovado com 23 migrations, 60/60 tabelas protegidas e 113 políticas.
- [x] npm test: 133/133; npm run typecheck: aprovado.
- [ ] Homologar Auth/RLS/Storage e frequência com perfis reais de Direção, Coordenação e Docência no Supabase institucional dedicado.
- [ ] Confirmar com a Direção critérios oficiais de minutos/carga horária, tolerância de atrasos, justificativas e fechamento de frequência antes de uso real.
- [ ] Integrar diário de aula, conteúdo ministrado, avaliações/nota e boletim publicados ao mesmo ciclo pedagógico; não presumir regras de promoção ou recuperação.

Nenhuma migration remota foi aplicada. Sem dados reais, commit, push ou deploy.
## Financeiro — versões futuras de contratos (03/12/2026)

- [x] Preservar um ID canônico por contrato e acrescentar versões completas imutáveis com vigência por competência.
- [x] Permitir que a Direção agende mudança de descrição, valor, bolsa/desconto e dia de vencimento para o primeiro dia de um mês futuro.
- [x] Registrar termos anteriores, termos novos, motivo, autor e data; bloquear atualização/exclusão do histórico.
- [x] Fazer a geração mensal resolver a versão válida para cada competência, sem reescrever mensalidades, recebimentos, alocações ou caixa já registrados; obrigar versões futuras a seguir ordem cronológica.
- [x] Bloquear alteração quando qualquer cobrança já foi criada na competência de destino ou depois; uma competência já consumida por cobrança anulada não pode ser reutilizada.
- [x] Integrar a API e a interface da Direção; Financeiro e Secretaria não podem agendar novas condições.
- [x] Testes dedicados: 11 cenários/32 assertions; TypeScript aprovado; suíte integrada de migrations/RLS aprovada.
- [x] Validação final: 24 migrations; 61/61 tabelas públicas com RLS; 114 políticas; test:db integral aprovado; 133/133 testes gerais; TypeScript, build Webpack e smoke HTTP aprovados; git diff --check limpo.

## Frequência demonstrativa — histórico mensal (04/12/2026)

- [x] Adicionar resumo mensal no domínio existente de frequência, sem criar uma coleção ou fonte paralela.
- [x] Consolidar marcações por turma, mês e estudante, com deduplicação por estudante/dia e suporte a registros legados identificados por nome.
- [x] Restringir a visão de estudante/família ao vínculo já utilizado pelo portal; perfis docentes e de coordenação continuam limitados às turmas atribuídas.
- [x] Exibir dias com registros, marcações, presenças, faltas, atrasos e resumo por estudante; o percentual considera exclusivamente as marcações válidas existentes.
- [x] Não inferir calendário letivo, faltas em dias sem lançamento, carga horária, tolerância de atraso ou critérios de promoção; as regras oficiais dependem de homologação da Direção.
- [x] Validar: 164/164 testes unitários, TypeScript, build Next.js 16.4.6/Webpack, E2E de matrícula/ficha/comunicação com a chamada mensal e E2E documental; 11 rotas HTTP 200 e zero exceções de runtime.
- [ ] Manter a demonstração separada do registro institucional: a publicação oficial depende da API/RPC autenticada e da homologação do calendário e das regras pela Direção.

A versão de demonstração permanece em armazenamento local e usa dados fictícios. Nenhuma migration remota, commit, push ou deploy foi executado.

## Diário de aula demonstrativo e integridade do boletim (04/12/2026)

- [x] Adicionar `operations.lessonJournal` ao contrato de domínio, defaults e coleção canônica do store, sem criar outro snapshot ou chave de armazenamento.
- [x] Integrar Diário de aula no Portal do Docente com turma e disciplina atribuídas, data, conteúdo ministrado, atividades/estratégias, orientações para casa e observações pedagógicas.
- [x] Permitir ao Portal do Aluno consultar somente os registros da turma vinculada, em modo somente leitura.
- [x] Bloquear escrita fora das turmas atribuídas e impedir alteração de autoria, turma, disciplina ou data na edição; manter criação e atualização identificáveis e sem duplicação do ID.
- [x] Manter o diário informativo, sem calcular frequência/carga horária, sem criar notas e sem publicar no boletim automaticamente.
- [x] Centralizar a resolução de notas do boletim (válida, ausente, inválida ou ambígua); cálculo e detalhamento usam a mesma regra, e a tela identifica duplicidades/valores inválidos como revisão necessária.
- [x] Fazer o upsert de nota reparar linhas legadas duplicadas do mesmo aluno/avaliação, preservando o identificador primário e removendo apenas duplicatas daquela chave.
- [x] Criar testes de domínio para o diário e testes de integridade das notas no Remote Desktop Commander; execução direcionada do bloco Remote: 5/5 aprovada.
- [x] Validar o E2E no navegador: docente criou duas aulas em turmas diferentes e editou uma delas; histórico da versão anterior preservado no mesmo item; persistência após recarga; aluno viu somente a turma vinculada e consultou o histórico sem controles de escrita; zero exceções de runtime.
- [x] Validar a integração: 177/177 testes unitários; TypeScript; build Next.js 16.4.6/Webpack; E2E do Diário com revisão, matrícula/perfil/comunicação e checklist documental; 11 rotas HTTP 200; git diff --check limpo.
- [x] Guardar até dez versões anteriores por registro do Diário, com autoria, data de alteração e conteúdo integral; histórico consultável em modo somente leitura pelo docente e estudante da turma vinculada.
- [ ] Manter o diário demonstrativo separado do diário institucional autenticado; qualquer futura integração oficial exige homologação do calendário e das regras pedagógicas pela Direção.

Nenhuma migration remota, commit, push ou deploy foi executado.

## Dados públicos de localização e mapa (04/12/2026)

- [x] Centralizar endereço, ponto de interesse e rotas no perfil institucional único `SCHOOL_PROFILE`; topo, contato, rodapé, mapa e dados estruturados leem a mesma fonte.
- [x] Exibir Rua Antonino Casaes, 270, Chapada do Rio Vermelho, Salvador - BA, Brasil, com mapa incorporado do Google Maps e abertura da localização no Google Maps e Waze.
- [x] Acrescentar `hasMap` aos dados estruturados `School`; manter o telefone institucional ligado ao mesmo perfil.
- [x] Não publicar CEP enquanto cadastros públicos divergem: Escola em Dados (Censo 2024) aponta 41928-106 e Google Maps/Waze apontam 41927-225. A Direção deve confirmar o CEP correto antes de incorporá-lo.
- [x] Informar que endereço/telefone em cadastros públicos podem estar desatualizados e recomendar confirmação antes do deslocamento.
- [ ] Confirmar com a Direção o CEP e o endereço cadastral atual antes de publicação institucional definitiva.

Nenhum dado de contato não confirmado foi acrescentado. Nenhum commit, push ou deploy foi executado.


### Decisão de CEP — atualização (04/12/2026)

Esta decisão substitui a pendência de confirmação do CEP registrada acima: conforme orientação do responsável pelo projeto, o site adota **41927-225**, valor exibido pelo Google Maps associado ao ponto oficial escolhido para o mapa. O campo foi incluído no perfil institucional, na apresentação do endereço e em `PostalAddress.postalCode`. O valor diferente publicado na ficha baseada no Censo 2024 permanece anotado como divergência de fonte, sem bloquear a escolha do Google Maps.

## Cobrança e captação demonstrativas (04/12/2026)

- [x] Cobrança e inadimplência (Direção e Financeiro): indicadores, dívida por faixa de atraso, régua de cobrança (lembrete, aviso, contato, negociação), lembrete/promessa/observação com histórico somente de acréscimos; negociação apenas pela Direção. Lógica em `src/lib/school-collections.mjs`.
- [x] Captação de alunos (Direção e Secretaria): funil contato → visita → pré-matrícula → matrícula, origem das famílias, motivos de perda, retornos do dia e vagas por turma. Lógica em `src/lib/school-admissions.mjs`.
- [x] Novas coleções canônicas `collectionActions` e `admissionLeads` no store único; indicadores na tela inicial da Direção e do Financeiro; capacidade de 20 nas turmas de exemplo; seis meses de histórico pago para taxa realista.
- [x] Validação: 193 testes unitários, TypeScript limpo, fluxos clicados no navegador (agendar visita, perdida, novo contato, lembrete) e sem estouro de layout em 375 px.
- [ ] Nada é enviado: o envio real (portal, e-mail, WhatsApp) e a baixa por PIX/boleto dependem de integração e de decisão da Direção.
- [ ] Formulário público de visita/pré-matrícula no site, ligado ao funil, depende de API autenticada.

## Cenário de demonstração completo (04/12/2026)

- Fonte única dos dados fictícios: src/lib/school-demo-mocks.mjs (31 alunos, 7 turmas, equipe, frequência, notas, financeiro, avisos, agenda, documentos, funil).
- school-demo-defaults.mjs compõe base + mocks por id; datas sempre relativas a hoje; geração determinística.
- Inadimplência demonstrativa ~5,9%; testes de integridade em tests/school-demo-mocks.test.mjs.
- Pendente: portal do aluno ainda fixo na Clara (3º ano A); seletor de estudante/responsável.
- Seletor de estudante (src/app/[school]/demo-viewer.tsx): portais do aluno e da família leem o estudante escolhido de uma única chave; nome, turma, notas, mensalidades, frequência, documentos e avisos acompanham a escolha.
- Pagamentos demonstrativos (src/lib/school-payments.mjs + school-payment-checkout.tsx): PIX com QR Code e copia e cola (padrão BR Code, CRC validado em teste, chave fictícia), boleto com linha digitável fictícia, cartão simulado (sem coletar número) com parcelamento, confirmação simulada que lança no histórico e gera comprovante. Família paga em Mensalidades; financeiro/direção gera em Contas a receber e inclui o PIX na mensagem de cobrança.
- Pendente para produção: provedor de pagamento (PIX dinâmico, boleto registrado, cartão tokenizado), webhook de baixa e conciliação bancária.
- Landing da proposta em /pincelmagico/projeto (src/app/[school]/projeto): benefícios, perfis com links para as demonstrações, pagamentos, comparativo, segurança e etapas de implantação; números lidos da base fictícia (SSOT), sem indexação (noindex).

### Refino de UI/UX (mobile first)
- Landing /projeto refeita: abas por perfil (fam�lia, aluno, professor, dire��o), funil e origem das fam�lias, simulador de receita, diagrama do caminho do pagamento e bot�o fixo no celular.
- Alvos de toque de 44px e fonte m�nima de 13px no checkout, no seletor Visualizando como e na barra do portal.
- Painel inicial de Financeiro e Dire��o com atrasos por faixa, vencimentos dos pr�ximos 10 dias e funil de matr�culas (school-home-insights).
- Atalho para a proposta no menu lateral do portal em modo demonstra��o.
- Eventos, passeios e formatura (src/lib/school-events.mjs + school-events-panel.tsx): evento com data, local, público por turma, valor por aluno e prazo; autorização da família, pagamento por participante, checklist de organização, lista de itens que cada família leva e exportação da lista em CSV (Excel). Visível para Direção, Secretaria, Coordenação e Responsável; dados fictícios na coleção schoolEvents do store; 14 testes em tests/school-events.test.mjs.
- Pendente (eventos): lembretes às famílias, impressão da lista de presença e ligação do pagamento ao provedor real.
- Pendente: ainda restam cerca de 150 declara��es de fonte de 10 a 12px nos CSS do Financeiro, Secretaria e cadastros de alunos; revisar tela por tela.
