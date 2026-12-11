import Link from "next/link";
import { Logotipo } from "@/components/marca";

export default function LayoutCuenta({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col items-center px-4 py-10">
      <Link href="/" className="mb-8">
        <Logotipo className="text-3xl" />
      </Link>
      <main className="w-full max-w-md">{children}</main>
    </div>
  );
}
