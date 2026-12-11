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
  const demo = await db.usuario.findUniqueOrThrow({ where: { email: demoEmail } });
  await prepararDemo(demo.profesionalId!);
}

/**
 * Deja la cuenta de ejemplo lista para facturar: precios, dos consultorios (uno en Tijuana con aviso del
 * estímulo), datos fiscales con el RFC de pruebas del SAT y sellos simulados, y tres pacientes.
 */
async function prepararDemo(profesionalId: string) {
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: profesionalId } });
  if (profesional.pasoAlta < 4) {
    const precios: Record<string, number> = {
      "Consulta podológica": 600,
      "Quiropodia (uñas y callosidades)": 450,
      "Tratamiento de uña encarnada": 900,
      "Curación de pie diabético": 700,
      "Crema hidratante o cosmética para pies": 250,
      "Plantillas u órtesis": 1200,
      "Medicina de patente vendida aparte (ej. antimicótico)": 180,
    };
    for (const [nombre, precio] of Object.entries(precios)) {
      await db.concepto.updateMany({
        where: { profesionalId, nombre },
        data: { precio, frecuente: nombre === "Consulta podológica" || nombre === "Quiropodia (uñas y callosidades)" },
      });
    }
    if ((await db.consultorio.count({ where: { profesionalId } })) === 0) {
      await db.consultorio.createMany({
        data: [
          { profesionalId, nombre: "Consultorio Roma", codigoPostal: "06700", municipio: "Cuauhtémoc", estado: "CMX", zona: "GENERAL", serie: "A" },
          {
            profesionalId,
            nombre: "Consultorio Tijuana",
            codigoPostal: "22000",
            municipio: "Tijuana",
            estado: "BCN",
            zona: "FRONTERIZA_NORTE",
            avisoFronterizo: true,
            serie: "B",
          },
        ],
      });
    }
    await db.profesional.update({
      where: { id: profesionalId },
      data: {
        rfc: "CACX7605101P8", // RFC de pruebas que publica el SAT
        razonSocial: "XOCHILT CASAS CHAVEZ",
        regimenFiscal: "612",
        cpFiscal: "06300",
        facturapiOrgId: "sim_org_demo",
        noCertificado: "30001000000500003416",
        sellosVencen: new Date("2030-12-31T23:59:59Z"),
        pasoAlta: 4,
      },
    });
    console.log("Cuenta de ejemplo lista para facturar (consultorios Roma y Tijuana, sellos simulados).");
  }
  if ((await db.paciente.count({ where: { profesionalId, nombre: "CECILIA MIRANDA SANCHEZ" } })) === 0) {
    await db.paciente.createMany({
      data: [
        // RFC de pruebas del SAT
        { profesionalId, nombre: "CECILIA MIRANDA SANCHEZ", rfc: "MISC491214B86", regimenFiscal: "605", codigoPostal: "06300", usoCfdi: "D01", telefono: "5512345678", email: "cecilia@paciente.test" },
        { profesionalId, nombre: "ESCUELA KEMPER URGATE", rfc: "EKU9003173C9", regimenFiscal: "601", codigoPostal: "42501", usoCfdi: "G03" },
        { profesionalId, nombre: "Pepe Sin Datos", telefono: "5587654321" },
      ],
    });
    console.log("Pacientes de ejemplo: una persona, una empresa y uno sin datos fiscales.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
