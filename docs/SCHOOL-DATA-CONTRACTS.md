# Contratos de dados escolares — Centro Educacional Pincel Mágico

Atualizado em 03/12/2026. Este documento separa o SSOT do protótipo local do modelo relacional destinado à operação real. A existência das migrations não significa que um projeto Supabase remoto já foi provisionado ou que dados escolares reais possam ser inseridos.

## Estado atual e fontes de verdade

### Protótipo local
- Chave: `pincelmagico-school-demo-v1`.
- Envelope `schemaVersion: 1`, com as coleções `school` e `operations`.
- É usado somente pela demonstração com dados fictícios em um navegador.
- Pode ser editado ou apagado pelo usuário e não sincroniza oficialmente vários dispositivos.
- Não é adequado para dados pessoais reais, pagamentos, matrícula oficial, frequência oficial ou boletins oficiais.

### Modelo relacional versionado
O futuro SSOT operacional será Postgres no projeto Supabase dedicado à escola. As migrations em `supabase/migrations` são a definição versionada das entidades, chaves estrangeiras, índices, políticas RLS e operações transacionais.

Nenhum projeto Supabase remoto foi selecionado ou vinculado nesta etapa. Não reutilizar projetos de outros produtos. Nenhuma migration foi aplicada em banco hospedado.

## Domínios canônicos

| Domínio | Entidades centrais | Fonte/relacionamento |
|---|---|---|
| Instituição e identidade | schools, profiles, school_memberships | school_id; user_id vem de auth.users |
| Organização | education_stages, academic_years, academic_terms, school_classes, subjects | IDs UUID e FKs compostas com school_id |
| Estudantes e famílias | students, school_contacts, student_guardians | um estudante pode ter vários responsáveis; permissões acadêmicas/financeiras são distintas |
| Secretaria | enrollments, enrollment_contacts, student_documents, student_class_enrollments | protocolo, documentos privados e histórico datado de turma |
| Equipe | staff_profiles, staff_class_assignments, staff_contracts, staff_absences | atribuições por período e turma |
| Pedagógico | class_subjects, timetable_slots, lesson_sessions, lesson_diary_entries | horário e diário vinculados à aula real |
| Frequência | attendance_records | uma marcação por estudante e sessão de aula |
| Atividades | assignments, assignment_submissions | uma entrega individual por atividade/estudante |
| Avaliação | grading_schemes, assessments, grade_entries | critérios configuráveis e notas por avaliação/estudante |
| Educação Infantil | student_development_records | registros descritivos; não são convertidos em nota numérica por padrão |
| Boletim | student_report_cards, report_card_subject_results | revisão publicada congelada; reabertura exige ator, data e justificativa |
| Financeiro | billing_plans, receivable_charges, payments, payment_allocations, reversals | saldo derivado de alocações confirmadas e estornos |
| Contas a pagar e caixa | vendors, payables, payable_payments, cash_accounts, cash_transactions | movimentos append-only e conciliação |
| Operação | school_calendar_events, school_communications, family_messages | publicação e destinatários rastreáveis |
| Biblioteca/infraestrutura | library_titles, library_copies, library_loans, school_assets, maintenance_tickets | exemplares, empréstimos, ativos e chamados |
| Segurança e configuração | school_settings, school_audit_events | parâmetros aprovados e trilha persistente |

Todas as entidades de negócio incluem `school_id`. As FKs compostas (`school_id, id`) impedem relações entre registros de escolas diferentes mesmo quando o UUID existe.

## Invariantes e regras de SSOT

1. UUID identifica cada entidade operacional. Nome, turma, matrícula, e-mail ou rótulo nunca substitui um ID como chave de relacionamento.
2. `school_id` participa de todas as relações de negócio e de todas as políticas RLS.
3. A pessoa autenticada é identificada por `auth.uid()`; o papel vem de `school_memberships` ativo, nunca da rota, query string ou `user_metadata`.
4. Aluno e responsável recebem apenas o próprio estudante ou estudantes explicitamente vinculados. A permissão acadêmica e a permissão financeira do responsável são independentes.
5. Docente e coordenação operam somente nas turmas atribuídas e dentro do intervalo de atribuição. Direção e secretaria têm escopos administrativos distintos.
6. A turma de um estudante mantém histórico por período. Mudança de turma encerra a relação anterior e cria uma nova; não apaga o histórico.
7. Frequência vincula-se à sessão de aula. Percentual por horas/minutos é derivado da carga planejada e ministrada, não de uma contagem solta de dias.
8. Educação Infantil usa registros descritivos de desenvolvimento. Regras numéricas e resultados do Ensino Fundamental dependem da política aprovada pela direção.
9. Boletim publicado é versão histórica. Correções exigem reabertura registrada e nova revisão.
10. Saldo financeiro é derivado de cobranças, recebimentos confirmados, alocações e estornos. Não é um valor livre editável em duas telas.
11. Movimentos de caixa e alocações são append-only. Correção é evento compensatório, nunca reescrita silenciosa.
12. Arquivos de estudantes e matrícula ficam em Storage privado; o banco guarda metadados, chave de objeto e hash, nunca bytes ou URL pública.
13. O frontend não é autoridade para autorização. Server-side auth e RLS são obrigatórios em toda leitura/escrita operacional.

## Migrations locais

A sequência atual contém 23 migrations versionadas em supabase/migrations, cobrindo instituição, identidade/RLS, secretaria e matrícula, cadastro e ciclo de vida do estudante, calendário e operação acadêmica, financeiro, conciliação bancária, estornos, ciclo de vida de cobranças/contratos e frequência institucional.

A validação local mais recente confirmou 23 migrations, 60 tabelas públicas, RLS habilitado em 60/60 e 113 políticas. O PGlite comprova a execução DDL, RLS e RPCs em PostgreSQL embutido; não substitui a homologação de Auth, Storage, sessões e políticas em uma instância Supabase hospedada.

## Autenticação e portais

- O cliente SSR usa `@supabase/ssr`.
- A sessão é validada por claims assinados (`auth.getClaims()`), não por dados de sessão controlados pelo cliente.
- `getSchoolMembership()` resolve a escola e a associação ativa pelo usuário autenticado.
- As rotas de portal não escolhem papel pelo segmento da URL.
- O modo de demonstração é habilitado somente em desenvolvimento com `SCHOOL_DEMO_MODE=true`, via `npm run dev:demo`; ele não pode ser ativado em produção.
- Sem configuração Supabase, o acesso operacional é bloqueado e encaminhado para a página de configuração.
- Com identidade válida mas módulo ainda não integrado à persistência, a página informa que o serviço está em integração. Não grava localStorage como se fosse dado oficial.

## Operações financeiras transacionais

As RPCs `issue_school_receivable_charge`, `approve_school_payable`, `confirm_school_payment` e `settle_school_payable` estão versionadas em `school_financial_transactions`. As implementações privadas:
- conferem usuário e papel ativo na escola;
- usam transações e bloqueio `FOR UPDATE` sobre os registros sensíveis;
- validam elegibilidade e saldo remanescente;
- impedem alocação maior que saldo;
- confirmam pagamento e gravam o fluxo de caixa na mesma transação.

Os fluxos de cobrança, recebimento, contas a pagar, caixa, importação/conciliação de extratos, solicitação/aprovação de estornos e ciclo de vida de cobranças/contratos já possuem RPCs transacionais, serviços server-side, rotas API e interface no workspace Financeiro. Isso descreve integração local versionada, não operação hospedada: sem Supabase institucional configurado, as rotas retornam 503 e nenhuma cobrança, PIX, boleto, cartão, conciliação ou pagamento real foi realizado. Provedores bancários e de pagamento ainda exigem integração e homologação próprias.

## Documentos e auditoria

O módulo local `school-private-documents.mjs` valida metadados, recibos, chaves privadas, MIME, tamanho e transições. A migration cria `student_documents` e RLS mantém acesso sensível restrito à direção/secretaria até aprovação de uma política de compartilhamento.

O módulo `school-audit-log.mjs` mantém uma cadeia SHA-256 demonstrativa em memória/localStorage. A migration cria `school_audit_events` append-only, mas a escrita server-side assinada ainda não está integrada. A cadeia local não é inviolável e não substitui auditoria persistente no servidor.

## Bloqueios para operação real

1. Selecionar/provisionar projeto Supabase exclusivo da escola e inserir apenas URL/chave pública em ambiente protegido.
2. Aplicar migrations somente depois de validar o destino e os limites de custo/backup; não foi feito nesta missão.
3. Testar Auth, RLS e Storage em instância dedicada com usuários de teste para cada perfil e escola.
4. Integrar repositórios server-side a cada módulo; substituir o store local em todos os fluxos de produção.
5. Integrar Storage privado, upload/scan, signed URLs e política de retenção.
6. Homologar os fluxos financeiros já implementados em Supabase dedicado e integrar provedores de pagamento/banco, emissão fiscal/recibos e contabilidade, sem executar transações reais antes da aprovação.
7. Integrar auditoria server-side e eventos transacionais.
8. Definir com a direção calendário, documentação, critérios pedagógicos, recuperação, aprovação e regras financeiras.
9. Homologar com dados fictícios, depois executar migração controlada e aprovada dos cadastros oficiais.

Até esses itens serem concluídos e homologados, a base relacional é uma fundação local versionada, e o produto permanece em protótipo/integração.

## Atualizacao de matricula e revisao de migrations (02/12/2026)

A sequencia local passou a ter 11 migrations; a contagem anterior de oito migrations neste documento esta superada. A migration mais recente e `20261202151007_school_enrollment_transactions.sql`.

O contrato exige que a escola configure `enrollment.required_document_types` em `school_settings` antes de confirmar matriculas. Isso evita inventar documentos obrigatorios. A confirmacao e uma RPC transacional, verifica responsavel legal, documentos verificados, capacidade, ano/etapa e identidade de estudante existente; cria os relacionamentos de estudante, familia e turma em uma unica transacao.

O comando `npm run test:db` passa a executar as validacoes de schema/RLS, financeiro e matricula. Resultado isolado dos testes de matricula: nove cenarios aprovados em PGlite. O projeto Supabase hospedado continua sem vinculo e nao recebeu migrations.

## API server-side de matricula e politica documental (02/12/2026)

Endpoints versionados na aplicacao:
- `GET /[school]/api/enrollments`: lista ate 100 protocolos em andamento, limitada a Direcao/Secretaria e a escola resolvida pelo membership ativo.
- `GET /[school]/api/enrollments/[enrollmentId]`: carrega o protocolo, documentos e contatos vinculados, sem cache.
- `POST /[school]/api/enrollments`: aceita apenas a acao `confirm` e encaminha a confirmacao para a RPC transacional.
- `GET /[school]/api/enrollments/requirements`: consulta se a politica documental esta configurada e quais tipos foram selecionados; Direcao e Secretaria podem ler.
- `PUT /[school]/api/enrollments/requirements`: configura a lista; somente a Direcao pode alterar.

A lista `enrollment.required_document_types` e uma configuracao explicita de `school_settings`. O sistema nao decide quais documentos sao obrigatorios. A Direcao seleciona somente tipos suportados; valores repetidos e desconhecidos sao recusados. Uma lista vazia e permitida apenas como decisao expressa da Direcao.

RLS agora tem uma politica dedicada para permitir que a Secretaria leia apenas essa chave, sem acesso geral a configuracoes internas. A alteracao continua restrita ao papel `school_admin`. Sem Supabase configurado, os endpoints retornam `503 supabase_not_configured`, em vez de apresentar dados ficticios.

## Classes compatible with an enrollment

`GET /[school]/api/enrollments/[enrollmentId]/classes` returns the active classes that match the enrollment's canonical academic year and education stage. Only active `school_admin` and `secretary` memberships may query it. The response includes class metadata, capacity, occupied seats, available spots and a `full` flag. Occupancy is derived from active dated placements overlapping the academic year and excludes the student's existing placement when re-enrolling. The endpoint is private/no-store; the confirmation RPC rechecks school, stage, year, capacity and date under row locks and remains authoritative.

## Enrollment document review and private preview

`GET /[school]/api/enrollments/[enrollmentId]/documents/[documentId]` checks the current school membership and returns a redirect to a 60-second signed URL from the private `school-private-documents` bucket. The object key is never sent to the browser. `POST` on the same route accepts only `verified` or `rejected`; rejection requires one of the allowlisted reasons (`illegible`, `wrong_document`, `expired`, `incomplete`, `other`). The update is scoped to school, enrollment and document and only transitions from `received`, recording the authenticated reviewer and timestamp. Concurrent/stale review attempts return a conflict. Direction and Secretariat are the only permitted roles.

## Academic configuration governance

Migration `20261202152300_school_stage_approval_and_setup.sql` makes the 13 seeded education stages inactive until explicit Direction approval. Approval records `approved_by` and `approved_at` and clears the pilot-only approval flag. Database triggers reject creation/activation of an active class and creation of a student placement when its education stage is not active and approved. This is an authoritative database guard, not just a UI restriction.

Direction-only endpoints:
- `GET /[school]/api/academic-setup`: stages, academic years and classes.
- `POST /[school]/api/academic-setup`: creates an academic year in `planned` state with explicit dates.
- `POST /[school]/api/academic-setup/stages/[stageId]/approve`: records explicit stage approval.
- `POST /[school]/api/academic-setup/classes`: creates an active class only under an approved stage and a planned/open academic year.

The Direction portal at `/[school]/portal/gestao` exposes the same workflow. Stage names are pilot labels and should be checked by the school before approval. No academic year dates or classes are seeded on behalf of the institution.

## Academic term calendar and year opening

Migration `20261202152500_school_academic_calendar_controls.sql` adds Direction-only transactional operations to create periods and open a planned academic year. Period types are `bimester`, `trimester`, `semester`, `annual` and `custom`; labels, dates and the number of periods are supplied by the school. Periods must fit inside the academic year and cannot overlap. An annual period is exclusive for that year. The year cannot open until at least one period is configured; the open operation locks the year, checks all periods and atomically changes the year and its planned periods to `open`.

Direction APIs:
- `POST /[school]/api/academic-setup/terms`: creates the next sequential period for a planned year.
- `POST /[school]/api/academic-setup/years/[yearId]/open`: validates and opens the planned year and all configured periods atomically.
- `GET /[school]/api/academic-setup`: now includes `academicTerms` alongside stages, years and classes.

The Direction page `/[school]/portal/gestao` provides the same year, period, stage-approval and class setup workflows. The service uses canonical database RPCs; period ordering, date overlap, tenant membership and role checks are enforced server-side/database-side.

## Student registry and class lifecycle

Migration `20261202153000_school_student_lifecycle.sql` keeps `students` and `student_class_enrollments` as the single institutional records. It adds operator and reason metadata to dated class placements (`started_by`, `ended_by`, `previous_placement_id`, `change_reason`, `end_reason`) and replaces the broad placement write policy with an authorized read policy. Initial placements still occur through the transactional enrollment-confirmation routine; subsequent class movements use `public.transfer_school_student_class`.

The transfer RPC is restricted to active `school_admin` and `secretary` memberships. It locks the student, current placement and target class; requires an active student, an active target class, an open target academic year, a school-approved stage and an effective date within that year; verifies target capacity for that date; closes the previous placement on the day before the new one starts; creates the next placement linked to its predecessor; and updates the student's current education stage in one transaction. A retry to the student's current class is idempotent. Direct authenticated insert/update on `student_class_enrollments` is blocked by RLS.

Student registry APIs, all school-tenant scoped and server-side membership checked:
- `GET /[school]/api/students?status=active|inactive|transferred|graduated|cancelled|all`: registry list with current class and primary guardian name.
- `GET /[school]/api/students/[studentId]`: canonical student record, linked guardians, student documents and dated class history.
- `GET /[school]/api/students/[studentId]/class-options?effectiveOn=YYYY-MM-DD`: open-year, approved-stage destination classes with date-aware capacity.
- `POST /[school]/api/students/[studentId]/class-transfer`: transactional class movement.
- `GET /[school]/api/students/[studentId]/documents/[documentId]`: 60-second private signed URL; storage object keys are not returned to the browser.

The authenticated Secretariat workspace now contains Matrículas and Estudantes. The student registry surfaces identity, guardians and document status, preserves the full dated class history and allows staff to transfer active students with an explicit date and reason. It does not create a second profile or a parallel local registry.

## Student identity, guardians and school departure lifecycle (02/12/2026)

Migration `20261202215500_school_student_records_and_guardians.sql` introduces three transactional RPCs: `update_school_student_profile`, `upsert_school_student_guardian` and `close_school_student_record`. It records the authenticated operator for profile, contact and guardian-link changes, and for student departures.

The direct authenticated write policies for students, school contacts and guardian links have been removed. Reads remain tenant- and relationship-scoped. Initial student creation remains inside enrollment confirmation; all later profile, guardian and departure mutations use the canonical RPCs.

`upsert_school_student_guardian` creates a new school contact or updates a shared canonical contact and links it to a student in one transaction. The partial unique index guarantees at most one active primary guardian. The RPC preserves at least one active legal guardian and one active primary guardian for every active student; attempts to remove the last one roll back. Updating contact identity also updates the same contact record wherever it is reused (for example, siblings).

`close_school_student_record` supports external transfer (`transferred`), withdrawal/inactivation (`inactive`), graduation (`graduated`) and cancellation (`cancelled`). It validates the status/reason pairing, date, operator and notes; closes the active dated class placement in the same transaction; records `left_at`, reason, notes and operator; and preserves the student identity, documents and full placement history. An identical retry is idempotent. Reactivation and reopening are intentionally not exposed by this workflow.

Migration `20261202223000_school_student_departure_financial_close.sql` extends the same transaction to end active and suspended `billing_plans`, recording before/after values, reason and actor in `billing_plan_changes`. Plans that began before the departure date receive that end date unless they already ended earlier; future-start plans are marked `ended` without violating their date constraints. Draft plans are left untouched. Previously issued or partially paid receivables, confirmed payments, allocations and reversals are not voided or deleted. A database trigger with a row lock rejects both new activation and reactivation of recurring plans for closed students, serializing that check against student departure.

New Secretariat APIs:
- `PUT /[school]/api/students/[studentId]/profile`: updates full name, preferred name and birth date.
- `POST /[school]/api/students/[studentId]/guardians`: creates/updates a school contact and its student relationship, flags and active/inactive status.
- `POST /[school]/api/students/[studentId]/lifecycle`: closes the school relationship with a typed status, date, reason and optional notes.

The individual student record now includes profile editing, responsible-person management and school departure controls. All three operations require the active `school_admin` or `secretary` membership for the same tenant. The API returns `503 supabase_not_configured` until the dedicated institutional Supabase is configured; the local UI does not create mock/official records.

PGlite validation covers 15 scenarios: profile and actor audit, validation, atomic contact/guardian creation, primary/legal guardian invariants, shared contact updates, Finance role denial, direct-write RLS denial, departure rules, atomic class closure, recurring billing termination and audit, receivable/payment/allocation/reversal preservation, closed-student billing reactivation denial, idempotency and conflict rejection.
## Finance overview read model (02/12/2026)

Migration `20261202224500_school_finance_overview_rpc.sql` adds `public.get_school_finance_overview(p_school_id)`. Its `SECURITY INVOKER` wrapper delegates to a fixed-search-path definer implementation that requires an authenticated active `school_admin` or `finance` membership in the exact tenant. Secretariat, guardians, students, unrelated tenants and anonymous sessions cannot read the overview.

The response is bounded and contains only the information needed by the Finance workspace: aggregate metrics, up to 250 billing plans and receivables, 150 payments, 200 payables, 100 cash accounts and 150 cash movements. Student and vendor data are limited to display names. Monthly contract value comes from active monthly plans; receivable balances come from `receivable_balances` (confirmed allocations less confirmed reversals); payable balances come from `payable_balances`; cash position comes from opening balances and the cash ledger after each account opening date. The browser does not derive official account balances.

`GET /[school]/api/finance` returns this model with `Cache-Control: private, no-store`. The production `/[school]/portal/financeiro` page now uses `SchoolFinanceWorkspace` and the server-side `school-finance.ts` service. This first integration is read-only: creating plans, issuing charges, confirming receipts, approving/settling payables and reconciling bank statements remain disabled until each operation has its own authorized transaction/API/UI workflow. With no institutional Supabase configuration, the API returns `503 supabase_not_configured`; it does not display demo records.

`scripts/test-school-finance-overview-rpc.mjs` covers metrics and list derivation, least-privilege access, management access, and cross-tenant denial. It runs in `npm run test:db` after all 23 migrations.

## Bank statement import and reconciliation (03/12/2026)

Migration `20261203014500_school_bank_reconciliation_workflows.sql` adds three RPCs:

- `public.import_school_bank_statement_lines(p_school_id, p_cash_account_id, p_lines)` accepts 1–1,000 structured statement lines for an active bank/payment-provider account. Each line requires a stable external identifier, ISO timestamp, description and signed non-zero amount; external reference is optional. The account/id tuple is idempotent. An identical retry skips existing rows, while reuse of an identifier with changed data aborts the entire batch.
- `public.match_school_bank_statement_line(p_school_id, p_statement_line_id, p_cash_transaction_id, p_note)` locks both records and checks tenant/account identity, positive=inflow/negative=outflow direction, exact amount and a maximum seven-calendar-day date difference. A statement line and cash transaction can each participate in only one append-only match. Repeated submission of the same pair returns the existing match.
- `public.get_school_bank_reconciliation(p_school_id, p_cash_account_id)` returns active bank accounts, up to 500 statement rows and up to 500 unmatched cashbook transactions, scoped to the caller's school and optional account.

All three RPCs require an active `school_admin` or `finance` membership. Direct insert policies remain absent for statement lines and reconciliation matches. Import does not create cashbook movements, and reconciliation never mutates or deletes cashbook records.

`GET/POST /[school]/api/finance/bank-reconciliation` exposes the read model, CSV import and one-to-one match actions. The Finance portal supports comma- or semicolon-delimited CSV files, quoted cells, BRL amounts and `DD/MM/YYYY` bank dates. When the CSV has no external line ID, a deterministic SHA-256 key is computed from date, timestamp, description, signed amount and external reference so the same exported file can be re-imported safely.

`scripts/test-school-bank-reconciliation-rpc.mjs` is part of `npm run test:db` and exercises nine scenarios with 27 assertions.

## Payment reversal requests and decisions (03/12/2026)

Migration `20261203021000_school_payment_reversal_workflows.sql` preserves the original payment and allocation rows and introduces an immutable decision ledger:

- `public.request_school_payment_reversal(p_school_id, p_payment_allocation_id, p_amount, p_reason)` is available to active Finance or Direction members. It locks the allocation, verifies the original receipt is confirmed, and reserves an amount not exceeding the allocation after confirmed reversals and other pending requests.
- `public.decide_school_payment_reversal(p_school_id, p_reversal_request_id, p_decision, p_decision_reason, p_cash_account_id)` is Direction-only and rejects self-approval. `approved` requires an active cash account; it atomically inserts a second confirmed reversal linked to the immutable request, a decision row, and an `outflow` cash transaction with source `refund`. `rejected` appends a rejection decision without changing the request row or the original payment and releases the reserved amount.
- `public.get_school_payment_reversal_overview(p_school_id)` returns available allocations, undecided requests and recent decisions for Finance/Direction within the exact tenant.

`payment_reversal_decisions` has RLS and authenticated SELECT-only access for Finance/Direction. All request/decision writes occur inside RPCs. Repeated identical decisions return the existing decision id; a different decision or cash account conflicts. The partial amount reservation is serialized by locking the payment allocation, preventing concurrent over-refunds.

`GET/POST /[school]/api/finance/reversals` powers the Finance portal. Finance can request returns; only Direction sees approval/rejection controls and must select the outgoing cash account when approving. The UI explicitly states that receipts and allocations are not deleted, and the cashbook records the refund as a separate outflow.

`scripts/test-school-payment-reversal-rpc.mjs` runs in `npm run test:db` and covers eight scenarios with 24 assertions.
## Finance charge voids and billing contract lifecycle (03/12/2026)

Migration 20261203033000_school_finance_charge_and_contract_lifecycle.sql completes two controlled workflows:

- public.void_school_receivable_charge(p_school_id, p_charge_id, p_reason) is available to Finance and Direction. It locks the charge, accepts only issued receivables, requires a reason of 10-500 characters, and refuses any charge that has ever received a payment allocation. A successful void stores voided_at and void_reason and appends a row to receivable_charge_events. The receipt, allocation and cash ledger are never edited or deleted; charges with a receipt history must use the separate reversal workflow.
- public.change_school_billing_plan_status(p_school_id, p_billing_plan_id, p_action, p_effective_on, p_reason) is Direction-only. It supports suspend, resume and end, validates the active-student rule on resume and prevents a second active monthly contract for the same student. Resume takes effect on the next full billing competence (or the current competence if performed on its first day); the monthly generator uses the latest immutable resume event and never backfills paused or partial competences. A contract end must start on the first day of a future billing month; the stored contract end is the prior day so that monthly generation excludes the ending competence.
- Each contract action appends before/after status and date values, effective date and reason to billing_plan_changes. Both contract history and charge events are append-only. Already-issued charges are preserved when a contract is suspended or ended.

The Finance actions API exposes void_charge and change_billing_plan_status; the workspace presents reason-required actions and shows contract status. The service enforces Finance versus Direction membership before invoking the database RPC. The API continues to return 503 supabase_not_configured until the dedicated school Supabase project is provisioned.

scripts/test-school-finance-lifecycle-rpc.mjs runs in npm run test:db. It verifies unpaid-only voiding, reason validation, Finance access, Direction-only contract changes, suspend/resume/end transitions, future competence boundaries, append-only histories and RLS. The Finance overview response marks hasPaymentHistory from the immutable payment allocation ledger. This is intentionally distinct from net amountPaid: a fully refunded charge still has receipt history and must not be offered for voiding. The field is required by the TypeScript mapper and the UI filters void eligibility from it, not from net balance. Integrated local validation: 23 migrations, 60/60 public tables with RLS and 113 policies; the lifecycle suite passes eleven scenarios with 27 assertions. No hosted migration was applied.

## Frequência institucional: chamada transacional, roster e histórico (03/12/2026)

Migrations 22 e 23 (20261203050000_school_attendance_transactions.sql e 20261203051000_school_attendance_workspace_read.sql) ligam a frequência a uma sessão de aula real, turma, componente curricular, profissional responsável, período aberto e roster datado.

- public.save_school_class_attendance grava a sessão e a chamada completa em uma única transação. Exige ano/período abertos, turma e componente ativos, atribuição válida de professor/coordenador/substituto e exatamente um registro para cada estudante com vínculo válido na turma e data.
- Sessão e retry são idempotentes. Duplicidade de estudante, roster incompleto, estudante de outra turma, minutos fora da duração e datas fora do período são rejeitados.
- Toda alteração após o primeiro salvamento exige motivo entre 10 e 500 caracteres. attendance_record_events registra ator, valores anterior/novo e data; histórico é append-only.
- attendance_records e lesson_sessions deixam de aceitar escrita direta por authenticated; a gravação oficial ocorre pela RPC transacional. RLS protege leitura do histórico por Direção e profissional atribuído.
- public.get_school_attendance_class_options e public.get_school_class_attendance_workspace retornam apenas turmas atribuídas e abertas para a data, período, componentes, profissionais, roster datado e sessões já registradas.

Integração server-side e portal:
- src/lib/supabase/school-attendance.ts resolve membership ativo, chama RPCs canônicas e valida/normaliza os recibos.
- GET /[school]/api/academic/attendance?date=YYYY-MM-DD lista turmas permitidas; GET com classId carrega o diário oficial da turma.
- POST /[school]/api/academic/attendance salva a chamada completa. school_id e papel vêm da sessão/membership; não são aceitos como autoridade do navegador.
- /[school]/portal/docente utiliza SchoolAttendanceWorkspace no modo autenticado. O modo demo permanece separado e continua usando dados fictícios.
- scripts/test-school-attendance-workflow-rpc.mjs cobre 9 cenários e 34 assertions, incluindo leitura de escopo, retry, correções, rollback, roster, least privilege e bloqueio de escrita direta.

Validação local integrada em 03/12/2026: 23 migrations, 60/60 tabelas públicas com RLS, 113 políticas; npm run test:db, 133 testes unitários e npm run typecheck aprovados. A build atual está sendo verificada em diretório isolado para preservar o .next usado pela prévia compartilhada.

A frequência continua não operacional em ambiente hospedado até provisionar e homologar o projeto Supabase dedicado da escola. Nenhum dado escolar real foi inserido e nenhuma migration remota foi aplicada.
## Effective-dated billing contract terms (03/12/2026)

Migration 20261203040000_school_finance_contract_term_versions.sql adds public.billing_plan_term_versions. The billing plan keeps one stable ID; the new table stores only complete future versions: description, monthly price, discount/scholarship, due day, effective competence, complete previous terms, reason, author and timestamp. Versions are first-of-month, future-dated, school-admin-only and append-only.

public.schedule_school_billing_plan_terms is the only write path. It locks the contract, validates the active monthly plan and the amount/discount/due-day/reason, rejects no-op and duplicate competence versions, and records the exact previous version. It refuses a change if any receivable row already exists for the requested or a later competence. A voided row still consumes that competence because its stable monthly reference cannot be reused; the UI does not suggest that voiding permits reissue. New versions must be appended in strictly increasing competence order, so a later amendment cannot be inserted behind a version already approved for a subsequent month.

public.generate_school_monthly_charges now resolves the latest term version effective on each competence. It applies the matching description, gross amount, discount and due day when the receivable is created. Existing issued receivables, allocations, receipts and cash movements are never changed. The Finance overview returns the currently effective terms plus the upcoming term versions. A contract scheduled to end in a future competence remains billable through the preceding competence.

The Finance actions API exposes schedule_billing_plan_terms. The Direction workspace lists scheduled amendments and allows an authorized operator to schedule a future description, amount, discount and due day with a reason. Finance and Secretariat cannot schedule amendments; Finance can read the approved term history. The institutional Supabase remains unconfigured, so no remote operation is enabled.

scripts/test-school-finance-contract-terms-rpc.mjs is part of npm run test:db. It covers role separation, two sequential term versions, complete before/after snapshots, invalid and duplicate dates, discount bounds, no-op rejection, blocking a pre-issued future charge, monthly generation across four competences, read-model exposure and immutable history. It passes eleven scenarios with 32 assertions.