// Esquema del archivo del catálogo fiscal (Fissa_catalogo_v1.json y su Excel).
// Cada colección de «datos» es una pestaña del Excel; sus propiedades son los encabezados técnicos.
// Este archivo describe qué tipo tiene cada campo, cuáles admiten null y a qué apuntan las referencias.
// Es puro (sin base de datos): lo usan la validación, la importación, el convertidor del Excel y las pruebas.

export const COLECCIONES = [
  "Fuentes",
  "Profesiones",
  "Perfiles",
  "Maestro",
  "Productos",
  "Plantillas",
  "Opciones",
  "Insumos",
  "Reglas",
] as const;
export type Coleccion = (typeof COLECCIONES)[number];

/** texto: cadena (las claves SAT y de unidad siempre son texto). entero/decimal: número. */
export type TipoCampo = "texto" | "entero" | "decimal";

export type Campo = {
  nombre: string;
  tipo: TipoCampo;
  /** null previsto en el archivo (fichas, casos sin resolver, fuentes opcionales). */
  nulo?: boolean;
  /** Valores admitidos. Si `abierto`, un valor desconocido se acepta con aviso y bloquea la emisión. */
  valores?: readonly string[];
  abierto?: boolean;
  /** Referencia a otra colección por su ID. */
  ref?: Coleccion;
  /** Formato del texto. */
  patron?: RegExp;
};

export type DefColeccion = {
  /** Campo o campos que identifican el registro dentro de la edición. */
  llave: readonly string[];
  campos: readonly Campo[];
};

const ID_FUENTE = /^L\d{3}$/;
const ID_CONCEPTO = /^C\d{3}$/;
const CLAVE_SAT = /^\d{8}$/;
const CLAVE_UNIDAD = /^[A-Z0-9]{2,3}$/;
const fuente = (nombre: string, nulo = true): Campo => ({ nombre, tipo: "texto", nulo, ref: "Fuentes", patron: ID_FUENTE });

export const ESTADOS = ["VALIDADO", "CONDICIONADO", "FICHA_TECNICA", "PENDIENTE"] as const;
export const REVISIONES = ["NINGUNA", "SAT_EXCEPCION", "SAT_ALCANCE", "FICHA"] as const;
export const CONTROLES = [
  "BASE",
  "ACTO_ORDINARIO",
  "ALCANCE",
  "MEDICION",
  "TERRITORIO",
  "ACTO_MEDICO",
  "ESPECIALIDAD",
  "ODONTOLOGIA",
  "HIGIENISTA",
  "PRESENTACION",
  "LAB_PRIVADO",
  "ESTUDIO",
  "FICHA",
] as const;
export const FACTORES = ["Tasa", "Exento", "RESOLVER"] as const;
export const UNIDADES_SERVICIO = ["E48"] as const;
/** Regla R010: H87 por pieza; PR par, XBX caja, XPK paquete, KGM kilogramo, XTU tubo. */
export const UNIDADES_PRODUCTO = ["H87", "PR", "XBX", "XPK", "KGM", "XTU"] as const;

export const ESQUEMA: Record<Coleccion, DefColeccion> = {
  Fuentes: {
    llave: ["fuente_id"],
    campos: [
      { nombre: "fuente_id", tipo: "texto", patron: ID_FUENTE },
      { nombre: "referencia", tipo: "texto" },
      { nombre: "url", tipo: "texto", nulo: true },
    ],
  },
  Profesiones: {
    llave: ["profesion_id"],
    campos: [
      { nombre: "profesion_id", tipo: "texto", patron: /^[A-Z]{3}$/ },
      { nombre: "nombre", tipo: "texto" },
    ],
  },
  Perfiles: {
    llave: ["perfil_id"],
    campos: [
      { nombre: "perfil_id", tipo: "texto", patron: /^F\d{3}$/ },
      { nombre: "descripcion", tipo: "texto" },
      { nombre: "clave_sat", tipo: "texto", nulo: true, patron: CLAVE_SAT },
      { nombre: "unidad_base", tipo: "texto", patron: CLAVE_UNIDAD },
      { nombre: "factor_base", tipo: "texto", valores: FACTORES },
      { nombre: "tasa_base", tipo: "decimal", nulo: true },
      { nombre: "control", tipo: "texto", valores: CONTROLES, abierto: true },
      { nombre: "descripcion_sat", tipo: "texto", nulo: true },
    ],
  },
  Maestro: {
    llave: ["concepto_id"],
    campos: [
      { nombre: "concepto_id", tipo: "texto", patron: ID_CONCEPTO },
      { nombre: "nombre", tipo: "texto" },
      { nombre: "tipo", tipo: "texto", valores: ["SERVICIO", "PRODUCTO"] },
      { nombre: "perfil_id", tipo: "texto", ref: "Perfiles" },
      { nombre: "estado", tipo: "texto", valores: ESTADOS, abierto: true },
      { nombre: "revision", tipo: "texto", valores: REVISIONES, abierto: true },
      { nombre: "accion", tipo: "texto" },
      { nombre: "grupo_origen", tipo: "texto", nulo: true },
      { nombre: "fila_origen", tipo: "entero", nulo: true },
      { nombre: "confianza_origen", tipo: "texto", nulo: true },
      { nombre: "fundamento", tipo: "texto", nulo: true },
      fuente("fuente_id"),
      fuente("base_id"),
      fuente("nota_id"),
      fuente("sat_id"),
      { nombre: "nota", tipo: "texto", nulo: true },
    ],
  },
  Productos: {
    llave: ["concepto_id"],
    campos: [
      { nombre: "concepto_id", tipo: "texto", ref: "Maestro" },
      { nombre: "pregunta", tipo: "texto" },
      { nombre: "datos_requeridos", tipo: "texto" },
      { nombre: "criterio", tipo: "texto" },
    ],
  },
  Plantillas: {
    llave: ["profesion_id", "concepto_id"],
    campos: [
      { nombre: "profesion_id", tipo: "texto", ref: "Profesiones" },
      { nombre: "concepto_id", tipo: "texto", ref: "Maestro" },
      { nombre: "orden", tipo: "entero" },
      { nombre: "origen", tipo: "texto", valores: ["ORIGEN", "COMUN", "SUGERIDA"] },
    ],
  },
  Opciones: {
    llave: ["concepto_id", "clave_sat"],
    campos: [
      { nombre: "concepto_id", tipo: "texto", ref: "Maestro" },
      { nombre: "clave_sat", tipo: "texto", patron: CLAVE_SAT },
      { nombre: "descripcion_sat", tipo: "texto" },
      { nombre: "uso", tipo: "texto", valores: ["CANDIDATA", "CLASE", "RECLASIFICAR"] },
    ],
  },
  Insumos: {
    llave: ["insumo_id"],
    campos: [
      { nombre: "insumo_id", tipo: "texto", patron: /^I\d{3}$/ },
      { nombre: "nombre", tipo: "texto" },
      { nombre: "ambito", tipo: "texto", valores: ["PODOLOGIA", "MED_ODONTO"], abierto: true },
      { nombre: "accion", tipo: "texto", valores: ["INTEGRAR"], abierto: true },
      { nombre: "condicion", tipo: "texto" },
      { nombre: "fila_origen", tipo: "entero", nulo: true },
      { nombre: "confianza_origen", tipo: "texto", nulo: true },
      { nombre: "fundamento", tipo: "texto", nulo: true },
      fuente("fuente_id"),
      fuente("base_id"),
      fuente("nota_id"),
      fuente("sat_id"),
      { nombre: "nota", tipo: "texto", nulo: true },
      { nombre: "iva_origen", tipo: "texto", nulo: true },
    ],
  },
  Reglas: {
    llave: ["regla_id"],
    campos: [
      { nombre: "regla_id", tipo: "texto", patron: /^R\d{3}$/ },
      { nombre: "tema", tipo: "texto" },
      { nombre: "situacion", tipo: "texto" },
      { nombre: "accion", tipo: "texto" },
      { nombre: "fundamento", tipo: "texto", nulo: true },
      { nombre: "confianza_origen", tipo: "texto", nulo: true },
      { nombre: "fila_origen", tipo: "entero", nulo: true },
      fuente("fuente_id"),
      fuente("base_id"),
      fuente("detalle_id"),
    ],
  },
};

// ───────── Tipos de los registros (como vienen en el archivo) ─────────

export type Fuente = { fuente_id: string; referencia: string; url: string | null };
export type Profesion = { profesion_id: string; nombre: string };
export type Perfil = {
  perfil_id: string;
  descripcion: string;
  clave_sat: string | null;
  unidad_base: string;
  factor_base: string;
  tasa_base: number | null;
  control: string;
  descripcion_sat: string | null;
};
export type Concepto = {
  concepto_id: string;
  nombre: string;
  tipo: "SERVICIO" | "PRODUCTO";
  perfil_id: string;
  estado: string;
  revision: string;
  accion: string;
  grupo_origen: string | null;
  fila_origen: number | null;
  confianza_origen: string | null;
  fundamento: string | null;
  fuente_id: string | null;
  base_id: string | null;
  nota_id: string | null;
  sat_id: string | null;
  nota: string | null;
};
export type Producto = { concepto_id: string; pregunta: string; datos_requeridos: string; criterio: string };
export type Plantilla = { profesion_id: string; concepto_id: string; orden: number; origen: "ORIGEN" | "COMUN" | "SUGERIDA" };
export type Opcion = { concepto_id: string; clave_sat: string; descripcion_sat: string; uso: "CANDIDATA" | "CLASE" | "RECLASIFICAR" };
export type Insumo = {
  insumo_id: string;
  nombre: string;
  ambito: string;
  accion: string;
  condicion: string;
  fila_origen: number | null;
  confianza_origen: string | null;
  fundamento: string | null;
  fuente_id: string | null;
  base_id: string | null;
  nota_id: string | null;
  sat_id: string | null;
  nota: string | null;
  iva_origen: string | null;
};
export type Regla = {
  regla_id: string;
  tema: string;
  situacion: string;
  accion: string;
  fundamento: string | null;
  confianza_origen: string | null;
  fila_origen: number | null;
  fuente_id: string | null;
  base_id: string | null;
  detalle_id: string | null;
};

export type DatosCatalogo = {
  Fuentes: Fuente[];
  Profesiones: Profesion[];
  Perfiles: Perfil[];
  Maestro: Concepto[];
  Productos: Producto[];
  Plantillas: Plantilla[];
  Opciones: Opcion[];
  Insumos: Insumo[];
  Reglas: Regla[];
};

export type ArchivoCatalogo = {
  version_esquema: number;
  edicion: string;
  revision_origen: string;
  publicacion: string;
  conteos: Record<string, number>;
  datos: DatosCatalogo;
};

export const VERSION_ESQUEMA = 1;

/** Llave de un registro como texto («POD|C002»), para buscar duplicados y diferencias. */
export function llaveDe(coleccion: Coleccion, registro: Record<string, unknown>): string {
  return ESQUEMA[coleccion].llave.map((c) => String(registro[c] ?? "")).join("|");
}
