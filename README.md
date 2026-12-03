# Centro Educacional Pincel Mágico

Projeto do site institucional e dos protótipos funcionais do Portal do Aluno e do Portal do Docente. O foco é a escola real Pincel Mágico, sem transformar o produto em plataforma genérica multi-escola.

## Rotas

- `/pincelmagico`: site institucional.
- `/pincelmagico/portal/aluno`: protótipo navegável do Portal do Aluno.
- `/pincelmagico/portal/docente`: protótipo navegável do Portal do Docente.
- `/pincelmagico/portal/gestao`: painel demonstrativo de direção e gestão.
- `/pincelmagico/portal/secretaria`: painel demonstrativo da secretaria escolar.
- `/pincelmagico/portal/coordenacao`: painel demonstrativo da coordenação pedagógica.
- `/pincelmagico/portal/responsavel`: área demonstrativa da família.
- `/pincelmagico/portal/financeiro`: área demonstrativa do financeiro.
- `/pincelmagico/portal/biblioteca`: área demonstrativa da biblioteca.
- `/pincelmagico/portal/operacoes`: área demonstrativa de operações e infraestrutura.
- A raiz `/` não lista escolas.

## Portais demonstrativos

Os nove ambientes abrem sem autenticação e funcionam somente no frontend. Incluem navegação por áreas, atividades, comunicados, calendário, materiais, turmas demonstrativas e formulários para criar atividades, comunicados, eventos e materiais. O docente seleciona a turma de destino para atividades e materiais e define o público de cada comunicado; o aluno demonstrativo do 3º ano A vê apenas os comunicados, materiais e eventos destinados à sua turma ou a todas as turmas. O estado é compartilhado entre as duas áreas no mesmo navegador via `localStorage`, inclusive entre abas abertas. Na restauração e sincronização, atividades e eventos também são validados: datas e horários inválidos são descartados, turmas desconhecidas de atividades migram para a turma demonstrativa padrão e públicos desconhecidos de eventos permanecem visíveis para todas as turmas.

Todos os nomes, turmas, datas, comunicados e atividades dos portais são fictícios e identificados como demonstração. Não são registros da escola, não enviam dados para a direção e não devem receber dados pessoais reais de alunos ou docentes. Não há backend, autenticação, controle de acesso ou persistência central.

## Stack

- Next.js App Router
- React e TypeScript
- CSS próprio migrado do conceito visual aprovado
- Estado local do navegador para a demonstração; sem banco remoto integrado.

## Desenvolvimento e validação

```bash
npm ci
npm run dev
npm test
npm run typecheck
npm run test:e2e:school-enrollment
npm run build
```

O GitHub Actions executa `npm ci`, testes, verificação TypeScript e build de produção em atualizações de `main` e pull requests. A aprovação da versão atual deve ser confirmada no resultado do workflow; uma execução anterior não valida commits posteriores.

## Limites e próximos passos

A demonstração serve para apresentar e validar navegação, organização e experiência visual com a direção. Uma futura operação real exigirá decisão separada sobre backend, autenticação, dados oficiais, privacidade e autorização. Não simular essas integrações.

Não conectar nem migrar banco remoto, nem fazer commit, push ou deploy sem autorização explícita.

## Documentação

- [Arquitetura](docs/PLATFORM-ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)

## Setores escolares demonstrativos

A expansão inclui Direção/Gestão, Secretaria, Coordenação Pedagógica, Família/Responsável, Financeiro, Biblioteca e Operações/Infraestrutura. O núcleo de autorização descreve os papéis school_admin, secretary, coordinator, teacher, finance, librarian, operations, student e guardian. Regras de domínio são testadas localmente; não substituem autenticação nem RLS.

## SSOT relacional e modo de demonstracao (02/12/2026)

O repositorio agora contem migrations versionadas para a base relacional escolar em `supabase/migrations`, configuracao SSR de Supabase Auth, RLS por escola/perfil e funcoes financeiras transacionais. O store `localStorage` permanece exclusivamente para dados ficticios no prototipo.

- `npm run dev:demo`: executa a demonstracao local, sem dados oficiais.
- `npm run test:db`: valida as migrations, cobertura RLS e operacoes financeiras em Postgres embutido.
- `npm run test`, `npm run typecheck` e `npm run build`: validacao de codigo.
- [Contratos de dados escolares](docs/SCHOOL-DATA-CONTRACTS.md): entidades, invariantes, seguranca e pendencias.

Ainda nao existe projeto Supabase dedicado vinculado, nem migrations aplicadas remotamente. As rotas operacionais ficam bloqueadas ou informativas ate a configuracao de Auth, RLS, Storage e integracao de reposit?rios de leitura/escrita. Nao inserir dados reais no modo demonstrativo.
