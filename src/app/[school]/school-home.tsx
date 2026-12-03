"use client";

import { useEffect, useRef, useState } from "react";

const asset = (name: string) => `/assets/${name}`;
const Icon = ({ name, className = "ui-icon" }: { name: string; className?: string }) => (
  <img className={className} src={asset(`icons/${name}.png`)} alt="" />
);

export default function SchoolHome() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);
  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <div className="topbar">
        <div className="wrap">
          <div className="top-left"><Icon name="pin" /><span>Chapada do Rio Vermelho · Salvador - BA</span></div>
          <div className="top-right">
            <a href="tel:+557132406239" aria-label="Ligar para a escola: (71) 3240-6239"><Icon name="chat" /> (71) 3240-6239</a>
            <a className="social" href="https://www.instagram.com/_magicopincel/" aria-label="Instagram do Centro Educacional Pincel Mágico"><Icon name="camera" /></a>
          </div>
        </div>
      </div>
      <header>
        <div className="wrap nav">
          <a className="brand" href="#inicio">
            <img className="brand-mascot" src={asset("mascote.png")} alt="" />
            <span><span className="brand-name"><small>Centro Educacional</small><b>Pincel</b> Mágico</span><span className="brand-tag">Educando com amor,<br />respeito e criatividade!</span></span>
          </a>
          <nav className={menuOpen ? "links open" : "links"} id="navlinks" aria-label="Navegação principal">
            <a href="#inicio" onClick={closeMenu}>Início</a><a href="#escola" onClick={closeMenu}>A Escola</a><a href="#ensino" onClick={closeMenu}>Ensino</a><a href="#estrutura" onClick={closeMenu}>Nossa Estrutura</a><a href="#atividades" onClick={closeMenu}>Atividades</a><a href="#galeria" onClick={closeMenu}>Galeria</a><a href="#noticias" onClick={closeMenu}>Notícias</a><a href="#contato" onClick={closeMenu}>Contato</a>
          </nav>
          <a className="cta" href="#matriculas"><Icon name="cap" className="btn-icon" /> Matrículas</a>
          <button ref={menuButtonRef} className="menu" type="button" aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} aria-controls="navlinks" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" className="btn-icon" /></button>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <section className="hero" id="inicio">
          <div className="wrap"><div className="hero-copy">
            <h1>Educação que<br className="mobile-break" />{" "}<em>inspira, inclui<br className="mobile-break" />e transforma!</em></h1>
            <p>Da pré-escola ao 9º ano, uma jornada de descobertas com cuidado e criatividade.</p>
            <div className="hero-actions"><a className="cta" href="#matriculas"><Icon name="cap" className="btn-icon" /> Matrículas <Icon name="arrow" className="btn-icon" /></a><a className="contact-pill" href="tel:+557132406239"><Icon name="chat" className="btn-icon" /> Fale com a escola</a></div>
          </div></div>
          <div className="enroll-sticker"><Icon name="megaphone" className="sticker-icon" /><b>Matrículas</b><strong>Consulte<br />as vagas</strong></div>
        </section>
        <div className="quickbar"><div className="wrap">
          <div className="quick"><Icon name="book" className="quick-icon" /><span>Pré-escola</span></div>
          <div className="quick"><Icon name="books" className="quick-icon" /><span>Ensino<br className="mobile-break" />Fundamental<br /><small>1º ao 9º ano</small></span></div>
          <div className="quick"><Icon name="star" className="quick-icon" /><span>8 salas<br />climatizadas</span></div>
          <div className="quick"><Icon name="book" className="quick-icon" /><span>Sala de leitura</span></div>
          <div className="quick"><Icon name="news" className="quick-icon" /><span>Laboratório de<br />informática</span></div>
          <div className="quick"><Icon name="children" className="quick-icon" /><span>Quadra<br />coberta</span></div>
        </div></div>
        <section id="escola"><div className="wrap feature-grid">
          <article className="panel about-panel">
            <img className="about-photo" src={asset("fachada-escola.png")} width="1050" height="700" loading="lazy" decoding="async" alt="Fachada real do Centro Educacional Pincel Mágico, com revestimento branco e vermelho e portão de entrada" />
            <div className="about-text"><h2 className="section-title">Conheça a nossa escola</h2><p>Escola particular em Salvador, com Educação Infantil (pré-escola) e Ensino Fundamental, dos anos iniciais aos finais. No Censo Escolar 2024, a escola declarou 8 salas em uso, todas climatizadas, sala de leitura, laboratório de informática, quadra coberta, internet e recursos de acessibilidade.</p><a className="small-link" href="#estrutura">Conheça a estrutura <Icon name="arrow" className="btn-icon" /></a></div>
          </article>
          <article className="panel structure-panel" id="estrutura"><h2 className="section-title">Nossa Estrutura</h2><div className="structure-list" id="galeria">
            <figure><img src={asset("sala-climatizada.png")} width="761" height="507" loading="lazy" decoding="async" alt="Sala de aula ilustrativa; imagem conceitual, não é fotografia da escola" /><figcaption>8 salas climatizadas</figcaption></figure>
            <figure><img src={asset("sala-leitura.png")} width="761" height="507" loading="lazy" decoding="async" alt="Sala de leitura ilustrativa; imagem conceitual, não é fotografia da escola" /><figcaption>Sala de leitura</figcaption></figure>
            <figure><img src={asset("quadra-coberta.png")} width="761" height="507" loading="lazy" decoding="async" alt="Quadra coberta ilustrativa; imagem conceitual, não é fotografia da escola" /><figcaption>Quadra coberta</figcaption></figure>
            <figure><img src={asset("laboratorio-informatica.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de laboratório de informática; não é fotografia documental da escola" /><figcaption>Laboratório de informática</figcaption></figure>
          </div><p className="structure-note">O Censo Escolar 2024 também registra 5 computadores para alunos e 3 salas acessíveis. Diretórios escolares também mencionam piscina e pátio coberto; confirme a disponibilidade atual com a direção. As imagens dos ambientes acima são ilustrativas; a fotografia da fachada é da própria escola.</p></article>
        </div></section>
        <section className="learning" id="ensino" aria-labelledby="learning-title">
          <div className="wrap">
            <div className="center-head">
              <h2 id="learning-title">Uma jornada de aprendizagem</h2>
              <p>Conheça as etapas de ensino informadas pela escola e converse com a equipe para saber mais sobre cada etapa.</p>
            </div>
            <div className="learning-grid">
              <article className="learn-card">
                <span className="learn-icon" aria-hidden="true">🎨</span>
                <div><h3>Educação Infantil</h3><p>Pré-escola: uma etapa de descobertas, convivência, brincadeiras e desenvolvimento na infância.</p></div>
              </article>
              <article className="learn-card">
                <span className="learn-icon" aria-hidden="true">📚</span>
                <div><h3>Ensino Fundamental</h3><p>Do 1º ao 9º ano: uma trajetória de aprendizagem e construção de conhecimentos ao longo dos anos iniciais e finais.</p></div>
              </article>
            </div>
            <p className="learning-note">Para confirmar faixas etárias, organização das turmas, horários e proposta pedagógica, entre em contato diretamente com a escola.</p>
          </div>
        </section>
        <section id="atividades"><div className="wrap lower-grid">
          <article className="lower-card"><h2><Icon name="calendar" className="card-title-icon" /> Vida escolar</h2><img className="card-image" src={asset("atividade-arraia.png")} width="1200" height="900" loading="lazy" decoding="async" alt="Imagem ilustrativa de atividade escolar" /><p>Projetos, atividades e calendário são informações que a equipe da escola pode compartilhar diretamente com as famílias.</p><a className="small-link" href="#contato">Fale com a escola <Icon name="arrow" className="btn-icon" /></a></article>
          <article className="lower-card news" id="noticias"><h2><Icon name="news" className="card-title-icon" /> Informações para famílias</h2><img className="card-image" src={asset("sala-leitura.png")} width="761" height="507" loading="lazy" decoding="async" alt="Imagem ilustrativa de leitura" /><p>Consulte diretamente a escola sobre horários, calendário, etapas de ensino e disponibilidade de vagas.</p><a className="small-link" href="tel:+557132406239">Ligar para a escola <Icon name="arrow" className="btn-icon" /></a></article>
          <article className="lower-card values"><h2>Inclusão e acessibilidade</h2><p>O Censo Escolar 2024 registra rampas, corrimãos e guarda-corpos, além de três salas de aula acessíveis declaradas pela instituição.</p></article>
        </div></section>
      </main>
      <section className="school-contact" id="matriculas" aria-labelledby="contact-title">
        <div className="wrap contact-panel">
          <div className="contact-copy">
            <span className="contact-eyebrow">ESTAMOS AQUI PARA AJUDAR</span>
            <h2 id="contact-title">Vamos conversar sobre a vida escolar?</h2>
            <p>Entre em contato com a equipe do Centro Educacional Pincel Mágico para consultar vagas, etapas de ensino, horários e orientações sobre matrículas.</p>
          </div>
          <div className="contact-actions">
            <a className="contact-phone" href="tel:+557132406239"><Icon name="chat" className="btn-icon" /> (71) 3240-6239</a>
            <a className="contact-map" href="https://www.google.com/maps/search/?api=1&query=Rua+Antonino+Casaes%2C+270%2C+Chapada+do+Rio+Vermelho%2C+Salvador%2C+BA" target="_blank" rel="noopener noreferrer">Ver endereço e rota ↗</a>
            <small>Rua Antonino Casaes, 270 · Chapada do Rio Vermelho · Salvador - BA</small>
          </div>
        </div>
      </section>
      <section aria-label="Acesso aos portais da comunidade escolar">
        <div className="wrap" style={{ background: "#f0f6fc", borderRadius: 24, padding: "30px clamp(18px, 4vw, 42px)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 18 }}>
          <div style={{ gridColumn: "1 / -1" }}>
            <h2 className="section-title">Espaço da comunidade escolar</h2>
            <p style={{ margin: 0, color: "#5e6e86", fontSize: 14 }}>Conheça as áreas digitais preparadas para alunos e docentes.</p>
          </div>
          <a href="/pincelmagico/portal/aluno" style={{ display: "block", background: "#fff", borderRadius: 18, padding: 22, boxShadow: "0 8px 22px #052e7112" }}>
            <strong style={{ display: "block", fontSize: 19, color: "#0759b5", marginBottom: 8 }}>Portal do Aluno ↗</strong>
            <span style={{ display: "block", fontSize: 13, color: "#5e6e86" }}>Atividades, materiais, comunicados e calendário em uma experiência demonstrativa.</span>
          </a>
          <a href="/pincelmagico/portal/docente" style={{ display: "block", background: "#fff", borderRadius: 18, padding: 22, boxShadow: "0 8px 22px #052e7112" }}>
            <strong style={{ display: "block", fontSize: 19, color: "#0759b5", marginBottom: 8 }}>Portal do Docente ↗</strong>
            <span style={{ display: "block", fontSize: 13, color: "#5e6e86" }}>Turmas, atividades e publicação de comunicados em uma experiência demonstrativa.</span>
          </a>
          <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: 11, color: "#8a6a22" }}>Os portais são protótipos funcionais com dados fictícios, preparados para apresentação e validação com a direção.</p>
        </div>
      </section>
      <section aria-label="Acesso aos setores de gestão escolar">
        <div className="wrap" style={{ background: "#fff", border: "1px solid #e4edf7", borderRadius: 24, padding: "30px clamp(18px, 4vw, 42px)", marginTop: 24, marginBottom: 28 }}>
          <h2 className="section-title">Outras áreas da comunidade escolar</h2>
          <p style={{ color: "#5e6e86", fontSize: 14 }}>Ambientes demonstrativos para gestão, secretaria, coordenação e responsáveis.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
            <a href="/pincelmagico/portal/gestao" style={{ background: "#f5f8fc", borderRadius: 14, padding: 18 }}><strong>Direção e Gestão</strong><span style={{ display: "block", color: "#657990", fontSize: 12, marginTop: 7 }}>Indicadores, equipe, estrutura e gestão administrativa.</span></a>
            <a href="/pincelmagico/portal/secretaria" style={{ background: "#f5f8fc", borderRadius: 14, padding: 18 }}><strong>Secretaria Escolar</strong><span style={{ display: "block", color: "#657990", fontSize: 12, marginTop: 7 }}>Matrículas, estudantes, documentos e atendimento.</span></a>
            <a href="/pincelmagico/portal/coordenacao" style={{ background: "#f5f8fc", borderRadius: 14, padding: 18 }}><strong>Coordenação Pedagógica</strong><span style={{ display: "block", color: "#657990", fontSize: 12, marginTop: 7 }}>Turmas, frequência, planos e acompanhamento pedagógico.</span></a>
            <a href="/pincelmagico/portal/responsavel" style={{ background: "#f5f8fc", borderRadius: 14, padding: 18 }}><strong>Área da Família</strong><span style={{ display: "block", color: "#657990", fontSize: 12, marginTop: 7 }}>Rotina escolar, informações e comunicação com a escola.</span></a>
            <a href="/pincelmagico/portal/financeiro" style={{ background: "#f5f8fc", borderRadius: 14, padding: 18 }}><strong>Financeiro Escolar</strong><span style={{ display: "block", color: "#657990", fontSize: 12, marginTop: 7 }}>Lançamentos e recebimentos em ambiente demonstrativo.</span></a>
            <a href="/pincelmagico/portal/biblioteca" style={{ background: "#f5f8fc", borderRadius: 14, padding: 18 }}><strong>Biblioteca</strong><span style={{ display: "block", color: "#657990", fontSize: 12, marginTop: 7 }}>Acervo e controle demonstrativo de empréstimos.</span></a>
            <a href="/pincelmagico/portal/operacoes" style={{ background: "#f5f8fc", borderRadius: 14, padding: 18 }}><strong>Operações e Infraestrutura</strong><span style={{ display: "block", color: "#657990", fontSize: 12, marginTop: 7 }}>Patrimônio, equipamentos e manutenção.</span></a>
          </div>
          <p style={{ color: "#8a6a22", fontSize: 11, marginBottom: 0, marginTop: 14 }}>Todas as áreas são protótipos com dados fictícios; não há login, envio real de mensagens, cobranças ou registros oficiais.</p>
        </div>
      </section>      <footer id="contato"><div className="wrap footer-grid">
        <div className="footer-brand"><img className="footer-mascot" src={asset("mascote.png")} alt="" /><span>Centro Educacional<br />Pincel Mágico<small>Educando com amor, respeito e criatividade!</small></span></div>
        <div className="footer-col">Fale Conosco<small><Icon name="chat" className="footer-icon" /> (71) 3240-6239</small></div>
        <div className="footer-col">Endereço<small><Icon name="pin" className="footer-icon" /> Rua Antonino Casaes, 270<br />Chapada do Rio Vermelho, Salvador - BA</small></div>
        <div className="footer-col" id="redes">Siga nossas redes<small><a href="https://www.instagram.com/_magicopincel/" target="_blank" rel="noopener noreferrer"><Icon name="camera" className="footer-icon" /> Instagram</a></small></div>
        <a className="footer-cta" href="tel:+557132406239"><Icon name="chat" className="btn-icon" /> Fale com a escola</a>
      </div><div className="wrap demo-note">Endereço e telefone conforme cadastro do Inep (Censo Escolar 2024); confirme os dados antes de visitar. A fachada é fotografia da escola. Imagens dos ambientes internos e atividades são ilustrativas.</div></footer>
    </>
  );
}
