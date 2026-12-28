// Prepara la base de pruebas (fissa_pruebas) con las migraciones. Las pruebas que usan base se saltan si no hay PostgreSQL.
import { execSync } from "node:child_process";

export const URL_PRUEBAS = process.env.DATABASE_URL_PRUEBAS ?? "postgresql://fissa:fissa@localhost:5432/fissa_pruebas";

export default function setup() {
  try {
    execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: URL_PRUEBAS }, stdio: "pipe", timeout: 120_000 });
    process.env.FISSA_DB_PRUEBAS = "1";
  } catch (e) {
    console.warn("Sin base de pruebas: se saltan las pruebas con PostgreSQL.", String(e).slice(0, 200));
    process.env.FISSA_DB_PRUEBAS = "0";
  }
}
