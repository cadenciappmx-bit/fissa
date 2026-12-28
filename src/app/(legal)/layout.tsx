import Link from "next/link";
import { Logotipo } from "@/components/marca";
import { EnlacesLegales } from "@/components/legal";

export default function LayoutLegal({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-3xl px-5 py-6">
        <Link href="/" aria-label="Inicio de fissa">
          <Logotipo className="text-2xl" />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16">{children}</main>
      <footer className="mx-auto w-full max-w-3xl border-t border-linea px-5 py-6 text-sm text-gris">
        <EnlacesLegales />
      </footer>
    </div>
  );
}
