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

A Secretaria e a Direção podem abrir a Ficha do estudante com identificação, documentos, saúde e cuidados, contatos de emergência, pessoas autorizadas a buscar e estado independente do consentimento de imagem (não solicitado, autorizado, negado ou revogado). A Área da Família consulta a ficha do estudante demonstrativo em modo somente leitura. As alterações são gravadas no armazenamento canônico local dos portais e permanecem disponíveis após recarregar o navegador.

O contador de 4/4 na etapa de pré-matrícula é um controle demonstrativo separado e não comprova upload nem conferência de arquivos. O checklist de estudantes ativos não é usado para efetivar pré-matrículas; a integração entre esses fluxos depende do armazenamento privado real e de seus recibos verificáveis.

O checklist documental demonstrativo acompanha certidão de nascimento, identificação, comprovante de residência e carteira de saúde/vacinação. A família registra uma entrega presencial fictícia; Secretaria ou Direção confere e aprova ou solicita correção, e a família pode registrar nova entrega. Datas, estados e movimentações usam `operations.demoDocumentChecklist` e a trilha de auditoria encadeada. A coleção `operations.documents` permanece reservada ao contrato de documentos privados e não recebe registros do checklist. O protótipo não faz upload de arquivos, não gera URL pública e não simula recibo de armazenamento privado.

A área Comunicação permite publicar comunicados por turma ou para todas as turmas, classificar o assunto e exigir confirmação de ciência. A família vê somente os comunicados da turma vinculada e os gerais, podendo registrar ciência com data/hora. Também pode enviar solicitações; Secretaria, Coordenação e Direção acompanham o histórico e registram respostas. Tudo permanece local, sem envio real por e-mail, WhatsApp ou notificações.

A área Frequência permite registrar a chamada diária e consultar um resumo mensal por turma e estudante. O resumo considera somente marcações válidas gravadas no período, deduplica registros do mesmo estudante/dia e respeita o vínculo da Área da Família. Dias sem lançamento não são tratados como faltas nem como dias letivos; o percentual exibido é uma proporção das marcações registradas, não um índice oficial ou critério de aprovação.

O Diário de aula demonstrativo registra data, componente curricular, conteúdo ministrado, atividades/estratégias, orientações para casa e observações pedagógicas. O docente só registra nas turmas atribuídas ao seu perfil de demonstração; o aluno consulta o conteúdo somente da turma vinculada e não pode editar. Os lançamentos ficam em `operations.lessonJournal`, no mesmo snapshot canônico local. O diário não calcula presença, carga horária, notas, aprovação ou reprovação e não publica automaticamente no boletim.

Todos os nomes, turmas, datas, comunicados, atividades e dados pessoais apresentados nos portais são fictícios e identificados como demonstração. Não são registros da escola, não enviam dados para a direção e não devem receber dados pessoais reais de alunos ou docentes. Não há backend, autenticação, controle de acesso ou persistência central.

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
npm run test:e2e:school-documents
npm run test:e2e:school-lesson-journal
npm run build
```

`npm run test:e2e:school-enrollment` valida matrícula, persistência, edição da ficha, consulta somente leitura pela família, ciência de comunicados, envio e resposta de solicitações e isolamento por turma. `npm run test:e2e:school-documents` valida entrega, conferência, correção, reentrega e histórico no navegador. `npm run test:e2e:school-lesson-journal` valida gravação, edição, persistência, isolamento entre turmas e leitura sem edição pelo aluno. `tests/school-lesson-journal.test.mjs` cobre as regras de permissão, identidade, datas e integridade do diário; `tests/school-document-checklist.test.mjs` e `tests/school-communication.test.mjs` cobrem os contratos de seus respectivos domínios. O GitHub Actions executa `npm ci`, testes, verificação TypeScript e build de produção em atualizações de `main` e pull requests. A aprovação da versão atual deve ser confirmada no resultado do workflow; uma execução anterior não valida commits posteriores.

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

Ainda nao existe projeto Supabase vinculado e nenhuma migration foi aplicada remotamente. Sem as duas variaveis publicas do Supabase, o modo de demonstracao e ativado automaticamente em desenvolvimento e producao: todos os nove portais ficam acessiveis sem login, com dados ficticios em localStorage. Quando o Supabase for configurado futuramente, a autenticacao e as rotas operacionais passam ao modo real, salvo quando SCHOOL_DEMO_MODE=true for definido para uma apresentacao. Nunca inserir dados pessoais ou oficiais no modo demonstrativo.

## Fontes únicas (SSOT) da interface

Cada informação de marca e navegação existe em um só lugar. Para mudar, altere o arquivo indicado; site e portais acompanham.

| O quê | Onde |
| --- | --- |
| Nome, telefone, endereço, Instagram e logo da escola | `src/lib/school-profile.ts` |
| Áreas do portal (nome, perfil, ícone, descrição, grupo) e regras de acesso por perfil | `src/lib/portal-areas.ts` |
| Contrato demonstrativo da ficha do estudante (saúde, contatos, retirada e consentimento de imagem) | `src/lib/school-domain.ts` (`SchoolStudentProfile`) |
| Regras da comunicação demonstrativa (público, ciência idempotente e resposta às solicitações) | `src/lib/school-communication.mjs` |
| Checklist documental demonstrativo (tipos, estados, permissões, entrega e conferência sem arquivos) | `src/lib/school-document-checklist.mjs` |
| Cores, fontes, raios e sombras | `src/app/brand-tokens.css` |
| Ícones | `src/lib/icon-paths.ts` (componente `src/components/icon.tsx`) |
| Cor de cada situação (Ativo, Pendente, Em aberto...) | `src/lib/status-tone.ts` |
| Formato de datas e moeda | `src/lib/format.ts` |
| Casca dos portais (menu, cabeçalho, troca de área, menu móvel) | `src/components/portal/portal-shell.tsx` |
| Painéis, tabelas, formulários e botões dos portais | `src/components/portal/ui.module.css` |
| Login, seleção de área e avisos de acesso | `src/components/portal/portal-status.tsx` |

`tests/portal-ssot.test.mjs` garante que todo perfil tem exatamente uma área, que os ícones existem e que a classificação de situações é estável.

Para apresentar localmente use `npm run dev` ou `npm run dev:demo`. Sem `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, ambos abrem automaticamente o site e os nove portais em modo de demonstracao, sem autenticacao.
