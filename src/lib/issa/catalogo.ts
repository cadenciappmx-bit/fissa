// Lo que Issa puede ofrecer en la pantalla: acciones (solo abren una vista de Fissa) y preguntas sugeridas.
// Se usa en el cliente y en el servidor; no lee la base ni archivos. El servidor solo devuelve la clave de una
// acción de esta lista: nunca una dirección armada en la respuesta.
import type { Permiso } from "@/lib/permisos";

export type AccionIssa = { clave: string; etiqueta: string; href: string; permiso?: Permiso };

export const ACCIONES_ISSA: readonly AccionIssa[] = [
  { clave: "inicio", etiqueta: "Ir a Inicio", href: "/app" },
  { clave: "facturar", etiqueta: "Abrir nueva factura", href: "/app/facturar", permiso: "facturar" },
  { clave: "facturas", etiqueta: "Ver mis facturas", href: "/app/facturas", permiso: "facturar" },
  { clave: "facturas-cobrar", etiqueta: "Ver facturas por cobrar", href: "/app/facturas?ver=cobrar", permiso: "facturar" },
  { clave: "globales", etiqueta: "Ver facturas globales", href: "/app/facturas/globales", permiso: "facturar" },
  { clave: "globales-capturar", etiqueta: "Capturar ventas al público", href: "/app/facturas/globales/capturar", permiso: "facturar" },
  { clave: "pacientes", etiqueta: "Ver pacientes", href: "/app/pacientes", permiso: "pacientes" },
  { clave: "pacientes-nuevo", etiqueta: "Agregar paciente", href: "/app/pacientes/nuevo", permiso: "pacientes" },
  { clave: "pedir-datos", etiqueta: "Pedir datos fiscales", href: "/app/pacientes/nuevo?modo=link", permiso: "pacientes" },
  { clave: "catalogo", etiqueta: "Abrir el catálogo", href: "/app/catalogo", permiso: "catalogo" },
  { clave: "productos", etiqueta: "Abrir Mis productos", href: "/app/productos", permiso: "catalogo" },
  { clave: "resumen", etiqueta: "Ver el resumen del mes", href: "/app/resumen", permiso: "resumen" },
  { clave: "gastos", etiqueta: "Abrir Mis gastos", href: "/app/gastos", permiso: "resumen" },
  { clave: "deducibles", etiqueta: "Ver deducibles", href: "/app/deducibles", permiso: "pacientes" },
  { clave: "configuracion", etiqueta: "Abrir configuración", href: "/app/configuracion" },
  { clave: "plan", etiqueta: "Ver mi plan", href: "/app/configuracion#plan", permiso: "configuracion" },
  { clave: "alta", etiqueta: "Revisar mi alta", href: "/app/alta", permiso: "configuracion" },
  { clave: "alta-profesion", etiqueta: "Revisar profesión y precios", href: "/app/alta/profesion", permiso: "configuracion" },
  { clave: "alta-consultorios", etiqueta: "Revisar consultorios", href: "/app/alta/consultorios", permiso: "configuracion" },
  { clave: "alta-fiscales", etiqueta: "Revisar datos fiscales y sellos", href: "/app/alta/datos-fiscales", permiso: "configuracion" },
  { clave: "ayuda", etiqueta: "Abrir Ayuda", href: "/app/ayuda" },
  { clave: "privacidad", etiqueta: "Leer el aviso de privacidad", href: "/privacidad" },
] as const;

/** «Ver facturas del mes» lleva el mes en la clave (facturas-mes:2026-12); el cliente arma la dirección. */
export const ACCION_FACTURAS_MES = /^facturas-mes:(\d{4})-(0[1-9]|1[0-2])$/;

export function accionPorClave(clave: string): AccionIssa | null {
  const m = ACCION_FACTURAS_MES.exec(clave);
  if (m) return { clave, etiqueta: "Ver facturas del mes", href: `/app/facturas?ver=timbradas&mes=${m[1]}-${m[2]}`, permiso: "facturar" };
  return ACCIONES_ISSA.find((a) => a.clave === clave) ?? null;
}

export function accionPorRuta(href: string): AccionIssa | null {
  return ACCIONES_ISSA.find((a) => a.href === href) ?? null;
}

export const permitida = (a: AccionIssa, permisos: readonly Permiso[]) => !a.permiso || permisos.includes(a.permiso);

type Sugerencia = { texto: string; permiso?: Permiso };

// Preguntas sugeridas según la pantalla (la ruta más larga que coincida). Cada una tiene respuesta en
// docs/conocimiento-fissa.md o es una consulta del servicio (lo revisa tests/issa.test.ts).
const POR_PANTALLA: { ruta: string; preguntas: Sugerencia[] }[] = [
  {
    ruta: "/app",
    preguntas: [
      { texto: "¿Cuánto facturé este mes?", permiso: "resumen" },
      { texto: "¿Cómo facturo una consulta?", permiso: "facturar" },
      { texto: "¿Cómo pido los datos del paciente?", permiso: "pacientes" },
      { texto: "¿Qué significa «Para apartar»?", permiso: "resumen" },
      { texto: "¿Qué puede hacer cada persona de mi equipo?" },
    ],
  },
  {
    ruta: "/app/facturar",
    preguntas: [
      { texto: "El paciente no trae sus datos fiscales" },
      { texto: "¿Por qué mi consulta sale sin IVA?" },
      { texto: "¿Por qué me aparece retención de ISR?" },
      { texto: "¿Qué uso de factura elijo?" },
    ],
  },
  {
    ruta: "/app/facturas",
    preguntas: [
      { texto: "¿Cuánto facturé este mes?", permiso: "resumen" },
      { texto: "¿Cómo cancelo o corrijo una factura?", permiso: "cancelar" },
      { texto: "Me pagaron una factura pendiente, ¿qué hago?" },
      { texto: "¿Cómo le mando mis facturas a mi contador?" },
      { texto: "¿Qué significan los estados de las facturas?" },
    ],
  },
  {
    ruta: "/app/facturas/globales",
    preguntas: [
      { texto: "¿Qué es la factura global?" },
      { texto: "¿Tengo que registrar cada venta el mismo día?" },
      { texto: "¿Tengo que facturar lo que me pagan en efectivo?" },
    ],
  },
  {
    ruta: "/app/pacientes",
    preguntas: [
      { texto: "¿Cómo pido los datos del paciente?" },
      { texto: "¿Por qué dice «RFC repetido»?" },
      { texto: "¿Puedo facturarle a la aseguradora del paciente?" },
    ],
  },
  {
    ruta: "/app/catalogo",
    preguntas: [
      { texto: "¿Cómo cambio mis precios?" },
      { texto: "¿Cómo agrego un servicio que no tengo?" },
      { texto: "¿Mis precios llevan IVA incluido?" },
    ],
  },
  {
    ruta: "/app/productos",
    preguntas: [
      { texto: "¿Cómo agrego los productos que vendo?" },
      { texto: "¿Mis productos llevan IVA?" },
      { texto: "¿Qué diferencia hay entre Mis productos y Mis gastos?" },
    ],
  },
  {
    ruta: "/app/resumen",
    preguntas: [
      { texto: "¿Por qué el resumen dice que se paga el mes siguiente?" },
      { texto: "¿Qué diferencia hay entre el régimen 612 y RESICO?" },
      { texto: "¿Cómo agrego gastos que no tienen XML?" },
    ],
  },
  {
    ruta: "/app/gastos",
    preguntas: [
      { texto: "¿Por qué me conviene subir mis gastos?" },
      { texto: "¿Cómo bajo el ZIP de mis facturas del SAT?" },
      { texto: "¿Qué gastos no cuentan?" },
    ],
  },
  {
    ruta: "/app/deducibles",
    preguntas: [
      { texto: "¿Cómo le mando sus deducibles a un paciente?" },
      { texto: "¿Por qué una factura no es deducible?" },
      { texto: "¿Hay un tope para los lentes?" },
    ],
  },
  {
    ruta: "/app/configuracion",
    preguntas: [
      { texto: "¿Cómo invito a mi recepción?", permiso: "usuarios" },
      { texto: "¿Cómo pongo mi logo en las facturas?", permiso: "configuracion" },
      { texto: "¿Cómo pago mi plan?", permiso: "configuracion" },
      { texto: "¿Qué puede hacer cada persona de mi equipo?" },
    ],
  },
  {
    ruta: "/app/alta",
    preguntas: [
      { texto: "¿Qué necesito para empezar a facturar?" },
      { texto: "¿Qué son los sellos digitales?" },
      { texto: "Tengo varios consultorios, ¿cómo lo manejo?" },
    ],
  },
  {
    ruta: "/app/ayuda",
    preguntas: [
      { texto: "¿Cómo contacto a soporte?" },
      { texto: "¿Qué hace Fissa con mis datos?" },
      { texto: "¿Quién hace mi declaración?" },
    ],
  },
];

const coincide = (ruta: string, base: string) => ruta === base || ruta.startsWith(base + "/");

/** Hasta tres preguntas para la pantalla actual que el usuario sí puede usar. */
export function sugerenciasPara(ruta: string, permisos: readonly Permiso[]): string[] {
  const grupo = POR_PANTALLA.filter((g) => coincide(ruta, g.ruta)).sort((a, b) => b.ruta.length - a.ruta.length)[0] ?? POR_PANTALLA[0];
  const propias = grupo.preguntas.filter((p) => !p.permiso || permisos.includes(p.permiso));
  const generales = POR_PANTALLA[0].preguntas.filter((p) => !p.permiso || permisos.includes(p.permiso));
  const lista = [...propias, ...generales].map((p) => p.texto).filter((t, i, todas) => todas.indexOf(t) === i);
  return lista.slice(0, 3);
}

/** Todas las preguntas sugeridas (para las pruebas). */
export const TODAS_LAS_SUGERENCIAS = POR_PANTALLA.flatMap((g) => g.preguntas.map((p) => p.texto));
