import Link from "next/link";
import styles from "./projeto.module.css";
import { Icon, type IconName } from "@/components/icon";
import { formatCurrencyBR, formatDateBR } from "@/lib/format";

type Bucket = { id: string; label: string; amount: number };
type ClassRow = { id: number; name: string; occupied: number; capacity: number };

type Props = {
  studentFirstName: string;
  billAmount: number;
  billDue: string;
  buckets: Bucket[];
  classes: ClassRow[];
  links: Record<string, string>;
};

type Audience = {
  id: string;
  label: string;
  icon: IconName;
  headline: string;
  lead: string;
  points: { icon: IconName; title: string; text: string }[];
};

const AUDIENCES: Audience[] = [
  {
    id: "familia",
    label: "Famílias",
    icon: "family",
    headline: "Tudo do filho na palma da mão",
    lead: "Menos bilhete na mochila, menos fila, menos dúvida. A família resolve a rotina da escola em poucos toques.",
    points: [
      { icon: "money", title: "Paga em segundos", text: "PIX com QR Code ou copia e cola, boleto ou cartão, direto do celular. O comprovante fica guardado." },
      { icon: "megaphone", title: "Recebe o que importa", text: "Avisos da turma, reuniões e passeios com confirmação de ciência, sem depender de grupo de mensagem." },
      { icon: "check", title: "Acompanha o filho", text: "Frequência, notas e tarefas em um lugar, para conversar com a criança sobre o que ela viveu na escola." },
      { icon: "folder", title: "Resolve sem ir à secretaria", text: "Documentos, autorizações e contatos de retirada atualizados online, com segurança." },
    ],
  },
  {
    id: "alunos",
    label: "Alunos",
    icon: "students",
    headline: "Rotina de estudos organizada",
    lead: "O aluno sabe o que fazer, até quando e onde encontrar o material, e aprende a ter autonomia.",
    points: [
      { icon: "clipboard", title: "Agenda de tarefas", text: "Atividades com data de entrega e aviso do que está para vencer, sem esquecer nada." },
      { icon: "file", title: "Materiais da aula", text: "Textos, listas e links publicados pelo professor, sempre à mão." },
      { icon: "chart", title: "Notas e presença", text: "Boletim claro, para o aluno enxergar a própria evolução." },
      { icon: "megaphone", title: "Mural da turma", text: "Eventos, provas e recados da escola em um só lugar." },
    ],
  },
  {
    id: "professores",
    label: "Professores",
    icon: "board",
    headline: "Menos papel, mais tempo para ensinar",
    lead: "Chamada, diário e recados em poucos toques, no celular ou no computador, sem retrabalho.",
    points: [
      { icon: "check", title: "Chamada em segundos", text: "Marca presença da turma de uma vez e a família vê a falta no mesmo dia." },
      { icon: "clipboard", title: "Diário de aula", text: "Conteúdo, tarefa e observações registrados por aula, prontos para a coordenação." },
      { icon: "chart", title: "Notas e avaliações", text: "Lança e consulta resultados por turma, com o boletim sendo montado sozinho." },
      { icon: "megaphone", title: "Recado direto à turma", text: "Aviso que chega às famílias certas e mostra quem já leu." },
    ],
  },
  {
    id: "direcao",
    label: "Direção",
    icon: "chart",
    headline: "A escola inteira numa única visão",
    lead: "Decisões com números na mão: quanto falta receber, quantas vagas há e quais famílias pedem atenção.",
    points: [
      { icon: "money", title: "Cobrança organizada", text: "Atrasos por faixa, régua de lembretes e histórico de contatos. A Direção entra só quando precisa negociar." },
      { icon: "users", title: "Matrículas sob controle", text: "Funil de interessados, retorno do dia e vagas por turma." },
      { icon: "folder", title: "Secretaria sem planilha", text: "Ficha única do aluno e checklist de documentos por família." },
      { icon: "lock", title: "Acesso por perfil", text: "Cada pessoa vê somente o que cabe ao seu papel, com registro do que foi feito." },
    ],
  },
];

function Phone({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className={styles.phone} role="img" aria-label={label}>
      <div className={styles.phoneNotch} />
      <div className={styles.phoneScreen}>{children}</div>
    </div>
  );
}

function FamilyScreen({ studentFirstName, billAmount, billDue }: Pick<Props, "studentFirstName" | "billAmount" | "billDue">) {
  return (
    <>
      <p className={styles.scrHello}>Olá! Resumo de {studentFirstName}</p>
      <div className={styles.scrCard}>
        <small>Mensalidade · vence em {formatDateBR(billDue)}</small>
        <strong>{formatCurrencyBR(billAmount)}</strong>
        <div className={styles.scrPay}><span>PIX</span><span>Boleto</span><span>Cartão</span></div>
        <div className={styles.scrBtn}>Pagar agora</div>
      </div>
      <div className={styles.scrRow}><i className={styles.dotGreen} />Frequência <b>96%</b></div>
      <div className={styles.scrRow}><i className={styles.dotYellow} />Aviso: reunião de pais <b>novo</b></div>
      <div className={styles.scrRow}><i className={styles.dotRed} />Autorização de passeio <b>1</b></div>
    </>
  );
}

function StudentScreen() {
  return (
    <>
      <p className={styles.scrHello}>Minha semana</p>
      {[
        { t: "Matemática · lista 4", d: "entrega sex.", c: styles.dotYellow },
        { t: "Leitura do capítulo 3", d: "entrega seg.", c: styles.dotGreen },
        { t: "Ciências · experimento", d: "entrega qua.", c: styles.dotRed },
      ].map((x) => (
        <div key={x.t} className={styles.scrRow}><i className={x.c} />{x.t} <b>{x.d}</b></div>
      ))}
      <div className={styles.scrCard}>
        <small>Média do bimestre</small>
        <strong>8,4</strong>
        <div className={styles.scrSpark} aria-hidden="true"><i style={{ height: "40%" }} /><i style={{ height: "55%" }} /><i style={{ height: "50%" }} /><i style={{ height: "72%" }} /><i style={{ height: "84%" }} /></div>
      </div>
    </>
  );
}

function TeacherScreen() {
  const names = ["Ana B.", "Bruno C.", "Clara M.", "Davi S.", "Elisa P."];
  return (
    <>
      <p className={styles.scrHello}>Chamada · 3º ano A</p>
      {names.map((n, i) => (
        <div key={n} className={styles.scrRow}>
          <i className={i === 3 ? styles.dotRed : styles.dotGreen} />{n}
          <b>{i === 3 ? "falta" : "presente"}</b>
        </div>
      ))}
      <div className={styles.scrBtn}>Salvar e avisar famílias</div>
    </>
  );
}

function DirectorScreen({ buckets, classes }: Pick<Props, "buckets" | "classes">) {
  const max = Math.max(1, ...buckets.map((b) => b.amount));
  const severity = ["#F5C518", "#F0932B", "#E0482F", "#A50E26"];
  return (
    <>
      <p className={styles.scrHello}>Painel da Direção</p>
      <div className={styles.scrCard}>
        <small>Atrasos por faixa</small>
        <div className={styles.scrBars}>
          {buckets.map((b, i) => (
            <div key={b.id}><span>{b.label}</span><b><em style={{ width: `${Math.max(6, Math.round((b.amount / max) * 100))}%`, background: severity[i] ?? severity[3] }} /></b></div>
          ))}
        </div>
      </div>
      <div className={styles.scrCard}>
        <small>Ocupação das turmas</small>
        <div className={styles.scrBars}>
          {classes.slice(0, 3).map((c) => (
            <div key={c.id}><span>{c.name.split(" · ")[0]}</span><b><em className={styles.emBlue} style={{ width: `${Math.round((c.occupied / c.capacity) * 100)}%` }} /></b></div>
          ))}
        </div>
      </div>
    </>
  );
}

export function AudienceShowcase(props: Props) {
  const screens: Record<string, React.ReactNode> = {
    familia: <FamilyScreen {...props} />,
    alunos: <StudentScreen />,
    professores: <TeacherScreen />,
    direcao: <DirectorScreen buckets={props.buckets} classes={props.classes} />,
  };
  return (
    <div className={styles.tabs}>
      {AUDIENCES.map((a, i) => (
        <input key={a.id} type="radio" name="audiencia" id={`aud-${a.id}`} className={styles.tabInput} defaultChecked={i === 0} aria-label={a.label} />
      ))}
      <div className={styles.tabBar} aria-hidden="true">
        {AUDIENCES.map((a) => (
          <label key={a.id} htmlFor={`aud-${a.id}`}><Icon name={a.icon} size={18} />{a.label}</label>
        ))}
      </div>
      <div className={styles.panels}>
        {AUDIENCES.map((a) => (
          <div key={a.id} className={styles.panel}>
            <Phone label={`Exemplo de tela para ${a.label} (dados fictícios)`}>{screens[a.id]}</Phone>
            <div className={styles.panelText}>
              <h3>{a.headline}</h3>
              <p className={styles.panelLead}>{a.lead}</p>
              <ul className={styles.points}>
                {a.points.map((p) => (
                  <li key={p.title}>
                    <span className={styles.iconBox}><Icon name={p.icon} size={20} /></span>
                    <div><strong>{p.title}</strong><p>{p.text}</p></div>
                  </li>
                ))}
              </ul>
              {props.links[a.id] ? (
                <Link href={props.links[a.id]} className={styles.panelLink}>Abrir o portal deste perfil <Icon name="arrow" size={16} /></Link>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
