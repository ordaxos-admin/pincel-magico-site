"use client";

import { useCallback, useSyncExternalStore } from "react";
import styles from "./demo-viewer.module.css";

/**
 * Estudante "visto" pelos portais do aluno e da família na demonstração.
 * Fonte única: todos os painéis leem este valor, em vez de fixar um estudante.
 */
const VIEWER_KEY = "pincelmagico-demo-viewer-v1";
const VIEWER_EVENT = "pincelmagico-demo-viewer-change";
export const DEFAULT_VIEWER_STUDENT_ID = 1;

function readViewerId(): number {
  try {
    const value = Number(localStorage.getItem(VIEWER_KEY));
    return Number.isSafeInteger(value) && value > 0 ? value : DEFAULT_VIEWER_STUDENT_ID;
  } catch {
    return DEFAULT_VIEWER_STUDENT_ID;
  }
}

function subscribe(callback: () => void) {
  window.addEventListener(VIEWER_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(VIEWER_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function useDemoViewerStudentId() {
  const studentId = useSyncExternalStore(subscribe, readViewerId, () => DEFAULT_VIEWER_STUDENT_ID);
  const setStudentId = useCallback((next: number) => {
    try { localStorage.setItem(VIEWER_KEY, String(next)); } catch { /* sessão sem armazenamento */ }
    window.dispatchEvent(new Event(VIEWER_EVENT));
  }, []);
  return [studentId, setStudentId] as const;
}

type ViewerStudent = { id: number; name: string; className?: string; status?: string };

export function DemoViewerSelect({ students, label = "Visualizando como" }: { students: readonly ViewerStudent[]; label?: string }) {
  const [studentId, setStudentId] = useDemoViewerStudentId();
  const ordered = [...students].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return (
    <label className={styles.viewer}>
      <span>{label}</span>
      <select value={studentId} onChange={(event) => setStudentId(Number(event.target.value))} aria-label="Escolher estudante da demonstração">
        {ordered.map((student) => (
          <option key={student.id} value={student.id}>{student.name}{student.className ? " · " + student.className : ""}</option>
        ))}
      </select>
    </label>
  );
}
