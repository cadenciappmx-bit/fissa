// Cómo contesta Issa. Sin modelo de IA: las dudas se buscan en docs/conocimiento-fissa.md y las cifras salen de la
// base de Fissa con los permisos del usuario. Nada de aquí inventa montos ni reglas.
import type { Permiso } from "@/lib/permisos";
import { accionPorRuta } from "./catalogo";
import { buscar, indexar, leerConocimiento, normalizar, textoPlano } from "./conocimiento";
import type { Mes } from "@/lib/meses";

export type EstadoIssa = "idle" | "success" | "alert";
export type RespuestaIssa = { text: string; status?: EstadoIssa; action?: string };

export type Facturado = { total: number; facturas: number; porConsultorio: { nombre: string; total: number; facturas: number }[] };

/** Lo que el servicio puede consultar de la cuenta. El servidor lo arma con la sesión; las pruebas, con datos ficticios. */
export type FuentesIssa = {
  permisos: readonly Permiso[];
  ahora: Date;
  meses: (ahora: Date, n: number) => Mes[];
  facturadoDelMes: (mes: Mes) => Promise<Facturado>;
  porCobrar: () => Promise<{ monto: number; facturas: number }>;
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const formato = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const pesos = (n: number) => `${formato.format(n)} MXN`;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Lo que parece un dato personal se quita antes de buscar. La pregunta no se guarda ni se manda a nadie.
const DATOS_PERSONALES: [RegExp, string][] = [
  [/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/gi, "un RFC"],
  [/\b[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d\b/gi, "una CURP"],
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, "un correo"],
  [/(?:\+?52[\s-]?)?(?:\d[\s-]?){10}\b/g, "un teléfono"],
];

export function quitarDatosPersonales(pregunta: string): { limpia: string; quitados: string[] } {
  let limpia = pregunta;
  const quitados: string[] = [];
  for (const [patron, nombre] of DATOS_PERSONALES) {
    if (patron.test(limpia)) quitados.push(nombre);
    patron.lastIndex = 0;
    limpia = limpia.replace(patron, " ");
  }
  return { limpia: limpia.replace(/\s+/g, " ").trim(), quitados };
}

const FISCAL = /\b(iva|isr|sat|impuesto|impuestos|deduc\w*|declara\w*|regimen|resico|retenc\w*|retien\w*|tasa|exent\w*|contab\w*|multa\w*|recargo\w*|ieps|cfdi)\b/;

// «¿Cuánto facturé este mes?», «cuánto llevo vendido en noviembre», «total facturado del mes pasado»…
const FACTURADO = /\b(cuanto|cuanta|total|monto|suma)\b.*\b(factur\w*|vend\w*|ingres\w*|llevo|gane|ganado|cobrado)\b|\b(factur\w*|vend\w*)\b.*\b(este mes|mes pasado|del mes|en el mes)\b/;
const POR_COBRAR = /\b(por cobrar|me deben|me debe|no me (han )?pagad\w*|pendientes? de pago|cuanto me falta cobrar)\b/;
const COMO = /\b(como|donde|que es|que significa|por que|para que)\b/;

function mesPedido(texto: string, f: FuentesIssa): Mes | "futuro" {
  const [anterior, actual] = f.meses(f.ahora, 2);
  if (/\bmes pasado\b|\bmes anterior\b/.test(texto)) return anterior;
  const i = MESES.findIndex((m) => new RegExp(`\\b${m}\\b`).test(texto));
  if (i < 0) return actual;
  const anio = /\b(20\d\d)\b/.exec(texto)?.[1];
  const ultimos = f.meses(f.ahora, 24);
  if (anio) {
    const mes = ultimos.find((m) => m.mes === i && m.anio === Number(anio));
    return mes ?? "futuro";
  }
  return [...ultimos].reverse().find((m) => m.mes === i) ?? actual;
}

const SIN_DINERO: RespuestaIssa = {
  text: "Tu usuario no puede ver importes de la cuenta: eso lo ven la titular y los profesionales. Sí te puedo explicar cómo facturar o cómo pedir datos a un paciente.",
  status: "alert",
};

async function consultaFacturado(texto: string, f: FuentesIssa): Promise<RespuestaIssa> {
  if (!f.permisos.includes("resumen")) return SIN_DINERO;
  const mes = mesPedido(texto, f);
  if (mes === "futuro") return { text: "Ese mes todavía no llega o es de hace más de dos años. Dime un mes de los últimos 24 y te digo cuánto facturaste.", status: "alert" };
  const [, actual] = f.meses(f.ahora, 2);
  const enCurso = mes.inicio.getTime() === actual.inicio.getTime();
  const nombre = `${mes.largo} de ${mes.anio}`;
  const d = await f.facturadoDelMes(mes);
  const clave = `facturas-mes:${mes.anio}-${String(mes.mes + 1).padStart(2, "0")}`;
  if (!d.facturas) return { text: `En ${nombre} no tienes facturas timbradas${enCurso ? " todavía" : ""}.`, action: f.permisos.includes("facturar") ? clave : undefined };
  const lineas = [
    `En ${nombre} ${enCurso ? "llevas" : "facturaste"} ${pesos(d.total)} en ${plural(d.facturas, "factura timbrada", "facturas timbradas")}.`,
    "Es la suma del total de cada factura, con las globales de ventas al público. No cuenta las canceladas ni las que esperan timbrarse.",
  ];
  if (d.porConsultorio.length > 1) lineas.push(["Por consultorio:", ...d.porConsultorio.map((c) => `• ${c.nombre}: ${pesos(c.total)} (${plural(c.facturas, "factura", "facturas")})`)].join("\n"));
  lineas.push("Lo facturado no siempre es lo que ya te pagaron; para tus impuestos cuenta lo cobrado.");
  return { text: lineas.join("\n\n"), status: "success", action: f.permisos.includes("facturar") ? clave : undefined };
}

async function consultaPorCobrar(f: FuentesIssa): Promise<RespuestaIssa> {
  if (!f.permisos.includes("resumen")) return SIN_DINERO;
  const c = await f.porCobrar();
  if (!c.facturas) return { text: "No tienes facturas por cobrar: todas las que hiciste «a crédito» ya tienen su pago registrado.", status: "success", action: "facturas-cobrar" };
  return {
    text: `Te deben ${pesos(c.monto)} en ${plural(c.facturas, "factura", "facturas")} que hiciste «a crédito». Cuando te paguen, registra el pago en el detalle de cada una para que Fissa haga el complemento.`,
    status: "success",
    action: "facturas-cobrar",
  };
}

let indice: ReturnType<typeof indexar> | null = null;
let documento = "";

/** Prepara el buscador con el texto del documento (se hace una vez por proceso). */
export function cargarConocimiento(md: string) {
  if (md === documento && indice) return indice;
  documento = md;
  indice = indexar(leerConocimiento(md));
  return indice;
}

const PROBLEMA = /\b(falta\w*|no trae|no tengo|no tiene|sin datos|no puedo|no me deja|no funciona|rechaz\w*|bloque\w*|error|equivoque|mal)\b/;

function desdeDocumento(texto: string, ruta: string, permisos: readonly Permiso[], md: string): RespuestaIssa {
  const resultados = buscar(cargarConocimiento(md), texto, ruta);
  const mejor = resultados[0];
  const fiscal = FISCAL.test(normalizar(texto));
  if (!mejor || mejor.confianza < 0.5 || mejor.puntos < 3) {
    if (fiscal)
      return {
        text: "Con lo que sé de Fissa no tengo fundamento para contestarte eso con seguridad, y prefiero no adivinar en temas de impuestos. Pregúntaselo a tu contador. Si tu duda es de cómo hacerlo en Fissa, dímelo con otras palabras o escríbenos desde Ayuda.",
        status: "alert",
        action: "ayuda",
      };
    return {
      text: "No encontré eso en lo que sé de Fissa. Prueba con otras palabras, por ejemplo «¿cómo cancelo una factura?», o escríbenos desde Ayuda.",
      status: "alert",
      action: "ayuda",
    };
  }
  const e = mejor.entrada;
  const partes = [textoPlano(e.respuesta)];
  if (fiscal || e.seccion.startsWith("Lo básico") || e.seccion.includes("IVA")) {
    if (!/contador/.test(e.respuesta)) partes.push("Es orientación general y no sustituye a tu contador.");
  }
  partes.push(`De la guía de Fissa: «${e.titulo}»`);
  const accion = e.ir ? accionPorRuta(e.ir) : null;
  return {
    text: partes.join("\n\n"),
    status: PROBLEMA.test(normalizar(texto)) ? "alert" : "idle",
    action: accion && (!accion.permiso || permisos.includes(accion.permiso)) ? accion.clave : undefined,
  };
}

/** Contesta una pregunta. `md` es el texto de docs/conocimiento-fissa.md. */
export async function responderIssa(pregunta: string, ruta: string, f: FuentesIssa, md: string): Promise<RespuestaIssa> {
  const { limpia, quitados } = quitarDatosPersonales(String(pregunta).slice(0, 500));
  const aviso = quitados.length ? `No hace falta escribir datos personales aquí: quité ${quitados.join(" y ")} de tu pregunta y no lo guardé.` : "";
  const texto = normalizar(limpia);
  if (!texto) return { text: aviso || "Escríbeme tu duda con palabras, por ejemplo «¿cómo facturo una consulta?».", status: "alert" };

  let r: RespuestaIssa;
  if (POR_COBRAR.test(texto) && !COMO.test(texto)) r = await consultaPorCobrar(f);
  else if (FACTURADO.test(texto) && !/\bcomo\b/.test(texto)) r = await consultaFacturado(texto, f);
  else r = desdeDocumento(limpia, ruta, f.permisos, md);
  return aviso ? { ...r, text: `${aviso}\n\n${r.text}`, status: r.status === "success" ? "success" : "alert" } : r;
}
