// Convierte las filas de la hoja del catálogo fiscal (JSON o CSV descargado de la hoja)
// en registros listos para ConceptoMaestro y ReglaFiscal. Sin dependencias de base de datos:
// se prueba de forma aislada y lo usa scripts/importar-catalogo.ts.

export type Confianza = "CONFIRMADO" | "PROBABLE" | "POR_VERIFICAR";
export type TipoConcepto = "SERVICIO" | "PRODUCTO" | "PARTE_DEL_SERVICIO";
export type IvaMaestro = "TASA_16" | "TASA_0" | "EXENTO" | "SEGUN_SERVICIO" | "VARIABLE";

export type Fuente = { etiqueta: string; url?: string };

export type ConceptoMaestroDatos = {
  fila: number;
  profesion: string;
  concepto: string;
  tipo: TipoConcepto;
  iva: IvaMaestro;
  ivaTexto: string;
  claveSat: string | null;
  claveSatTexto: string;
  unidad: string | null;
  confianza: Confianza;
  fundamento: string;
  fuentes: Fuente[];
  nota: string;
};

export type ReglaFiscalDatos = {
  fila: number;
  clave: string;
  situacion: string;
  accion: string;
  confianza: Confianza;
  fundamento: string;
  fuentes: Fuente[];
};

export type ErrorFila = { fila: number; mensaje: string };
export type Resultado<T> = { registros: T[]; errores: ErrorFila[] };

type FilaCruda = Record<string, unknown> & { fila?: number };

// ───────────── utilidades ─────────────

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const normal = (s: string) => sinAcentos(s).toLowerCase().trim();

export function slug(s: string): string {
  return normal(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function texto(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && v && "markdown" in v) return String((v as { markdown: unknown }).markdown ?? "");
  if (typeof v === "object" && v && "shown" in v) return String((v as { shown: unknown }).shown ?? "");
  return String(v).trim();
}

/** Busca una columna por nombre sin importar acentos ni mayúsculas. */
function columna(fila: FilaCruda, ...nombres: string[]): string {
  const buscados = nombres.map(normal);
  for (const [k, v] of Object.entries(fila)) {
    if (buscados.includes(normal(k))) return texto(v);
  }
  return "";
}

export function parseConfianza(v: string): Confianza | null {
  const n = normal(v);
  if (n === "confirmado") return "CONFIRMADO";
  if (n === "probable") return "PROBABLE";
  if (n === "por verificar") return "POR_VERIFICAR";
  return null;
}

export function parseTipo(v: string): TipoConcepto | null {
  const n = normal(v);
  if (n === "servicio") return "SERVICIO";
  if (n === "producto") return "PRODUCTO";
  if (n === "parte del servicio") return "PARTE_DEL_SERVICIO";
  return null;
}

export function parseIva(v: string): IvaMaestro | null {
  const n = normal(v).replace(/\s+/g, " ");
  if (n.includes("en el servicio")) return "SEGUN_SERVICIO";
  if (/16 ?%? o exento|exento o 16/.test(n)) return "VARIABLE";
  if (n === "exento") return "EXENTO";
  if (/^0(\.0+)? ?%$/.test(n) || n === "0" || n === "0.0") return "TASA_0";
  if (/^16(\.0+)? ?%$/.test(n) || n === "0.16") return "TASA_16";
  return null;
}

/** Clave de producto o servicio del SAT: 8 dígitos. «Según …» o «Clave del servicio» → null. */
export function parseClaveSat(v: string): string | null {
  const limpio = v.replace(/^'/, "").trim();
  return /^\d{8}$/.test(limpio) ? limpio : null;
}

export function parseUnidad(v: string): string | null {
  const limpio = v.trim();
  if (!limpio || limpio === "—" || limpio === "-") return null;
  return /^[A-Z0-9]{2,3}$/.test(limpio) ? limpio : null;
}

/** Lee «[Etiqueta](url)» en markdown, URLs sueltas o texto simple; una fuente por línea. */
export function parseFuentes(v: string): Fuente[] {
  const fuentes: Fuente[] = [];
  for (const linea of v.split(/\r?\n|;\s*/)) {
    const l = linea.trim();
    if (!l) continue;
    const md = [...l.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)];
    if (md.length) {
      for (const m of md) fuentes.push({ etiqueta: m[1].trim(), url: m[2].trim() });
    } else if (/^https?:\/\//.test(l)) {
      fuentes.push({ etiqueta: new URL(l).hostname.replace(/^www\./, ""), url: l });
    } else {
      fuentes.push({ etiqueta: l });
    }
  }
  return fuentes;
}

// ───────────── claves estables de las reglas ─────────────
// El código se refiere a las reglas por clave, no por fila, para que mover filas en la hoja
// no rompa nada. Una situación nueva recibe una clave derivada de su texto.
const CLAVES_REGLAS: Record<string, string> = {
  "el paciente quiere deducir su consulta": "deduccion",
  "el paciente pago en efectivo": "pago-efectivo",
  "el paciente pago con transferencia o tarjeta": "pago-transferencia-tarjeta",
  "el paciente tributa en resico como persona fisica": "paciente-resico",
  "se factura a una empresa y el profesional esta en actividades profesionales": "retencion-612",
  "se factura a una empresa y el profesional esta en resico": "retencion-626",
  "una factura con servicio y producto": "factura-mixta",
  "servicio": "unidad-servicio",
  "producto": "unidad-producto",
  "ventas que nadie pidio facturar": "factura-global",
  "medico persona fisica con titulo": "medico-exento",
  "servicio exento (medico, dentista)": "exento-vs-tasa-0",
  "medico o dentista le factura a una empresa": "retencion-medico-empresa",
  "medico que tambien vende medicinas": "medico-vende-medicinas",
  "clinica constituida como s.a. de c.v.": "clinica-sa",
  "paciente con incapacidad o discapacidad": "discapacidad-d02",
  "venta de lentes graduados": "lentes-graduados",
  "estimulo fronterizo en 2026": "estimulo-fronterizo",
  "emision y cancelacion desde 2026": "emision-cancelacion",
  "registro: donde atiende el profesional": "registro-consultorio",
  "impuestos estatales sobre honorarios": "impuesto-cedular",
};

export function claveRegla(situacion: string): string {
  return CLAVES_REGLAS[normal(situacion)] ?? slug(situacion);
}

// ───────────── parsers de pestañas ─────────────

export function parseCatalogo(filas: FilaCruda[]): Resultado<ConceptoMaestroDatos> {
  const registros: ConceptoMaestroDatos[] = [];
  const errores: ErrorFila[] = [];

  filas.forEach((f, i) => {
    const fila = typeof f.fila === "number" ? f.fila : i + 2; // la fila 1 es el encabezado
    const profesion = columna(f, "Profesión");
    const concepto = columna(f, "Concepto");
    if (!profesion && !concepto) return; // fila vacía

    const tipoTxt = columna(f, "Tipo");
    const ivaTexto = columna(f, "IVA");
    const claveTxt = columna(f, "Clave SAT");
    const unidadTxt = columna(f, "Unidad");
    const confTxt = columna(f, "Confianza");

    const tipo = parseTipo(tipoTxt);
    const iva = parseIva(ivaTexto);
    const confianza = parseConfianza(confTxt);
    const fallas: string[] = [];
    if (!profesion) fallas.push("falta la profesión");
    if (!concepto) fallas.push("falta el concepto");
    if (!tipo) fallas.push(`tipo desconocido «${tipoTxt}»`);
    if (!iva) fallas.push(`IVA desconocido «${ivaTexto}»`);
    if (!confianza) fallas.push(`confianza desconocida «${confTxt}»`);

    const claveSat = parseClaveSat(claveTxt);
    // Un servicio o producto con clave escrita debe ser de 8 dígitos.
    if (!claveSat && /^'?\d/.test(claveTxt)) fallas.push(`clave SAT inválida «${claveTxt}»`);
    const unidad = parseUnidad(unidadTxt);
    if (!unidad && unidadTxt && unidadTxt !== "—" && unidadTxt !== "-") fallas.push(`unidad inválida «${unidadTxt}»`);

    if (fallas.length) {
      errores.push({ fila, mensaje: fallas.join("; ") });
      return;
    }
    registros.push({
      fila,
      profesion,
      concepto,
      tipo: tipo!,
      iva: iva!,
      ivaTexto,
      claveSat,
      claveSatTexto: claveTxt.replace(/^'/, ""),
      unidad,
      confianza: confianza!,
      fundamento: columna(f, "Fundamento"),
      fuentes: parseFuentes(columna(f, "Fuente")),
      nota: columna(f, "Nota"),
    });
  });

  const filasVistas = new Set<number>();
  for (const r of registros) {
    if (filasVistas.has(r.fila)) errores.push({ fila: r.fila, mensaje: "fila repetida" });
    filasVistas.add(r.fila);
  }
  return { registros, errores };
}

export function parseReglas(filas: FilaCruda[]): Resultado<ReglaFiscalDatos> {
  const registros: ReglaFiscalDatos[] = [];
  const errores: ErrorFila[] = [];
  const claves = new Set<string>();

  filas.forEach((f, i) => {
    const fila = typeof f.fila === "number" ? f.fila : i + 2;
    const situacion = columna(f, "Situación");
    const accion = columna(f, "Qué hace el sistema");
    if (!situacion && !accion) return;
    const confTxt = columna(f, "Confianza");
    const confianza = parseConfianza(confTxt);
    const fallas: string[] = [];
    if (!situacion) fallas.push("falta la situación");
    if (!accion) fallas.push("falta «Qué hace el sistema»");
    if (!confianza) fallas.push(`confianza desconocida «${confTxt}»`);
    const clave = claveRegla(situacion);
    if (claves.has(clave)) fallas.push(`situación repetida («${clave}»)`);
    if (fallas.length) {
      errores.push({ fila, mensaje: fallas.join("; ") });
      return;
    }
    claves.add(clave);
    registros.push({
      fila,
      clave,
      situacion,
      accion,
      confianza: confianza!,
      fundamento: columna(f, "Fundamento"),
      fuentes: parseFuentes(columna(f, "Fuente")),
    });
  });
  return { registros, errores };
}

// ───────────── CSV ─────────────

/** CSV con comillas dobles (RFC 4180), como el que descarga la hoja. Devuelve objetos por encabezado. */
export function leerCsv(contenido: string): FilaCruda[] {
  const texto = contenido.replace(/^﻿/, "");
  const filas: string[][] = [];
  let campo = "";
  let fila: string[] = [];
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
    } else campo += c;
  }
  if (campo || fila.length) {
    fila.push(campo);
    filas.push(fila);
  }
  const [encabezado, ...resto] = filas;
  if (!encabezado) return [];
  return resto
    .map((r, i) => {
      const obj: FilaCruda = { fila: i + 2 };
      encabezado.forEach((h, j) => (obj[h.trim()] = r[j] ?? ""));
      return { obj, vacia: !r.some((v) => v.trim()) };
    })
    .filter((x) => !x.vacia)
    .map((x) => x.obj);
}
