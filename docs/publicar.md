# Publicar Fissa (Vercel + Supabase)

Fissa vive en la misma cuenta de GitHub, Vercel y Supabase que Cadencia, pero en **proyectos propios**: su base de
datos, sus secretos y su dominio no se comparten con nada. Mientras no se diga lo contrario, el timbrado real sigue
apagado (`FACTURAPI_MODO` en «pruebas»).

## 1. Supabase: proyecto `fissa`

1. Supabase → **New project** en la organización de siempre. Nombre `fissa`, región **East US (North Virginia)**
   (la misma de Vercel, `iad1`, para que cada consulta no cruce el país).
2. Contraseña de la base: una larga y nueva; guárdala en tu gestor de contraseñas. No la pegues en chats ni en el
   repositorio.
3. Cuando el proyecto esté listo: botón **Connect** → copia dos direcciones (pon tu contraseña donde dice
   `[YOUR-PASSWORD]`):
   - **Transaction pooler** (puerto **6543**) → será `DATABASE_URL` (la usa la app).
   - **Session pooler** (puerto **5432**) → será `DIRECT_URL` (la usan las migraciones al publicar).
   No uses la «Direct connection»: solo funciona por IPv6 y Vercel no siempre la alcanza.
   Si tu contraseña tiene símbolos (`@ : / ? # %`), la dirección se rompe: usa una de solo letras y números
   (Settings → Database → Reset database password) para no tener que codificarla.
   La conexión va cifrada: `src/lib/db-conexion.ts` acepta el certificado propio de Supabase, que Node no trae.

## 2. Vercel: proyecto `fissa`

1. Vercel → **Add New → Project** → elige el repositorio `fissa`. Si no aparece: GitHub → Settings → Applications
   → Vercel → Configure → agrega `fissa` (al conectar Cadencia se le dio acceso solo a ese repositorio).
2. Antes de darle **Deploy**, abre **Environment Variables** y carga las de la tabla (marca solo *Production*).
3. Deploy. La compilación corre `prisma migrate deploy` (crea o actualiza las tablas) y luego `next build`
   (ver `vercel.json`). Tu dirección será algo como `https://fissa-xxxx.vercel.app`: ponla en `APP_URL` y vuelve
   a publicar (Deployments → ⋯ → Redeploy).

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | Transaction pooler de Supabase (puerto 6543) |
| `DIRECT_URL` | Session pooler de Supabase (puerto 5432) |
| `SESSION_SECRET` | Nuevo: `openssl rand -base64 32` |
| `CIFRADO_LLAVE` | Nuevo: `openssl rand -base64 32`. **No lo cambies nunca** después: con él se cifran las llaves de FacturAPI guardadas |
| `CRON_SECRET` | Nuevo: `openssl rand -base64 24`. Vercel lo manda solo a las tareas programadas |
| `APP_URL` | La dirección pública, por ejemplo `https://fissa-xxxx.vercel.app` (obligatoria) |
| `FACTURACION_PROVEEDOR` | `facturapi` |
| `FACTURAPI_MODO` | `pruebas` (el timbrado real se enciende después, a propósito) |
| `FACTURAPI_LLAVE_PRUEBAS` | Tu Test Secret Key (`sk_test_…`) |
| `FACTURAPI_LLAVE_USUARIO` | Tu User Secret Key |
| `VERIFICACION_CFDI` | Vacío |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USUARIO`, `SMTP_CONTRASENA`, `SMTP_SEGURO`, `CORREO_REMITENTE` | Del proveedor de correo que elijas (pendiente: sin esto no salen correos a pacientes ni invitaciones) |
| `PAGO_BANCO`, `PAGO_CLABE`, `PAGO_BENEFICIARIO` | La cuenta donde te transfieren el plan |

Si no tienes `openssl`, cualquier generador de contraseñas de 40+ caracteres sirve.

## 3. Tareas programadas (`vercel.json`)

- Factura global: diario a las 00:30 del centro de México (06:30 UTC).
- Cancelaciones pendientes: una vez al día (15:00 UTC). En el plan gratis de Vercel las tareas solo pueden correr una
  vez al día; con Vercel Pro conviene pasarla a cada hora (`0 * * * *`).

## 4. Después del primer deploy (pendiente)

- Cargar el catálogo fiscal y crear la cuenta de administración en la base de producción, **sin** las cuentas de
  ejemplo (`demo@fissa.local`, etc.). Falta un comando para eso; `npm run preparar` y `db:sembrar` son solo para tu
  computadora.
- Elegir el proveedor de correo y el dominio propio (por ejemplo `fissa.mx`).
- Encender el timbrado real solo cuando lo decidas: `FACTURAPI_MODO=produccion` y `FACTURAPI_LLAVE_PRODUCCION`.
