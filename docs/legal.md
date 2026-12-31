# Aviso de privacidad y términos de uso: qué falta para publicarlos

El texto vive en `src/lib/legal.ts`. Se muestra en `/privacidad`, `/privacidad/pacientes` y `/terminos`. Hoy es un
**borrador**: describe lo que Fissa hace de verdad, pero lo debe revisar un abogado antes de cobrarle al primer cliente.
Mientras `ES_BORRADOR` sea `true`, cada página lo dice. Lo que falta llenar va entre ⟦ ⟧ y se ve marcado en amarillo.

## Por llenar (datos del negocio)

Ya lleno: el correo para temas de privacidad es `privacidad@fissa.mx` (un reenvío al buzón `ayuda@fissa.mx`).

- Nombre completo o razón social de quien opera Fissa, y su domicilio (hoy no hay empresa constituida).
- Los proveedores de alojamiento y de correo, cuando se elijan.
- Plazo para borrar los datos al cerrar una cuenta (el borrador propone 90 días).
- Plazo para responder solicitudes ARCO (el borrador propone 20 días hábiles).
- Cómo se factura la suscripción (decisión abierta del documento maestro). El precio se muestra solo con su costo ($199), sin mencionar el IVA.
- Ciudad de los tribunales.

## Para que el abogado confirme

- Que Fissa es **responsable** de los datos del profesional y **encargado** de los datos de sus pacientes, y que el
  profesional debe dar su propio aviso de privacidad a sus pacientes.
- **Datos sensibles:** la descripción de una factura («Consulta podológica») puede mostrar que alguien recibió atención
  de salud. ¿Basta con el aviso corto que Fissa muestra en el link del paciente, o hace falta un consentimiento expreso?
- Las referencias a la ley vigente (la Ley Federal de Protección de Datos Personales en Posesión de los Particulares) y a la
  autoridad que hoy atiende las quejas. El borrador dice «la autoridad de protección de datos personales» sin nombrarla.
- El límite de responsabilidad (lo pagado en los últimos 3 meses) y lo que aplica de la Ley Federal de Protección al
  Consumidor.
- Que la prueba gratis, los días de gracia y el aviso de 30 días antes de cambiar el precio están bien redactados.

## Lo que el texto promete y Fissa ya cumple

- Los sellos (.key y contraseña) van directo al servicio de timbrado y no se guardan.
- La constancia del paciente y los XML de compras se leen y no se guardan.
- Contraseñas con hash; llaves de FacturAPI cifradas; un usuario por persona con permisos por papel.
- Links de paciente largos, que vencen y se usan una vez.
- Una sola cookie, la de la sesión.

**Al publicar** hay que cumplir lo que el aviso dice: HTTPS y respaldo diario de la base de datos.

## Aceptación

- Al crear la cuenta se acepta con una casilla, y al aceptar una invitación con una línea de texto.
- Se guarda en `Usuario.versionLegal` qué versión se aceptó, y en `aceptoLegal`, cuándo.
- Si se cambia el texto de forma importante, hay que subir `VERSION_LEGAL`. Al entrar, cada usuario verá un aviso para
  leer y aceptar la nueva versión.
