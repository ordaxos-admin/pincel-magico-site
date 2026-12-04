import "../school-home-theme.css";
import SchoolHomeEnhancements from "./school-home-enhancements";
import { Icon, type IconName } from "@/components/icon";
import { SCHOOL_ADDRESS_LINE, SCHOOL_MAPS_URL, SCHOOL_MAPS_EMBED_URL, SCHOOL_WAZE_URL, SCHOOL_PROFILE } from "@/lib/school-profile";
import { PORTAL_AREAS, portalAreaHref } from "@/lib/portal-areas";

const asset = (name: string) => `/assets/${name}`;

const PHONE_DISPLAY = SCHOOL_PROFILE.phone.display;
const PHONE_HREF = SCHOOL_PROFILE.phone.href;
const INSTAGRAM = SCHOOL_PROFILE.instagram.url;
const ADDRESS_LINE = SCHOOL_ADDRESS_LINE;
const MAPS_URL = SCHOOL_MAPS_URL;
const Ico = Icon;

const NAV = [
  { href: "#escola", label: "A Escola" },
  { href: "#ensino", label: "Ensino" },
  { href: "#estrutura", label: "Estrutura" },
  { href: "#vida-escolar", label: "Vida escolar" },
  { href: "#portais", label: "Portais" },
  { href: "#contato", label: "Contato" },
];

const HIGHLIGHTS: { icon: IconName; title: string; detail: string }[] = [
  { icon: "child", title: "Educação Infantil", detail: "A partir do G2" },
  { icon: "book", title: "Ensino Fundamental", detail: "1º ao 9º ano" },
  { icon: "snow", title: "Salas climatizadas", detail: "8 salas em uso" },
  { icon: "reading", title: "Sala de leitura", detail: "Hábito de ler" },
  { icon: "monitor", title: "Informática", detail: "Laboratório próprio" },
  { icon: "court", title: "Quadra coberta", detail: "Esporte e lazer" },
];

const STRUCTURE = [
  { src: "sala-climatizada.png", title: "Salas climatizadas", alt: "Imagem ilustrativa de uma sala de aula climatizada" },
  { src: "sala-leitura.png", title: "Sala de leitura", alt: "Imagem ilustrativa de uma sala de leitura" },
  { src: "quadra-coberta.png", title: "Quadra coberta", alt: "Imagem ilustrativa de uma quadra coberta" },
  { src: "laboratorio-informatica.png", title: "Laboratório de informática", alt: "Imagem ilustrativa de um laboratório de informática" },
];

const FEATURED_AREAS = PORTAL_AREAS.filter((area) => area.featured);
const OTHER_AREAS = PORTAL_AREAS.filter((area) => !area.featured);

export default function SchoolHome() {
  return (
    <div className="pm-site">
      <a className="pm-skip" href="#conteudo">Pular para o conteúdo</a>

      {/* Faixa institucional */}
      <div className="pm-topbar">
        <div className="pm-wrap pm-topbar-inner">
          <span className="pm-topbar-item">
            <Ico name="pin" size={15} /> {ADDRESS_LINE}
          </span>
          <div className="pm-topbar-links">
            <a href={PHONE_HREF}><Ico name="phone" size={15} /> {PHONE_DISPLAY}</a>
            <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer">
              <Ico name="instagram" size={15} /> {SCHOOL_PROFILE.instagram.handle}
            </a>
          </div>
        </div>
      </div>

      {/* Cabeçalho */}
      <header className="pm-header">
        <div className="pm-wrap pm-header-inner">
          <a className="pm-brand" href="#inicio" aria-label="Centro Educacional Pincel Mágico, voltar ao início">
            <img
              src={SCHOOL_PROFILE.logo.src}
              alt={SCHOOL_PROFILE.name}
              width="240"
              height="94"
            />
          </a>

          <nav className="pm-nav" aria-label="Navegação principal">
            {NAV.map((item) => (
              <a key={item.href} href={item.href}>{item.label}</a>
            ))}
          </nav>

          <a className="pm-btn pm-btn-red pm-header-cta" href="#contato">Fale com a escola</a>

          <details className="pm-menu">
            <summary aria-label="Abrir menu">
              <Ico name="menu" className="pm-menu-open" />
              <Ico name="close" className="pm-menu-close" />
            </summary>
            <div className="pm-menu-panel">
              <nav aria-label="Navegação móvel">
                {NAV.map((item) => (
                  <a key={item.href} href={item.href}>{item.label}</a>
                ))}
              </nav>
              <a className="pm-btn pm-btn-red pm-btn-block" href={PHONE_HREF}>
                <Ico name="phone" size={18} /> Ligar {PHONE_DISPLAY}
              </a>
            </div>
          </details>
        </div>
      </header>

      <main id="conteudo" tabIndex={-1}>
        {/* Hero */}
        <section className="pm-hero" id="inicio" aria-labelledby="hero-title">
          <div className="pm-hero-media">
            <img
              src={asset("hero-fardamento.png")}
              alt="Alunos do Pincel Mágico sorrindo em sala de aula, com o fardamento da escola"
              width="1536"
              height="1024"
              fetchPriority="high"
            />
          </div>
          <div className="pm-wrap pm-hero-inner">
            <div className="pm-hero-copy">
              <span className="pm-kicker"><span className="pm-dot" aria-hidden="true" /> Matrículas abertas · 2027</span>
              <h1 id="hero-title">
                Educação que <em>inspira</em>, <em>inclui</em> e <em>transforma</em>.
              </h1>
              <p>
                Uma jornada de descobertas com cuidado, respeito e criatividade, no bairro de
                Chapada do Rio Vermelho, em Salvador.
              </p>
              <div className="pm-hero-actions">
                <a className="pm-btn pm-btn-yellow" href="#contato">
                  Consultar vagas <Ico name="arrow" size={18} />
                </a>
                <a className="pm-btn pm-btn-ghost" href={PHONE_HREF}>
                  <Ico name="phone" size={18} /> {PHONE_DISPLAY}
                </a>
              </div>
              <ul className="pm-hero-facts" aria-label="Etapas de ensino">
                <li><Ico name="check" size={16} /> Educação Infantil a partir do G2</li>
                <li><Ico name="check" size={16} /> Ensino Fundamental do 1º ao 9º ano</li>
              </ul>
            </div>
          </div>
          <div className="pm-collar" aria-hidden="true" />
        </section>

        {/* Destaques */}
        <section className="pm-highlights" aria-label="Destaques da escola">
          <ul className="pm-wrap pm-highlight-list">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title}>
                <span className="pm-highlight-icon"><Ico name={h.icon} /></span>
                <span>
                  <strong>{h.title}</strong>
                  <small>{h.detail}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* A escola */}
        <section className="pm-section" id="escola" aria-labelledby="about-title">
          <div className="pm-wrap pm-about">
            <figure className="pm-about-media">
              <img
                src={asset("fachada-escola.png")}
                width="1050"
                height="700"
                loading="lazy"
                decoding="async"
                alt="Fachada do Centro Educacional Pincel Mágico, em branco e vermelho, com o portão de entrada"
              />
              <figcaption>Nossa fachada, nossas cores</figcaption>
            </figure>
            <div className="pm-about-copy">
              <span className="pm-eyebrow">Conheça a escola</span>
              <h2 id="about-title">Um lugar para crescer com carinho e criatividade</h2>
              <p>
                Escola particular em Chapada do Rio Vermelho, Salvador, com Educação Infantil a partir
                do G2 e Ensino Fundamental do 1º ao 9º ano.
              </p>
              <p>
                No Censo Escolar 2024, a instituição declarou salas climatizadas, salas acessíveis,
                computadores para estudantes, sala de leitura, laboratório de informática e quadra coberta.
              </p>
              <dl className="pm-stats">
                <div><dt>salas climatizadas</dt><dd>8</dd></div>
                <div><dt>salas acessíveis</dt><dd>3</dd></div>
                <div><dt>computadores para alunos</dt><dd>5</dd></div>
                <div><dt>Ensino Fundamental</dt><dd>1º–9º</dd></div>
              </dl>
              <p className="pm-source">
                Fonte: Censo Escolar 2024 (Inep), via{" "}
                <a href={SCHOOL_PROFILE.censusSource.url} target="_blank" rel="noopener noreferrer">{SCHOOL_PROFILE.censusSource.label}</a>.
                Confirme as informações atuais com a escola.
              </p>
            </div>
          </div>
        </section>

        {/* Etapas de ensino */}
        <section className="pm-section pm-section-cream" id="ensino" aria-labelledby="learning-title">
          <div className="pm-wrap">
            <header className="pm-heading">
              <span className="pm-eyebrow">Etapas de ensino</span>
              <h2 id="learning-title">Uma jornada de aprendizagem</h2>
              <p>Da primeira infância aos anos finais do Ensino Fundamental, cada etapa tem seu tempo de descoberta.</p>
            </header>
            <div className="pm-stages">
              <article className="pm-stage">
                <span className="pm-stage-icon pm-stage-icon-yellow"><Ico name="palette" size={28} /></span>
                <h3>Educação Infantil</h3>
                <p>Descobertas, convivência, brincadeiras e experiências que apoiam o desenvolvimento na infância.</p>
                <ul className="pm-chips" aria-label="Turmas">
                  <li>A partir do G2</li>
                  <li>Pré-escola</li>
                </ul>
              </article>
              <article className="pm-stage">
                <span className="pm-stage-icon pm-stage-icon-red"><Ico name="cap" size={28} /></span>
                <h3>Ensino Fundamental</h3>
                <p>Aprendizagem e construção de conhecimentos ao longo dos anos iniciais e finais.</p>
                <ul className="pm-chips" aria-label="Anos">
                  <li>Anos iniciais · 1º ao 5º</li>
                  <li>Anos finais · 6º ao 9º</li>
                </ul>
              </article>
            </div>
            <p className="pm-footnote">Para confirmar turmas, horários e proposta pedagógica, fale diretamente com a escola.</p>
          </div>
        </section>

        {/* Estrutura */}
        <section className="pm-section" id="estrutura" aria-labelledby="structure-title">
          <div className="pm-wrap">
            <header className="pm-heading">
              <span className="pm-eyebrow">Espaços de aprendizagem</span>
              <h2 id="structure-title">Nossa estrutura</h2>
              <p>Ambientes pensados para aprender, conviver e brincar com conforto.</p>
            </header>
            <div className="pm-gallery">
              {STRUCTURE.map((s) => (
                <figure key={s.src}>
                  <img src={asset(s.src)} width="761" height="507" loading="lazy" decoding="async" alt={s.alt} />
                  <figcaption>{s.title}</figcaption>
                </figure>
              ))}
            </div>
            <div className="pm-pool">
              <span className="pm-pool-icon"><Ico name="pool" size={28} /></span>
              <div>
                <strong>Também temos piscina</strong>
                <span>Consulte com a direção as condições e os horários de uso.</span>
              </div>
            </div>
            <p className="pm-footnote">
              Imagens dos ambientes internos ilustrativas; a fachada é fotografia da escola.
            </p>
          </div>
        </section>

        {/* Vida escolar e inclusão */}
        <section className="pm-section pm-section-tight" id="vida-escolar" aria-label="Vida escolar e inclusão">
          <div className="pm-wrap pm-life">
            <article className="pm-life-card">
              <img src={asset("atividade-arraia.png")} width="1200" height="900" loading="lazy" decoding="async" alt="Imagem ilustrativa de crianças em festa junina escolar" />
              <div className="pm-life-copy">
                <span className="pm-eyebrow pm-eyebrow-yellow">Nossa comunidade</span>
                <h2>Aprender também é viver experiências</h2>
                <p>Projetos, festas e momentos de convivência fazem parte da jornada escolar. Consulte a equipe sobre o calendário da escola.</p>
                <a className="pm-link-light" href="#contato">Falar com a escola <Ico name="arrow" size={18} /></a>
              </div>
            </article>
            <article className="pm-inclusion">
              <span className="pm-inclusion-icon"><Ico name="access" size={28} /></span>
              <span className="pm-eyebrow">Acolhimento</span>
              <h2>Inclusão e acessibilidade</h2>
              <p>O Censo Escolar 2024 registra recursos de acessibilidade e salas de aula acessíveis declaradas pela instituição.</p>
              <ul className="pm-chips pm-chips-white">
                <li>3 salas acessíveis</li>
                <li>Recursos de acessibilidade</li>
              </ul>
            </article>
          </div>
        </section>

        {/* Portais */}
        <section className="pm-section pm-section-cream" id="portais" aria-labelledby="portal-title">
          <div className="pm-wrap">
            <header className="pm-heading pm-heading-left">
              <span className="pm-eyebrow">Comunidade escolar</span>
              <h2 id="portal-title">Portais da escola</h2>
              <p>Ambientes digitais para alunos, docentes, famílias e equipe escolar.</p>
            </header>
            <div className="pm-portals">
              {FEATURED_AREAS.map((area, index) => (
                <a key={area.slug} className={`pm-portal ${index === 0 ? "pm-portal-red" : "pm-portal-navy"}`} href={portalAreaHref(SCHOOL_PROFILE.slug, area.slug)}>
                  <span className="pm-portal-icon"><Ico name={area.icon} size={26} /></span>
                  <strong>{area.name}</strong>
                  <span>{area.summary}</span>
                  <em>Acessar demonstração <Ico name="arrow" size={18} /></em>
                </a>
              ))}
            </div>
            <h3 className="pm-subtitle">Outras áreas da escola</h3>
            <div className="pm-areas">
              {OTHER_AREAS.map((area) => (
                <a key={area.slug} className="pm-area" href={portalAreaHref(SCHOOL_PROFILE.slug, area.slug)}>
                  <span className="pm-area-icon"><Ico name={area.icon} /></span>
                  <span className="pm-area-text">
                    <strong>{area.name}</strong>
                    <small>{area.summary}</small>
                  </span>
                </a>
              ))}
            </div>
            <a className="pm-btn pm-btn-red pm-portal-all" href={`/${SCHOOL_PROFILE.slug}/portal`}>
              Ver todas as áreas do portal <Ico name="arrow" size={18} />
            </a>
            <p className="pm-footnote pm-footnote-left">
              Protótipos para apresentação e validação com a direção: ainda sem autenticação e sem registros oficiais.
              Não utilize dados reais de alunos.
            </p>
          </div>
        </section>

        {/* Contato */}
        <section className="pm-section" id="contato" aria-labelledby="contact-title">
          <div className="pm-wrap">
            <div className="pm-contact">
              <div className="pm-contact-copy">
                <span className="pm-eyebrow pm-eyebrow-yellow">Matrículas 2027</span>
                <h2 id="contact-title">Vamos conversar sobre a vida escolar do seu filho?</h2>
                <p>Fale com a nossa equipe para consultar vagas, etapas de ensino, horários e orientações sobre matrículas.</p>
              </div>
              <div className="pm-contact-actions">
                <a className="pm-btn pm-btn-yellow pm-btn-lg" href={PHONE_HREF}>
                  <Ico name="phone" size={20} /> {PHONE_DISPLAY}
                </a>
                <a className="pm-btn pm-btn-ghost" href={MAPS_URL} target="_blank" rel="noopener noreferrer">
                  <Ico name="pin" size={18} /> Ver endereço e rota
                </a>
                <a className="pm-btn pm-btn-ghost" href={INSTAGRAM} target="_blank" rel="noopener noreferrer">
                  <Ico name="instagram" size={18} /> Instagram
                </a>
              </div>
            </div>
            <div className="pm-location" aria-labelledby="location-title">
              <div className="pm-location-copy">
                <span className="pm-eyebrow">Nossa localização</span>
                <h3 id="location-title">Venha conhecer o Pincel Mágico</h3>
                <p>Estamos na região da Chapada do Rio Vermelho, em Salvador. Consulte o mapa e escolha a melhor rota para chegar à escola.</p>
                <address className="pm-location-address">
                  <span><Ico name="pin" size={18} /> <strong>{SCHOOL_PROFILE.address.street}</strong></span>
                  <span>{SCHOOL_PROFILE.address.district}</span>
                  <span>{SCHOOL_PROFILE.address.city} - {SCHOOL_PROFILE.address.state}, {SCHOOL_PROFILE.address.postalCode}, Brasil</span>
                </address>
                <p className="pm-location-note">
                  Endereço e telefone conforme cadastros públicos da escola. Como esses registros podem ficar desatualizados, confirme as informações pelo telefone antes de se deslocar.
                </p>
                <div className="pm-location-actions">
                  <a className="pm-btn pm-btn-red" href={SCHOOL_MAPS_URL} target="_blank" rel="noopener noreferrer">
                    <Ico name="pin" size={18} /> Abrir no Google Maps
                  </a>
                  <a className="pm-btn pm-btn-outline" href={SCHOOL_WAZE_URL} target="_blank" rel="noopener noreferrer">
                    Abrir rota no Waze <Ico name="arrow" size={18} />
                  </a>
                </div>
              </div>
              <div className="pm-map-wrap">
                <iframe
                  src={SCHOOL_MAPS_EMBED_URL}
                  title="Mapa de localização do Centro Educacional Pincel Mágico"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
                <span className="pm-map-caption">Localização indicada pelo Google Maps</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Rodapé */}
      <footer className="pm-footer">
        <div className="pm-wrap pm-footer-grid">
          <div className="pm-footer-brand">
            <img
              src={SCHOOL_PROFILE.logo.src}
              alt={SCHOOL_PROFILE.name}
              width="240"
              height="94"
              loading="lazy"
              decoding="async"
            />
            <p>Educação Infantil e Ensino Fundamental em Chapada do Rio Vermelho, Salvador.</p>
          </div>
          <nav className="pm-footer-col" aria-label="Navegação do rodapé">
            <h2>Navegação</h2>
            {NAV.map((item) => (
              <a key={item.href} href={item.href}>{item.label}</a>
            ))}
            <a href={`/${SCHOOL_PROFILE.slug}/portal`}>Portal escolar</a>
          </nav>
          <div className="pm-footer-col">
            <h2>Contato</h2>
            <a href={PHONE_HREF}><Ico name="phone" size={16} /> {PHONE_DISPLAY}</a>
            <a href={MAPS_URL} target="_blank" rel="noopener noreferrer">
              <Ico name="pin" size={16} /> {SCHOOL_PROFILE.address.street}
            </a>
            <span className="pm-footer-muted">{SCHOOL_PROFILE.address.district}, {SCHOOL_PROFILE.address.city} - {SCHOOL_PROFILE.address.state}</span>
          </div>
          <div className="pm-footer-col">
            <h2>Redes</h2>
            <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer">
              <Ico name="instagram" size={16} /> {SCHOOL_PROFILE.instagram.handle}
            </a>
          </div>
        </div>
        <div className="pm-footer-bottom">
          <div className="pm-wrap pm-footer-bottom-inner">
            <span>© {new Date().getFullYear()} {SCHOOL_PROFILE.name}</span>
            <span>Dados de estrutura conforme o Censo Escolar 2024. Confirme endereço e telefone com a escola. Imagens internas ilustrativas.</span>
          </div>
        </div>
      </footer>

      <SchoolHomeEnhancements />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "School",
            name: SCHOOL_PROFILE.name,
            alternateName: SCHOOL_PROFILE.shortName,
            description: SCHOOL_PROFILE.description,
            telephone: SCHOOL_PROFILE.phone.international,
            hasMap: SCHOOL_MAPS_URL,
            address: {
              "@type": "PostalAddress",
              streetAddress: SCHOOL_PROFILE.address.street,
              addressLocality: SCHOOL_PROFILE.address.city,
              addressRegion: SCHOOL_PROFILE.address.state,
              postalCode: SCHOOL_PROFILE.address.postalCode,
              addressCountry: SCHOOL_PROFILE.address.country,
            },
            sameAs: [INSTAGRAM],
            educationalLevel: ["Educação Infantil", "Ensino Fundamental"],
          }),
        }}
      />
    </div>
  );
}
