"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./projeto.module.css";
import { Icon } from "@/components/icon";

// Botão fixo do celular: aparece só depois que os botões do topo saem da tela.
export function StickyCta({ href }: { href: string }) {
  const [pastHero, setPastHero] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  // Some quando o convite final (ou o rodapé) está na tela, para não repetir o botão.
  const visible = pastHero && !atEnd;
  useEffect(() => {
    const target = document.getElementById("hero-actions");
    if (!target || !("IntersectionObserver" in window)) {
      setPastHero(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setPastHero(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(target);
    const end = document.getElementById("cta");
    const endObserver = end ? new IntersectionObserver(([entry]) => setAtEnd(entry.isIntersecting || entry.boundingClientRect.top < 0)) : null;
    if (end && endObserver) endObserver.observe(end);
    return () => {
      observer.disconnect();
      endObserver?.disconnect();
    };
  }, []);
  return (
    <div className={`${styles.stickyCta} ${visible ? styles.stickyOn : ""}`} aria-hidden={!visible}>
      <Link href={href} className={styles.primary} tabIndex={visible ? 0 : -1}>Ver demonstração <Icon name="arrow" size={18} /></Link>
    </div>
  );
}
