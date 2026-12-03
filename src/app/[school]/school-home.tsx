import "../school-home-theme.css";

const asset = (name: string) => `/assets/${name}`;
const Icon = ({ name, className = "ui-icon" }: { name: string; className?: string }) => (
  <img className={className} src={asset(`icons/${name}.png`)} alt="" aria-hidden="true" />
);

export default function SchoolHome() {
  return (
    <div className="school-home">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>

      <div className="topbar">
        <div className="wrap">
          <div className="top-left">
            <Icon name="pin" />
            <span>Rua Antonino Casaes, 270 · Chapada do Rio Vermelho · Salvador - BA</span>
          </div>
          <div className="top-right">
            <a href="tel:+557132406239" aria-label="Ligar para a escola: (71) 3240-6239">
              <Icon name="chat" /> (71) 3240-6239
            </a>
            <a className="social" href="https://www.instagram.com/_magicopincel/" target="_blank" rel="noopener noreferrer" aria-label="Instagram do Centro Educacional Pincel Mágico">
              <Icon name="camera" />
            </a>
          </div>
        </div>
      </div>

      <header className="school-header">
        <div className="wrap nav">
          <a className="brand" href="#inicio" aria-label="Centro Educacional Pincel Mágico — início">
            <img className="brand-mascot" src={asset("mascote.png")} alt="" width="360" height="360" />
            <span className="brand-copy">
              <span className="brand-name"><small>Centro Educacional</small><b>Pincel</b> Mágico</span>
              <span className="brand-tag">Educando com amor,<br />respeito e criatividade!</span>
            </span>
          </a>

          <nav className="links" id="navlinks-desktop" aria-label="Navegação principal">
            <a href="#escola">A Escola</a>
            <a href="#ensino">Ensino</a>
            <a href="#estrutura">Estrutura</a>
            <a href="#vida-escolar">Vida escolar</a>
            <a href="#portais">Portais</a>
            <a href="#contato">Contato</a>
          </nav>

          <a className="cta nav-cta" href="#contato">Fale com a escola</a>
          <details className="mobile-nav">
            <summary className="menu" aria-label="Abrir navegação móvel" aria-controls="mobile-navlinks">
              <Icon name="menu" className="btn-icon" />
            </summary>
            <nav className="mobile-links" id="mobile-navlinks" aria-label="Navegação móvel">
              <a href="#escola">A Escola</a>
              <a href="#ensino">Ensino</a>
              <a href="#estrutura">Estrutura</a>
              <a href="#vida-escolar">Vida escolar</a>
              <a href="#portais">Portais</a>
              <a href="#contato">Contato</a>
            </nav>
          </details>
        </div>
      </header>

      <main id="conteudo" tabIndex={-1}>
        <section className="hero" id="inicio" aria-labelledby="hero-title">
          <div className="wrap hero-wrap">
            <div className="hero-copy">
              <span className="hero-kicker">EDUCAÇÃO INFANTIL A PARTIR DO G2 · 1º AO 9º ANO</span>
              <h1 id="hero-title">Educação que inspira, inclui e transforma.</h1>
              <p>Uma jornada de descobertas com cuidado, respeito e criatividade, em Chapada do Rio Vermelho, Salvador.</p>
              <div className="hero-actions">
                <a className="cta" href="#contato">Consultar vagas <Icon name="arrow" className="btn-icon" /></a>
                <a className="contact-pill" href="tel:+557132406239"><Icon name="chat" className="btn-icon" /> Falar com a escola</a>
              </div>
            </div>
          </div>
          <div className="hero-neckline" aria-hidden="true" />
        </section>

        <section className="highlights" aria-label="Destaques da escola">
          <div className="wrap highlight-grid">
            <div className="highlight"><span className="highlight-icon"><Icon name="children" /></span><strong>Educação Infantil <small>A partir do G2</small></strong></div>
            <div className="highlight"><span className="highlight-icon"><Icon name="books" /></span><strong>Ensino Fundamental <small>1º ao 9º ano</small></strong></div>
            <div className="highlight"><span className="highlight-icon"><Icon name="star" /></span><strong>8 salas climatizadas</strong></div>
            <div className="highlight"><span className="highlight-icon"><Icon name="book" /></span><strong>Sala de leitura</strong></div>
            <div className="highlight"><span className="highlight-icon"><Icon name="news" /></span><strong>Laboratório de informática</strong></div>
            <div className="highlight"><span className="highlight-icon"><Icon name="cap" /></span><strong>Quadra coberta</strong></div>
          </div>
        </section>

        <section className="about-section" id="escola" aria-labelledby="about-title">
          <div className="wrap about-layout">
            <div className="about-media">
              <img
                className="about-photo"
                src={asset("fachada-escola.png")}
                width="1050"
                height="700"
                loading="lazy"
                decoding="async"
                alt="Fachada do Centro Educacional Pincel Mágico, com revestimento branco e vermelho e portão de entrada"
              />
              <span className="photo-caption">Nossa fachada, nossas cores</span>
            </div>
            <div className="about-copy">
              <span className="eyebrow">CONHEÇA A ESCOLA</span>
              <h2 id="about-title">Um lugar para crescer com carinho e criatividade</h2>
              <p>Escola particular em Chapada do Rio Vermelho, Salvador, com Educação Infantil a partir do G2 e Ensino Fundamental do 1º ao 9º ano.</p>
              <p>No Censo Escolar 2024, a instituição declarou 8 salas em uso (todas climatizadas), 3 salas acessíveis, 5 computadores para estudantes, sala de leitura, laboratório de informática e quadra coberta. O registro descreve aquele ano e não confirma a disponibilidade atual.</p>
              <div className="school-stats">
                <div><strong>8</strong><span>salas climatizadas</span></div>
                <div><strong>3</strong><span>salas acessíveis</span></div>
                <div><strong>5</strong><span>computadores para alunos</span></div><div><strong>1º–9º</strong><span>Ensino Fundamental</span></div>
              </div>
              <p className="source-note">Fonte: Censo Escolar 2024 (Inep), reproduzido pelo <a href="https://escolaemdados.com.br/ba/salvador/centro-educacional-pincel-magico-29785626" target="_blank" rel="noopener noreferrer">Escola em Dados</a>. Cadastro histórico; confirme as informações atuais com a escola.</p>
            </div>
          </div>
        </section>

        <section className="learning-section" id="ensino" aria-labelledby="learning-title">
          <div className="wrap">
            <div className="section-heading">
              <span className="eyebrow">ETAPAS DE ENSINO</span>
              <h2 id="learning-title">Uma jornada de aprendizagem</h2>
              <p>Da primeira infância aos anos finais do Ensino Fundamental, cada etapa tem seu tempo de descoberta.</p>
            </div>
            <div className="learning-grid">
              <article className="learning-card">
                <span className="learning-icon" aria-hidden="true">🎨</span>
                <div><h3>Educação Infantil</h3><p>A partir do G2: descobertas, convivência, brincadeiras e experiências que apoiam o desenvolvimento na infância.</p></div>
              </article>
              <article className="learning-card">
                <span className="learning-icon" aria-hidden="true">📚</span>
                <div><h3>Ensino Fundamental</h3><p>Do 1º ao 9º ano: aprendizagem e construção de conhecimentos ao longo dos anos iniciais e finais.</p></div>
              </article>
            </div>
            <p className="learning-note">Para confirmar faixas etárias, organização das turmas, horários e proposta pedagógica, converse diretamente com a escola.</p>
          </div>
        </section>

        <section className="structure-section" id="estrutura" aria-labelledby="structure-title">
          <div className="wrap">
            <div className="section-heading">
              <span className="eyebrow">ESPAÇOS DE APRENDIZAGEM</span>
              <h2 id="structure-title">Estrutura para aprender e descobrir</h2>
              <p>Conheça alguns dos ambientes registrados nas informações públicas da instituição.</p>
            </div>
            <div className="structure-grid">
              <figure><img src={asset("sala-climatizada.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de uma sala de aula climatizada; não é fotografia documental da escola" /><figcaption>Salas climatizadas</figcaption></figure>
              <figure><img src={asset("sala-leitura.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de uma sala de leitura; não é fotografia documental da escola" /><figcaption>Sala de leitura</figcaption></figure>
              <figure><img src={asset("quadra-coberta.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de uma quadra coberta; não é fotografia documental da escola" /><figcaption>Quadra coberta</figcaption></figure>
              <figure><img src={asset("laboratorio-informatica.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de um laboratório de informática; não é fotografia documental da escola" /><figcaption>Laboratório de informática</figcaption></figure>
              <figure className="structure-pool"><div className="structure-pool-visual" role="img" aria-label="Ilustração gráfica de piscina">🏊</div><figcaption>Piscina</figcaption></figure>
            </div>
            <p className="structure-note">As imagens dos ambientes internos e das atividades são ilustrativas. A fachada é fotografia da escola. A piscina integra a estrutura apresentada pela instituição; confirme com a direção as condições e os horários de uso. Os demais indicadores seguem o cadastro do Censo Escolar 2024.</p>
          </div>
        </section>

        <section className="community-section" id="vida-escolar" aria-label="Vida escolar e inclusão">
          <div className="wrap community-grid">
            <article className="life-card">
              <img src={asset("atividade-arraia.png")} width="1200" height="900" loading="lazy" decoding="async" alt="Imagem ilustrativa de crianças em atividade cultural escolar" />
              <div>
                <span className="eyebrow">NOSSA COMUNIDADE</span>
                <h2>Aprender também é viver experiências</h2>
                <p>Projetos, atividades e momentos de convivência fazem parte da jornada escolar. Consulte a equipe sobre o calendário e as ações realizadas pela escola.</p>
                <a className="text-link" href="#contato">Falar com a escola <Icon name="arrow" className="btn-icon" /></a>
              </div>
            </article>
            <article className="inclusion-card">
              <span className="inclusion-icon" aria-hidden="true">♿</span>
              <span className="eyebrow">ACOLHIMENTO</span>
              <h2>Inclusão e acessibilidade</h2>
              <p>O Censo Escolar 2024 registra recursos de acessibilidade e três salas de aula acessíveis declaradas pela instituição. Consulte a escola sobre os recursos disponíveis atualmente.</p>
            </article>
          </div>
        </section>

        <section className="portal-section" id="portais" aria-labelledby="portal-title">
          <div className="wrap portal-wrap">
            <div className="portal-head">
              <span className="eyebrow">COMUNIDADE ESCOLAR</span>
              <h2 id="portal-title">Portais da escola</h2>
              <p>Ambientes digitais demonstrativos para alunos, docentes, famílias e equipe escolar.</p>
            </div>
            <div className="portal-featured">
              <a className="portal-card portal-student" href="/pincelmagico/portal/aluno">
                <strong>Portal do Aluno</strong>
                <span>Atividades, materiais, comunicados e calendário em uma experiência demonstrativa.</span>
                <em>Acessar demonstração <Icon name="arrow" className="ui-icon" /></em>
              </a>
              <a className="portal-card portal-teacher" href="/pincelmagico/portal/docente">
                <strong>Portal do Docente</strong>
                <span>Turmas, atividades e publicação de comunicados em uma experiência demonstrativa.</span>
                <em>Acessar demonstração <Icon name="arrow" className="ui-icon" /></em>
              </a>
            </div>
            <h3 className="portal-sub">Outras áreas da escola</h3>
            <div className="portal-grid">
              <a className="portal-mini" href="/pincelmagico/portal/gestao"><strong>Direção e Gestão</strong><span>Indicadores, equipe, estrutura e gestão administrativa.</span></a>
              <a className="portal-mini" href="/pincelmagico/portal/secretaria"><strong>Secretaria Escolar</strong><span>Matrículas, estudantes, documentos e atendimento.</span></a>
              <a className="portal-mini" href="/pincelmagico/portal/coordenacao"><strong>Coordenação Pedagógica</strong><span>Turmas, frequência, planos e acompanhamento pedagógico.</span></a>
              <a className="portal-mini" href="/pincelmagico/portal/responsavel"><strong>Área da Família</strong><span>Rotina escolar, informações e comunicação com a escola.</span></a>
              <a className="portal-mini" href="/pincelmagico/portal/financeiro"><strong>Financeiro Escolar</strong><span>Lançamentos e recebimentos em ambiente demonstrativo.</span></a>
              <a className="portal-mini" href="/pincelmagico/portal/biblioteca"><strong>Biblioteca</strong><span>Acervo e controle demonstrativo de empréstimos.</span></a>
              <a className="portal-mini" href="/pincelmagico/portal/operacoes"><strong>Operações e Infraestrutura</strong><span>Patrimônio, equipamentos e manutenção.</span></a>
            </div>
            <p className="portal-note">Os portais são protótipos preparados para apresentação e validação com a direção. Ainda não realizam autenticação nem registram operações oficiais; não utilize dados reais de alunos.</p>
          </div>
        </section>

        <section className="school-contact" id="contato" aria-labelledby="contact-title">
          <div className="wrap contact-panel">
            <div className="contact-copy">
              <span className="contact-eyebrow">FALE COM A NOSSA EQUIPE</span>
              <h2 id="contact-title">Vamos conversar sobre a vida escolar?</h2>
              <p>Entre em contato para consultar disponibilidade de vagas, etapas de ensino, horários e orientações sobre matrículas.</p>
            </div>
            <div className="contact-actions">
              <a className="contact-phone" href="tel:+557132406239"><Icon name="chat" className="btn-icon" /> (71) 3240-6239</a>
              <a className="contact-map" href="https://www.google.com/maps/search/?api=1&query=Rua+Antonino+Casaes%2C+270%2C+Chapada+do+Rio+Vermelho%2C+Salvador%2C+BA" target="_blank" rel="noopener noreferrer">Ver endereço e rota ↗</a>
              <small>Rua Antonino Casaes, 270 · Chapada do Rio Vermelho · Salvador - BA</small>
            </div>
          </div>
        </section>
      </main>

      <footer className="school-footer">
        <div className="footer-accent" aria-hidden="true" />
        <div className="wrap footer-grid">
          <div className="footer-brand">
            <img className="footer-mascot" src={asset("mascote.png")} alt="" width="360" height="360" />
            <span>Centro Educacional<br />Pincel Mágico<small>Educando com amor, respeito e criatividade!</small></span>
          </div>
          <div className="footer-col">Fale conosco<small><Icon name="chat" className="footer-icon" /> <a href="tel:+557132406239">(71) 3240-6239</a></small></div>
          <div className="footer-col">Endereço<small><Icon name="pin" className="footer-icon" /> Rua Antonino Casaes, 270<br />Chapada do Rio Vermelho, Salvador - BA</small></div>
          <div className="footer-col">Redes<small><a href="https://www.instagram.com/_magicopincel/" target="_blank" rel="noopener noreferrer"><Icon name="camera" className="footer-icon" /> Instagram</a></small></div>
        </div>
        <div className="wrap demo-note">Endereço e telefone conforme cadastro escolar do Censo 2024; confirme os dados antes de visitar. A fachada é fotografia da escola; as imagens dos ambientes internos e atividades são ilustrativas.</div>
      </footer>
    </div>
  );
}
