// Deja Fissa lista para usarse en tu computadora (Windows, Mac o Linux) con un solo comando:
//   npm run preparar
// Crea .env con secretos nuevos si no existe, espera a la base de datos, crea o actualiza las tablas,
// carga el catálogo fiscal y las cuentas de ejemplo. Se puede correr las veces que quieras (por ejemplo
// después de bajar un bloque nuevo con git pull).
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";

const paso = (texto) => console.log(`\n▸ ${texto}`);
const correr = (comando) => execSync(comando, { stdio: "inherit" });

// 1. Archivo .env
if (!existsSync(".env")) {
  paso("Creando el archivo .env con secretos nuevos");
  const env = readFileSync(".env.example", "utf8")
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET="${randomBytes(32).toString("base64")}"`)
    .replace(/^CRON_SECRET=.*$/m, `CRON_SECRET="${randomBytes(24).toString("base64url")}"`)
    .replace(/^CIFRADO_LLAVE=.*$/m, `CIFRADO_LLAVE="${randomBytes(32).toString("base64")}"`);
  writeFileSync(".env", env);
} else {
  paso("El archivo .env ya existe; se conserva");
  // Variables nuevas de bloques posteriores: se agregan sin tocar las que ya tienes
  const actual = readFileSync(".env", "utf8");
  if (!/^VERIFICACION_CFDI=/m.test(actual)) {
    writeFileSync(".env", `${actual.trimEnd()}\n\n# Verificación de facturas de compra: "simulador" solo en desarrollo (ver .env.example)\nVERIFICACION_CFDI="simulador"\n`);
  }
}

// 2. Base de datos (la levanta «docker compose up -d»)
const url = new URL(
  (readFileSync(".env", "utf8").match(/^DATABASE_URL="?([^"\n]+)"?/m) ?? [])[1] ?? "postgresql://localhost:5432",
);
const puerto = Number(url.port || 5432);
paso(`Esperando la base de datos en ${url.hostname}:${puerto}`);
const responde = () =>
  new Promise((ok) => {
    const s = net.connect(puerto, url.hostname);
    s.once("connect", () => (s.end(), ok(true)));
    s.once("error", () => ok(false));
  });
let lista = false;
for (let i = 0; i < 30 && !(lista = await responde()); i++) await new Promise((r) => setTimeout(r, 2000));
if (!lista) {
  console.error(
    "\nNo encontré la base de datos. Abre Docker Desktop, corre «docker compose up -d» en esta carpeta y vuelve a intentar.",
  );
  process.exit(1);
}
await new Promise((r) => setTimeout(r, 2000)); // PostgreSQL acepta conexiones un momento antes de estar listo

// 3. Tablas, catálogo y cuentas de ejemplo
paso("Creando o actualizando las tablas");
correr("npx prisma migrate deploy");
// Prisma 7 ya no regenera el cliente al migrar: sin este paso, tras un git pull con tablas nuevas la app
// falla con «Cannot read properties of undefined (reading 'findMany')».
paso("Actualizando el cliente de la base de datos");
correr("npx prisma generate");
paso("Cargando el catálogo fiscal (la edición se importa sin publicar; db:sembrar la publica solo en desarrollo)");
correr("npm run catalogo:importar");
paso("Cargando las cuentas de ejemplo");
correr("npm run db:sembrar");

console.log(`
Listo. Ahora corre:  npm run dev   (si ya estaba corriendo, detenlo con Ctrl+C y vuelve a correrlo)
y abre http://localhost:3000 en tu navegador.

  Profesional de ejemplo:  demo@fissa.local / fissa1234
  Recepción:               recepcion@fissa.local / fissa1234
  Administración:          admin@fissa.local (la contraseña sale arriba la primera vez)
  Correos de prueba:       http://localhost:8025
  Compras para probar:     data/ejemplos/compras (súbelas en Productos → Traer de mis compras)
`);
