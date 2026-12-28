import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { URL_PRUEBAS } from "./preparar-db";

export const hayDb = process.env.FISSA_DB_PRUEBAS === "1";
export function clientePruebas(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_PRUEBAS }) });
}

/** Vacía las tablas que tocan las pruebas (la base de pruebas es solo para esto). */
export async function vaciar(db: PrismaClient) {
  await db.$executeRawUnsafe(`TRUNCATE "BitacoraCatalogo", "ResolucionFiscal", "CatRegla", "CatInsumo", "CatPlantilla", "CatOpcion", "CatProducto", "CatConcepto", "CatPerfil", "CatProfesion", "CatFuente", "EdicionCatalogo", "Profesional" CASCADE`);
}

export async function crearProfesional(db: PrismaClient, rfc = "CACX7605101P8", profesion = "POD") {
  return db.profesional.create({ data: { nombre: "Prueba " + rfc, rfc, profesion, regimenFiscal: "612" } });
}
