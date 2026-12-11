"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Boton } from "@/components/ui";
import { ProductoNuevo } from "../productos/elegir";

export function AgregarProducto() {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [agregado, setAgregado] = useState<string | null>(null);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">¿Vendes algo que no está aquí?</h2>
      {abierto ? (
        <ProductoNuevo
          onCreado={(c) => {
            setAbierto(false);
            setAgregado(c.nombre);
            router.refresh();
          }}
          onCancelar={() => setAbierto(false)}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Boton type="button" variante="secundario" onClick={() => setAbierto(true)}>
            Agregar un producto
          </Boton>
          {agregado && <span className="text-sm text-verde">Listo: «{agregado}» ya está en tu catálogo.</span>}
          {!agregado && <span className="text-sm text-gris">Escribe su nombre y Fissa propone cómo lo registra el SAT y su IVA.</span>}
        </div>
      )}
    </section>
  );
}
