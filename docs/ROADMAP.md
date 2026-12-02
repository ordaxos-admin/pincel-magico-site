# Pincel Mágico — roadmap

## Objetivo

Entregar o site institucional e protótipos funcionais do Portal do Aluno e do Portal do Docente para apresentação e validação com a direção. O foco é exclusivamente o Centro Educacional Pincel Mágico.

## Diretrizes

- Preservar o conceito visual aprovado e a fotografia real da fachada.
- Não inventar informações institucionais nem apresentar conteúdo demonstrativo como dado oficial.
- Os dados fictícios são permitidos nos portais de demonstração, desde que claramente identificados e sem dados pessoais reais.
- Prioridade atual: frontend funcional; autenticação e backend não são requisitos desta etapa.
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
- [x] Site institucional, Portal do Aluno e Portal do Docente conferidos visualmente em desktop; correção de imagens e ícones validada nas capturas.
- [ ] Revisão visual responsiva em celular/tablet adiada por prioridade do usuário; retomar depois da conclusão dos fluxos funcionais.
- [x] Último staging READY: `dpl_FowEyUL3xEQDF3dMeTKkGEzTrEhc`, commit `5deee2c9a897c419e4f70917d498d2ccd3c74177`.
- [x] GitHub Actions #81: testes, TypeScript e build de produção aprovados.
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
- [x] 29 casos de teste definidos na suíte; dois novos casos cobrem filtros por classe, busca e situação.
- [ ] Executar a suíte de 29 testes contra o SHA mais recente: o último workflow #81 aprovado é de uma revisão anterior; Vercel staging confirmou TypeScript e build Next.js no SHA atual.
- [x] Vercel staging READY no commit `83b4ff056216d24c2825a5190de1d3958ad30c17`; as rotas institucional, aluno e docente foram geradas.

## Próxima evolução do frontend

1. [x] Corrigir os fluxos de publicação, edição, exclusão e acompanhamento dos portais demonstrativos.
2. [ ] Continuar a validação funcional com a direção, usando exclusivamente dados fictícios.
3. [ ] Fazer a revisão visual responsiva de celular/tablet após fechar os fluxos funcionais.
4. Manter o escopo enxuto; autenticação e backend continuam fora desta etapa.

## Fora do escopo desta etapa

- Login, autenticação e permissões reais.
- Backend, banco de dados ou integração com sistemas escolares.
- Dados reais de estudantes, responsáveis ou docentes.
- Multi-escola, SaaS, diretório público, marketplace.
- Financeiro, cobrança, pagamentos e aplicativos nativos.

## Separação entre demonstração e operação real

As rotas de portal são demonstrações abertas, sem privacidade ou segurança de produção. localStorage é apenas armazenamento local do navegador e não constitui backend. Antes de usar dados reais ou disponibilizar serviços escolares, será necessário um projeto separado de autenticação, persistência, autorização, auditoria e LGPD.
