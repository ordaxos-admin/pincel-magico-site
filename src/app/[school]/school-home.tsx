import "../school-home-theme.css";
import SchoolHomeEnhancements from "./school-home-enhancements";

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
            <a className="social social-insta" href="https://www.instagram.com/_magicopincel/" target="_blank" rel="noopener noreferrer" aria-label="Instagram do Centro Educacional Pincel Mágico">
              <Icon name="camera" /> @_magicopincel
            </a>
          </div>
        </div>
      </div>

      <header className="school-header">
        <div className="wrap nav">
          <a className="brand" href="#inicio" aria-label="Centro Educacional Pincel Mágico — início">
            <img
              className="brand-logo"
              src={asset("logo-pincel-magico.webp")}
              alt="Centro Educacional Pincel Mágico — Aprender hoje. Construir o amanhã."
              width="240"
              height="94"
            />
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
              <span className="hero-kicker">MATRÍCULAS ABERTAS · 2027</span>
              <h1 id="hero-title">Educação que <span className="hero-highlight">inspira</span>, <span className="hero-highlight">inclui</span> e <span className="hero-highlight">transforma</span>.</h1>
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
                <div className="stat-item"><strong>8</strong><span>salas climatizadas</span></div>
                <div className="stat-item"><strong>3</strong><span>salas acessíveis</span></div>
                <div className="stat-item"><strong>5</strong><span>computadores para alunos</span></div>
                <div className="stat-item"><strong>1º–9º</strong><span>Ensino Fundamental</span></div>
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
                <div>
                  <h3>Educação Infantil</h3>
                  <p>A partir do G2: descobertas, convivência, brincadeiras e experiências que apoiam o desenvolvimento na infância.</p>
                  <div className="learning-range">G2 · G3 · G4 · G5 (2 a 5 anos)</div>
                </div>
              </article>
              <article className="learning-card">
                <span className="learning-icon" aria-hidden="true">📚</span>
                <div>
                  <h3>Ensino Fundamental</h3>
                  <p>Do 1º ao 9º ano: aprendizagem e construção de conhecimentos ao longo dos anos iniciais e finais.</p>
                  <div className="learning-range">1º ao 9º ano (6 a 14 anos)</div>
                </div>
              </article>
            </div>
            <p className="learning-note">Para confirmar faixas etárias, organização das turmas, horários e proposta pedagógica, converse diretamente com a escola.</p>
          </div>
        </section>

        <section className="structure-section" id="estrutura" aria-labelledby="structure-title">
          <div className="wrap">
            <div className="section-heading">
              <span className="eyebrow">ESPAÇOS DE APRENDIZAGEM</span>
              <h2 id="structure-title">Nossa estrutura</h2>
              <p>Conheça alguns dos ambientes registrados nas informações públicas da instituição.</p>
            </div>
            <div className="structure-grid">
              <figure><img src={asset("sala-climatizada.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de uma sala de aula climatizada; não é fotografia documental da escola" /><figcaption>Salas climatizadas</figcaption></figure>
              <figure><img src={asset("sala-leitura.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de uma sala de leitura; não é fotografia documental da escola" /><figcaption>Sala de leitura</figcaption></figure>
              <figure><img src={asset("quadra-coberta.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de uma quadra coberta; não é fotografia documental da escola" /><figcaption>Quadra coberta</figcaption></figure>
              <figure><img src={asset("laboratorio-informatica.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de um laboratório de informática; não é fotografia documental da escola" /><figcaption>Laboratório de informática</figcaption></figure>
              <figure className="structure-pool">
                <div className="structure-pool-visual">
                  <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="5.5" r="3.5"/>
                    <path d="M3 22s0-5 9-5 9 5 9 5"/>
                    <path d="M2 20c2-1 4-1 6 0s4 1 6 0 4-1 6 0"/>
                  </svg>
                </div>
                <figcaption>Piscina</figcaption>
              </figure>
            </div>
            <p className="structure-note">As imagens dos ambientes internos e das atividades são ilustrativas; a fachada é fotografia da escola. A instituição também apresenta <strong>piscina</strong> em sua estrutura — confirme com a direção condições e horários de uso. Os demais indicadores seguem o cadastro do Censo Escolar 2024.</p>
          </div>
        </section>

        <section className="community-section" id="vida-escolar" aria-label="Vida escolar e inclusão">
          <div className="wrap community-grid">
            <article className="life-card">
              <div className="life-card-image">
                <img src={asset("atividade-arraia.png")} width="1200" height="900" loading="lazy" decoding="async" alt="Imagem ilustrativa de crianças em atividade cultural escolar" />
              </div>
              <div className="life-card-content">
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
              <div className="inclusion-badges">
                <span className="inclusion-badge">3 salas acessíveis</span>
                <span className="inclusion-badge">Recursos de acessibilidade</span>
              </div>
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
              <a className="portal-mini" href="/pincelmagico/portal/gestao">
                <span className="portal-mini-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M11 9h2"/></svg></span>
                <div><strong>Direção e Gestão</strong><span>Indicadores, equipe, estrutura e gestão administrativa.</span></div>
              </a>
              <a className="portal-mini" href="/pincelmagico/portal/secretaria">
                <span className="portal-mini-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M9 13h6 M9 17h6 M9 9h1"/></svg></span>
                <div><strong>Secretaria Escolar</strong><span>Matrículas, estudantes, documentos e atendimento.</span></div>
              </a>
              <a className="portal-mini" href="/pincelmagico/portal/coordenacao">
                <span className="portal-mini-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z M6 12v5c3 3 9 3 12 0v-5"/></svg></span>
                <div><strong>Coordenação Pedagógica</strong><span>Turmas, frequência, planos e acompanhamento pedagógico.</span></div>
              </a>
              <a className="portal-mini" href="/pincelmagico/portal/responsavel">
                <span className="portal-mini-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>
                <div><strong>Área da Família</strong><span>Rotina escolar, informações e comunicação com a escola.</span></div>
              </a>
              <a className="portal-mini" href="/pincelmagico/portal/financeiro">
                <span className="portal-mini-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1v22 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span>
                <div><strong>Financeiro Escolar</strong><span>Lançamentos e recebimentos em ambiente demonstrativo.</span></div>
              </a>
              <a className="portal-mini" href="/pincelmagico/portal/biblioteca">
                <span className="portal-mini-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></span>
                <div><strong>Biblioteca</strong><span>Acervo e controle demonstrativo de empréstimos.</span></div>
              </a>
              <a className="portal-mini" href="/pincelmagico/portal/operacoes">
                <span className="portal-mini-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg></span>
                <div><strong>Operações e Infraestrutura</strong><span>Patrimônio, equipamentos e manutenção.</span></div>
              </a>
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
            <img
              className="footer-logo"
              src={asset("logo-pincel-magico.webp")}
              alt="Centro Educacional Pincel Mágico — Aprender hoje. Construir o amanhã."
              width="240"
              height="94"
              loading="lazy"
              decoding="async"
            />
          </div>
          <div className="footer-col">Fale conosco<small><Icon name="chat" className="footer-icon" /> <a href="tel:+557132406239">(71) 3240-6239</a></small></div>
          <div className="footer-col">Endereço<small><Icon name="pin" className="footer-icon" /> Rua Antonino Casaes, 270<br />Chapada do Rio Vermelho, Salvador - BA</small></div>
          <div className="footer-col">Redes<small><a href="https://www.instagram.com/_magicopincel/" target="_blank" rel="noopener noreferrer"><Icon name="camera" className="footer-icon" /> Instagram</a></small></div>
        </div>
        <div className="wrap demo-note">Endereço e telefone conforme cadastro escolar do Censo 2024; confirme os dados antes de visitar. A fachada é fotografia da escola; as imagens dos ambientes internos e atividades são ilustrativas.</div>
      </footer>
      <SchoolHomeEnhancements />
      
      {/* Structured data for SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "School",
                "@id": "https://www.pincelmagico.com.br/pincelmagico#organization",
                "name": "Centro Educacional Pincel Mágico",
                "alternateName": "Pincel Mágico",
                "url": "https://www.pincelmagico.com.br/pincelmagico",
                "logo": {
                  "@type": "ImageObject",
                  "url": "https://www.pincelmagico.com.br/assets/logo-pincel-magico.webp",
                  "width": 240,
                  "height": 94
                },
                "image": {
                  "@type": "ImageObject",
                  "url": "https://www.pincelmagico.com.br/assets/fachada-escola.png",
                  "width": 1050,
                  "height": 700
                },
                "description": "Educação Infantil a partir do G2 e Ensino Fundamental do 1º ao 9º ano, em Chapada do Rio Vermelho, Salvador, Bahia.",
                "telephone": "+55-71-3240-6239",
                "address": {
                  "@type": "PostalAddress",
                  "streetAddress": "Rua Antonino Casaes, 270",
                  "addressLocality": "Salvador",
                  "addressRegion": "BA",
                  "addressCountry": "BR",
                  "postalCode": "41301-325"
                },
                "geo": {
                  "@type": "GeoCoordinates",
                  "latitude": "-12.9977",
                  "longitude": "-38.4648"
                },
                "sameAs": [
                  "https://www.instagram.com/_magicopincel/"
                ],
                "areaServed": {
                  "@type": "City",
                  "name": "Salvador",
                  "containedIn": {
                    "@type": "State",
                    "name": "Bahia"
                  }
                },
                "educationalLevel": ["Educação Infantil", "Ensino Fundamental"],
                "hasOfferCatalog": {
                  "@type": "OfferCatalog",
                  "name": "Níveis de ensino oferecidos",
                  "itemListElement": [
                    {
                      "@type": "Offer",
                      "itemOffered": {
                        "@type": "EducationalOccupationalProgram",
                        "name": "Educação Infantil",
                        "description": "A partir do G2 (2 anos)"
                      }
                    },
                    {
                      "@type": "Offer",
                      "itemOffered": {
                        "@type": "EducationalOccupationalProgram",
                        "name": "Ensino Fundamental",
                        "description": "Do 1º ao 9º ano"
                      }
                    }
                  ]
                }
              },
              {
                "@type": "WebSite",
                "@id": "https://www.pincelmagico.com.br/pincelmagico#website",
                "url": "https://www.pincelmagico.com.br/pincelmagico",
                "name": "Centro Educacional Pincel Mágico",
                "publisher": {
                  "@id": "https://www.pincelmagico.com.br/pincelmagico#organization"
                },
                "inLanguage": "pt-BR"
              },
              {
                "@type": "WebPage",
                "@id": "https://www.pincelmagico.com.br/pincelmagico#webpage",
                "url": "https://www.pincelmagico.com.br/pincelmagico",
                "name": "Centro Educacional Pincel Mágico — Educação que inspira, inclui e transforma",
                "isPartOf": {
                  "@id": "https://www.pincelmagico.com.br/pincelmagico#website"
                },
                "about": {
                  "@id": "https://www.pincelmagico.com.br/pincelmagico#organization"
                },
                "description": "Educação Infantil a partir do G2 e Ensino Fundamental do 1º ao 9º ano, em Chapada do Rio Vermelho, Salvador, Bahia.",
                "inLanguage": "pt-BR"
              },
              {
                "@type": "BreadcrumbList",
                "@id": "https://www.pincelmagico.com.br/pincelmagico#breadcrumb",
                "itemListElement": [
                  {
                    "@type": "ListItem",
                    "position": 1,
                    "name": "Início",
                    "item": "https://www.pincelmagico.com.br/"
                  },
                  {
                    "@type": "ListItem",
                    "position": 2,
                    "name": "Pincel Mágico",
                    "item": "https://www.pincelmagico.com.br/pincelmagico"
                  }
                ]
              }
            ]
          })
        }}
      />
    </div>
  );
}
