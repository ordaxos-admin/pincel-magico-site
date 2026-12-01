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

## Pendências operacionais da demonstração (01/12/2026)

- [ ] Inspeção visual real em navegador nos três caminhos: site institucional, Portal do Aluno e Portal do Docente; validar desktop, tablet e celular, navegação por teclado, foco visível, menu e salto para o conteúdo.
- [x] Integração do projeto Vercel existente com GitHub: `pincel-magico-site` ligado a `ordaxos-admin/pincel-magico-site`, sem criar projeto duplicado.
- [x] Preview da branch `main` implantado e identificado: [abrir preview](https://pincel-magico-site-pgi7uvkrk-ordaxsystems.vercel.app). Deployment `dpl_2Di9CdTz9HKjaZhBxQVazrxKhDem`, commit `5fd2e0097716614d3afb540e0db1c05d2ad5fcd3`; estado `READY`. Build Next.js, TypeScript e geração das rotas concluídos com sucesso.
- [ ] Inspeção visual ainda não executada: a sessão de navegador conectada não está disponível e o acesso automatizado direto ao preview foi bloqueado. Não declarar aprovação visual até testar de fato.
- [ ] Não promover o staging para produção nem alterar domínios sem autorização explícita.

## Próxima evolução do frontend

1. [x] Confirmar a execução do workflow na versão atual e corrigir qualquer falha de teste, TypeScript ou build.
2. Fazer uma passada visual responsiva nos portais e no site institucional, priorizando navegação em celular.
3. Ajustar conteúdo, nomenclaturas e fluxos com base no feedback da direção, sem exigir dados pessoais para a demonstração.
4. Manter o escopo enxuto e não criar módulos que não serão apresentados ou utilizados.

## Fora do escopo desta etapa

- Login, autenticação e permissões reais.
- Backend, banco de dados ou integração com sistemas escolares.
- Dados reais de estudantes, responsáveis ou docentes.
- Multi-escola, SaaS, diretório público, marketplace.
- Financeiro, cobrança, pagamentos e aplicativos nativos.

## Separação entre demonstração e operação real

As rotas de portal são demonstrações abertas, sem privacidade ou segurança de produção. localStorage é apenas armazenamento local do navegador e não constitui backend. Antes de usar dados reais ou disponibilizar serviços escolares, será necessário um projeto separado de autenticação, persistência, autorização, auditoria e LGPD.
