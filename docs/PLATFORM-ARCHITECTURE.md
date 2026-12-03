# Arquitetura — Pincel Mágico

## Propósito

Site institucional e protótipos frontend do Portal do Aluno e Portal do Docente para o Centro Educacional Pincel Mágico. Não é um SaaS multi-escola.

## Rotas atuais

- `/pincelmagico`: site institucional.
- `/pincelmagico/portal/aluno`: demonstração aberta do Portal do Aluno.
- `/pincelmagico/portal/docente`: demonstração aberta do Portal do Docente.
- `/pincelmagico/portal/gestao`, `/secretaria`, `/coordenacao`, `/responsavel`, `/financeiro`, `/biblioteca` e `/operacoes`: espaços demonstrativos por setor.
- `/`: não lista escolas.
- As rotas de portal validam o segmento `[school]` contra o registro ativo; slugs desconhecidos retornam `notFound`.

## Implementação demonstrativa

- Next.js App Router, React e TypeScript.
- Componentes compartilhados dos portais pedagógicos e operacionais, com variação por perfil demonstrativo.
- Estado local via React e persistência opcional em `localStorage`.
- As duas áreas leem o mesmo conjunto de dados demonstrativos no navegador, permitindo visualizar no Portal do Aluno atividades, comunicados, materiais e eventos criados no Portal do Docente.
- Atividades e materiais são associados à turma selecionada pelo docente; comunicados podem ser destinados a uma turma específica ou a todas as turmas.
- O aluno do 3º ano A recebe apenas comunicados, materiais e eventos destinados à sua turma ou a todas as turmas.
- A sincronização entre abas usa o evento `storage`; a escrita feita em cada aba continua atualizando seu próprio estado React.
- Materiais persistidos no formato anterior são normalizados durante a leitura inicial e a sincronização, atribuindo a turma demonstrativa padrão aos registros antigos sem turma.
- Comunicados antigos sem público são migrados como "Todas as turmas"; públicos desconhecidos também recebem esse padrão para não ocultar avisos já salvos.
- Atividades e eventos são normalizados ao restaurar ou sincronizar dados do navegador; registros incompletos e datas/horários inválidos são descartados, tarefas sem turma são associadas à turma demonstrativa padrão e eventos com público desconhecido ficam disponíveis para todas as turmas.
- Os dados iniciais são sintéticos e ficam identificados visualmente como demonstração.
- Formulários, busca, navegação, marcação de atividades, visualização de materiais e restauração do estado de exemplo funcionam no frontend.
- O calendário do aluno usa elementos `<time>` com data completa (dia, mês e ano), mantendo uma referência acessível quando há eventos e prazos de meses diferentes.
- Ações repetidas em listas têm nomes acessíveis contextualizados pelo item; a confirmação de salvamento usa uma região de status anunciável.
- Testes unitários da normalização estão em `tests/portal-demo-state.test.mjs`; o workflow `Validate site` executa testes, TypeScript e build para `main` e pull requests.

## Limites explícitos

- Não há autenticação, backend, API, banco de dados ou sincronização entre dispositivos.
- As rotas demonstrativas são abertas; não são áreas privadas nem seguras para dados reais.
- localStorage pode ser editado ou apagado pelo usuário e não é fonte oficial de dados.
- Não inserir dados pessoais reais de crianças, responsáveis ou profissionais.
- Não apresentar nomes, turmas, atividades, comunicados ou datas fictícias como informações fornecidas pela escola.
- A demonstração não envia comunicados, não atribui atividades a turmas reais e não registra entregas escolares.

## Princípios

1. Manter o frontend utilizável e apresentável sem exigir infraestrutura.
2. Separar claramente dados demonstrativos de informações institucionais confirmadas.
3. Preservar uma única implementação compartilhada quando os fluxos forem equivalentes; diferenciar apenas o que muda entre aluno e docente.
4. Não adicionar funcionalidades ou módulos sem valor demonstrável para a escola.
5. Não conectar banco remoto nem fazer deploy sem autorização explícita.

## Evolução futura — somente se solicitada

Se a escola decidir transformar o protótipo em serviço operacional, será necessário especificar backend, identidade, persistência, autorização por registro, auditoria, proteção de arquivos e requisitos LGPD. Isso não é pré-requisito para a demonstração atual e não deve bloquear a evolução do frontend.

## Fora do escopo atual

Multi-tenancy, cadastro de outras escolas, diretório público, marketplace, financeiro, pagamentos e aplicativos nativos.

## Nove ambientes demonstrativos

Aluno, Docente, Direção/Gestão, Secretaria, Coordenação Pedagógica, Família/Responsável, Financeiro, Biblioteca e Operações/Infraestrutura. O modelo de autorização no código diferencia nove papéis operacionais e escopos por turma/estudante.
A autorização TypeScript é uma política de domínio para testes e interface. A aplicação real deve validar sessão no servidor e reforçar todas as leituras/escritas com RLS no banco. Não existe projeto Supabase dedicado Pincel Mágico configurado neste repositório; não reutilizar projetos de outros produtos.

### Envelope versionado e migração

A chave ativa é pincelmagico-school-demo-v1. Os snapshots antigos de Portal e Operações são somente entradas de migração; após gravar e verificar o envelope canônico, são removidos. Atividades e comunicados passam a ser coleções comuns da escola. Na colisão de IDs, o registro do portal pedagógico prevalece; registros operacionais com IDs próprios são preservados sem duplicar os seeds.
O contrato único de tipos e papéis está em src/lib/school-domain.ts; os valores iniciais estão em src/lib/school-demo-defaults.mjs; a serialização, migração e escrita parcial ficam em src/lib/school-demo-store.mjs.

### Núcleo acadêmico e financeiro demonstrativo

As coleções acadêmicas e financeiras pertencem à seção `operations` do mesmo envelope canônico. Não existe outra chave de armazenamento para mensalidades, avaliações ou boletins.

- Mensalidades: planos recorrentes associados ao estudante, competência mensal, valor, desconto/bolsa, dia de vencimento e situação. A geração é idempotente por plano e competência e ajusta vencimentos ao último dia do mês.
- Recebimentos: lançamentos parciais ou integrais, saldo calculado, histórico por cobrança e rejeição de pagamento acima do saldo. O registro é demonstrativo; não há integração bancária, PIX, adquirente ou conciliação.
- Períodos letivos: cadastro de ano, intervalo e rótulo do bimestre/trimestre/semestre.
- Avaliações e notas: avaliação vinculada à disciplina, turma e período; nota de 0 a 10 por estudante e avaliação. Atualizar uma nota reutiliza o mesmo registro.
- Boletim: médias por disciplina e média geral ponderadas pelo peso das avaliações; avaliações sem nota aparecem como pendências, sem média inventada. Não há regra de aprovação/reprovação configurada porque a escola ainda não validou seus critérios.
- O Portal do Docente apresenta avaliações/notas; o Portal do Aluno apresenta seu boletim demonstrativo; Família/Responsável consulta apenas o perfil fictício vinculado neste protótipo.

A lógica pura e testável está em src/lib/school-academic-finance.mjs. O painel reutilizável é src/app/[school]/school-academic-finance-panel.tsx. Os novos dados são inicializados no envelope canônico e persistidos pela mesma função de escrita parcial.

### Limites de operação

Os módulos atuais continuam locais no navegador e usam perfis/dados fictícios. Não emitem boleto bancário, nota fiscal, recibo fiscal, cobrança real, histórico escolar oficial ou documento assinado. Antes de usar dados reais, é obrigatório integrar sessão de servidor, autorização por registro e RLS, auditoria e armazenamento protegido. As médias são cálculos de demonstração; aprovação, recuperação, conselho, frequência mínima e fórmulas oficiais dependem de política aprovada pela direção.

### Registro escolar, matrícula, frequência e entregas

As entidades continuam na mesma seção `operations` do snapshot `pincelmagico-school-demo-v1`:

- Turmas possuem ID estável, etapa, ano letivo, turno, sala, capacidade e estado. A criação rejeita IDs duplicados e nome repetido no mesmo ano. A inativação é bloqueada enquanto existirem estudantes ativos vinculados.
- Estudantes, matrículas, avaliações, materiais e atividades armazenam o ID da turma quando criado; `className` é preservado para compatibilidade de registros anteriores.
- Disciplinas possuem ID, etapa, carga horária semanal e estado. Uma disciplina inativa deixa de ser escolhida em novas avaliações/atividades, mas permanece referenciável pelo histórico.
- A matrícula percorre pré-matrícula, análise, recebimento de documentos, conferência e efetivação. O contador/checklist exige os documentos previstos, a turma deve estar ativa e respeitar capacidade; a efetivação cria um estudante com `enrollmentId` e grava `studentId`/data de confirmação na matrícula. Registros antigos com campo textual como `2 de 4` continuam legíveis.
- Frequência possui uma marcação por estudante/data, vinculada à turma: presente, falta, falta justificada ou atraso. Corrigir a mesma data atualiza a marcação; datas diferentes permanecem no histórico. A chamada diária parte da lista de estudantes ativos da turma.
- A atividade publicada é compartilhada com a turma; a entrega é individual por `taskId + studentId`, com status pendente, entregue, atrasada ou corrigida, data e feedback. Um estudante não altera a entrega de outro. O acompanhamento docente é calculado a partir do roster e das entregas individuais.

As regras puras e testáveis de cadastro/registro ficam em `src/lib/school-registry.mjs`; a tela da chamada diária em `src/app/[school]/school-attendance-panel.tsx`. Esses fluxos são demonstrações locais. O checklist documental não armazena arquivos: envio, validação, retenção e acesso privado a documentos ainda exigem backend e storage protegido.

## Fundacao relacional e transicao para operacao real (02/12/2026)

A fundacao relacional foi iniciada em `supabase/migrations`, com dez migrations geradas pela Supabase CLI. O modelo cobre instituicao, identidade e memberships, etapas, anos e periodos, turmas, disciplinas, estudantes, responsaveis, matriculas, documentos, historico de turma, equipe, atribuicoes, horario, sessoes de aula, diario, frequencia, atividades, avaliacoes, notas, boletins, desenvolvimento infantil, financeiro a receber/a pagar, caixa, conciliacao, calendario, comunicacao, biblioteca, patrimonio e manutencao.

O SSOT operacional pretendido e Postgres no projeto Supabase dedicado a escola. O store `localStorage` continua existindo exclusivamente para a demonstracao com dados ficticios; nao pode ser usado como persistencia de aplicacao autenticada.

- SSR usa `@supabase/ssr` e valida claims por `auth.getClaims()`.
- `school_memberships` e a autoridade para papel ativo; URL e `user_metadata` nao concedem privilegios.
- RLS esta habilitado nas 57 tabelas publicas das migrations, com politicas por escola, vinculo familiar, estudante e turma atribuida.
- O modo demonstrativo e somente desenvolvimento, ativado por `npm run dev:demo`.
- Sem configuracao Supabase, o portal operacional e bloqueado; com identidade valida mas modulo ainda nao integrado, a tela declara o estado de integracao.
- Operacoes financeiras de emitir cobranca, aprovar despesa, confirmar recebimento e liquidar conta a pagar sao RPCs transacionais locais; ainda nao estao ligadas ao frontend ou a um provedor bancario.

O Postgres embutido valida as dez migrations, 57 tabelas, 117 politicas e os fluxos de recebimento/baixa em isolamento. Isso nao equivale a validar um Supabase hospedado.

### Limites

Nao existe projeto Supabase dedicado vinculado. Nenhuma migration foi aplicada em banco hospedado. Storage privado, escrita de auditoria server-side, integracao dos repositorios aos portais, provedor de pagamento, conciliacao bancaria e homologacao real continuam pendentes. Nao usar dados reais ate esses itens serem concluidos e aprovados.

## Transacao de matricula no banco (02/12/2026)

A migration `20261202151007_school_enrollment_transactions.sql` adiciona a RPC `confirm_school_enrollment`. A funcao so aceita Direcao/Secretaria com membership ativo e e idempotente.

1. Bloqueia o protocolo e a turma com `FOR UPDATE` e confirma que protocolo, etapa, ano letivo e turma pertencem a mesma escola.
2. Exige que a Direcao tenha configurado `school_settings.enrollment.required_document_types`. A lista oficial nao e presumida nem semeada.
3. Confere que cada tipo documental exigido possui documento em estado `verified`.
4. Confere a existencia de pelo menos um contato ativo marcado como responsavel legal.
5. Cria um estudante ou valida o estudante existente; divergencia de nome ou data de nascimento bloqueia a rematricula.
6. Confere capacidade no intervalo do ano letivo sob bloqueio da turma.
7. Encerra o vinculo de turma anterior, cria o novo vinculo e preserva o historico datado.
8. Converte contatos do protocolo em vinculos de responsaveis, transferindo somente documentos verificados para o cadastro permanente.
9. Confirma o protocolo na mesma transacao. Repetir a chamada retorna o mesmo estudante, sem duplicacao.

O teste PGlite cobre nove cenarios, incluindo documento ausente, lotacao, falta de responsavel legal, rematricula, historico de turma, retry e bloqueio do papel Financeiro. A RPC ainda nao foi ligada ao formulario da Secretaria, porque o Supabase dedicado nao foi provisionado; o fluxo de interface continua demonstrativo/local.
