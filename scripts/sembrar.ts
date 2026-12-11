// Datos de prueba para desarrollo local: un usuario administrador y un podólogo de ejemplo.
// Requiere haber importado el catálogo (npm run catalogo:importar).
//   npm run db:sembrar
import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { precargarCatalogo } from "../src/lib/fiscal/precarga";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  if ((await db.conceptoMaestro.count()) === 0) {
    throw new Error("El catálogo maestro está vacío: corre primero npm run catalogo:importar");
  }

  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@fissa.local";
  const adminPass = process.env.ADMIN_PASSWORD ?? randomBytes(9).toString("base64url");
  const admin = await db.usuario.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    await db.usuario.create({
      data: { email: adminEmail, nombre: "Administración", rol: "ADMIN", passwordHash: await bcrypt.hash(adminPass, 12) },
    });
    console.log(`Administrador creado: ${adminEmail} / ${adminPass}`);
  } else {
    console.log(`Administrador ya existía: ${adminEmail}`);
  }

  const demoEmail = "demo@fissa.local";
  if (!(await db.usuario.findUnique({ where: { email: demoEmail } }))) {
    const u = await db.usuario.create({
      data: {
        email: demoEmail,
        nombre: "Ana Demo",
        rol: "DUENO",
        passwordHash: await bcrypt.hash("fissa1234", 12),
        profesional: { create: { nombre: "Ana Demo", profesion: "podologia" } },
      },
    });
    const n = await precargarCatalogo(db, u.profesionalId!, "podologia");
    await db.usuario.create({
      data: {
        email: "recepcion@fissa.local",
        nombre: "Recepción Demo",
        rol: "RECEPCION",
        passwordHash: await bcrypt.hash("fissa1234", 12),
        profesionalId: u.profesionalId,
      },
    });
    console.log(`Podóloga de ejemplo: ${demoEmail} / fissa1234 (${n} conceptos). Recepción: recepcion@fissa.local / fissa1234`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
