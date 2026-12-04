# Arquitetura — Pincel Mágico

Estado em 03/12/2026. Este documento descreve o repositório como ele está: site institucional, nove portais demonstrativos e uma camada operacional server-side (API Routes + Supabase) já construída e testada localmente, mas ainda não conectada a um projeto Supabase hospedado.

## Propósito

Site institucional e protótipos frontend dos portais escolares para o Centro Educacional Pincel Mágico, mais uma fundação relacional e transacional (Postgres/Supabase, RLS e RPCs) preparada para a operação real, aguardando provisionamento do projeto dedicado e homologação da direção. Não é um SaaS multi-escola.

## Rotas atuais

- `/pincelmagico`: site institucional.
- `/pincelmagico/portal/aluno` e `/pincelmagico/portal/docente`: demonstrações abertas (modo demo) ou portais autenticados (modo real; o docente conecta ao diário de frequência).
- `/pincelmagico/portal`: roteador por papel — valida membership Supabase e redireciona para a área do papel ativo (9 papéis → 9 áreas), ou para `/login` sem sessão.
- `/pincelmagico/portal/gestao`, `/secretaria`, `/financeiro`: workspaces operacionais conectados às API Routes.
- `/pincelmagico/portal/coordenacao`, `/responsavel`, `/biblioteca`, `/operacoes`: ainda exibem `system-not-ready` em modo real.
- `/pincelmagico/login` e `/pincelmagico/auth/signout`: autenticação e saída.
- `/pincelmagico/acesso/configuracao`: exibido quando a base oficial não está configurada (sem credenciais Supabase, o portal docente reescreve para cá).
- `/pincelmagico/acesso/negado`: papel sem permissão para a área solicitada (exceto `school_admin`, que acessa tudo).
- `/[school]/api/...`: 24 rotas de API server-side (ver seção API).
- `/`: não lista escolas; a raiz responde `notFound`.
- O segmento `[school]` é validado contra o registro ativo em `src/lib/schools.ts`; slugs desconhecidos retornam `notFound`.

## Modos de execução

- **Demo** (`isSchoolDemoMode()`, apenas fora de produção com `SCHOOL_DEMO_MODE=true`, ativado por `npm run dev:demo`): dados fictícios em `localStorage`, sem autenticação.
- **Real sem base configurada** (`isSupabaseConfigured()` falso): endpoints respondem `503 supabase_not_configured` e o portal operacional é bloqueado/redirecionado para a configuração; nenhum dado local é tratado como registro oficial.
- **Real com base configurada**: sessão Supabase via `@supabase/ssr`, claims verificadas por `auth.getClaims()` e membership ativo; workspaces consomem as API Routes.

## Autenticação e autorização

- `src/lib/supabase/school-access.ts` resolve acesso exclusivamente do JWT verificado e da linha canônica de `school_memberships`. Nomes de rota, query params, `user_metadata` e valores de papel vindos do cliente nunca concedem privilégios.
- Os nove papéis (`school_admin`, `secretary`, `coordinator`, `teacher`, `finance`, `librarian`, `operations`, `student`, `guardian`) estão definidos no SSOT `src/lib/school-domain.ts` e replicados em `LIVE_SCHOOL_ROLES`.
- A página de área compara o papel do membership com o papel esperado; divergência (fora `school_admin`) redireciona para `/acesso/negado`.

## Camada de API (App Router, server-only)

Todas as rotas validam tenant por slug, exigem configuração Supabase (503 caso contrário) e derivam o ator do membership. Respostas usam `Cache-Control: private, no-store`.

| Domínio | Rotas |
|---|---|
| Academic setup | `GET/POST /api/academic-setup` (anos, etapas, turmas, períodos), `POST .../stages/[stageId]/approve`, `POST .../years/[yearId]/open`, `GET/POST .../classes`, `GET/POST .../terms` |
| Enrollments | `GET/POST /api/enrollments` (confirmação transacional), `GET .../[enrollmentId]`, `GET/PUT .../requirements`, `GET .../[enrollmentId]/classes` (opções de turma), `GET/POST .../documents/[documentId]` (prévia assinada 60 s, revisão verify/reject) |
| Students | `GET/POST /api/students`, `GET .../[studentId]`, `PUT .../profile`, `POST .../guardians`, `GET .../documents/[documentId]`, `GET .../class-options`, `POST .../class-transfer`, `POST .../lifecycle` |
| Finance | `GET /api/finance` (overview canônico), `POST /api/finance/actions`, `GET/POST /api/finance/bank-reconciliation`, `GET /api/finance/options`, `GET/POST /api/finance/reversals` |
| Academic | `GET/POST /api/academic/attendance` (diário de frequência) |
| Auth | `POST /auth/signout` |

Serviços tipados em `src/lib/supabase/` (school-enrollment, school-enrollment-classes, school-enrollment-documents, school-students, school-student-records, school-finance, school-academic-setup, school-attendance), todos `server-only`.

## Fundação relacional (Postgres/Supabase)

- 24 migrations em `supabase/migrations/`, validadas em PGlite local: 61 tabelas públicas, RLS em 61/61, 114 políticas ativas, 85 funções/RPCs.
- Domínios cobertos: instituição, identidade e memberships, etapas/anos/períodos, turmas, disciplinas, estudantes, responsáveis, matrículas, documentos, histórico de turma, equipe, atribuições, horário, sessões de aula, diário, frequência, atividades, avaliações, notas, boletins, desenvolvimento infantil, contas a pagar/receber, caixa, conciliação, calendário, comunicação, biblioteca, patrimônio e manutenção.
- Escrita oficial sempre por RPC transacional; writes diretos autenticados em `students`, `school_contacts`, `student_guardians`, `attendance_records`, `lesson_sessions` e placements são bloqueados por RLS.
- Transações principais: `confirm_school_enrollment` (idempotente, bloqueio `FOR UPDATE`, checklist documental, responsável legal, capacidade, histórico datado de turma), transferência de turma, saída do estudante com fechamento financeiro, emissão/confirmação de cobrança, aprovação/liquidação de payables, importação idempotente de extrato e conciliação 1:1, estornos com aprovação segregada (autoaprovação negada), anulação de cobrança, ciclo de vida de contratos e versões futuras imutáveis de termos, chamada diária com trilha append-only, criação/aprovação de etapas e abertura atômica do ano letivo.
- Storage privado de documentos com limite, MIME allowlist e prévia assinada de 60 s; chaves tenant-scoped; acesso familiar somente a documentos verificados.
- Seed idempotente da escola e 13 etapas piloto (G2–G5 e 1º–9º ano), inativas até aprovação explícita da Direção.

## Workspaces operacionais conectados

- **Gestão/Direção**: `school-academic-setup.tsx` — anos, etapas, períodos, aprovação e abertura de ano via API.
- **Secretaria**: `secretariat-workspace` + `secretariat-enrollment-desk` (fila, requisitos, documentos, confirmação) e `student-registry`/`student-record-management` (perfis, responsáveis, documentos, histórico, movimentação).
- **Financeiro**: `school-finance-workspace` (overview canônico), transações/ações, conciliação bancária com importação CSV e estornos.
- **Docente**: diário de frequência autenticado (`school-attendance-workspace`).
- Em modo real, o navegador nunca calcula totais oficiais; tudo deriva das RPCs.

## Camada demonstrativa (browser)

- Next.js App Router, React e TypeScript; estado local via React e persistência opcional em `localStorage` no envelope canônico `pincelmagico-school-demo-v1` (coleções pedagógicas + seção `operations` com planos, recebimentos, períodos, disciplinas, avaliações, notas, turmas, estudantes, matrículas, frequência, documentos metadata-only e trilha de auditoria hash-chain local).
- Sincronização entre abas via evento `storage`; normalização e migração defensivas de snapshots antigos (testadas em `tests/portal-demo-state.test.mjs`).
- Aluno e Família leem o boletim demonstrativo; Docente lança avaliações/notas; comunicados/materiais/atividades/eventos filtrados por turma.
- Os dados são sintéticos e identificados visualmente como demonstração.

## Site institucional

Landing one-page em `src/app/[school]/school-home.tsx` com tema dedicado (`school-home-theme.css`): hero, destaques, seções A Escola (foto real da fachada, fonte Censo Escolar 2024/Inep), Ensino, Estrutura (imagens ilustrativas rotuladas), Vida Escolar/Inclusão, Portais (9 cards) e Contato. Acessibilidade: skip-link, `aria-*`, datas em `<time>`, foco gerenciado no menu mobile. Metadados OG/Twitter por escola em `generateMetadata`.

## Testes e validação

- `npm test`: 133 testes (domínio, permissões, persistência demo, auditoria local, documentos privados, matrícula demo).
- `npm run test:db`: validação de migrations em PGlite + 13 suítes RPC (finance overview/write/lifecycle/contract-terms, bank reconciliation, payment reversal, enrollment, academic calendar, student lifecycle/records, attendance workflow).
- `npm run test:e2e:school-enrollment`: E2E headless do fluxo de matrícula em modo demo.
- `npm run typecheck`, `npm run build`; workflow GitHub Actions "Validate site" executa testes, TypeScript e build em `main` e PRs.
- Detalhes das rodadas locais em `docs/LOCAL-VERIFICATION-2026-12-02.md`; evolução por etapa em `docs/ROADMAP.md`.

## Limites explícitos

- Nenhum projeto Supabase hospedado foi provisionado ou vinculado; nenhuma migration remota foi aplicada. Todo o banco foi validado apenas em PGlite local.
- Sem dados reais de estudantes, responsáveis ou profissionais em qualquer camada. A camada demonstrativa continua aberta e não é área privada.
- Nenhuma integração bancária real, PIX, adquirente, nota fiscal, recibo fiscal, histórico escolar oficial ou documento assinado. Estornos e conciliação são transacionais no banco, mas não ligados a provedor externo.
- Crédos pedagógicos (aprovação, recuperação, frequência mínima, fórmulas oficiais), lista documental oficial, calendário e regras financeiras dependem de aprovação da direção; nada foi presumido no código.
- A autorização TypeScript é política de domínio para testes e interface; a aplicação real valida sessão no servidor e reforça leituras/escritas com RLS.

## Princípios

1. Manter o frontend utilizável e apresentável sem exigir infraestrutura.
2. Separar claramente dados demonstrativos de informações institucionais confirmadas.
3. Derivar autorização apenas de sessão verificada + membership; nunca de rotas ou metadata do cliente.
4. Escrita oficial exclusivamente por RPC transacional com auditoria; o navegador não calcula totais oficiais.
5. Não conectar banco remoto, inserir dados reais nem publicar sem autorização explícita.

## Pendências para operação real

1. Provisionar o projeto Supabase exclusivo da escola; inserir credenciais protegidas.
2. Aplicar as 24 migrations no projeto dedicado e homologar Auth, RLS e Storage com usuários de teste.
3. Homologar os nove perfis e os fluxos (matrícula, frequência, financeiro, contratos, conciliação) com a direção.
4. Integrar upload privado, auditoria server-side persistente e notificações.
5. Integrar provedor de pagamentos e conciliação externa quando aprovado.

## Fora do escopo atual

Multi-tenancy com cadastro de outras escolas, diretório público, marketplace e aplicativos nativos.
