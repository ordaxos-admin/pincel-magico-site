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
- [x] Portal do Docente: turmas demonstrativas, atividades, acompanhamento, comunicados, agenda escolar e publicação de materiais.
- [x] Publicação de atividades e materiais vinculada à turma selecionada.
- [x] Portal do Aluno: materiais e eventos filtrados pela turma demonstrativa e calendário com prazos e eventos coletivos.
- [x] Dados de demonstração compartilhados no navegador por localStorage e sincronizados entre abas.
- [x] Migração dos materiais antigos sem turma para a turma demonstrativa padrão.
- [x] Avisos explícitos de que os dados são fictícios e não oficiais.
- [x] Links de acesso aos portais incluídos no site institucional.
- [x] Workflow GitHub Actions configurado para testes, TypeScript e build em pushes na main e pull requests.
- [x] Seis testes unitários adicionados para normalização, migração, turmas inválidas e entradas malformadas.
- [ ] Execução aprovada do workflow na versão atual de main (ainda sem resultado confirmado).

### Histórico de validação

A base anterior, no commit `1d39160`, havia passado por 24 testes, TypeScript e build local. Essa validação antecede as alterações recentes e não deve ser usada como aprovação da versão atual. Os novos cinco testes e o build da versão atual dependem da execução do workflow.

## Próxima evolução do frontend

1. Confirmar a execução do workflow na versão atual e corrigir qualquer falha de teste, TypeScript ou build.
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
