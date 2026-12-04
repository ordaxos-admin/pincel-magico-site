"use client";

import { useEffect, useState } from "react";

/**
 * Progressive enhancement island for the static school home.
 * Without JS the page remains fully usable: this component only adds
 * nav active states, reveal animations, header elevation, mobile menu
 * auto-close, back-to-top control, smooth hash navigation, and lazy
 * loading optimization.
 */
export default function SchoolHomeEnhancements() {
  const [showTop, setShowTop] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".school-home");
    const header = root?.querySelector<HTMLElement>(".school-header");
    const sections = Array.from(
      root?.querySelectorAll<HTMLElement>("main > section[id]") ?? [],
    );
    const navLinks = Array.from(
      root?.querySelectorAll<HTMLAnchorElement>(".links a, .mobile-links a") ?? [],
    );

    // 1. Reveal-on-scroll: sections get armed only when JS runs, so
    // a no-JS visit never hides content.
    sections.forEach((section) => section.classList.add("reveal-armed"));
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    sections.forEach((section) => revealObserver.observe(section));

    // 2. Active section in navigation (aria-current + styling).
    let activeId = "";
    const setActive = (id: string) => {
      if (id === activeId) return;
      activeId = id;
      navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === `#${id}`;
        if (isActive) {
          link.classList.add("is-active");
          link.setAttribute("aria-current", "true");
        } else {
          link.classList.remove("is-active");
          link.removeAttribute("aria-current");
        }
      });
    };
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    sections.forEach((section) => sectionObserver.observe(section));

    // 3. Header elevation + back-to-top visibility on scroll.
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        header?.classList.toggle("is-scrolled", window.scrollY > 8);
        setShowTop(window.scrollY > 640);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        setProgress(max > 0 ? Math.min(window.scrollY / max, 1) : 0);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // 4. Mobile menu: close after choosing a destination.
    const mobileNav = root?.querySelector<HTMLDetailsElement>(".mobile-nav");
    const closeOnNavigate = (event: Event) => {
      const target = event.target as HTMLElement;
      if (target.closest("a") && mobileNav?.open) mobileNav.open = false;
    };
    mobileNav?.addEventListener("click", closeOnNavigate);

    // 5. Hero buttons: gentle attention cue only when motion is welcome.
    const hero = root?.querySelector<HTMLElement>(".hero-actions");
    if (hero && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      hero.classList.add("hero-actions-armed");
    }

    // 6. Smooth scroll for hash navigation with offset for sticky header.
    const handleHashClick = (event: Event) => {
      const target = event.target as HTMLAnchorElement;
      if (!target.matches("a[href^='#']")) return;
      const hash = target.getAttribute("href");
      if (!hash || hash === "#") return;
      
      const destination = document.querySelector(hash);
      if (!destination) return;
      
      event.preventDefault();
      const headerHeight = header?.offsetHeight ?? 88;
      const offset = destination.getBoundingClientRect().top + window.scrollY - headerHeight - 20;
      
      window.scrollTo({ top: offset, behavior: "smooth" });
      
      // Update URL without scrolling
      history.pushState(null, "", hash);
      
      // Close mobile menu if open
      if (mobileNav?.open) mobileNav.open = false;
    };
    root?.addEventListener("click", handleHashClick);

    // 7. Lazy load images below the fold (native loading="lazy" backup).
    const images = Array.from(root?.querySelectorAll<HTMLImageElement>("img[loading='lazy']") ?? []);
    if ("IntersectionObserver" in window) {
      const imageObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const img = entry.target as HTMLImageElement;
            if (img.dataset.src) {
              img.src = img.dataset.src;
              img.removeAttribute("data-src");
            }
            imageObserver.unobserve(img);
          }
        });
      }, { rootMargin: "50px" });
      
      images.forEach((img) => {
        if (img.complete) return;
        imageObserver.observe(img);
      });
    }

    // 8. Add ripple effect class to CTA buttons on click.
    const handleCTAClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const btn = target.closest(".cta, .contact-phone, .portal-card");
      if (!btn || btn.classList.contains("ripple-active")) return;
      
      btn.classList.add("ripple-active");
      setTimeout(() => btn.classList.remove("ripple-active"), 600);
    };
    root?.addEventListener("click", handleCTAClick);

    // 9. Animate stats counters on first reveal.
    const animateCounter = (element: HTMLElement, target: number, duration = 1200) => {
      const start = 0;
      const startTime = performance.now();
      
      const update = (currentTime: number) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeOutQuart = 1 - Math.pow(1 - progress, 4);
        const current = Math.floor(start + (target - start) * easeOutQuart);
        
        element.textContent = current.toString();
        
        if (progress < 1) {
          requestAnimationFrame(update);
        } else {
          element.textContent = target.toString();
          element.closest(".stat-figure")?.setAttribute("data-animated", "true");
          setTimeout(() => {
            element.closest(".stat-figure")?.removeAttribute("data-animated");
          }, 600);
        }
      };
      
      requestAnimationFrame(update);
    };

    const statObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const valueElement = entry.target.querySelector<HTMLElement>(".stat-value");
            if (valueElement && !valueElement.dataset.animated) {
              const target = parseInt(valueElement.textContent || "0", 10);
              valueElement.dataset.animated = "true";
              animateCounter(valueElement, target);
              statObserver.unobserve(entry.target);
            }
          }
        });
      },
      { threshold: 0.5 },
    );

    const statFigures = Array.from(root?.querySelectorAll<HTMLElement>(".stat-figure") ?? []);
    statFigures.forEach((figure) => {
      const valueElement = figure.querySelector(".stat-value");
      if (valueElement) {
        statObserver.observe(figure);
      }
    });

    // 10. Parallax effect on structure images (subtle).
    const handleParallax = () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      
      const figures = Array.from(root?.querySelectorAll<HTMLElement>(".structure-figure") ?? []);
      
      figures.forEach((figure) => {
        const rect = figure.getBoundingClientRect();
        const figureTop = rect.top;
        const figureHeight = rect.height;
        const windowHeight = window.innerHeight;
        
        // Only apply parallax when figure is in viewport
        if (figureTop < windowHeight && figureTop + figureHeight > 0) {
          const visual = figure.querySelector<HTMLElement>(".structure-visual");
          if (visual) {
            // Calculate parallax offset (-20px to +20px range)
            const scrollProgress = (windowHeight - figureTop) / (windowHeight + figureHeight);
            const offset = (scrollProgress - 0.5) * 40;
            visual.style.transform = `translateY(${offset}px)`;
          }
        }
      });
    };

    let parallaxTicking = false;
    const onParallaxScroll = () => {
      if (parallaxTicking) return;
      parallaxTicking = true;
      requestAnimationFrame(() => {
        parallaxTicking = false;
        handleParallax();
      });
    };

    window.addEventListener("scroll", onParallaxScroll, { passive: true });
    handleParallax(); // Initial call

    // 11. Lazy load images with fade-in effect.
    const lazyImageObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const img = entry.target as HTMLImageElement;
            if (!img.complete) {
              img.addEventListener("load", () => {
                img.style.opacity = "0";
                setTimeout(() => {
                  img.style.transition = "opacity 0.4s";
                  img.style.opacity = "1";
                }, 50);
              }, { once: true });
            }
            lazyImageObserver.unobserve(img);
          }
        });
      },
      { rootMargin: "50px" }
    );

    const lazyImages = Array.from(root?.querySelectorAll<HTMLImageElement>("img[loading='lazy']") ?? []);
    lazyImages.forEach((img) => {
      if (!img.complete) {
        lazyImageObserver.observe(img);
      }
    });

    return () => {
      revealObserver.disconnect();
      sectionObserver.disconnect();
      statObserver.disconnect();
      lazyImageObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onParallaxScroll);
      mobileNav?.removeEventListener("click", closeOnNavigate);
      root?.removeEventListener("click", handleHashClick);
      root?.removeEventListener("click", handleCTAClick);
    };
  }, []);

  return (
    <>
      <button
        type="button"
        className="back-to-top"
        aria-label="Voltar ao topo da página"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        style={{ opacity: showTop ? 1 : 0, pointerEvents: showTop ? "auto" : "none" }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M9 3.5 3 9.5l1.4 1.4L8 7.3V14.5h2V7.3l3.6 3.6L15 9.5 9 3.5Z" fill="currentColor" />
        </svg>
      </button>
      
      {/* Progress indicator */}
      <div
        className="scroll-progress"
        style={{ transform: `scaleX(${progress})` }}
        aria-hidden="true"
      />
    </>
  );
}
