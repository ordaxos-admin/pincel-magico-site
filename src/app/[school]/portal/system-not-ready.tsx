export default function SchoolPortalNotReady({ area }: { area: string }) {
  return (
    <main style={{ maxWidth: 760, margin: "3rem auto", padding: "2rem", fontFamily: "Arial, sans-serif" }}>
      <p style={{ letterSpacing: ".12em", fontSize: ".75rem" }}>PORTAL ESCOLAR · {area.toUpperCase()}</p>
      <h1>Serviços escolares em integração</h1>
      <p>
        Sua identidade foi reconhecida, mas este módulo ainda não está conectado ao
        repositório transacional da escola.
      </p>
      <p>
        Nenhuma alteração será simulada ou salva em armazenamento local como se fosse
        um registro oficial. A área será habilitada após a integração e os testes de aceite.
      </p>
    </main>
  );
}
