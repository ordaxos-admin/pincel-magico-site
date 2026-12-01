# Arquitetura — Pincel Mágico

## Propósito

Site institucional e protótipos frontend do Portal do Aluno e Portal do Docente para o Centro Educacional Pincel Mágico. Não é um SaaS multi-escola.

## Rotas atuais

- `/pincelmagico`: site institucional.
- `/pincelmagico/portal/aluno`: demonstração aberta do Portal do Aluno.
- `/pincelmagico/portal/docente`: demonstração aberta do Portal do Docente.
- `/`: não lista escolas.
- As rotas de portal validam o segmento `[school]` contra o registro ativo; slugs desconhecidos retornam `notFound`.

## Implementação demonstrativa

- Next.js App Router, React e TypeScript.
- Componente compartilhado de portal com variação de experiência por perfil demonstrativo.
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
