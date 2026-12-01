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
- [x] Portal do Aluno: atividades, busca, marcar atividade concluída, comunicados, calendário e materiais.
- [x] Portal do Docente: turmas demonstrativas, atividades, comunicados e formulários de publicação.
- [x] Dados de demonstração compartilhados no navegador por localStorage.
- [x] Avisos explícitos de que os dados são fictícios e não oficiais.
- [x] Links de acesso aos portais incluídos no site institucional.
- [x] 24 testes automatizados aprovados na última execução.
- [x] TypeScript aprovado na última execução.
- [x] Build de produção aprovado na última execução.

## Próxima evolução do frontend

1. Refinar responsividade e fidelidade visual dos portais com base na apresentação.
2. Completar interações de calendário, materiais e estados vazios conforme feedback da direção.
3. Revisar conteúdo, nomenclaturas e fluxos reais com a escola, sem exigir dados pessoais para a demonstração.
4. Manter o escopo enxuto e não criar módulos que não serão apresentados ou utilizados.

## Fora do escopo desta etapa

- Login, autenticação e permissões reais.
- Backend, banco de dados ou integração com sistemas escolares.
- Dados reais de estudantes, responsáveis ou docentes.
- Multi-escola, SaaS, diretório público, marketplace.
- Financeiro, cobrança, pagamentos e aplicativos nativos.

## Separação entre demonstração e operação real

As rotas de portal são demonstrações abertas, sem privacidade ou segurança de produção. localStorage é apenas armazenamento local do navegador e não constitui backend. Antes de usar dados reais ou disponibilizar serviços escolares, será necessário um projeto separado de autenticação, persistência, autorização, auditoria e LGPD.
