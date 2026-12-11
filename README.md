# fissa

Facturación para la salud: factura tu consulta en dos clics, con el IVA correcto de tu profesión.

Aplicación web en Next.js para profesionales de la salud en México. El timbrado lo hace FacturAPI (bloque 11);
Fissa pone el catálogo fiscal, las reglas y la experiencia. El plan completo está en [docs/plan.md](docs/plan.md).

## Arrancar en tu computadora

Necesitas Node.js 22 y Docker (o un PostgreSQL 16 propio).

```bash
npm install
cp .env.example .env          # luego cambia SESSION_SECRET y CIFRADO_LLAVE (openssl rand -base64 32)
docker compose up -d          # PostgreSQL y Mailpit
npx prisma migrate deploy     # crea las 13 tablas
npm run catalogo:importar     # carga la hoja del catálogo fiscal
npm run db:sembrar            # admin + podóloga y recepción de ejemplo (imprime las contraseñas)
npm run dev                   # http://localhost:3000
```

Cuentas de ejemplo después de sembrar:

| Correo | Contraseña | Rol |
| --- | --- | --- |
| demo@fissa.local | fissa1234 | Podóloga, dueña de la cuenta, lista para facturar (dos consultorios, sellos de prueba y tres pacientes) |
| recepcion@fissa.local | fissa1234 | Recepción de la misma podóloga |
| admin@fissa.local | la imprime `db:sembrar` (o fija `ADMIN_PASSWORD`) | Administración de Fissa |

## Catálogo fiscal

Las reglas fiscales viven en la hoja «catalogo fiscal» y el código las lee como datos.
`data/catalogo-fiscal/catalogo.json` y `reglas.json` son la copia de la hoja (revisión del 11 de diciembre de 2026).

Para actualizar después de editar la hoja: descarga cada pestaña como CSV y corre

```bash
npm run catalogo:importar -- --catalogo Catalogo.csv --reglas Reglas.csv --revisar   # solo valida
npm run catalogo:importar -- --catalogo Catalogo.csv --reglas Reglas.csv             # importa
```

Si una fila tiene un error (IVA, clave SAT o confianza desconocidos), no se importa nada y se dice qué fila falla.
Las filas que desaparecen de la hoja se desactivan, no se borran. Qué filas recibe cada profesión se define en
`data/catalogo-fiscal/profesiones.json`.

## Datos del SAT

`data/sat/` viene del catálogo oficial de CFDI 4.0 (Anexo 20 en sat.gob.mx). Cuando el SAT publique uno nuevo,
descarga el `.xls` y corre (necesita `pip install xlrd`):

```bash
python3 scripts/sat/generar_catalogos.py catCFDI_V_4_AAAAMMDD.xls
```

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | App en modo desarrollo |
| `npm test` | Pruebas unitarias (catálogo, sesión, RFC, códigos postales, IVA, sellos, pacientes, constancia, motor de reglas, comprobante) |
| `npm run lint` | Revisión de estilo |
| `npm run build` | Compilación de producción |
| `npm run db:migrar` | Crea una migración tras cambiar `prisma/schema.prisma` |

## Estructura

```
data/catalogo-fiscal/   Copia de la hoja del catálogo fiscal + profesiones
data/sat/               Catálogos oficiales del SAT (códigos postales, regímenes, usos, claves de producto, unidades)
prisma/                 Modelo de datos (13 tablas) y migraciones
scripts/                Importar catálogo, sembrar datos de prueba
src/app/                Pantallas: inicio público, (cuenta) registro y entrar, app/ del profesional, admin/, datos/ (link del paciente)
src/lib/fiscal/         Lectura del catálogo, precarga por profesión, IVA por consultorio, motor de reglas al facturar
src/lib/sat/            RFC, códigos postales, revisión de sellos, lectura de la constancia
src/lib/pacientes/      Datos fiscales del paciente y links con vencimiento
src/lib/facturacion/    Comprobante, revisión y servicio de timbrado (simulador hasta el bloque 11)
src/lib/auth.ts         Sesión, usuario actual y permisos por rol
tests/                  Pruebas unitarias y de punta a punta
```
