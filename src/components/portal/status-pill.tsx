import { getStatusTone } from "@/lib/status-tone";
import ui from "./ui.module.css";

/** Selo de situação com a cor definida em status-tone (SSOT). */
export default function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={ui.pill} data-tone={getStatusTone(status)}>
      {label ?? status}
    </span>
  );
}
