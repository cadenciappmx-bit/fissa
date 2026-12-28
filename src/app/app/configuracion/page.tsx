import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaConAnio, fechaCorta } from "@/lib/fechas";
import { urlBase } from "@/lib/pacientes/links";
import { descifrar } from "@/lib/cifrado";
import { ETIQUETA_ESTADO, PLAN, nombrePeriodo, periodoPorPagar, periodoSiguiente } from "@/lib/plan";
import { cuentaDe, datosTransferencia } from "@/lib/plan-datos";
import { NOMBRE_ROL, puede } from "@/lib/permisos";
import { CopiarLink } from "../pacientes/formularios";
import { BotonCambioUsuario, BotonCancelarInvitacion, FormularioAvisoPago, FormularioContrasena, FormularioInvitar } from "./formularios";

export const metadata: Metadata = { title: "Configuración" };

export default async function Configuracion() {
  const { usuario, profesional } = await requerirProfesional();
  const esDueno = puede(usuario.rol, "configuracion");
  const ahora = new Date();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Configuración</h1>
        <p className="text-gris">{esDueno ? "Tu plan, quién más usa tu cuenta y tus datos para facturar." : `Tu usuario en la cuenta de ${profesional.nombre}.`}</p>
      </div>

      {esDueno && <Plan profesionalId={profesional.id} ahora={ahora} />}
      {esDueno && <Usuarios profesionalId={profesional.id} yo={usuario.id} ahora={ahora} />}

      {esDueno && (
        <Tarjeta className="space-y-3">
          <h2 className="text-lg font-semibold">Tus datos para facturar</h2>
          <ul className="divide-y divide-linea text-sm">
            {[
              { href: "/app/alta/profesion", t: "Profesión y cédula", d: "Lo que haces y tu cédula profesional." },
              { href: "/app/alta/datos-fiscales", t: "Datos fiscales y sellos", d: "Tu RFC, régimen, código postal y tus sellos para facturar." },
              { href: "/app/alta/consultorios", t: "Consultorios", d: "Dónde atiendes y la serie de tus facturas." },
            ].map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="flex items-center justify-between gap-3 py-3 hover:text-verde">
                  <span>
                    <span className="block font-medium">{l.t}</span>
                    <span className="text-gris">{l.d}</span>
                  </span>
                  <span aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <Tarjeta className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Tu contraseña</h2>
          <p className="text-sm text-gris">Entras como {usuario.email}.</p>
        </div>
        <FormularioContrasena />
      </Tarjeta>
    </div>
  );
}

async function Plan({ profesionalId, ahora }: { profesionalId: string; ahora: Date }) {
  const [c, avisos] = await Promise.all([
    cuentaDe(db, profesionalId, ahora),
    db.mensajeAyuda.findMany({ where: { profesionalId, tema: "pago", estado: "ABIERTO" }, orderBy: { creado: "desc" }, select: { id: true, asunto: true, creado: true } }),
  ]);
  const e = c.estado;
  const etiqueta = ETIQUETA_ESTADO[e.estado];
  const porPagar = periodoPorPagar(e, ahora);
  const siguiente = periodoSiguiente(porPagar);
  const transferencia = datosTransferencia();

  return (
    <Tarjeta className="space-y-4" aria-labelledby="titulo-plan">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="titulo-plan" className="text-lg font-semibold">
            {PLAN.nombre}
          </h2>
          <p className="text-sm text-gris">
            {pesos(PLAN.precio)} al mes con facturas ilimitadas
            {c.adicionales > 0 && ` + ${pesos(PLAN.profesionalAdicional)} por cada profesional adicional (${c.adicionales})`}. Recepción va incluida.
          </p>
        </div>
        <Etiqueta tono={etiqueta.tono}>{etiqueta.texto}</Etiqueta>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-hueso p-3">
          <p className="text-sm text-gris">Pagas al mes</p>
          <p className="font-marca text-2xl font-semibold" data-testid="monto-plan">
            {pesos(c.monto)}
          </p>
        </div>
        <div className="rounded-xl bg-hueso p-3">
          <p className="text-sm text-gris">{e.estado === "PRUEBA" ? "Prueba gratis hasta" : e.estado === "ACTIVA" ? "Pagado hasta" : "Venció el"}</p>
          <p className="font-marca text-2xl font-semibold">{fechaCorta(e.estado === "PRUEBA" || e.estado === "ACTIVA" ? new Date(e.hasta.getTime() - 1) : e.vencio)}</p>
        </div>
        <div className="rounded-xl bg-hueso p-3">
          <p className="text-sm text-gris">Facturas este mes</p>
          <p className="font-marca text-2xl font-semibold">{c.timbres}</p>
        </div>
      </div>

      {e.estado === "PRUEBA" && (
        <p className="text-sm">
          Te {e.dias === 1 ? "queda 1 día" : `quedan ${e.dias} días`} de prueba, sin tarjeta. Para seguir después, paga {nombrePeriodo(porPagar)} por transferencia.
        </p>
      )}
      {e.estado === "POR_PAGAR" && (
        <Aviso tipo="aviso" titulo="Tu mes está por pagar">
          Paga {nombrePeriodo(porPagar)} antes del {fechaCorta(e.limite)} para seguir haciendo facturas nuevas.
        </Aviso>
      )}
      {e.estado === "VENCIDA" && (
        <Aviso tipo="error" titulo="Tu plan venció">
          Ya no puedes hacer facturas nuevas. Puedes seguir descargando, registrando pagos de tus pacientes y cancelando. Paga {nombrePeriodo(porPagar)} para volver a facturar.
        </Aviso>
      )}
      {c.timbres > PLAN.usoJusto && (
        <Aviso tipo="aviso">
          Llevas {c.timbres} facturas este mes. El plan es ilimitado con uso justo de {PLAN.usoJusto} al mes: si es tu ritmo normal, escríbenos para ver tu caso.
        </Aviso>
      )}

      <div className="space-y-3 border-t border-linea pt-4">
        <h3 className="font-semibold">Cómo pagar</h3>
        {transferencia ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-gris">Banco</dt>
              <dd className="font-medium">{transferencia.banco}</dd>
            </div>
            <div>
              <dt className="text-gris">CLABE</dt>
              <dd className="font-medium tabular-nums">{transferencia.clabe}</dd>
            </div>
            <div>
              <dt className="text-gris">A nombre de</dt>
              <dd className="font-medium">{transferencia.beneficiario}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-gris">Los datos para transferir aparecen aquí cuando fissa esté publicado. En esta versión de prueba no se cobra.</p>
        )}
        <p className="text-sm text-gris">Transfiere {pesos(c.monto)} y avísanos con la referencia. Confirmamos tu pago en un día hábil.</p>
        {avisos.length > 0 && (
          <ul className="space-y-1 text-sm">
            {avisos.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <Etiqueta tono="ambar">Por confirmar</Etiqueta> {a.asunto} · {fechaCorta(a.creado)}
              </li>
            ))}
          </ul>
        )}
        <FormularioAvisoPago
          periodos={[porPagar, siguiente].map((p) => ({ valor: p, texto: nombrePeriodo(p) }))}
          monto={c.monto.toFixed(2)}
        />
      </div>

      {c.pagos.length > 0 && (
        <div className="space-y-2 border-t border-linea pt-4">
          <h3 className="font-semibold">Pagos registrados</h3>
          <ul className="divide-y divide-linea text-sm">
            {c.pagos.slice(0, 12).map((p) => (
              <li key={p.periodo} className="flex justify-between gap-3 py-2">
                <span className="capitalize">{nombrePeriodo(p.periodo)}</span>
                <span className="text-gris">
                  {p.monto === 0 ? "Cortesía" : pesos(p.monto)}
                  {p.fechaPago && ` · ${fechaConAnio(p.fechaPago)}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Tarjeta>
  );
}

async function Usuarios({ profesionalId, yo, ahora }: { profesionalId: string; yo: string; ahora: Date }) {
  const [usuarios, invitaciones, base] = await Promise.all([
    db.usuario.findMany({ where: { profesionalId }, orderBy: [{ creado: "asc" }], select: { id: true, nombre: true, email: true, rol: true, activo: true, ultimoAcceso: true } }),
    db.invitacionUsuario.findMany({ where: { profesionalId, usada: null, cancelada: null, vence: { gt: ahora } }, orderBy: { creado: "desc" } }),
    urlBase(),
  ]);
  return (
    <Tarjeta className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Quién usa tu cuenta</h2>
        <p className="text-sm text-gris">
          Recepción registra pacientes y hace facturas, pero no ve tus impuestos ni esta configuración. Un profesional adicional factura en tu misma cuenta y cuesta{" "}
          {pesos(PLAN.profesionalAdicional)} al mes.
        </p>
      </div>
      <ul className="divide-y divide-linea" aria-label="Usuarios de la cuenta">
        {usuarios.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0">
              <p className="font-medium">
                {u.nombre} {u.id === yo && <span className="text-gris">(tú)</span>}
              </p>
              <p className="truncate text-sm text-gris">
                {u.email} · {NOMBRE_ROL[u.rol]}
                {u.ultimoAcceso ? ` · entró el ${fechaCorta(u.ultimoAcceso)}` : " · aún no entra"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {!u.activo && <Etiqueta tono="ambar">Desactivado</Etiqueta>}
              {u.rol !== "DUENO" &&
                (u.activo ? (
                  <>
                    <BotonCambioUsuario
                      usuarioId={u.id}
                      nombre={u.nombre}
                      cambio={u.rol === "RECEPCION" ? "PROFESIONAL_ADICIONAL" : "RECEPCION"}
                      texto={u.rol === "RECEPCION" ? "Hacer profesional" : "Hacer recepción"}
                    />
                    <BotonCambioUsuario usuarioId={u.id} nombre={u.nombre} cambio="desactivar" texto="Desactivar" />
                  </>
                ) : (
                  <BotonCambioUsuario usuarioId={u.id} nombre={u.nombre} cambio="activar" texto="Activar" />
                ))}
            </div>
          </li>
        ))}
      </ul>

      {invitaciones.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Invitaciones pendientes</h3>
          <ul className="space-y-3" aria-label="Invitaciones pendientes">
            {invitaciones.map((i) => (
              <li key={i.id} className="space-y-2 rounded-xl border border-linea p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <span className="font-medium">{i.nombre}</span> · {i.email} · {NOMBRE_ROL[i.rol]} · vence el {fechaCorta(i.vence)}
                  </span>
                  <BotonCancelarInvitacion id={i.id} email={i.email} />
                </div>
                <CopiarLink url={`${base}/invitacion/${descifrar(i.cifrado)}`} etiqueta={`Link de la invitación de ${i.email}`} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2 border-t border-linea pt-4">
        <h3 className="font-semibold">Invitar a alguien</h3>
        <FormularioInvitar precioAdicional={pesos(PLAN.profesionalAdicional)} />
      </div>
    </Tarjeta>
  );
}
