// Centro de ayuda: respuestas fijas escritas a mano (sin IA de pago), en el tono de fissa.
// Cada artículo tiene párrafos, pasos opcionales y a dónde ir en la app. El buscador es local.

export type Articulo = {
  slug: string;
  tema: Tema;
  titulo: string;
  resumen: string;
  parrafos: string[];
  pasos?: string[];
  ir?: { texto: string; href: string };
  palabras?: string; // sinónimos para el buscador
  soloDueno?: boolean;
};

export const TEMAS = ["Empezar", "Facturar", "Pacientes", "Cobros y cancelaciones", "Impuestos y deducibles", "Tu cuenta"] as const;
export type Tema = (typeof TEMAS)[number];

export const ARTICULOS: Articulo[] = [
  // ── Empezar ────────────────────────────────────────────────────────────
  {
    slug: "preparar-tu-cuenta",
    tema: "Empezar",
    titulo: "Preparar tu cuenta para facturar",
    resumen: "Tres pasos: tu profesión y precios, tus consultorios y tus datos fiscales con tus sellos.",
    parrafos: [
      "Antes de tu primera factura, fissa necesita saber qué haces, dónde atiendes y con qué datos facturas. Lo que guardes se queda aunque salgas a la mitad.",
      "El IVA de cada servicio ya viene puesto según tu profesión. Tú solo pones tus precios y quitas lo que no ofreces.",
    ],
    pasos: [
      "Profesión y precios: elige tu profesión, pon tus precios (con o sin IVA incluido) y marca lo que más usas.",
      "Consultorios: escribe el código postal de cada lugar donde atiendes. Cada uno lleva su serie de facturas.",
      "Datos fiscales y sellos: tu RFC, tu régimen, tu código postal fiscal y tus sellos (.cer, .key y su contraseña).",
    ],
    ir: { texto: "Ir a mi alta", href: "/app/alta" },
    palabras: "alta registro configurar inicio comenzar primeros pasos",
    soloDueno: true,
  },
  {
    slug: "sellos-digitales",
    tema: "Empezar",
    titulo: "Qué son los sellos y cómo los consigo",
    resumen: "Son los archivos con los que el SAT reconoce tus facturas. No son tu e.firma.",
    parrafos: [
      "Los sellos (el SAT les dice CSD) son dos archivos, uno .cer y uno .key, con su contraseña. Con ellos se firman tus facturas. Son distintos de tu e.firma: la e.firma no sirve para facturar.",
      "Se sacan gratis en el portal del SAT con tu e.firma, con el programa Certifica. Duran cuatro años; fissa te avisa antes de que venzan.",
      "fissa revisa que la contraseña abra el archivo, que sean sellos y no e.firma, que estén vigentes y que sean de tu RFC. Después los manda directo al servicio que timbra tus facturas: fissa no los guarda.",
    ],
    ir: { texto: "Subir mis sellos", href: "/app/alta/datos-fiscales" },
    palabras: "csd certificado sello digital cer key contraseña efirma fiel certifica",
    soloDueno: true,
  },
  {
    slug: "frontera-8",
    tema: "Empezar",
    titulo: "El IVA del 8% en la frontera",
    resumen: "Solo aplica si tu consultorio está en la región fronteriza y ya diste el aviso al SAT.",
    parrafos: [
      "En los municipios de la frontera norte y sur, algunos servicios y productos pueden llevar 8% de IVA en lugar de 16%. Para usarlo necesitas las dos cosas: un consultorio dentro de la región y haber presentado el aviso ante el SAT.",
      "Al dar de alta tu consultorio, fissa detecta si está en la región por su código postal. Solo te ofrece el 8% si confirmas que diste el aviso. Hay productos que el SAT excluye: en esos fissa pone el 16% aunque estés en la frontera.",
    ],
    ir: { texto: "Ver mis consultorios", href: "/app/alta/consultorios" },
    palabras: "frontera fronteriza 8 por ciento estimulo tijuana norte sur iva reducido",
  },

  // ── Facturar ───────────────────────────────────────────────────────────
  {
    slug: "hacer-una-factura",
    tema: "Facturar",
    titulo: "Hacer una factura en dos clics",
    resumen: "Eliges al paciente, lo que le hiciste y cómo te pagó. El IVA, el uso y las retenciones se ponen solos.",
    parrafos: [
      "En Facturar eliges el consultorio, al paciente y lo que le facturas: tu servicio más común ya aparece puesto. Luego dices cómo te pagó.",
      "A la derecha ves la factura como va a quedar, con el IVA, las retenciones si paga una empresa y el total. Si algo no cuadra, fissa te lo dice ahí mismo con un aviso antes de timbrar.",
      "Si el paciente tiene correo, la factura le llega sola en cuanto se timbra. También puedes mandársela por WhatsApp o copiar su link desde el detalle.",
    ],
    ir: { texto: "Facturar", href: "/app/facturar" },
    palabras: "factura nueva timbrar emitir cfdi hacer crear",
  },
  {
    slug: "productos-y-claves",
    tema: "Facturar",
    titulo: "Vendo un producto y no sé su clave del SAT",
    resumen: "No necesitas saberla: escribe el nombre del producto y fissa lo registra como lo pide el SAT.",
    parrafos: [
      "Nadie tiene que saberse claves. En Facturar, con «+ Otro producto», o en Catálogo con «Agregar un producto», escribe el nombre como lo dices tú: «plantillas», «crema de urea», «rodillera».",
      "fissa propone cómo lo registra el SAT y con qué IVA. Las medicinas y los alimentos sin preparar pueden ir al 0%; lo demás va al 16%. El 0% solo se permite si el SAT registra el producto como medicina o alimento.",
      "También puedes traer tus productos desde las facturas de tus proveedores: sube el XML de la compra en Productos y fissa reconoce cada artículo.",
    ],
    ir: { texto: "Ver mis productos", href: "/app/productos" },
    palabras: "clave sat producto medicamento crema plantilla unidad catalogo codigo iva 0",
  },
  {
    slug: "venta-al-publico",
    tema: "Facturar",
    titulo: "El paciente no quiere factura",
    resumen: "Regístralo como venta al público: fissa junta esas ventas en una factura global.",
    parrafos: [
      "Aunque el paciente no pida factura, ese ingreso se tiene que facturar. En Facturar elige «No quiere factura» y queda como venta al público.",
      "fissa junta las ventas al público de cada consultorio y hace la factura global sola al cerrar el periodo que elijas (diario, semanal, quincenal o mensual). La ves en Facturas → Facturas globales.",
      "¿Prefieres capturarlas juntas? En Facturas → Facturas globales, «Registrar varias ventas» te deja meter muchas de una vez, cada una con su fecha, precio y forma de pago. Hazlo antes de que cierre el periodo: lo que registras después cae en la global siguiente y en otro mes de tus impuestos.",
      "Si después el paciente sí la pide, abre la venta y elige al paciente: fissa le hace su factura y la saca de la global.",
    ],
    ir: { texto: "Registrar varias ventas", href: "/app/facturas/globales/capturar" },
    palabras: "publico en general global sin factura ticket venta mostrador xaxx varias juntas captura rapida efectivo tarjeta",
  },
  {
    slug: "paciente-sin-datos",
    tema: "Facturar",
    titulo: "El paciente quiere factura pero no trae sus datos",
    resumen: "Guarda la factura y mándale el link: cuando llene sus datos, se timbra sola.",
    parrafos: [
      "Elige al paciente (o créalo solo con su nombre) y factura como siempre: fissa guarda la factura y te da un link para él.",
      "El paciente abre el link en su celular, sube su constancia de situación fiscal o escribe sus datos, y los confirma. En ese momento su factura se timbra y la puede descargar ahí mismo.",
    ],
    ir: { texto: "Ver pacientes", href: "/app/pacientes" },
    palabras: "constancia datos fiscales link whatsapp paciente nuevo rfc",
  },

  // ── Pacientes ──────────────────────────────────────────────────────────
  {
    slug: "link-del-paciente",
    tema: "Pacientes",
    titulo: "El link para que el paciente llene sus datos",
    resumen: "Es personal, vence y sirve una sola vez. Lo mandas por WhatsApp, lo copias o le enseñas el QR.",
    parrafos: [
      "Desde la ficha del paciente creas su link. Tú eliges cuánto dura: 1, 3, 7 o 30 días. Sirve una sola vez y solo hay uno vigente por paciente.",
      "El paciente sube el PDF de su constancia y fissa lee su RFC, nombre, código postal y régimen. El paciente revisa y confirma; si su constancia es una foto o un escaneo, los escribe a mano. El PDF no se guarda.",
      "Si el link venció o lo mandaste a otra persona, crea uno nuevo: el anterior deja de funcionar.",
    ],
    ir: { texto: "Ver pacientes", href: "/app/pacientes" },
    palabras: "link enlace qr constancia whatsapp vencio caduco",
  },
  {
    slug: "uso-de-la-factura",
    tema: "Pacientes",
    titulo: "Para qué usará el paciente su factura",
    resumen: "Si es para su declaración, va como gastos médicos. fissa le pregunta en palabras.",
    parrafos: [
      "Al paciente no le preguntamos claves: le preguntamos «¿para qué usarás la factura?». Si es para deducirla en su declaración anual, va como gastos médicos; si es para su negocio, como gastos en general.",
      "Una empresa no puede usar gastos médicos, y quien está en RESICO tampoco puede deducirlos: fissa solo te ofrece las opciones que el SAT acepta para cada paciente.",
    ],
    palabras: "uso cfdi d01 g03 gastos medicos deducir empresa",
  },

  // ── Cobros y cancelaciones ─────────────────────────────────────────────
  {
    slug: "pagos-pendientes",
    tema: "Cobros y cancelaciones",
    titulo: "Me van a pagar después o en partes",
    resumen: "Factura con «Pago pendiente» y registra cada pago cuando llegue: fissa hace el comprobante.",
    parrafos: [
      "Si el paciente o la aseguradora te paga después, en «¿Cómo te pagó?» elige «Pago pendiente». La factura queda por cobrar.",
      "Cuando te paguen, abre la factura y usa «Registrar pago»: dices cuánto, cuándo y cómo. fissa hace el comprobante de ese pago (el complemento de pago) y se lo manda al paciente. Lo que falta por cobrar lo ves en Inicio y en Facturas → Por cobrar.",
    ],
    ir: { texto: "Ver facturas por cobrar", href: "/app/facturas?ver=cobrar" },
    palabras: "ppd parcialidades credito complemento de pago abono aseguradora diferido",
  },
  {
    slug: "cancelar-una-factura",
    tema: "Cobros y cancelaciones",
    titulo: "Cancelar o corregir una factura",
    resumen: "Desde el detalle de la factura. Si tiene un error, fissa abre otra con sus datos para rehacerla.",
    parrafos: [
      "Abre la factura y elige «Cancelar factura». Te preguntamos por qué, en palabras: si tiene un error y la vas a rehacer, si tiene un error y no la vas a rehacer, o si la consulta o la venta no se hizo.",
      "Si la vas a rehacer, Facturar se abre con sus datos: corriges y timbras, y la original se cancela sola.",
      "Algunas cancelaciones necesitan que el paciente las acepte (las de más de $1,000 que no son del mismo día o el siguiente). Una factura con pagos registrados no se cancela hasta cancelar sus pagos. Recepción no puede cancelar.",
    ],
    palabras: "cancelar error corregir rehacer sustituir equivocacion motivo",
  },

  // ── Impuestos y deducibles ─────────────────────────────────────────────
  {
    slug: "cuanto-apartar",
    tema: "Impuestos y deducibles",
    titulo: "Cuánto apartar para impuestos",
    resumen: "El Resumen del mes estima tu ISR y tu IVA con lo que te pagaron y tus gastos.",
    parrafos: [
      "Como persona física pagas impuestos sobre lo que te pagaron en el mes, no sobre lo que facturaste. El Resumen del mes suma lo cobrado y estima cuánto apartar de ISR y de IVA, y te dice la fecha límite para declarar: el día 17 del mes siguiente.",
      "Si estás en RESICO, el ISR es un porcentaje de lo cobrado. En actividad profesional (612), se calcula sobre lo cobrado menos tus gastos de enero a la fecha. Tus compras subidas en XML cuentan como gasto solas; los demás gastos (renta, luz) los anotas en el resumen.",
      "Es un estimado con lo que está en fissa: no sustituye a tu contador ni a tu declaración.",
    ],
    ir: { texto: "Ver el resumen del mes", href: "/app/resumen" },
    palabras: "isr iva impuestos apartar declaracion mensual resico 612 pago provisional gastos",
  },
  {
    slug: "deducibles-de-tus-pacientes",
    tema: "Impuestos y deducibles",
    titulo: "La lista de deducibles para tus pacientes",
    resumen: "En abril, cada paciente recibe la lista de sus facturas que puede deducir.",
    parrafos: [
      "Tus pacientes pueden deducir en su declaración anual lo que te pagaron con tarjeta, transferencia o cheque. Lo pagado en efectivo no se deduce: por eso fissa te avisa de los pagos en efectivo.",
      "En Deducibles eliges el año y ves cada paciente con su total. Le puedes mandar su lista por correo (con un PDF), por WhatsApp o con un link donde descarga el PDF y el XML de cada factura.",
    ],
    ir: { texto: "Ver deducibles", href: "/app/deducibles" },
    palabras: "deducible declaracion anual abril efectivo tarjeta paciente lista",
  },
  {
    slug: "para-tu-contador",
    tema: "Impuestos y deducibles",
    titulo: "Mandarle tus facturas a tu contador",
    resumen: "Descarga el mes en un ZIP con el XML y el PDF de cada factura.",
    parrafos: [
      "En Facturas o en el Resumen del mes, descarga el ZIP del mes: lleva todas tus facturas timbradas, las globales y los comprobantes de pago, en XML y PDF.",
      "El XML es el archivo que vale ante el SAT; el PDF es para leerla.",
    ],
    ir: { texto: "Ir a Facturas", href: "/app/facturas" },
    palabras: "contador zip xml pdf descargar mes contabilidad",
  },

  // ── Tu cuenta ──────────────────────────────────────────────────────────
  {
    slug: "plan-y-pagos",
    tema: "Tu cuenta",
    titulo: "Tu plan y cómo pagarlo",
    resumen: "$199 al mes con facturas ilimitadas. 30 días de prueba gratis, sin tarjeta.",
    parrafos: [
      "El plan cuesta $199 al mes con facturas ilimitadas (uso justo de 300 al mes). Cada profesional adicional que factura en tu cuenta suma $99 al mes. Recepción va incluida.",
      "Empiezas con 30 días de prueba sin tarjeta. Después pagas por transferencia: en Configuración ves los datos y nos avisas con la referencia; confirmamos tu pago en un día hábil.",
      "Si se pasa la fecha, tienes unos días de gracia. Después ya no se pueden hacer facturas nuevas hasta pagar, pero siempre puedes descargar tus facturas, registrar pagos de tus pacientes y cancelar.",
    ],
    ir: { texto: "Ver mi plan", href: "/app/configuracion" },
    palabras: "precio costo pagar suscripcion transferencia prueba gratis plan vencido mensualidad",
    soloDueno: true,
  },
  {
    slug: "usuario-de-recepcion",
    tema: "Tu cuenta",
    titulo: "Darle acceso a tu recepción o a otro profesional",
    resumen: "Invítalos desde Configuración. Cada quien entra con su correo y su contraseña.",
    parrafos: [
      "En Configuración → Quién usa tu cuenta escribe el nombre y el correo de la persona, y elige qué va a hacer. Le llega un correo con un link para crear su contraseña; el link sirve una vez y vence en 7 días.",
      "Recepción registra pacientes, les manda su link y hace facturas. No ve tus impuestos, no cancela y no cambia tu configuración ni tus precios.",
      "Un profesional adicional factura en tu misma cuenta y ve el resumen del mes, pero no cambia tu configuración. Cuesta $99 al mes. Si alguien deja de trabajar contigo, desactívalo: ya no puede entrar y sus facturas se quedan.",
    ],
    ir: { texto: "Ir a Configuración", href: "/app/configuracion" },
    palabras: "recepcion recepcionista asistente usuario invitar acceso permiso rol socio",
    soloDueno: true,
  },
  {
    slug: "contrasena",
    tema: "Tu cuenta",
    titulo: "Cambiar o recuperar mi contraseña",
    resumen: "En Configuración con tu contraseña actual, o con «¿Olvidaste tu contraseña?» al entrar.",
    parrafos: [
      "En Configuración → Tu contraseña escribe la actual y la nueva dos veces. Usa al menos 8 caracteres y no la compartas: cada persona de tu equipo debe tener su propio usuario.",
      "Al cambiarla se cierra tu sesión en los demás aparatos.",
      "Si la olvidaste, en la pantalla de entrar toca «¿Olvidaste tu contraseña?» y escribe tu correo. Te llega un link para escribir una nueva; vence en una hora y sirve una vez. Si no llega, revisa la carpeta de spam.",
      "Por seguridad, después de 5 intentos con la contraseña equivocada se pausa la entrada con ese correo unos minutos.",
    ],
    ir: { texto: "Ir a Configuración", href: "/app/configuracion" },
    palabras: "contraseña password clave acceso olvide cambiar",
  },
  {
    slug: "privacidad-y-seguridad",
    tema: "Tu cuenta",
    titulo: "Qué hace fissa con tus datos",
    resumen: "Tus sellos no se guardan, las contraseñas van cifradas y los links del paciente vencen.",
    parrafos: [
      "Tus sellos (.key y su contraseña) van directo al servicio que timbra tus facturas: fissa no los guarda. Las contraseñas se guardan cifradas y nadie en fissa puede verlas.",
      "Los links para pacientes son largos, únicos, vencen y no aparecen en buscadores. La constancia que sube el paciente se lee y no se guarda.",
      "Los avisos y esta ayuda son informativos: no sustituyen a un contador. Tú respondes por lo que facturas.",
    ],
    palabras: "privacidad seguridad datos personales sellos cifrado contador responsabilidad",
  },
];

/** Quita acentos y mayúsculas para buscar «declaracion» y encontrar «declaración». */
export function normalizar(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const VACIAS = new Set(["el", "la", "los", "las", "de", "del", "un", "una", "y", "o", "a", "en", "que", "como", "mi", "mis", "me", "se", "por", "para", "con", "es", "no", "lo", "le"]);

/**
 * Buscador local: cada palabra suma si aparece en el título (más), en el resumen o los sinónimos, o en el texto.
 * Devuelve los artículos ordenados de más a menos relevante; sin coincidencias, nada.
 */
export function buscarAyuda(consulta: string, articulos: Articulo[] = ARTICULOS): Articulo[] {
  const palabras = normalizar(consulta)
    .split(" ")
    .filter((p) => p.length > 1 && !VACIAS.has(p));
  if (palabras.length === 0) return [];
  const puntuados = articulos.map((a) => {
    const titulo = normalizar(a.titulo);
    const medio = normalizar(`${a.resumen} ${a.palabras ?? ""}`);
    const cuerpo = normalizar([...a.parrafos, ...(a.pasos ?? [])].join(" "));
    let puntos = 0;
    let encontradas = 0;
    for (const p of palabras) {
      const raiz = p.length > 4 ? p.slice(0, -1) : p; // «facturas» encuentra «factura»
      const enTitulo = titulo.includes(raiz);
      const enMedio = medio.includes(raiz);
      const enCuerpo = cuerpo.includes(raiz);
      if (enTitulo || enMedio || enCuerpo) encontradas++;
      puntos += (enTitulo ? 5 : 0) + (enMedio ? 3 : 0) + (enCuerpo ? 1 : 0);
    }
    // Todas las palabras cuentan más que una sola repetida
    return { a, puntos: encontradas === 0 ? 0 : puntos * (encontradas / palabras.length) };
  });
  return puntuados
    .filter((x) => x.puntos > 0)
    .sort((x, y) => y.puntos - x.puntos)
    .map((x) => x.a);
}

export const articuloPorSlug = (slug: string) => ARTICULOS.find((a) => a.slug === slug);
