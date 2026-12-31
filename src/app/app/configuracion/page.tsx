import type { Metadata } from "next";
import Link from "next/link";
import { Icono } from "@/components/sistema/iconos";
import { Aviso, EncabezadoPagina, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaConAnio, fechaCorta } from "@/lib/fechas";
import { urlBase } from "@/lib/pacientes/links";
import { descifrar } from "@/lib/cifrado";
import { URL_CARTA_MANIFIESTO, modoFacturapi } from "@/lib/facturacion/facturapi";
import { proveedorFacturacion, revisarConexionFacturapi, usaOrganizacionUnica, type EstadoOrganizacion } from "@/lib/facturacion/proveedor";
import { PLAN, etiquetaEstado, fechaDelPlan, nombreCiclo, periodoPorPagar, periodoSiguiente } from "@/lib/plan";
import { cuentaDe, datosTransferencia } from "@/lib/plan-datos";
import { NOMBRE_ROL, puede } from "@/lib/permisos";
import { CopiarLink } from "../pacientes/formularios";
import { quitarLogo, revisarConexion } from "./acciones";
import { FormularioFoto, FormularioLogo, BotonCambioUsuario, BotonCancelarInvitacion, FormularioAvisoPago, FormularioContrasena, FormularioInvitar } from "./formularios";

export const metadata: Metadata = { title: "Configuración" };

export default async function Configuracion() {
  const { usuario, profesional } = await requerirProfesional();
  const esDueno = puede(usuario.rol, "configuracion");
  const ahora = new Date();

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Configuración"
        descripcion={esDueno ? "Tu perfil, tu plan, quién más usa tu cuenta y tus datos para facturar." : `Tu usuario en la cuenta de ${profesional.nombre}.`}
      />

      <Tarjeta id="perfil" className="scroll-mt-24 space-y-4" aria-labelledby="titulo-perfil">
        <div>
          <h2 id="titulo-perfil" className="titulo-seccion">
            Mi perfil
          </h2>
          <p className="text-sm text-gris">
            {usuario.nombre} · {usuario.email} · {NOMBRE_ROL[usuario.rol]}
          </p>
        </div>
        <FormularioFoto nombre={usuario.nombre} foto={usuario.foto ? `/cuenta/foto?v=${usuario.foto.actualizado.getTime()}` : null} />
      </Tarjeta>

      {esDueno && <Plan profesionalId={profesional.id} ahora={ahora} />}
      {esDueno && <Usuarios profesionalId={profesional.id} yo={usuario.id} ahora={ahora} />}

      {esDueno && proveedorFacturacion().nombre === "facturapi" && <Timbrado profesionalId={profesional.id} ahora={ahora} />}

      {esDueno && <TuLogo profesionalId={profesional.id} />}

      {esDueno && (
        <Tarjeta className="space-y-3">
          <h2 className="titulo-seccion">Tus datos para facturar</h2>
          <ul className="divide-y divide-linea-suave text-sm">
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
                  <Icono nombre="ChevronRight" className="size-4 shrink-0 text-gris" />
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <Tarjeta className="space-y-3">
        <div>
          <h2 className="titulo-seccion">Tu contraseña</h2>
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
  const etiqueta = etiquetaEstado(e);
  const cubierto = fechaDelPlan(e);
  const porPagar = periodoPorPagar(e, ahora);
  const siguiente = periodoSiguiente(porPagar);
  const mes = (p: string, mayuscula = false) => nombreCiclo(p, e.ancla, mayuscula);
  const transferencia = datosTransferencia();

  return (
    <Tarjeta id="plan" className="scroll-mt-24 space-y-4" aria-labelledby="titulo-plan">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="titulo-plan" className="titulo-seccion">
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
          <p className="text-sm text-gris">{cubierto.texto}</p>
          <p className="font-marca text-2xl font-semibold">{fechaCorta(cubierto.fecha)}</p>
        </div>
        <div className="rounded-xl bg-hueso p-3">
          <p className="text-sm text-gris">Facturas este mes</p>
          <p className="font-marca text-2xl font-semibold">{c.timbres}</p>
        </div>
      </div>

      {e.estado === "PRUEBA" && c.usoPrueba?.rfcConPrueba && (
        <Aviso tipo="aviso" titulo="Tu RFC ya usó su prueba gratis">
          La prueba gratis es una por persona y tu RFC ya la tuvo en otra cuenta de fissa. Para facturar desde esta, paga tu primer mes ({mes(porPagar)}) por
          transferencia. Si crees que es un error, escríbenos a ayuda@fissa.mx.
        </Aviso>
      )}
      {e.estado === "PRUEBA" && !c.usoPrueba?.rfcConPrueba && (
        <p className="text-sm">
          Te {e.dias === 1 ? "queda 1 día" : `quedan ${e.dias} días`} de prueba gratis, sin tarjeta
          {c.usoPrueba && `, con hasta ${c.usoPrueba.limite} facturas (llevas ${c.usoPrueba.usadas})`}. Para seguir facturando después
          {c.usoPrueba?.quedan === 0 && " (ya usaste tus facturas de prueba)"}, paga tu primer mes ({mes(porPagar)}) por transferencia.
        </p>
      )}
      {e.estado === "POR_PAGAR" && (
        <Aviso tipo="aviso" titulo="Tu mes está por pagar">
          Paga {mes(porPagar)} antes del {fechaCorta(e.limite)} para seguir haciendo facturas nuevas.
        </Aviso>
      )}
      {e.estado === "VENCIDA" && (
        <Aviso tipo="error" titulo={e.finDePrueba ? "Tu prueba gratis terminó" : "Tu plan venció"}>
          Ya no puedes hacer facturas nuevas. Tu cuenta y tus datos se quedan: puedes seguir entrando, descargando, registrando pagos de tus pacientes y cancelando. Paga{" "}
          {e.finDePrueba ? "tu primer mes" : "tu mes"} ({mes(porPagar)}) y vuelves a facturar en cuanto lo confirmemos.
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
          periodos={[porPagar, siguiente].map((p) => ({ valor: p, texto: mes(p, true) }))}
          monto={c.monto.toFixed(2)}
        />
      </div>

      {c.pagos.length > 0 && (
        <div className="space-y-2 border-t border-linea pt-4">
          <h3 className="font-semibold">Pagos registrados</h3>
          <ul className="divide-y divide-linea-suave text-sm" aria-label="Pagos registrados">
            {c.pagos.slice(0, 12).map((p) => (
              <li key={p.periodo} className="flex justify-between gap-3 py-2">
                <span>{mes(p.periodo, true)}</span>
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
        <h2 className="titulo-seccion">Quién usa tu cuenta</h2>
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

const PASO: Record<EstadoOrganizacion["pendientes"][number], { t: string; d: string; href: string; externo?: boolean }> = {
  legal: { t: "Tus datos fiscales", d: "Tu nombre, régimen y código postal como en tu constancia.", href: "/app/alta/datos-fiscales" },
  certificate: { t: "Tus sellos para facturar", d: "El certificado (.cer) y la llave (.key) de tu sello digital.", href: "/app/alta/datos-fiscales" },
  manifiesto: {
    t: "Firmar la carta manifiesto",
    d: "Con ella autorizas al servicio de timbrado a firmar tus facturas ante el SAT. Se firma una vez, con tu e.firma, en el sitio del servicio de timbrado; Fissa no la ve.",
    href: URL_CARTA_MANIFIESTO,
    externo: true,
  },
};

async function Timbrado({ profesionalId, ahora }: { profesionalId: string; ahora: Date }) {
  const p = await db.profesional.findUniqueOrThrow({
    where: { id: profesionalId },
    select: { id: true, facturapiOrgId: true, facturapiEstado: true, facturapiRevisado: true },
  });
  let estado = p.facturapiEstado as EstadoOrganizacion | null;
  let revisado = p.facturapiRevisado;
  // Se consulta a lo más una vez al día al entrar; «Revisar de nuevo» lo hace al momento.
  if (!revisado || ahora.getTime() - revisado.getTime() > 24 * 3600 * 1000) {
    try {
      estado = (await revisarConexionFacturapi(p)) ?? estado;
      revisado = ahora;
    } catch (e) {
      console.error("Configuración: no se pudo consultar FacturAPI", e instanceof Error ? e.message : e);
    }
  }
  const pruebas = modoFacturapi() === "pruebas";
  const unica = usaOrganizacionUnica();
  return (
    <Tarjeta className="space-y-4" aria-labelledby="titulo-timbrado">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="titulo-timbrado" className="titulo-seccion">
            Conexión para timbrar
          </h2>
          <p className="text-sm text-gris">Tus facturas se timbran con un proveedor autorizado por el SAT.</p>
        </div>
        <Etiqueta tono={pruebas ? "ambar" : "verde"}>{pruebas ? "Modo de prueba" : "Producción"}</Etiqueta>
      </div>
      {pruebas && (
        <Aviso tipo="aviso">
          Las facturas que timbres ahora son de prueba: no van al SAT y no tienen validez fiscal.
          {unica && " Por ahora salen con el RFC de prueba del servicio, no con el tuyo."}
        </Aviso>
      )}
      {unica ? (
        <p className="text-sm text-gris">
          {estado?.listaParaProduccion
            ? "La cuenta de timbrado de Fissa está lista."
            : "Por ahora todas las cuentas timbran con la cuenta de timbrado de Fissa. Cuando se conecte la tuya, aquí verás si te falta algo."}
        </p>
      ) : !estado ? (
        <p className="text-sm text-gris">
          {p.facturapiOrgId
            ? "No pudimos consultar el servicio de timbrado. Intenta de nuevo en unos minutos."
            : "Tu cuenta se conecta al servicio de timbrado cuando guardas tus datos fiscales y tus sellos."}
        </p>
      ) : estado.pendientes.length === 0 ? (
        <p className="text-sm">
          ✓ Tu cuenta tiene todo lo necesario para timbrar con {estado.rfc ? `el RFC ${estado.rfc}` : "tu RFC"}
          {estado.sello && `; tu sello vence el ${fechaConAnio(new Date(estado.sello.vence))}`}.
        </p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm">Para timbrar con tu RFC en producción te falta:</p>
          <ul className="divide-y divide-linea-suave text-sm">
            {estado.pendientes.map((k) => {
              const paso = PASO[k];
              return (
                <li key={k}>
                  <a
                    href={paso.href}
                    {...(paso.externo ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="flex items-center justify-between gap-3 py-3 hover:text-verde"
                  >
                    <span>
                      <span className="block font-medium">{paso.t}</span>
                      <span className="text-gris">{paso.d}</span>
                    </span>
                    <span aria-hidden>{paso.externo ? "↗" : "→"}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <form action={revisarConexion} className="flex flex-wrap items-center gap-3 text-sm text-gris">
        <button type="submit" className="rounded-lg border border-linea px-3 py-1.5 font-medium text-tinta hover:border-verde hover:text-verde">
          Revisar de nuevo
        </button>
        {revisado && <span>Revisado el {fechaCorta(revisado)}.</span>}
      </form>
    </Tarjeta>
  );
}

async function TuLogo({ profesionalId }: { profesionalId: string }) {
  const logo = await db.logoProfesional.findUnique({ where: { profesionalId }, select: { actualizado: true, ancho: true, alto: true } });
  return (
    <Tarjeta className="space-y-4" aria-labelledby="titulo-logo">
      <div>
        <h2 id="titulo-logo" className="titulo-seccion">
          Tu logo
        </h2>
        <p className="text-sm text-gris">Sale arriba a la izquierda en el PDF de tus facturas, arriba de tu nombre.</p>
      </div>
      {logo && (
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-20 w-48 items-center justify-center rounded-lg border border-linea bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por la app */}
            <img src={`/app/configuracion/logo?v=${logo.actualizado.getTime()}`} alt="Tu logo actual" className="max-h-full max-w-full object-contain" />
          </div>
          <form action={quitarLogo}>
            <button type="submit" className="text-sm font-semibold text-verde hover:underline">
              Quitar logo
            </button>
          </form>
        </div>
      )}
      <FormularioLogo tieneLogo={!!logo} />
    </Tarjeta>
  );
}
