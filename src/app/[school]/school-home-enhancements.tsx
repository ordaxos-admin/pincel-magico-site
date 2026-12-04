"use client";

import { useEffect, useState } from "react";

/**
 * Melhorias progressivas da página inicial. Sem JavaScript a página continua
 * completa; este componente só acrescenta: sombra do cabeçalho ao rolar,
 * item ativo no menu, fechamento do menu móvel, revelação suave das seções,
 * barra de progresso de leitura e botão de voltar ao topo.
 */
export default function SchoolHomeEnhancements() {
  const [showTop, setShowTop] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".pm-site");
    if (!root) return;
    const header = root.querySelector<HTMLElement>(".pm-header");
    const menu = root.querySelector<HTMLDetailsElement>(".pm-menu");
    const sections = Array.from(root.querySelectorAll<HTMLElement>("main > section[id]"));
    const navLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>(".pm-nav a, .pm-menu-panel nav a"));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Revelação suave: só é armada com JS, então ninguém fica sem conteúdo.
    let revealObserver: IntersectionObserver | null = null;
    if (!reduceMotion) {
      const targets = sections.filter((s) => s.id !== "inicio");
      targets.forEach((s) => s.classList.add("pm-reveal"));
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealObserver?.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -10% 0px", threshold: 0.05 },
      );
      targets.forEach((s) => revealObserver?.observe(s));
    }

    // Item ativo do menu conforme a seção visível.
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const hash = `#${entry.target.id}`;
          navLinks.forEach((link) => {
            const active = link.getAttribute("href") === hash;
            link.classList.toggle("is-active", active);
            if (active) link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
          });
        });
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((s) => sectionObserver.observe(s));

    // Cabeçalho, progresso e botão de topo.
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = window.scrollY;
        header?.classList.toggle("is-scrolled", y > 12);
        setShowTop(y > 700);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        setProgress(max > 0 ? Math.min(y / max, 1) : 0);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // Menu móvel: fecha ao escolher um destino, ao apertar Esc ou ao clicar fora.
    const closeMenu = () => {
      if (menu?.open) menu.open = false;
    };
    const onMenuClick = (event: Event) => {
      if ((event.target as HTMLElement).closest("a")) closeMenu();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    const onOutside = (event: Event) => {
      if (menu?.open && !menu.contains(event.target as Node)) closeMenu();
    };
    menu?.addEventListener("click", onMenuClick);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onOutside);

    return () => {
      revealObserver?.disconnect();
      sectionObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      menu?.removeEventListener("click", onMenuClick);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onOutside);
    };
  }, []);

  return (
    <>
      <div className="pm-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      <button
        type="button"
        className={`pm-totop${showTop ? " is-visible" : ""}`}
        aria-label="Voltar ao topo da página"
        tabIndex={showTop ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 19V5 M6 11l6-6 6 6" />
        </svg>
      </button>
    </>
  );
}
