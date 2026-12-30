# Issa en Fissa

Issa es la asistente animada del panel. Este documento explica cómo está integrada, qué está conectado de verdad y
qué queda pendiente. El kit original (visor, guías, demo y referencias de marca) lo entregó diseño como
«Issa para Fissa 1.0»; en el repositorio solo viven los dos archivos de ejecución.

## Qué hay en el código

| Archivo | Qué hace |
| --- | --- |
| `src/components/issa/issa-motion.js` | El personaje en Canvas 2D (kit, sin cambios de dibujo ni tiempos). Deja `window.IssaMotion`. |
| `src/components/issa/issa-assistant.js` | El componente `<fissa-issa>` con Shadow DOM (kit, con los ajustes de abajo). |
| `src/components/issa/issa.tsx` | Monta una sola instancia en el panel, le da acciones, sugerencias y `respond`. Incluye `BotonIssa` (barra del celular). |
| `src/lib/issa/acciones.ts` | Acción de servidor `preguntarIssa`: el servicio autorizado. |
| `src/lib/issa/respuestas.ts` | Cómo contesta: consultas con cifras, búsqueda en la guía, avisos. Sin base ni archivos (se prueba con datos ficticios). |
| `src/lib/issa/conocimiento.ts` | Lector y buscador local de `docs/conocimiento-fissa.md`. |
| `src/lib/issa/datos.ts` | Lo facturado del mes (misma regla que Inicio) y lectura del documento. |
| `src/lib/issa/catalogo.ts` | Acciones permitidas (solo abren vistas) y preguntas sugeridas por pantalla. |

Ajustes al componente del kit: punto de quiebre en 768 px (el de la barra del panel), tipografías de `next/font`,
disparador externo en el celular (`trigger` + atributo `trigger-externo`, con `aria-expanded` y regreso del foco) y
bienvenida «Soy Issa, tu asistente en Fissa.» (sin «IA», porque no usa modelo).

## Dónde aparece

- **Computadora (768 px o más):** burbuja de 66 px a 24 px de la esquina inferior derecha; «Pregúntale a Issa» al
  pasar el cursor o con el foco del teclado; el chat (hasta 400 × 606) se abre encima. Se minimiza con la X, la
  burbuja o Escape. El contenido del panel deja 112 px abajo (`md:pb-28`) para que la burbuja no tape filas,
  importes ni botones al final de la página, y la barra del total en Nueva factura (tablet) deja libre la esquina.
- **Celular:** botón «Issa» con el avatar en el 4.º lugar de la barra real (Inicio, Facturar, Facturas, Issa, Más),
  en el mismo orden de lectura y tabulador. Abre una hoja modal desde abajo que se ajusta al teclado y a las áreas
  seguras; se cierra con la X, tocando fuera o con Escape, y el foco vuelve al botón.
- La instancia vive en el layout del panel: al navegar se conservan la conversación, la ruta, el scroll y los
  formularios. `Panel` le pone `key` por cuenta (usuario + profesional): al cambiar de cuenta o cerrar sesión se
  desmonta, se borra la conversación y se descartan respuestas pendientes. Fissa no tiene un «consultorio activo»
  global: las cifras son de la cuenta y se separan por consultorio cuando hay varios.

## El servicio (lo que está conectado)

`respond` llama a la acción de servidor `preguntarIssa({ pregunta, ruta })`, que:

1. Exige sesión (`requerirProfesional`) y calcula los permisos del rol en cada pregunta.
2. Quita de la pregunta lo que parece RFC, CURP, correo o teléfono, y lo avisa. La pregunta no se guarda ni se
   registra, y no sale del servidor de Fissa.
3. **Consultas con cifras** (solo con permiso `resumen`; recepción recibe un aviso sin importes y no se consulta
   la base):
   - «¿Cuánto facturé este mes?» (también «el mes pasado», «en noviembre», «en marzo de 2026»): facturas y
     globales timbradas por fecha de timbrado, como el tablero de Inicio, con desglose por consultorio.
   - «¿Cuánto me deben?»: saldo de las facturas a crédito, como «Por cobrar» de Inicio.
4. **Dudas**: busca en `docs/conocimiento-fissa.md` (título y «Otras formas» pesan más que la respuesta; la
   pantalla actual desempata) y contesta con ese texto, cita la pregunta de la guía y ofrece su «Ir a».
   Si la confianza es baja lo dice; si es de impuestos, manda con el contador.

Respuesta: `{ text, status, action }`, como pide el contrato del kit. `status` es `success` solo con una cifra
ya leída de la base, `alert` cuando falta algo o no hay respuesta, `idle` para explicaciones. `action` es siempre
una clave de `ACCIONES_ISSA` (o `facturas-mes:AAAA-MM`, que el cliente valida y convierte en dirección); el cliente
solo registra las acciones que el rol puede abrir. Las acciones solo navegan: Issa no emite, no cancela, no envía
documentos ni modifica datos. Espera máxima en el cliente: 15 s.

## Lo que no se usa en producción

- `demo/adapter.js`, `demo/Panel*.html`, el visor y las cifras de ejemplo del kit **no** están en el repositorio.
  La espera artificial solo se simula en la prueba de punta a punta (interceptando la petición).
- No hay modelo de IA ni llaves externas: por decisión de producto, Issa contesta con la guía y con la base.

## Pendientes

- Probar en dispositivos físicos: teclado de iOS/Android, áreas seguras, giro de pantalla, VoiceOver y TalkBack.
- Si algún día se conecta un modelo, debe entrar detrás de `preguntarIssa` con el mismo contrato, sin datos de
  pacientes, XML ni llaves en el contexto, y las cifras deben seguir saliendo de las consultas de arriba.
- Más consultas autorizadas (por ejemplo «¿cuánto llevo para apartar?» con el cálculo del Resumen) cuando se
  decida cómo explicarlas como estimado.
- Medir qué preguntas no encuentran respuesta para ampliar la guía (hoy no se registra nada, a propósito).

## Pruebas

- `tests/issa.test.ts`: búsqueda con preguntas coloquiales, cada sugerencia con respuesta, contador cuando no hay
  fundamento, cifras y permisos con datos ficticios, datos personales, catálogo de acciones.
- `tests/e2e/issa.cjs`: los recorridos de `04-Pruebas.md` en la app real (62 comprobaciones).
