# Landing pública

Diseño aprobado: paquete `Fissa_para_Claude_Landing` (referencia `referencia/Fissa.html`). Se reproduce tal cual en `/`.

## Dónde está

| Archivo | Qué es |
| --- | --- |
| `src/app/page.tsx` | La ruta `/`. Lee `?profesion=` en el servidor, así la portada llega ya personalizada. |
| `src/components/landing/landing.tsx` | La página completa. Lo estático se arma en el servidor. |
| `src/components/landing/interactivo.tsx` | Lo interactivo (cliente): profesión elegida, selector, demo del celular, bloque fiscal, calculadora y cuadros. |
| `src/components/landing/datos.ts` | Los 18 perfiles de ejemplo, los textos que cambian, la calculadora y la liga al registro. |
| `src/components/landing/telefono.tsx` | El marco SVG del celular (viewBox 0 0 340 680), sin cambios de medidas. |
| `src/components/landing/iconos.tsx` | Iconos Lucide del diseño. |
| `src/components/landing/recursos.ts` | Fotos, objetos 3D, logotipo y fuentes originales (`assets/`). |
| `src/components/landing/landing.css` | El CSS del diseño, con todos los selectores bajo `.landing`. |
| `src/components/landing/assets/licencias/` | Licencias OFL (Sora, Inter) y Lucide. |

## Cómo se integró

- **Estilos encapsulados.** Cada selector del CSS original lleva el prefijo `.landing`, lo que conserva el orden de la cascada. `body` pasa a ser la raíz `.landing`, y `html` pasa a ser `html:has(.landing)` (desplazamiento suave solo aquí).
- **Estilos del navegador.** El diseño parte de los estilos del navegador, no del reinicio de Tailwind. Dentro de `.landing` se recuperan con `all: revert` sin especificidad, sin tocar los SVG.
- **Fuentes.** Son los WOFF originales con `next/font/local` y solo se cargan en la landing. Se llaman `soraLanding` e `interLanding`: con «sora» se mezclaban con la Sora de Google del resto de la app (los nombres de familia no distinguen mayúsculas) y el «$199» salía más delgado.
- **Imágenes.** Las fotos y los objetos del selector pasan por `next/image` a calidad 90 (`images.qualities` en `next.config.ts`). El objeto 3D del bloque fiscal y el logotipo se sirven sin reducir, porque el acomodo depende de su tamaño natural. Todas llevan dirección con huella y caché larga.
- **Personalización.** Con `?profesion=<clave>` cambian la foto, el concepto, el precio del ejemplo, la demo y el bloque fiscal. Solo se aceptan las 18 claves de `datos.ts`. Al elegir otra profesión, la dirección queda como `?profesion=…#demo` y se conservan los demás parámetros (por ejemplo, los de campaña).
- **Demo.** Es solo de pantalla: no hace ninguna petición al servidor. No llama al SAT, no emite CFDI, no manda correos, no guarda pacientes y no cobra (la prueba e2e lo comprueba). Sus tasas son textos de ejemplo y no alimentan el motor fiscal.

## Diferencias con la referencia (a propósito)

0. **Precio:** sin «IVA incluido», por decisión del equipo (solo el costo).

1. **«Entrar»** (encabezado y menú del celular) lleva a `/entrar`. Se quitó el cuadro «Acceso a Fissa» de la maqueta.
2. **«Crear cuenta» y «Crear mi cuenta»** abren el cuadro «Configura tu consultorio» del diseño. «Continuar» lleva a `/registro?profesion=<clave del catálogo>`, con la profesión preseleccionada. Se quitó el aviso «Vista previa del registro…».
3. **Pie:** en lugar de «Prototipo de demostración · Sin captura de datos personales» van los enlaces reales al aviso de privacidad y a los términos de uso.
4. **Botón de cerrar los cuadros:** la referencia muestra el texto «@X@», un marcador que quedó sin sustituir. Aquí va el icono X, a la misma altura.
5. **Profesión desconocida** (`?profesion=dentista`): muestra la portada general («Facturación para la salud»). La referencia decía «Facturación para nutrición».
6. **Veterinaria** no está en el catálogo de Fissa. La demo la muestra, pero el cuadro de registro no la ofrece y el registro no preselecciona profesión.
7. **Carrera al cerrar y abrir cuadros muy rápido:** el aviso de cierre del navegador llegaba tarde y vaciaba el cuadro nuevo. Corregido.

## Por confirmar antes de publicar

- **Precio sin mencionar el IVA (decisión del equipo):** la landing, los términos y la ayuda muestran solo el costo, $199 al mes más $99 por profesional adicional, con uso justo de 300 facturas al mes. Por eso se quitó «IVA incluido» de la primera pantalla («$199 MXN al mes») y de la tarjeta del plan («1 profesional»).
- **Textos fiscales de ejemplo** (por ejemplo, «Está exenta si la presta y factura un médico titulado como persona física»): son del diseño aprobado y describen la regla general. Conviene que el contador los revise junto con los avisos.

## Pruebas

- `tests/landing.test.ts` prueba los perfiles, el parámetro, la liga al registro, los textos y la calculadora.
- `tests/e2e/landing.cjs` (52 comprobaciones) recorre:
  - la portada, Psicología, Veterinaria, un perfil genérico y una profesión desconocida;
  - el enlace de campaña;
  - los cuatro pasos de la demo, sin peticiones ni correos;
  - los cuadros, el teclado, las preguntas y la calculadora con 1, 2 y 3 profesionales;
  - el registro y la entrada reales, y el menú del celular;
  - que no haya desborde horizontal a 320, 390, 768, 1024 y 1440 px.
- **Comparación visual con la referencia, en el mismo navegador:** posición y tamaño de 49 elementos iguales a 1440, 1024, 768, 390 y 320 px, salvo el pie. Los cuatro pasos de la demo salen idénticos al píxel, salvo unos cuantos de suavizado.
