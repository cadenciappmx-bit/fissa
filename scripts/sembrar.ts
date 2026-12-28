// Datos de prueba para desarrollo local: un usuario administrador y un podólogo de ejemplo.
// Requiere haber importado el catálogo (npm run catalogo:importar). Si ninguna edición está publicada,
// publica la última importada SOLO para desarrollo (aprobador «admin@fissa.local (desarrollo)»).
//   npm run db:sembrar
import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { edicionVigente, publicarEdicion } from "../src/lib/catalogo/base";
import { agregarServiciosDePlantilla } from "../src/lib/catalogo/cuenta";
import { finDePrueba } from "../src/lib/plan";
import { VERSION_LEGAL } from "../src/lib/legal";
import { crearIndice } from "../src/lib/catalogo/indice";
import { cargarDatos } from "../src/lib/catalogo/base";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  let vigente = await edicionVigente(db);
  if (!vigente) {
    const ultima = await db.edicionCatalogo.findFirst({ where: { estado: "IMPORTADA" }, orderBy: { importada: "desc" } });
    if (!ultima) throw new Error("No hay ninguna edición del catálogo: corre primero npm run catalogo:importar");
    await publicarEdicion(db, ultima.edicion, {
      vigenteDesde: new Date("2026-01-01T00:00:00-06:00"),
      aprobadaPor: "admin@fissa.local (desarrollo)",
      nota: "Publicada por db:sembrar para desarrollo local. En producción la publica administración.",
    });
    console.log(`Edición ${ultima.edicion} publicada para desarrollo.`);
    vigente = (await edicionVigente(db))!;
  }
  const indice = crearIndice(vigente.edicion, await cargarDatos(db, vigente.id));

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
        profesional: { create: { nombre: "Ana Demo", profesion: "POD", titulo: "OTRO", cedula: "12345678", pruebaHasta: finDePrueba(new Date()) } },
      },
    });
    const n = await agregarServiciosDePlantilla(db, u.profesionalId!, "POD", indice);
    await db.usuario.create({
      data: {
        email: "recepcion@fissa.local",
        nombre: "Recepción Demo",
        rol: "RECEPCION",
        passwordHash: await bcrypt.hash("fissa1234", 12),
        profesionalId: u.profesionalId,
      },
    });
    console.log(`Podóloga de ejemplo: ${demoEmail} / fissa1234 (${n} servicios). Recepción: recepcion@fissa.local / fissa1234`);
  }
  // Las cuentas de ejemplo ya aceptaron el aviso de privacidad y los términos vigentes.
  await db.usuario.updateMany({
    where: { email: { in: [demoEmail, "recepcion@fissa.local"] } },
    data: { versionLegal: VERSION_LEGAL, aceptoLegal: new Date() },
  });
  const demo = await db.usuario.findUniqueOrThrow({ where: { email: demoEmail } });
  await prepararDemo(demo.profesionalId!, vigente.edicion);
}

/**
 * Deja la cuenta de ejemplo lista para facturar: precios, dos consultorios (uno en Tijuana con aviso del
 * estímulo), datos fiscales con el RFC de pruebas del SAT y sellos simulados, y tres pacientes.
 */
async function prepararDemo(profesionalId: string, edicion: string) {
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: profesionalId } });
  if (profesional.pasoAlta < 4) {
    // Precios y la confirmación de una vez de cada servicio («es mi atención ordinaria»)
    const precios: Record<string, number> = { C002: 600, C003: 450, C004: 900, C005: 700 };
    for (const [conceptoId, precio] of Object.entries(precios)) {
      await db.conceptoPersonal.updateMany({
        where: { profesionalId, conceptoId, articuloId: null },
        data: {
          precio,
          activo: true,
          favorito: conceptoId === "C002" || conceptoId === "C003",
          confirmacion: { ordinario: "si", edicion, fecha: new Date().toISOString() },
        },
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
            acuseEstimulo: "ACUSE-DEMO-2026",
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
        vendeProductos: true,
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
