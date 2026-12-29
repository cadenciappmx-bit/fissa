"use client";

import { useEffect } from "react";

// Registro de pantallas con cambios sin guardar (una factura a medias). Antes de cerrar sesión, el menú de
// cuenta pregunta si hay alguno: así no se pierde una captura por accidente.
const sucios = new Set<string>();

export function hayCambiosSinGuardar(): boolean {
  return sucios.size > 0;
}

export function useCambiosSinGuardar(id: string, sucio: boolean) {
  useEffect(() => {
    if (sucio) sucios.add(id);
    else sucios.delete(id);
    return () => {
      sucios.delete(id);
    };
  }, [id, sucio]);
}
