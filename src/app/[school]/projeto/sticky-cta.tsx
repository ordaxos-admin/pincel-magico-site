"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./projeto.module.css";
import { Icon } from "@/components/icon";

// Botão fixo do celular: aparece só depois que os botões do topo saem da tela.
export function StickyCta({ href }: { href: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = document.getElementById("hero-actions");
    if (!target || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return (
    <div className={`${styles.stickyCta} ${visible ? styles.stickyOn : ""}`} aria-hidden={!visible}>
      <Link href={href} className={styles.primary} tabIndex={visible ? 0 : -1}>Ver demonstração <Icon name="arrow" size={18} /></Link>
    </div>
  );
}
