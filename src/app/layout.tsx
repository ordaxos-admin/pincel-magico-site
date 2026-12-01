import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Portal escolar",
  description: "Portal institucional e servi\u00e7os da comunidade escolar.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
