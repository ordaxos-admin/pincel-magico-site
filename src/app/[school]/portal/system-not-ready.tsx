import { Icon } from "@/components/icon";
import { getPortalArea } from "@/lib/portal-areas";
import ui from "@/components/portal/ui.module.css";

/** Aviso exibido dentro da casca do portal quando o módulo real ainda não foi integrado. */
export default function SchoolPortalNotReady({ area }: { area: string }) {
  const name = getPortalArea(area)?.name ?? "Este módulo";
  return (
    <div className={ui.panel} style={{ maxWidth: 760 }}>
      <div className={ui.panelHead}>
        <div>
          <h3><Icon name="clock" size={20} /> {name}: serviços em integração</h3>
          <p>Sua identidade foi reconhecida, mas este módulo ainda não está conectado à base oficial da escola.</p>
        </div>
      </div>
      <p className={ui.muted}>
        Nenhuma alteração será simulada ou salva no navegador como se fosse um registro oficial. A área será
        habilitada após a integração e os testes de aceite.
      </p>
    </div>
  );
}
