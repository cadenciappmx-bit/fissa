# Sistema de diseño de fissa

La identidad del panel es la de una startup financiera premium: clara, calmada y precisa. Sirve de referencia la
calidad de Stripe (cifras), Linear (navegación y microinteracciones), Notion (limpieza), Mercado Pago (facilidad) y
Apple (detalle), sin copiar a ninguna: fissa conserva su verde, su recibo con la cruz y su tono de colega que sabe de
impuestos. Este documento es la norma para **todo** el sistema (panel, administración, cuenta y páginas que abre el
paciente). La landing pública tiene su propio CSS encapsulado y no se rige por aquí.

Todo vive en código, no en este archivo: los tokens en `src/app/globals.css`, los componentes base en
`src/components/ui.tsx` y los del sistema en `src/components/sistema/`. Si algo no está ahí, se agrega ahí primero y
luego se usa; ninguna pantalla define colores, sombras ni tiempos propios.

## Tokens (`src/app/globals.css`, bloque `@theme`)

| Token | Valor | Uso |
| --- | --- | --- |
| `verde` | #0B6E5B | Acción principal, estado activo, cifras destacadas |
| `verde-oscuro` | #085446 | Hover de la acción principal |
| `verde-claro` | #98DBC3 | Anillos de progreso, barras secundarias |
| `tinta` | #15201C | Texto principal |
| `gris` | #5B6661 | Texto secundario |
| `menta` / `menta-fuerte` | #E3F1EC / #D1EDE0 | Fondos de estado activo, avatar sin foto, vista previa |
| `hueso` | #F4F7F5 | Fondo de la app, filas en hover |
| `ambar` / `ambar-claro` | #F2B544 / #FDF3DC | **Solo** avisos que piden atención |
| `error` / `error-claro` | #B42318 / #FDECEA | Errores y acciones destructivas |
| `linea` / `linea-suave` | #DFE6E2 / #EBF0ED | Bordes de tarjeta / divisiones internas |

- Tipografía: **Sora** para títulos y cifras (`font-marca`), **Inter** para todo lo demás. Cifras con `.cifra`
  (números tabulares). Títulos: `titulo-pagina` (30/38 px), `titulo-tarjeta` (26 px), `titulo-seccion` (18 px).
- Radios: `rounded-control` (12 px) en botones y campos, `rounded-tarjeta` (20 px) en tarjetas y diálogos.
- Sombras: `shadow-tarjeta` (casi plana), `shadow-realce` (hover), `shadow-flotante` (menús y diálogos).
- Movimiento: curva `ease-fissa` y animaciones `animate-superficie` (180 ms), `animate-hoja` (200 ms),
  `animate-aviso` (170 ms), `animate-velo` (160 ms), `animate-giro`, `animate-aparecer`.

## Componentes

**Base (`src/components/ui.tsx`)**: `Boton`, `BotonLink`, `BotonA` (variantes `primario`, `secundario`, `suave`,
`fantasma`, `peligro`; `icono` y `chico` opcionales; alto mínimo 44 px), `Campo`, `Selector`, `estiloCampo`, `Aviso`
(info/aviso/error con ícono y `role` correcto), `Tarjeta`, `Etiqueta`, `EncabezadoPagina` (título, descripción,
etiqueta de estado, acciones y «volver»), `Volver`, `TituloSeccion`, `Vacio` (estado vacío con ícono),
`Pestanas` (filtros con conteo), `estiloLista`, `estiloRenglon`, `estiloTabla`.

**Sistema (`src/components/sistema/`)**

| Componente | Para qué |
| --- | --- |
| `iconos.tsx` | Íconos Lucide (`<Icono nombre="…" />`), trazo 1.75. Solo los de este mapa. |
| `panel.tsx` | Marco del panel: barra lateral agrupada y compactable, ruta superior, avatar, barra inferior y cajón en el celular. |
| `menu-cuenta.tsx` | Avatar con menú de cuenta (tarjeta de 302 px en escritorio, hoja inferior en el celular). |
| `avatar.tsx` / `iniciales.tsx` | Foto en círculo o hasta dos iniciales en verde sobre menta. |
| `tarjeta-dato.tsx` | Cifra principal (KPI): `destacada` (verde), `menta` o `blanca`. |
| `menu-fila.tsx` | Menú «…» de un renglón, solo con acciones reales: enlaces, descargas o botones (`alHacer`; `peligro` para quitar). |
| `issa/issa.tsx` | Issa, la asistente: una sola instancia en el panel (burbuja en computadora, 4.º botón de la barra en el celular). Su componente trae sus propios estilos y movimiento (kit de marca). No se monta en otras pantallas. |
| `selector-periodo.tsx` | Periodo de una gráfica en la dirección (`?periodo=`). |
| `sello.tsx` | Sello de timbrado: `esperando` (gira) y `confirmado` (palomita dibujada). |
| `bienvenida.tsx` | Bienvenida tras iniciar sesión. |
| `avisos.tsx` | Aviso breve (toast) con `useAvisoBreve()`. |
| `cambios.ts` | Protege capturas sin guardar al cerrar sesión. |
| `marco-publico.tsx` | Marco de las páginas que abre el paciente (`/datos`, `/f`, `/d`). |

## Reglas de pantalla

1. **Encabezado**: toda página empieza con `EncabezadoPagina` (o su mismo estilo): título, una línea de descripción
   en gris y a la derecha sus acciones (la principal en verde, máximo una).
2. **Tarjetas** blancas con borde `linea` y `shadow-tarjeta`; adentro las divisiones usan `linea-suave`.
3. **Listas**: tabla en escritorio y tablet, lista de movimientos en el celular (`TablaFacturas` es el modelo):
   iniciales, nombre, dato secundario en gris, importe alineado a la derecha y etiqueta de estado.
4. **Estados vacíos** con `Vacio`: ícono, qué pasa y la acción que lo resuelve. Nunca datos inventados.
5. **Avisos**: ámbar solo para lo que pide atención; rojo solo para errores. Las pistas antes de validar son
   neutras (gris), no errores.
6. **Cifras** en Sora con `.cifra`; montos de dinero siempre con `pesos()`.
7. **Ilustraciones** solo cuando corresponden a la profesión (podología: `podologia.webp`).
8. **Responsivo**: se revisa a 390×844, 768×1024 y 1440×900. Zonas de toque de 44 px. En el celular la
   navegación va abajo (3 accesos y «Más») y los menús suben como hoja inferior con zona segura.

## Movimiento

| Momento | Duración | Regla |
| --- | --- | --- |
| Bienvenida | 800 ms | Solo tras un inicio de sesión explícito (cookie de un uso); nunca al recargar ni al cambiar de sección. No bloquea clics. |
| Menú de cuenta | 180 ms (escritorio) / 200 ms (hoja) | Desde el avatar. |
| Botones | 120–160 ms | Color y una leve presión al hacer clic. |
| Aviso breve | 170 ms | Sube 5 px y se va solo a los 2.6 s. |
| Timbrando | mientras dure | Sello con anillo girando y «Timbrando factura…», solo si la operación tarda más de 250 ms (sin parpadeos). |
| Timbrada | 550 ms | La cruz se vuelve palomita con halo menta. **Solo** cuando el servidor confirmó TIMBRADA con UUID. |

- Sin sonidos. Sin rebotes exagerados. Nada se retrasa a propósito.
- Con `prefers-reduced-motion` no hay bienvenida y el sello aparece ya confirmado, sin animación.

## Timbrado

1. «Revisar factura» abre la revisión; solo «Timbrar factura» dentro de ella emite.
2. Cada captura lleva un `operacionId`: el doble clic se bloquea en la pantalla y, si el mismo envío llega dos veces,
   el servidor lleva a la factura existente (`Factura.operacionId` es único).
3. Si se pierde la respuesta, la pantalla dice «Estamos verificando el estado de tu factura» y consulta la
   operación (`estadoOperacion`); nunca vuelve a emitir. Si no llegó, lo dice y deja reintentar con la misma operación.
4. El progreso y el éxito usan `role="status"`; los errores, `role="alert"` y nunca muestran la palomita.
5. El correo se confirma solo si de verdad salió; si falló, se ofrece reenviar sin volver a timbrar.

## Accesibilidad

- Foco visible verde en todo control. Los menús se abren con teclado, se cierran con Escape o clic afuera y
  devuelven el foco a su botón (`aria-expanded`, `aria-haspopup`).
- Íconos decorativos con `aria-hidden`; el texto siempre está escrito o en el nombre accesible.
- Contraste AA: texto en `tinta` o `gris` sobre blanco/hueso; nunca gris claro en textos pequeños.
