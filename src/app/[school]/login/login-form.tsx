"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import styles from "@/components/portal/portal-status.module.css";

export default function SchoolLoginForm({ schoolSlug }: { schoolSlug: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;

      router.replace(`/${schoolSlug}/portal`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      <label>
        E-mail
        <input type="email" autoComplete="username" required value={email}
          onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label>
        Senha
        <input type="password" autoComplete="current-password" required value={password}
          onChange={(event) => setPassword(event.target.value)} />
      </label>
      {message && <p className={styles.alert} role="alert">{message}</p>}
      <button type="submit" className={styles.primary} disabled={busy}>
        {busy ? "Entrando..." : "Entrar"}
      </button>
      <p className={styles.hint}>O acesso é criado pela direção ou secretaria; não existe cadastro público.</p>
    </form>
  );
}
