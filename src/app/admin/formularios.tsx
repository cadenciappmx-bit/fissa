"use client";

import { useActionState, useState } from "react";
import { Aviso, Boton } from "@/components/ui";
import { publicar, resolverArticulo, resolverServicio, retirar, subirEdicion, type EstadoAdmin } from "./acciones";
import { enviarSinReiniciar } from "@/components/enviar";

function Resultado({ e }: { e: EstadoAdmin }) {
  if (!e.error && !e.ok) return null;
  return (
    <div className="space-y-2">
      {e.error ? <Aviso tipo="error">{e.error}</Aviso> : <p className="text-sm text-verde">{e.ok}</p>}
      {!!e.detalle?.length && (
        <ul className="max-h-64 overflow-auto rounded-xl bg-hueso p-3 font-mono text-xs">
          {e.detalle.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

const campo = "w-full rounded-xl border border-linea bg-white px-3 py-2 text-sm";

export function SubirEdicion() {
  const [e, accion, pendiente] = useActionState<EstadoAdmin, FormData>(subirEdicion, {});
  const [excel, setExcel] = useState(false);
  return (
    <form action={accion} className="space-y-3">
      <input type="file" name="archivo" accept=".json,.xlsx" onChange={(ev) => setExcel(!!ev.target.files?.[0]?.name.toLowerCase().endsWith(".xlsx"))} className="text-sm" />
      {excel && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Edición nueva
            <input name="edicion" placeholder="2027.01-v2" className={campo} />
          </label>
          <label className="text-sm">
            Revisión fiscal de origen
            <input name="revision" placeholder="Fecha de la revisión (no es la vigencia)" className={campo} />
          </label>
        </div>
      )}
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        {pendiente ? "Validando…" : "Validar e importar"}
      </Boton>
      <p className="text-xs text-gris">Se valida todo antes de escribir. Si hay un error, no se importa nada. La edición queda importada, sin publicar.</p>
      <Resultado e={e} />
    </form>
  );
}

export function Publicar({ edicion, hoy }: { edicion: string; hoy: string }) {
  const [e, accion, pendiente] = useActionState<EstadoAdmin, FormData>(publicar, {});
  return (
    <form action={accion} className="grid gap-2 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="edicion" value={edicion} />
      <label className="text-sm">
        Rige desde
        <input type="date" name="vigenteDesde" defaultValue={hoy} className={campo} />
      </label>
      <label className="text-sm">
        Aprueba
        <input name="aprobador" placeholder="Responsable fiscal" className={campo} />
      </label>
      <label className="text-sm">
        Nota
        <input name="nota" placeholder="Opcional" className={campo} />
      </label>
      <Boton type="submit" disabled={pendiente}>
        Publicar
      </Boton>
      <div className="sm:col-span-4">
        <Resultado e={e} />
      </div>
    </form>
  );
}

export function Retirar({ edicion }: { edicion: string }) {
  const [e, accion, pendiente] = useActionState<EstadoAdmin, FormData>(retirar, {});
  return (
    <form action={accion} className="space-y-2">
      <input type="hidden" name="edicion" value={edicion} />
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        Retirar
      </Boton>
      <Resultado e={e} />
    </form>
  );
}

export function ResolverArticulo(props: { id: string; productos: { id: string; nombre: string }[]; unidades: { clave: string; nombre: string }[]; conceptoId: string | null; clave: string | null }) {
  const [e, accion, pendiente] = useActionState<EstadoAdmin, FormData>(resolverArticulo, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="grid gap-2 sm:grid-cols-2">
      <input type="hidden" name="id" value={props.id} />
      <label className="text-sm">
        Producto del catálogo
        <select name="conceptoId" defaultValue={props.conceptoId ?? ""} className={campo}>
          {props.productos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Clave SAT
        <input name="claveSat" defaultValue={props.clave ?? ""} inputMode="numeric" className={campo} />
      </label>
      <label className="text-sm">
        Unidad de venta
        <select name="unidadVenta" className={campo}>
          {props.unidades.map((u) => (
            <option key={u.clave} value={u.clave}>
              {u.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Respuesta al profesional
        <input name="respuesta" placeholder="Qué se decidió y por qué" className={campo} />
      </label>
      <div className="sm:col-span-2">
        <Boton type="submit" disabled={pendiente}>
          Resolver
        </Boton>
      </div>
      <div className="sm:col-span-2">
        <Resultado e={e} />
      </div>
    </form>
  );
}

export function ResolverServicio({ id, conResolucion }: { id: string; conResolucion: boolean }) {
  const [e, accion, pendiente] = useActionState<EstadoAdmin, FormData>(resolverServicio, {});
  const [modo, setModo] = useState<"RESOLUCION" | "RESPUESTA">(conResolucion ? "RESOLUCION" : "RESPUESTA");
  const [factor, setFactor] = useState("Tasa");
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="modo" value={modo} />
      {conResolucion && (
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-1">
            <input type="radio" checked={modo === "RESOLUCION"} onChange={() => setModo("RESOLUCION")} className="accent-verde" /> Documentar resolución
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" checked={modo === "RESPUESTA"} onChange={() => setModo("RESPUESTA")} className="accent-verde" /> No procede
          </label>
        </div>
      )}
      {modo === "RESOLUCION" && (
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-sm">
            Clave SAT
            <input name="claveSat" inputMode="numeric" className={campo} />
          </label>
          <label className="text-sm">
            IVA
            <select name="factor" value={factor} onChange={(ev) => setFactor(ev.target.value)} className={campo}>
              <option value="Tasa">Tasa</option>
              <option value="Exento">Exento</option>
            </select>
          </label>
          {factor === "Tasa" && (
            <label className="text-sm">
              Tasa
              <input name="tasa" placeholder="0.16" className={campo} />
            </label>
          )}
          <label className="text-sm sm:col-span-2">
            Fundamento
            <input name="fundamento" className={campo} />
          </label>
          <label className="text-sm">
            Documento
            <input name="documento" placeholder="Oficio, consulta o dictamen" className={campo} />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input type="checkbox" name="paraTodas" className="accent-verde" /> Aplica a todas las cuentas con los mismos hechos
          </label>
        </div>
      )}
      <label className="block text-sm">
        Respuesta al profesional
        <textarea name="respuesta" rows={2} className={campo} placeholder={modo === "RESPUESTA" ? "Por qué no procede; se le vuelve a preguntar" : "Qué se resolvió"} />
      </label>
      <Boton type="submit" disabled={pendiente}>
        Cerrar expediente
      </Boton>
      <Resultado e={e} />
    </form>
  );
}
