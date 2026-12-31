// Decisión fiscal de un concepto de la cuenta con la edición vigente del catálogo. Pura.
// Devuelve el desglose validado (clave, unidad, IVA base, reglas aplicadas y copia de la decisión) o un
// bloqueo con su motivo y lo que falta, cada cosa con la acción que la resuelve. Nunca convierte una
// tasa nula en 0, nunca usa una clave genérica ni una tasa por omisión para quitar un bloqueo, y lo
// que no reconoce (control, estado o regla) lo bloquea con un mensaje claro.
import type { Faltante, RenglonEntrada } from "../fiscal/motor";
import type { IvaBase } from "../fiscal/iva";
import { rutaServicio } from "../compras/flujos";
import { CONTROLES, ESTADOS } from "./esquema";
import type { IndiceCatalogo } from "./indice";

export type Titulo = "MEDICO" | "CIRUJANO_DENTISTA" | "OTRO" | "SIN_TITULO";
export type PerfilEmisor = { titulo: Titulo | null; cedula: string | null };

/** Respuestas que el profesional dio una vez para un servicio de su catálogo (ConceptoPersonal.confirmacion). */
export type Confirmacion = {
  edicion?: string;
  fecha?: string;
  ordinario?: "si" | "no" | "exencion_solicitada"; // ACTO_ORDINARIO
  incluida?: "si" | "no"; // MEDICION: ¿va incluida en la consulta?
  territorio?: "si" | "no"; // TERRITORIO
  prestador?: "si" | "no"; // ACTO_MEDICO, ESPECIALIDAD, ODONTOLOGIA: lo presta y lo factura la misma persona
  independiente?: "si" | "no"; // HIGIENISTA, LAB_PRIVADO
  clave?: string; // ALCANCE, ESPECIALIDAD: clave elegida entre las del catálogo
  estudio?: "ultrasonido" | "rayos_x"; // ESTUDIO
  alcance?: "TOMA_TECNICA" | "DIAGNOSTICO" | "AMBOS"; // ESTUDIO
};

export type ArticuloParaDecision = {
  id: string;
  estado: "PREGUNTA" | "BORRADOR" | "IDENTIFICADO" | "REVISION" | "USO_INTERNO" | "DESCARTADO";
  conceptoId: string | null;
  claveSat: string | null;
  unidadVenta: string | null;
  fuenteClave: string | null;
  version: number;
  motivo: string | null;
};

export type ConceptoParaDecision = {
  id: string;
  nombre: string;
  conceptoId: string | null;
  confirmacion: Confirmacion | null;
  articulo: ArticuloParaDecision | null;
};

export type Resolucion = {
  id: string;
  conceptoId: string;
  supuesto: string;
  profesionalId: string | null;
  claveSat: string;
  unidad: string;
  factor: string; // Tasa | Exento
  tasa: number | null;
  documento: string;
  vigenteDesde: Date;
  vigenteHasta: Date | null;
  version: number;
};

/** Pregunta de un servicio: se contesta una vez y se guarda en la confirmación del concepto. */
export type PreguntaServicio = {
  campo: keyof Confirmacion;
  texto: string;
  ayuda?: string;
  opciones: { etiqueta: string; valor: string }[];
};

export type Copia = {
  conceptoRef: string;
  edicion: string;
  perfilId: string;
  control: string;
  reglas: string[];
  decision: Record<string, unknown>;
};

export type Decision =
  | {
      ok: true;
      tipo: "SERVICIO" | "PRODUCTO";
      claveSat: string;
      unidad: string;
      iva: IvaBase;
      copia: Copia;
      avisos: { regla: string; texto: string }[];
      porque: string[];
    }
  | {
      ok: false;
      tipo: "SERVICIO" | "PRODUCTO";
      motivo: string;
      faltantes: Faltante[];
      pregunta?: PreguntaServicio;
      /** Se puede guardar como borrador mientras se resuelve. */
      borrador: true;
      porque: string[];
    };

const hrefConcepto = (id: string) => `/app/catalogo?resolver=${id}`;
const hrefArticulo = (id: string) => `/app/productos/${id}`;

/** El IVA base del perfil o de una resolución. RESOLVER o una tasa que no existe no se adivinan. */
export function ivaDeFactor(factor: string, tasa: number | null): IvaBase | null {
  if (factor === "Exento") return tasa === null ? "EXENTO" : null;
  if (factor === "Tasa") {
    if (tasa === 0.16) return "TASA_16";
    if (tasa === 0) return "TASA_0";
  }
  return null;
}

export function preguntaDeServicio(indice: IndiceCatalogo, conceptoId: string, control: string): PreguntaServicio | null {
  const ruta = rutaServicio(conceptoId);
  switch (control) {
    // ACTO_ORDINARIO y TERRITORIO no preguntan: si está en tu lista y lo ofreces, es tu atención
    // ordinaria; y una consulta en línea la das desde México aunque el paciente esté fuera (LIVA art. 16).
    case "MEDICION":
      return {
        campo: "incluida",
        texto: ruta?.pregunta ?? "¿La medición está incluida en la consulta?",
        ayuda: "Si va dentro de la consulta, la quitamos de tu lista para no cobrarla dos veces.",
        opciones: [
          { etiqueta: "Sí, va dentro de la consulta", valor: "si" },
          { etiqueta: "No, la cobro aparte", valor: "no" },
        ],
      };
    case "ACTO_MEDICO":
    case "ESPECIALIDAD":
    case "ODONTOLOGIA":
      return {
        campo: "prestador",
        texto: "¿Tú das la consulta y tú mismo la facturas?",
        ayuda: "Si la da otra persona o la cobra una clínica, la factura quien la da o la clínica, no tú.",
        opciones: [
          { etiqueta: "Sí", valor: "si" },
          { etiqueta: "No, la factura otra persona o una clínica", valor: "no" },
        ],
      };
    case "HIGIENISTA":
      return {
        campo: "independiente",
        texto: "¿La limpieza la cobras como servicio aparte de una consulta dental?",
        ayuda: "Si va dentro de la consulta, la quitamos de tu lista para no cobrarla dos veces.",
        opciones: [
          { etiqueta: "Sí, la cobro aparte", valor: "si" },
          { etiqueta: "No, va dentro de la consulta", valor: "no" },
        ],
      };
    case "LAB_PRIVADO":
      return {
        campo: "independiente",
        texto: "¿Cobras este estudio por separado?",
        ayuda: "Si va dentro de otro servicio, lo quitamos de tu lista para no cobrarlo dos veces.",
        opciones: [
          { etiqueta: "Sí, lo cobro aparte", valor: "si" },
          { etiqueta: "No, va dentro de otro servicio", valor: "no" },
        ],
      };
    case "ALCANCE": {
      const perfil = indice.perfilDe(conceptoId);
      const opciones = indice.opciones(conceptoId).filter((o) => o.uso === "CANDIDATA");
      return {
        campo: "clave",
        texto: "¿Qué describe mejor lo que cobras?",
        opciones: [
          ...(perfil?.clave_sat ? [{ etiqueta: perfil.descripcion_sat ?? perfil.descripcion, valor: perfil.clave_sat }] : []),
          ...opciones.map((o) => ({ etiqueta: o.descripcion_sat, valor: o.clave_sat })),
        ],
      };
    }
    case "ESTUDIO":
      return {
        campo: "estudio",
        texto: "¿Qué estudio es?",
        opciones: Object.keys(ruta?.estudios ?? { ultrasonido: "", rayos_x: "" }).map((k) => ({ etiqueta: k === "rayos_x" ? "Rayos X" : "Ultrasonido", valor: k })),
      };
    default:
      return null;
  }
}

function preguntaAlcanceEstudio(): PreguntaServicio {
  return {
    campo: "alcance",
    texto: "¿Se cobra toma técnica, diagnóstico médico o ambos?",
    opciones: [
      { etiqueta: "Solo la toma técnica", valor: "TOMA_TECNICA" },
      { etiqueta: "El diagnóstico médico", valor: "DIAGNOSTICO" },
      { etiqueta: "Ambos", valor: "AMBOS" },
    ],
  };
}

function resolucionVigente(rs: Resolucion[], conceptoId: string, supuesto: string, profesionalId: string, fecha: Date): Resolucion | undefined {
  return rs
    .filter((r) => r.conceptoId === conceptoId && r.supuesto === supuesto && (!r.profesionalId || r.profesionalId === profesionalId))
    .filter((r) => r.vigenteDesde <= fecha && (!r.vigenteHasta || r.vigenteHasta > fecha))
    .sort((a, b) => Number(Boolean(b.profesionalId)) - Number(Boolean(a.profesionalId)) || b.version - a.version)[0];
}

export function decidir(args: {
  indice: IndiceCatalogo;
  profesionalId: string;
  emisor: PerfilEmisor;
  concepto: ConceptoParaDecision;
  resoluciones: Resolucion[];
  fecha: Date;
}): Decision {
  const { indice, emisor, concepto: c, fecha } = args;
  const cat = indice.concepto(c.conceptoId);
  const porque: string[] = [];
  const tipoDe = cat?.tipo ?? (c.articulo ? "PRODUCTO" : "SERVICIO");
  const bloqueo = (motivo: string, faltantes: Faltante[], pregunta?: PreguntaServicio): Decision => ({ ok: false, tipo: tipoDe, motivo, faltantes, pregunta, borrador: true, porque });

  if (!cat) {
    if (c.articulo) return bloqueoArticulo(c, porque);
    return bloqueo(`«${c.nombre}» no está en el catálogo de esta edición.`, [{ tipo: "REVISION", texto: "Fissa lo está clasificando; te avisamos al resolverlo.", href: hrefConcepto(c.id) }]);
  }
  const perfil = indice.perfil(cat.perfil_id);
  if (!perfil) return bloqueo(`El catálogo no tiene el perfil de «${c.nombre}».`, [{ tipo: "CATALOGO", texto: "Error del catálogo: avisamos a Fissa." }]);
  if (!(ESTADOS as readonly string[]).includes(cat.estado) || !(CONTROLES as readonly string[]).includes(perfil.control)) {
    return bloqueo(`«${c.nombre}» tiene una condición que esta versión de Fissa no sabe aplicar (${cat.estado} / ${perfil.control}).`, [{ tipo: "CATALOGO", texto: "Lo revisa Fissa: no se puede emitir hasta implementarla." }]);
  }
  porque.push(`Concepto del catálogo ${cat.concepto_id}: «${cat.nombre}» (edición ${indice.edicion}).`);
  const reglas: string[] = [cat.tipo === "SERVICIO" ? "R009" : "R010"];
  const conf = c.confirmacion ?? {};
  let clave = perfil.clave_sat;
  let unidad = perfil.unidad_base;
  let factor = perfil.factor_base;
  let tasa = perfil.tasa_base;
  const decision: Record<string, unknown> = { estado: cat.estado, revision: cat.revision, confirmacion: c.confirmacion };
  const avisos: { regla: string; texto: string }[] = [];

  // ── Productos: el artículo real decide clave y unidad; el perfil, el IVA ──
  if (cat.tipo === "PRODUCTO") {
    const a = c.articulo;
    if (!a || a.estado !== "IDENTIFICADO") return bloqueoArticulo(c, porque);
    if (a.conceptoId !== cat.concepto_id) {
      return bloqueo(`«${c.nombre}» se identificó como otra familia del catálogo.`, [{ tipo: "ARTICULO", texto: "Revisa qué es el artículo.", href: hrefArticulo(a.id) }]);
    }
    if (!a.claveSat || !a.unidadVenta) return bloqueoArticulo(c, porque);
    clave = a.claveSat;
    unidad = a.unidadVenta;
    decision.articulo = { id: a.id, version: a.version, fuenteClave: a.fuenteClave };
    porque.push(a.fuenteClave === "XML_PROVEEDOR" ? `Clave ${clave} de tu proveedor: lo revendes sin transformarlo.` : `Clave ${clave} por lo que describiste del empaque.`);
    if (perfil.control === "PRESENTACION" || perfil.control === "FICHA") porque.push("Artículo y unidad de venta confirmados.");
  } else {
    // ── Servicios: control del perfil ──
    const pregunta = preguntaDeServicio(indice, cat.concepto_id, perfil.control);
    const pedir = (motivo: string, p: PreguntaServicio | null = pregunta) =>
      bloqueo(motivo, [{ tipo: "CONFIRMAR", texto: p?.texto ?? motivo, href: hrefConcepto(c.id) }], p ?? undefined);
    switch (perfil.control) {
      case "BASE":
        break;
      case "ACTO_ORDINARIO":
        // Respuestas de ediciones anteriores: «no es este servicio» lo quita; pedir exención no la aplica
        if (conf.ordinario === "no") return bloqueo("Dijiste que no es este servicio: no lo pongas en tus facturas.", [{ tipo: "QUITAR", texto: "Desmarca «Lo ofrezco» y agrega el servicio que sí cobras." }]);
        if (conf.ordinario === "exencion_solicitada") avisos.push({ regla: "CATALOGO", texto: "La exención de IVA es solo para actos que requieren título de médico (LIVA art. 15, fr. XIV): este servicio va al 16%." });
        porque.push("Lo ofreces como parte de tu profesión: es tu atención ordinaria y va con la clasificación ordinaria del catálogo.");
        break;
      case "ALCANCE":
        if (!conf.clave) return pedir("Falta decir qué describe mejor lo que cobras.");
        if (conf.clave !== perfil.clave_sat && !indice.opciones(cat.concepto_id).some((o) => o.uso === "CANDIDATA" && o.clave_sat === conf.clave)) return pedir("La opción elegida ya no está en el catálogo: elige otra vez.");
        clave = conf.clave;
        break;
      case "ESPECIALIDAD":
      case "ACTO_MEDICO":
      case "ODONTOLOGIA": {
        const requerido: Titulo = perfil.control === "ODONTOLOGIA" ? "CIRUJANO_DENTISTA" : "MEDICO";
        const faltan: Faltante[] = [];
        if (emisor.titulo !== requerido) faltan.push({ tipo: "PERFIL", texto: requerido === "MEDICO" ? "Este servicio exento pide título de médico: regístralo en tu perfil." : "Este servicio exento pide título de cirujano dentista: regístralo en tu perfil.", href: "/app/alta/profesion" });
        if (!emisor.cedula) faltan.push({ tipo: "PERFIL", texto: "Agrega tu cédula profesional en tu perfil.", href: "/app/alta/profesion" });
        if (faltan.length) return bloqueo("Para facturarlo exento faltan datos de tu título.", faltan);
        if (!conf.prestador) return pedir("Confirma una vez quién da y quién factura el servicio.");
        if (conf.prestador !== "si") return bloqueo("Si la da otra persona o la cobra una clínica, no la facturas tú: la factura quien la da, con su título, o la clínica.", [{ tipo: "QUITAR", texto: "La quitamos de tu lista. Si te equivocaste, cambia tu respuesta." }]);
        if (perfil.control === "ESPECIALIDAD") {
          const opciones = indice.opciones(cat.concepto_id).filter((o) => o.uso === "CANDIDATA");
          if (!conf.clave || !opciones.some((o) => o.clave_sat === conf.clave)) {
            return pedir("Falta tu especialidad.", { campo: "clave", texto: "¿Cuál es tu especialidad?", opciones: opciones.map((o) => ({ etiqueta: o.descripcion_sat, valor: o.clave_sat })) });
          }
          clave = conf.clave;
        }
        reglas.push("R012");
        porque.push("Título, cédula y prestador confirmados: el acto va exento.");
        break;
      }
      case "TERRITORIO":
        porque.push("La consulta la das desde México, aunque tu paciente esté en otro lugar: va al 16% (LIVA art. 16).");
        break;
      case "HIGIENISTA":
      case "LAB_PRIVADO":
        if (!conf.independiente) return pedir("Confirma una vez cómo cobras este servicio.");
        if (conf.independiente !== "si") return bloqueo("Va dentro de otro servicio: no se cobra en un renglón aparte.", [{ tipo: "QUITAR", texto: "Ya está en el precio del servicio principal: lo quitamos de tu lista." }]);
        break;
      case "MEDICION": {
        if (!conf.incluida) return pedir("Di si la medición va dentro de la consulta.");
        if (conf.incluida === "si") return bloqueo("La medición va dentro de tu consulta: no se cobra en un renglón aparte.", [{ tipo: "QUITAR", texto: "Ya está en el precio de la consulta: la quitamos de tu lista." }]);
        const r = resolucionVigente(args.resoluciones, cat.concepto_id, "AUTONOMO", args.profesionalId, fecha);
        if (r) {
          ({ clave, unidad, factor, tasa } = { clave: r.claveSat, unidad: r.unidad, factor: r.factor, tasa: r.tasa });
          decision.resolucion = { id: r.id, documento: r.documento, version: r.version };
          porque.push(`Resolución documentada ${r.documento}.`);
        } else porque.push("La cobras aparte: va con la clave de asuntos nutricionales y al 16%, como tu consulta.");
        break;
      }
      case "ESTUDIO": {
        if (!conf.estudio) return pedir("Falta saber qué estudio es.");
        if (!conf.alcance) return pedir("Falta saber qué se cobra.", preguntaAlcanceEstudio());
        const supuesto = `${conf.estudio.toUpperCase()}:${conf.alcance}`;
        const r = resolucionVigente(args.resoluciones, cat.concepto_id, supuesto, args.profesionalId, fecha);
        if (r) {
          ({ clave, unidad, factor, tasa } = { clave: r.claveSat, unidad: r.unidad, factor: r.factor, tasa: r.tasa });
          decision.resolucion = { id: r.id, documento: r.documento, version: r.version, supuesto };
          porque.push(`Resolución documentada ${r.documento} para ${supuesto}.`);
          break;
        }
        const claveEstudio = rutaServicio(cat.concepto_id)?.estudios?.[conf.estudio];
        if (!claveEstudio) return pedir("Elige otra vez qué estudio es.");
        clave = claveEstudio;
        decision.estudio = supuesto;
        if (conf.alcance === "TOMA_TECNICA") {
          ({ factor, tasa } = { factor: "Tasa", tasa: 0.16 });
          porque.push("Cobras solo la toma técnica: va al 16%.");
          break;
        }
        // El diagnóstico médico (solo o con la toma) lo da un médico con título: va exento
        const faltan: Faltante[] = [];
        if (emisor.titulo !== "MEDICO") faltan.push({ tipo: "PERFIL", texto: "El diagnóstico médico pide título de médico: regístralo en tu perfil, o cambia tu respuesta a «Solo la toma técnica».", href: "/app/alta/profesion" });
        if (!emisor.cedula) faltan.push({ tipo: "PERFIL", texto: "Agrega tu cédula profesional en tu perfil.", href: "/app/alta/profesion" });
        if (faltan.length) return bloqueo("Para facturar el diagnóstico médico faltan datos de tu título.", faltan);
        ({ factor, tasa } = { factor: "Exento", tasa: null });
        reglas.push("R012");
        porque.push("El diagnóstico lo das tú como médico con título y cédula: va exento (LIVA art. 15, fr. XIV).");
        break;
      }
      default:
        return bloqueo(`El control «${perfil.control}» no está implementado.`, [{ tipo: "CATALOGO", texto: "Lo revisa Fissa." }]);
    }
  }

  if (!clave) return bloqueo(`El catálogo no tiene una clave para «${c.nombre}».`, [{ tipo: "REVISION", texto: "Fissa lo resuelve y te avisa.", href: hrefConcepto(c.id) }]);
  const iva = ivaDeFactor(factor, tasa === null ? null : Number(tasa));
  if (!iva) return bloqueo(`El IVA de «${c.nombre}» está por resolver en el catálogo.`, [{ tipo: "REVISION", texto: "Fissa lo resuelve y te avisa." }]);
  if (iva === "EXENTO") reglas.push("R013");
  if (cat.estado === "PENDIENTE" && !decision.resolucion) return bloqueo(`«${c.nombre}» está pendiente de resolución.`, [{ tipo: "REVISION", texto: "Fissa lo resuelve y te avisa." }]);
  porque.push(iva === "EXENTO" ? "IVA: exento." : iva === "TASA_0" ? "IVA: tasa 0%." : "IVA: 16% (o 8% en un consultorio fronterizo con acuse).");
  if (cat.accion && cat.estado === "VALIDADO") avisos.push({ regla: "CATALOGO", texto: cat.accion });

  return {
    ok: true,
    tipo: cat.tipo,
    claveSat: clave,
    unidad,
    iva,
    avisos,
    porque,
    copia: { conceptoRef: cat.concepto_id, edicion: indice.edicion, perfilId: perfil.perfil_id, control: perfil.control, reglas, decision },
  };
}

function bloqueoArticulo(c: ConceptoParaDecision, porque: string[]): Decision {
  const a = c.articulo;
  if (!a) return { ok: false, tipo: "PRODUCTO", motivo: `Falta identificar qué es «${c.nombre}».`, faltantes: [{ tipo: "ARTICULO", texto: "Contesta una pregunta del empaque o escanea su código.", href: hrefConcepto(c.id) }], borrador: true, porque };
  const textos: Record<ArticuloParaDecision["estado"], string> = {
    PREGUNTA: "Falta un dato del empaque: contesta la pregunta.",
    BORRADOR: "Viene de una compra sin verificar: confírmalo para poder facturarlo.",
    IDENTIFICADO: "Falta la clave o la unidad de venta.",
    REVISION: "Fissa lo está revisando; te avisamos al resolverlo.",
    USO_INTERNO: "Lo marcaste como algo que usas en la consulta: va dentro del precio del servicio.",
    DESCARTADO: "Lo marcaste como algo que no vendes.",
  };
  return {
    ok: false,
    tipo: "PRODUCTO",
    motivo: a.motivo ?? `Falta resolver «${c.nombre}».`,
    faltantes: [{ tipo: a.estado === "REVISION" ? "REVISION" : a.estado === "USO_INTERNO" ? "QUITAR" : "ARTICULO", texto: textos[a.estado], href: hrefArticulo(a.id) }],
    borrador: true,
    porque,
  };
}

/** Renglón para el motor a partir de la decisión. Un bloqueo conserva el cargo, sin IVA decidido. */
export function renglonDeDecision(
  d: Decision,
  c: { id: string; nombre: string },
  captura: { cantidad: number; precio: number; precioConIva: boolean; descripcion?: string },
  claveConEstimulo: (clave: string) => boolean | null,
): RenglonEntrada {
  const base = {
    conceptoId: c.id,
    descripcion: captura.descripcion?.trim() || c.nombre,
    cantidad: captura.cantidad,
    precio: captura.precio,
    precioConIva: captura.precioConIva,
    tipo: d.tipo,
  };
  if (!d.ok) return { ...base, iva: null, claveSat: null, unidad: null, claveConEstimulo: true, bloqueo: { motivo: d.motivo, faltantes: d.faltantes }, copia: null };
  return {
    ...base,
    conceptoRef: d.copia.conceptoRef,
    perfilId: d.copia.perfilId,
    iva: d.iva,
    claveSat: d.claveSat,
    unidad: d.unidad,
    claveConEstimulo: claveConEstimulo(d.claveSat),
    bloqueo: null,
    copia: d.copia,
  };
}
