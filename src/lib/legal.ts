// Aviso de privacidad (profesionales y pacientes) y términos de uso de Fissa.
//
// BORRADOR: lo redactó el equipo de producto con lo que Fissa hace hoy. Antes de cobrarle al primer cliente lo debe
// revisar un abogado (ver docs/legal.md: qué falta llenar y qué confirmar). Los datos por llenar van entre ⟦ ⟧ y la
// página los marca en ámbar para que nadie los publique sin completar.
//
// Cuando cambie el contenido de forma importante, sube VERSION_LEGAL: a los dueños de cuenta se les pide aceptarlo de
// nuevo al entrar.

export const VERSION_LEGAL = "2026-12-28";
export const ES_BORRADOR = true;

export type Bloque = string | { lista: string[] };
export type Seccion = { titulo: string; bloques: Bloque[] };
export type DocumentoLegal = { ruta: string; titulo: string; resumen: string; secciones: Seccion[] };

const RESPONSABLE = "⟦Nombre completo o razón social de quien opera Fissa⟧";
const DOMICILIO = "⟦Domicilio para oír y recibir notificaciones⟧";
const CORREO_PRIVACIDAD = "⟦correo para temas de privacidad, por ejemplo privacidad@fissa.mx⟧";

export const PRIVACIDAD: DocumentoLegal = {
  ruta: "/privacidad",
  titulo: "Aviso de privacidad",
  resumen: "Para los profesionales de la salud y las personas de su equipo que usan Fissa.",
  secciones: [
    {
      titulo: "Quién es responsable de tus datos",
      bloques: [
        `${RESPONSABLE} («Fissa»), con domicilio en ${DOMICILIO}, es responsable del uso y protección de los datos personales que nos das al crear y usar tu cuenta, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.`,
        "Los datos de tus pacientes son distintos: de ellos el responsable eres tú, y Fissa los guarda y los usa solo por tu cuenta y para lo que tú le pides (ver «Los datos de tus pacientes»).",
      ],
    },
    {
      titulo: "Qué datos usamos",
      bloques: [
        {
          lista: [
            "De identificación y contacto: tu nombre, correo, profesión y, si la das, tu cédula profesional.",
            "Fiscales: tu RFC, nombre como aparece en tu constancia, régimen fiscal, código postal fiscal, los consultorios donde atiendes y el número y vigencia de tu sello digital.",
            "De tu cuenta: tu contraseña (guardada solo como huella cifrada, nadie la puede leer), las personas que invitas, tu plan, los pagos que nos avisas y los mensajes que mandas a soporte.",
            "De tu actividad: las facturas que haces y sus totales, tus productos y servicios, y los datos de las facturas de compra que subes (no guardamos el archivo, solo lo necesario para reconocer cada producto y sumar tus gastos).",
          ],
        },
        "No pedimos datos sensibles tuyos. Tus sellos digitales (el archivo .key y su contraseña) van directo al servicio de timbrado y Fissa no los guarda.",
      ],
    },
    {
      titulo: "Para qué los usamos",
      bloques: [
        "Para lo que es necesario para darte el servicio:",
        {
          lista: [
            "Crear y proteger tu cuenta y dejar entrar solo a las personas que tú autorizas.",
            "Preparar tus facturas, mandarlas a timbrar, entregarlas a tus pacientes y guardarlas.",
            "Calcular tu resumen del mes, tus deducibles y los avisos sobre tus sellos o tu plan.",
            "Cobrar tu plan, responder tus mensajes y avisarte de cambios en el servicio.",
            "Cumplir obligaciones legales y atender requerimientos de autoridades.",
          ],
        },
        "Y, solo si no te opones, para algo que no es necesario: mandarte novedades de Fissa. Puedes pedir que no te las mandemos en cualquier momento, escribiendo al correo de abajo, sin que eso afecte tu cuenta.",
      ],
    },
    {
      titulo: "Con quién los compartimos",
      bloques: [
        "No vendemos ni rentamos tus datos. Solo los compartimos con:",
        {
          lista: [
            "El servicio de timbrado (FacturAPI y su proveedor de certificación autorizado por el SAT), que recibe tus datos fiscales, tu sello y cada factura para timbrarla.",
            "El SAT, que recibe cada factura timbrada, porque así lo pide la ley.",
            "Los proveedores que nos dan el alojamiento de la aplicación y el envío de correos, que solo los usan para ese fin y por nuestra cuenta. ⟦Nombrar los proveedores al elegirlos⟧.",
            "Autoridades, cuando una ley o una orden lo exija.",
          ],
        },
        "Lo que compartimos con el SAT y con nuestros proveedores es necesario para darte el servicio, por eso no te pedimos un permiso aparte.",
      ],
    },
    {
      titulo: "Los datos de tus pacientes",
      bloques: [
        "Al usar Fissa guardas datos de tus pacientes: nombre, RFC, régimen, código postal, uso de la factura y, si los das, su correo y teléfono. La descripción de cada factura dice el servicio que recibió (por ejemplo, «Consulta podológica»), así que puede mostrar que la persona recibió atención de salud.",
        "Fissa no pide ni guarda expedientes clínicos, diagnósticos ni notas de consulta. La constancia de situación fiscal que sube un paciente se lee para llenar sus datos y no se guarda.",
        "Tú eres responsable de esos datos ante tus pacientes y debes darles tu propio aviso de privacidad. Fissa actúa como encargado: los guarda con las mismas medidas que los tuyos, los usa solo para hacer, timbrar y entregar sus facturas y para lo que tú le pidas, y no los usa para nada propio. En el link que le mandas a tu paciente, Fissa le muestra un aviso corto en tu nombre.",
      ],
    },
    {
      titulo: "Cómo los protegemos",
      bloques: [
        {
          lista: [
            "La conexión a Fissa va cifrada (HTTPS).",
            "Las contraseñas se guardan como huella cifrada y las llaves del servicio de timbrado, cifradas.",
            "Cada persona de tu equipo entra con su propio usuario y ve solo lo que su papel permite.",
            "Los links para pacientes son largos, únicos, vencen y se usan una sola vez.",
            "Hacemos respaldo diario de la base de datos.",
          ],
        },
      ],
    },
    {
      titulo: "Cuánto tiempo los guardamos",
      bloques: [
        "Mientras tengas tu cuenta. Si la cierras, puedes descargar antes tus facturas (XML y PDF) y después borramos tus datos y los de tus pacientes en un plazo de ⟦90 días⟧, salvo lo que una ley nos obligue a conservar. Recuerda que tú debes guardar tus facturas por el tiempo que pide el SAT.",
      ],
    },
    {
      titulo: "Tus derechos (ARCO) y cómo retirar tu permiso",
      bloques: [
        `Puedes pedir en cualquier momento acceder a tus datos, corregirlos, cancelarlos u oponerte a algún uso, y retirar tu permiso para lo que no sea necesario. Escribe a ${CORREO_PRIVACIDAD} con tu nombre, el correo de tu cuenta, qué pides y, si es una corrección, el dato correcto. Te pediremos confirmar que eres tú y te responderemos en un máximo de ⟦20 días hábiles⟧.`,
        "Muchos datos los puedes ver y corregir tú mismo en Configuración. Si un paciente te pide algo sobre sus datos, puedes editarlos o borrarlos en su ficha, o escribirnos para ayudarte.",
        "Si crees que no atendimos bien tu solicitud, puedes acudir a la autoridad de protección de datos personales.",
      ],
    },
    {
      titulo: "Cookies",
      bloques: [
        "Fissa usa una sola cookie, necesaria para mantener tu sesión abierta. No usamos cookies de publicidad ni de rastreo de terceros.",
      ],
    },
    {
      titulo: "Cambios a este aviso",
      bloques: [
        "Si cambiamos este aviso te lo diremos dentro de Fissa al entrar, y en esta página verás la fecha de la última versión.",
      ],
    },
  ],
};

export const PRIVACIDAD_PACIENTES: DocumentoLegal = {
  ruta: "/privacidad/pacientes",
  titulo: "Aviso de privacidad para pacientes",
  resumen: "Si un profesional de la salud te mandó un link de Fissa para hacer tu factura.",
  secciones: [
    {
      titulo: "Quién es responsable",
      bloques: [
        "El profesional que te atendió (su nombre aparece en el link) es responsable de tus datos fiscales y los usa para hacer tus facturas. Fissa es la aplicación que usa para facturar: guarda tus datos por cuenta de ese profesional y no los usa para nada propio.",
      ],
    },
    {
      titulo: "Qué datos y para qué",
      bloques: [
        "Tu nombre, RFC, régimen fiscal, código postal y uso de la factura, para hacer y timbrar tus facturas; y tu correo o teléfono, si los das, para mandártelas. Cada factura dice el servicio que recibiste, porque así lo pide el SAT.",
        "Si subes tu constancia de situación fiscal, se lee para llenar los campos y no se guarda.",
      ],
    },
    {
      titulo: "Con quién se comparten",
      bloques: [
        "Con el servicio de timbrado autorizado por el SAT y con el SAT, porque toda factura se timbra y se reporta. Con nadie más, salvo que una autoridad lo exija.",
      ],
    },
    {
      titulo: "Tus derechos",
      bloques: [
        `Puedes pedirle al profesional que te atendió ver, corregir o borrar tus datos (salvo las facturas ya timbradas, que la ley pide conservar). También puedes escribir a Fissa a ${CORREO_PRIVACIDAD} y le haremos llegar tu solicitud.`,
      ],
    },
  ],
};

export const TERMINOS: DocumentoLegal = {
  ruta: "/terminos",
  titulo: "Términos de uso",
  resumen: "Las reglas para usar Fissa. Al crear tu cuenta las aceptas.",
  secciones: [
    {
      titulo: "Qué es Fissa",
      bloques: [
        `Fissa es una aplicación web, operada por ${RESPONSABLE}, para que profesionales de la salud que trabajan por su cuenta en México hagan sus facturas electrónicas (CFDI), las entreguen a sus pacientes y lleven un resumen de sus ingresos y gastos.`,
        "Fissa no es un proveedor de certificación: el timbrado lo hace un proveedor autorizado por el SAT (hoy, FacturAPI). Fissa tampoco es un despacho contable.",
      ],
    },
    {
      titulo: "Tu cuenta",
      bloques: [
        {
          lista: [
            "Para crear una cuenta debes ser mayor de edad, dar datos verdaderos y facturar como persona física.",
            "Cuidas tu contraseña y las de las personas que invitas. Lo que se haga con un usuario de tu cuenta cuenta como hecho por tu cuenta.",
            "Puedes invitar a recepción y a otros profesionales; tú decides quién entra y quién deja de entrar.",
          ],
        },
      ],
    },
    {
      titulo: "Lo que facturas es tu responsabilidad",
      bloques: [
        "Tú eres el emisor de tus facturas y respondes ante el SAT y ante tus pacientes por lo que facturas: los conceptos, los montos, los datos de tus pacientes y el uso de tus sellos.",
        "Fissa te propone la clave, la unidad y el IVA de cada concepto con su catálogo fiscal, y te da avisos y ayuda. Todo eso es informativo, se basa en fuentes públicas y en nuestra mejor lectura de las reglas, y no sustituye a un contador. Revisa cada factura antes de timbrarla; si tienes dudas sobre tu caso, consulta a un contador.",
        "El estimado de impuestos del resumen del mes y la lista de deducibles son orientativos y no son tu declaración.",
      ],
    },
    {
      titulo: "Plan, prueba y pagos",
      bloques: [
        {
          lista: [
            "Las cuentas nuevas tienen una prueba gratis de 30 días, sin tarjeta.",
            "Después, el Plan Fissa cuesta $199 al mes ⟦confirmar si incluye IVA⟧, con facturas ilimitadas dentro de un uso justo de 300 timbres al mes. Cada profesional adicional en la misma cuenta cuesta $99 al mes; recepción va incluida.",
            "Se paga por adelantado, por transferencia, y nos avisas en Configuración. Si un mes no se paga, tienes 10 días más para facturar. Después ya no puedes hacer facturas nuevas, pero sí entrar, descargar las que tienes, cancelar y registrar pagos de lo que ya facturaste.",
            "Si cambiamos el precio te avisaremos con al menos 30 días de anticipación.",
            "⟦Factura de la suscripción: definir cuando quien cobra esté dado de alta en el SAT⟧.",
          ],
        },
      ],
    },
    {
      titulo: "Uso aceptable",
      bloques: [
        "No uses Fissa para facturar operaciones que no existieron, para suplantar a otra persona, para subir sellos que no son tuyos, ni para intentar entrar a cuentas ajenas o afectar el servicio. Si lo haces, podemos suspender tu cuenta y avisar a las autoridades.",
      ],
    },
    {
      titulo: "Disponibilidad del servicio",
      bloques: [
        "Hacemos lo posible para que Fissa funcione siempre, pero puede haber interrupciones por mantenimiento o por fallas nuestras, del servicio de timbrado o del SAT. Si el timbrado no está disponible, tu factura queda como borrador y la puedes timbrar después.",
        "En la medida en que la ley lo permita, la responsabilidad de Fissa frente a ti se limita a lo que pagaste por el servicio en los últimos 3 meses. ⟦Confirmar con el abogado⟧.",
      ],
    },
    {
      titulo: "Tus datos y tus facturas",
      bloques: [
        "Tus facturas y los datos de tus pacientes son tuyos. Los tratamos como dice el aviso de privacidad. Puedes descargar en cualquier momento los XML y PDF de cada mes.",
      ],
    },
    {
      titulo: "Cerrar tu cuenta",
      bloques: [
        `Puedes cerrar tu cuenta cuando quieras escribiendo a soporte; no hay plazo forzoso y no se devuelven meses ya pagados. Podemos cerrar una cuenta que incumpla estos términos, avisándote antes salvo que la falta sea grave.`,
      ],
    },
    {
      titulo: "Cambios a estos términos",
      bloques: [
        "Si los cambiamos de forma importante te lo diremos dentro de Fissa y te pediremos aceptarlos de nuevo.",
      ],
    },
    {
      titulo: "Ley aplicable",
      bloques: [
        "Estos términos se rigen por las leyes de México. Para cualquier controversia, las partes se someten a los tribunales de ⟦ciudad⟧, sin perjuicio de los derechos que te da la Ley Federal de Protección al Consumidor.",
      ],
    },
  ],
};

export const DOCUMENTOS_LEGALES = [PRIVACIDAD, PRIVACIDAD_PACIENTES, TERMINOS];

/** Lo que falta llenar (entre ⟦ ⟧): para el aviso del borrador y para la revisión. */
export function pendientesDe(d: DocumentoLegal): string[] {
  const texto = JSON.stringify(d.secciones);
  return [...new Set([...texto.matchAll(/⟦([^⟧]+)⟧/g)].map((m) => m[1]))];
}
