import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Portal escolar",
  description: "Portal institucional e serviços da comunidade escolar.",
  viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
  themeColor: "#C8102E",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Portal Escolar",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <head>
        <link
          rel="preconnect"
          href="https://fonts.googleapis.com"
        />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&display=swap"
          as="style"
        />
        <link
          rel="preload"
          href="https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;600;700;800;900&display=swap"
          as="style"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
