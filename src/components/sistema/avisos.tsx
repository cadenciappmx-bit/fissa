"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icono } from "./iconos";

// Aviso breve que no interrumpe («Link copiado», «Guardado»): aparece abajo al centro en 170 ms, se anuncia a
// lectores de pantalla y se va solo. Solo para confirmar algo que ya pasó, nunca para errores (esos van en Aviso).
type Contexto = (texto: string) => void;
const AvisosContexto = createContext<Contexto>(() => {});

export function useAvisoBreve(): Contexto {
  return useContext(AvisosContexto);
}

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<{ texto: string; clave: number } | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  const avisar = useCallback((texto: string) => {
    clearTimeout(reloj.current);
    setAviso({ texto, clave: Date.now() });
    reloj.current = setTimeout(() => setAviso(null), 2600);
  }, []);
  useEffect(() => () => clearTimeout(reloj.current), []);
  return (
    <AvisosContexto.Provider value={avisar}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8">
        {aviso && (
          <p key={aviso.clave} className="flex max-w-[88vw] animate-aviso items-center gap-2 rounded-2xl bg-[#153f34] px-5 py-3.5 text-sm font-medium text-white shadow-flotante">
            <Icono nombre="CircleCheck" className="size-[18px] text-verde-claro" />
            {aviso.texto}
          </p>
        )}
      </div>
    </AvisosContexto.Provider>
  );
}
