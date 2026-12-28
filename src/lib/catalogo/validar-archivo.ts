// Validación del archivo del catálogo, sin escribir nada. Cada problema dice hoja, ID y campo.
// Un error detiene toda la carga (claves huérfanas, duplicados, combinaciones inválidas, tipos).
// Un aviso no la detiene: marca algo que la app todavía no sabe decidir y que bloqueará su emisión.
import {
  COLECCIONES,
  ESQUEMA,
  UNIDADES_PRODUCTO,
  UNIDADES_SERVICIO,
  VERSION_ESQUEMA,
  llaveDe,
  type ArchivoCatalogo,
  type Coleccion,
  type Concepto,
  type DatosCatalogo,
  type Perfil,
} from "./esquema";

export type Problema = { hoja: string; id: string | null; campo: string | null; mensaje: string };
export type ResultadoValidacion = {
  archivo: ArchivoCatalogo | null;
  errores: Problema[];
  avisos: Problema[];
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const EDICION = /^[0-9A-Za-z][0-9A-Za-z.\-_]{1,40}$/;
const URL_PERMITIDA = /^https?:\/\/[^\s<>"]+$/;

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

export function problemaATexto(p: Problema): string {
  return [p.hoja, p.id, p.campo].filter(Boolean).join(" › ") + `: ${p.mensaje}`;
}

export function validarArchivo(entrada: unknown): ResultadoValidacion {
  const errores: Problema[] = [];
  const avisos: Problema[] = [];
  const error = (hoja: string, id: string | null, campo: string | null, mensaje: string) => errores.push({ hoja, id, campo, mensaje });
  const aviso = (hoja: string, id: string | null, campo: string | null, mensaje: string) => avisos.push({ hoja, id, campo, mensaje });

  if (!esObjeto(entrada)) {
    error("archivo", null, null, "No es un objeto JSON.");
    return { archivo: null, errores, avisos };
  }
  const permitidas = ["version_esquema", "edicion", "revision_origen", "publicacion", "conteos", "datos"];
  for (const k of Object.keys(entrada)) if (!permitidas.includes(k)) error("archivo", null, k, "Propiedad desconocida.");
  if (entrada.version_esquema !== VERSION_ESQUEMA) {
    error("archivo", null, "version_esquema", `Se esperaba ${VERSION_ESQUEMA}; esta versión de Fissa no sabe leer otra.`);
  }
  if (typeof entrada.edicion !== "string" || !EDICION.test(entrada.edicion)) error("archivo", null, "edicion", "Falta o no es válida.");
  if (typeof entrada.revision_origen !== "string" || !FECHA.test(entrada.revision_origen) || isNaN(Date.parse(entrada.revision_origen))) {
    error("archivo", null, "revision_origen", "Debe ser una fecha AAAA-MM-DD.");
  }
  if (typeof entrada.publicacion !== "string" || !entrada.publicacion.trim()) error("archivo", null, "publicacion", "Falta.");
  if (!esObjeto(entrada.conteos)) error("archivo", null, "conteos", "Falta.");
  if (!esObjeto(entrada.datos)) {
    error("archivo", null, "datos", "Falta.");
    return { archivo: null, errores, avisos };
  }
  const datos = entrada.datos;
  for (const k of Object.keys(datos)) if (!(COLECCIONES as readonly string[]).includes(k)) error(k, null, null, "Colección desconocida.");

  // ── Campos, tipos y duplicados ──
  const ids: Partial<Record<Coleccion, Set<string>>> = {};
  for (const col of COLECCIONES) {
    const lista = datos[col];
    ids[col] = new Set();
    if (!Array.isArray(lista)) {
      error(col, null, null, "Falta la colección o no es una lista.");
      continue;
    }
    const def = ESQUEMA[col];
    const nombres = def.campos.map((c) => c.nombre);
    lista.forEach((r, i) => {
      if (!esObjeto(r)) return error(col, `#${i + 1}`, null, "El registro no es un objeto.");
      const id = def.llave.map((c) => String(r[c] ?? "")).join("|") || `#${i + 1}`;
      for (const k of Object.keys(r)) if (!nombres.includes(k)) error(col, id, k, "Campo desconocido.");
      for (const c of def.campos) {
        if (!(c.nombre in r)) {
          error(col, id, c.nombre, "Falta el campo.");
          continue;
        }
        const v = r[c.nombre];
        if (v === null) {
          if (!c.nulo) error(col, id, c.nombre, "No puede ir vacío.");
          continue;
        }
        if (c.tipo === "texto") {
          if (typeof v !== "string") error(col, id, c.nombre, `Debe ser texto (llegó ${typeof v}). Las claves del SAT y de unidad se guardan como texto.`);
          else if (!v.trim()) error(col, id, c.nombre, "Texto vacío: usa null si no aplica.");
          else if (v !== v.trim()) error(col, id, c.nombre, "Tiene espacios al inicio o al final.");
          else if (c.patron && !c.patron.test(v)) error(col, id, c.nombre, `Formato no válido: «${v}».`);
          else if (c.valores && !c.valores.includes(v)) {
            if (c.abierto) aviso(col, id, c.nombre, `Valor «${v}» sin implementar: se importa, pero bloquea la emisión hasta programarlo.`);
            else error(col, id, c.nombre, `Valor «${v}» no admitido (${c.valores.join(", ")}).`);
          }
        } else if (typeof v !== "number" || !Number.isFinite(v)) {
          error(col, id, c.nombre, "Debe ser un número.");
        } else if (c.tipo === "entero" && !Number.isInteger(v)) {
          error(col, id, c.nombre, "Debe ser un número entero.");
        }
      }
      const llave = llaveDe(col, r);
      if (ids[col]!.has(llave)) error(col, id, def.llave.join(" + "), "Registro duplicado.");
      ids[col]!.add(llave);
    });
  }
  if (errores.length) return { archivo: null, errores, avisos };

  const d = datos as unknown as DatosCatalogo;
  const existe = (col: Coleccion, id: string) => ids[col]!.has(id);

  // ── Referencias ──
  for (const col of COLECCIONES) {
    for (const r of d[col] as unknown as Record<string, unknown>[]) {
      const id = llaveDe(col, r);
      for (const c of ESQUEMA[col].campos) {
        const v = r[c.nombre];
        if (c.ref && typeof v === "string" && !existe(c.ref, v)) error(col, id, c.nombre, `Apunta a «${v}», que no existe en ${c.ref}.`);
      }
    }
  }
  for (const f of d.Fuentes) if (f.url !== null && !URL_PERMITIDA.test(f.url)) error("Fuentes", f.fuente_id, "url", "No es una dirección http(s) válida.");

  // ── Combinaciones ──
  const perfiles = new Map(d.Perfiles.map((p) => [p.perfil_id, p]));
  for (const p of d.Perfiles) revisarPerfil(p, error);

  const productos = new Set(d.Productos.map((p) => p.concepto_id));
  const usados = new Set<string>();
  for (const c of d.Maestro) {
    const p = perfiles.get(c.perfil_id);
    if (!p) continue;
    usados.add(p.perfil_id);
    revisarConcepto(c, p, productos.has(c.concepto_id), error);
  }
  for (const p of d.Productos) {
    const c = d.Maestro.find((m) => m.concepto_id === p.concepto_id);
    if (c && c.tipo !== "PRODUCTO") error("Productos", p.concepto_id, "concepto_id", "Solo los conceptos de tipo PRODUCTO llevan ficha de producto.");
  }
  for (const p of d.Perfiles) if (!usados.has(p.perfil_id)) aviso("Perfiles", p.perfil_id, null, "Ningún concepto usa este perfil.");

  // Plantillas: un orden por profesión, orden positivo, y los COMUN en todas las profesiones
  const ordenes = new Set<string>();
  for (const t of d.Plantillas) {
    const id = `${t.profesion_id}|${t.concepto_id}`;
    if (t.orden < 1) error("Plantillas", id, "orden", "El orden empieza en 1.");
    const llave = `${t.profesion_id}|${t.orden}`;
    if (ordenes.has(llave)) error("Plantillas", id, "orden", `La profesión ${t.profesion_id} ya tiene un concepto con orden ${t.orden}.`);
    ordenes.add(llave);
  }
  const comunes = new Set(d.Plantillas.filter((t) => t.origen === "COMUN").map((t) => t.concepto_id));
  for (const prof of d.Profesiones) {
    const suyos = d.Plantillas.filter((t) => t.profesion_id === prof.profesion_id);
    if (!suyos.length) error("Plantillas", prof.profesion_id, "profesion_id", "La profesión no tiene plantilla.");
    for (const c of comunes) {
      if (!suyos.some((t) => t.concepto_id === c)) error("Plantillas", `${prof.profesion_id}|${c}`, "origen", `${c} es COMUN y falta en esta profesión.`);
    }
    const t = suyos.find((x) => x.origen === "COMUN" && !comunes.has(x.concepto_id));
    if (t) error("Plantillas", `${prof.profesion_id}|${t.concepto_id}`, "origen", "Combinación inválida.");
  }
  for (const t of d.Plantillas) {
    if (t.origen === "COMUN" && d.Plantillas.some((x) => x.concepto_id === t.concepto_id && x.origen !== "COMUN")) {
      error("Plantillas", `${t.profesion_id}|${t.concepto_id}`, "origen", "Un concepto COMUN no puede ir con otro origen en otra profesión.");
    }
  }

  // ── Conteos declarados ──
  if (esObjeto(entrada.conteos)) {
    for (const k of Object.keys(entrada.conteos)) {
      if (!(COLECCIONES as readonly string[]).includes(k)) error("archivo", null, `conteos.${k}`, "Colección desconocida.");
    }
    for (const col of COLECCIONES) {
      const declarado = (entrada.conteos as Record<string, unknown>)[col];
      if (declarado !== d[col].length) {
        error(col, null, "conteos", `El archivo declara ${String(declarado)} registros y trae ${d[col].length}.`);
      }
    }
  }

  return { archivo: errores.length ? null : (entrada as unknown as ArchivoCatalogo), errores, avisos };
}

type Reportar = (hoja: string, id: string | null, campo: string | null, mensaje: string) => void;

function revisarPerfil(p: Perfil, error: Reportar) {
  const id = p.perfil_id;
  if (p.factor_base === "Tasa") {
    if (p.tasa_base === null) error("Perfiles", id, "tasa_base", "Con factor Tasa la tasa no puede ir vacía (nunca se toma como 0).");
    else if (p.tasa_base < 0 || p.tasa_base > 1) error("Perfiles", id, "tasa_base", "La tasa va como decimal entre 0 y 1 (0.16, no 16).");
  } else if (p.tasa_base !== null) {
    error("Perfiles", id, "tasa_base", `Con factor ${p.factor_base} la tasa va vacía.`);
  }
  if (p.clave_sat === null && p.control !== "FICHA" && p.factor_base !== "RESOLVER") {
    error("Perfiles", id, "clave_sat", "Solo las fichas y los casos por resolver pueden ir sin clave.");
  }
  if (p.clave_sat !== null && !p.descripcion_sat) error("Perfiles", id, "descripcion_sat", "Falta la descripción del SAT de la clave.");
}

function revisarConcepto(c: Concepto, p: Perfil, tieneProducto: boolean, error: Reportar) {
  const id = c.concepto_id;
  if (c.tipo === "PRODUCTO" && !tieneProducto) error("Maestro", id, "tipo", "Un PRODUCTO necesita su registro en Productos.");
  const unidades: readonly string[] = c.tipo === "SERVICIO" ? UNIDADES_SERVICIO : UNIDADES_PRODUCTO;
  if (!unidades.includes(p.unidad_base)) {
    error("Maestro", id, "perfil_id", `La unidad ${p.unidad_base} del perfil no corresponde a un ${c.tipo.toLowerCase()} (${c.tipo === "SERVICIO" ? "R009" : "R010"}).`);
  }
  const ficha = [c.estado === "FICHA_TECNICA", c.revision === "FICHA", p.control === "FICHA"];
  if (ficha.some(Boolean) && !ficha.every(Boolean)) {
    error("Maestro", id, "estado", "FICHA_TECNICA, la revisión FICHA y el control FICHA van juntos.");
  }
  if (ficha.every(Boolean) && c.tipo !== "PRODUCTO") error("Maestro", id, "tipo", "Una ficha técnica es de un producto.");
  if (p.factor_base === "RESOLVER" && c.estado !== "PENDIENTE") error("Maestro", id, "estado", "Un perfil por RESOLVER solo puede ir en un concepto PENDIENTE.");
  if (c.estado === "PENDIENTE" && c.revision !== "SAT_ALCANCE") error("Maestro", id, "revision", "Un concepto PENDIENTE necesita la revisión SAT_ALCANCE.");
  if (c.estado === "VALIDADO" && c.revision !== "NINGUNA") error("Maestro", id, "revision", "Un concepto VALIDADO no lleva revisión pendiente.");
  if (!c.sat_id) error("Maestro", id, "sat_id", "Falta la fuente del catálogo del SAT.");
}
