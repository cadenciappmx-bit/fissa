import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";

const sora = Sora({ variable: "--font-sora", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "fissa · Facturación para la salud", template: "%s · fissa" },
  description: "Factura tu consulta en dos clics, con el IVA correcto de tu profesión.",
  applicationName: "fissa",
  appleWebApp: { capable: true, title: "fissa", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0B6E5B" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className={`${sora.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
