# Arquitetura — Pincel Mágico

## Propósito

Site institucional e protótipos frontend do Portal do Aluno e Portal do Docente para o Centro Educacional Pincel Mágico. Não é um SaaS multi-escola.

## Rotas atuais

- `/pincelmagico`: site institucional.
- `/pincelmagico/portal/aluno`: demonstração aberta do Portal do Aluno.
- `/pincelmagico/portal/docente`: demonstração aberta do Portal do Docente.
- `/`: não lista escolas.

## Implementação demonstrativa

- Next.js App Router, React e TypeScript.
- Componente compartilhado de portal com variação de experiência por perfil demonstrativo.
- Estado local via React e persistência opcional em `localStorage`.
- As duas áreas leem o mesmo conjunto de dados demonstrativos no navegador, permitindo visualizar no Portal do Aluno atividades e comunicados criados no Portal do Docente.
- Os dados iniciais são sintéticos e ficam identificados visualmente como demonstração.
- Formulários, busca, navegação, marcação de atividades e restauração do estado de exemplo funcionam no frontend.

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
