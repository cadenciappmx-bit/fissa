import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { opcionesDeConexion } from "@/lib/db-conexion";

// Una sola instancia en desarrollo (Next recarga módulos en caliente).
const globalParaPrisma = globalThis as unknown as { prisma?: PrismaClient };

function crearCliente() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL en .env");
  return new PrismaClient({ adapter: new PrismaPg(opcionesDeConexion(url)) });
}

export const db = globalParaPrisma.prisma ?? crearCliente();
if (process.env.NODE_ENV !== "production") globalParaPrisma.prisma = db;
