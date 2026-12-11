-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Confianza" AS ENUM ('CONFIRMADO', 'PROBABLE', 'POR_VERIFICAR');

-- CreateEnum
CREATE TYPE "TipoConcepto" AS ENUM ('SERVICIO', 'PRODUCTO', 'PARTE_DEL_SERVICIO');

-- CreateEnum
CREATE TYPE "IvaMaestro" AS ENUM ('TASA_16', 'TASA_0', 'EXENTO', 'SEGUN_SERVICIO', 'VARIABLE');

-- CreateEnum
CREATE TYPE "TratamientoIva" AS ENUM ('TASA_16', 'TASA_8', 'TASA_0', 'EXENTO');

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('DUENO', 'PROFESIONAL_ADICIONAL', 'RECEPCION', 'ADMIN');

-- CreateEnum
CREATE TYPE "Zona" AS ENUM ('GENERAL', 'FRONTERIZA_NORTE', 'FRONTERIZA_SUR');

-- CreateEnum
CREATE TYPE "EstadoLink" AS ENUM ('PENDIENTE', 'COMPLETADO', 'VENCIDO');

-- CreateEnum
CREATE TYPE "MetodoPago" AS ENUM ('PUE', 'PPD');

-- CreateEnum
CREATE TYPE "EstadoFactura" AS ENUM ('BORRADOR', 'TIMBRADA', 'CANCELADA', 'VENTA_PUBLICO');

-- CreateEnum
CREATE TYPE "EstadoFacturaGlobal" AS ENUM ('ABIERTA', 'TIMBRADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "Periodicidad" AS ENUM ('DIARIA', 'SEMANAL', 'QUINCENAL', 'MENSUAL', 'BIMESTRAL');

-- CreateTable
CREATE TABLE "ConceptoMaestro" (
    "id" TEXT NOT NULL,
    "fila" INTEGER NOT NULL,
    "profesion" TEXT NOT NULL,
    "concepto" TEXT NOT NULL,
    "tipo" "TipoConcepto" NOT NULL,
    "iva" "IvaMaestro" NOT NULL,
    "ivaTexto" TEXT NOT NULL,
    "claveSat" TEXT,
    "claveSatTexto" TEXT NOT NULL,
    "unidad" TEXT,
    "confianza" "Confianza" NOT NULL,
    "fundamento" TEXT NOT NULL,
    "fuentes" JSONB NOT NULL,
    "nota" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "actualizado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConceptoMaestro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReglaFiscal" (
    "id" TEXT NOT NULL,
    "fila" INTEGER NOT NULL,
    "clave" TEXT NOT NULL,
    "situacion" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "confianza" "Confianza" NOT NULL,
    "fundamento" TEXT NOT NULL,
    "fuentes" JSONB NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "actualizado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReglaFiscal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Profesional" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "profesion" TEXT NOT NULL,
    "rfc" TEXT,
    "razonSocial" TEXT,
    "regimenFiscal" TEXT,
    "cpFiscal" TEXT,
    "plan" TEXT NOT NULL DEFAULT 'fissa',
    "pasoAlta" INTEGER NOT NULL DEFAULT 1,
    "logoUrl" TEXT,
    "facturapiOrgId" TEXT,
    "facturapiLlave" TEXT,
    "sellosVencen" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Profesional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "Rol" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "profesionalId" TEXT,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoAcceso" TIMESTAMP(3),

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consultorio" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "codigoPostal" TEXT NOT NULL,
    "municipio" TEXT,
    "estado" TEXT,
    "zona" "Zona" NOT NULL DEFAULT 'GENERAL',
    "avisoFronterizo" BOOLEAN NOT NULL DEFAULT false,
    "serie" TEXT NOT NULL DEFAULT 'A',
    "folioSiguiente" INTEGER NOT NULL DEFAULT 1,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Consultorio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Concepto" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "maestroId" TEXT,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoConcepto" NOT NULL,
    "iva" "IvaMaestro" NOT NULL,
    "claveSat" TEXT,
    "unidad" TEXT,
    "precio" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "precioConIva" BOOLEAN NOT NULL DEFAULT true,
    "frecuente" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Concepto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Paciente" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rfc" TEXT,
    "regimenFiscal" TEXT,
    "codigoPostal" TEXT,
    "usoCfdi" TEXT,
    "email" TEXT,
    "telefono" TEXT,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Paciente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LinkPaciente" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "pacienteId" TEXT,
    "facturaId" TEXT,
    "vence" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoLink" NOT NULL DEFAULT 'PENDIENTE',
    "usado" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LinkPaciente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Factura" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "consultorioId" TEXT NOT NULL,
    "pacienteId" TEXT,
    "serie" TEXT,
    "folio" INTEGER,
    "formaPago" TEXT NOT NULL,
    "metodoPago" "MetodoPago" NOT NULL,
    "usoCfdi" TEXT NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "ivaTrasladado" DECIMAL(12,2) NOT NULL,
    "isrRetenido" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "ivaRetenido" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "estado" "EstadoFactura" NOT NULL DEFAULT 'BORRADOR',
    "uuid" TEXT,
    "facturapiId" TEXT,
    "timbrada" TIMESTAMP(3),
    "avisos" JSONB NOT NULL DEFAULT '[]',
    "motivoCancelacion" TEXT,
    "cancelada" TIMESTAMP(3),
    "sustitutaId" TEXT,
    "facturaGlobalId" TEXT,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Factura_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConceptoFactura" (
    "id" TEXT NOT NULL,
    "facturaId" TEXT NOT NULL,
    "conceptoId" TEXT,
    "descripcion" TEXT NOT NULL,
    "claveSat" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(12,4) NOT NULL,
    "precioUnitario" DECIMAL(12,2) NOT NULL,
    "importe" DECIMAL(12,2) NOT NULL,
    "tratamientoIva" "TratamientoIva" NOT NULL,
    "objetoImp" TEXT NOT NULL,
    "ivaImporte" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "ConceptoFactura_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pago" (
    "id" TEXT NOT NULL,
    "facturaId" TEXT NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "formaPago" TEXT NOT NULL,
    "parcialidad" INTEGER NOT NULL DEFAULT 1,
    "uuidComplemento" TEXT,
    "facturapiId" TEXT,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FacturaGlobal" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "periodicidad" "Periodicidad" NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoFacturaGlobal" NOT NULL DEFAULT 'ABIERTA',
    "uuid" TEXT,
    "facturapiId" TEXT,
    "timbrada" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FacturaGlobal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Suscripcion" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "pagado" BOOLEAN NOT NULL DEFAULT false,
    "fechaPago" TIMESTAMP(3),
    "nota" TEXT,

    CONSTRAINT "Suscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConceptoMaestro_profesion_idx" ON "ConceptoMaestro"("profesion");

-- CreateIndex
CREATE UNIQUE INDEX "ConceptoMaestro_profesion_concepto_key" ON "ConceptoMaestro"("profesion", "concepto");

-- CreateIndex
CREATE UNIQUE INDEX "ReglaFiscal_clave_key" ON "ReglaFiscal"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE INDEX "Usuario_profesionalId_idx" ON "Usuario"("profesionalId");

-- CreateIndex
CREATE INDEX "Consultorio_profesionalId_idx" ON "Consultorio"("profesionalId");

-- CreateIndex
CREATE INDEX "Concepto_profesionalId_idx" ON "Concepto"("profesionalId");

-- CreateIndex
CREATE INDEX "Paciente_profesionalId_idx" ON "Paciente"("profesionalId");

-- CreateIndex
CREATE UNIQUE INDEX "LinkPaciente_token_key" ON "LinkPaciente"("token");

-- CreateIndex
CREATE UNIQUE INDEX "LinkPaciente_facturaId_key" ON "LinkPaciente"("facturaId");

-- CreateIndex
CREATE UNIQUE INDEX "Factura_uuid_key" ON "Factura"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "Factura_facturapiId_key" ON "Factura"("facturapiId");

-- CreateIndex
CREATE UNIQUE INDEX "Factura_sustitutaId_key" ON "Factura"("sustitutaId");

-- CreateIndex
CREATE INDEX "Factura_profesionalId_creado_idx" ON "Factura"("profesionalId", "creado");

-- CreateIndex
CREATE INDEX "Factura_pacienteId_idx" ON "Factura"("pacienteId");

-- CreateIndex
CREATE INDEX "ConceptoFactura_facturaId_idx" ON "ConceptoFactura"("facturaId");

-- CreateIndex
CREATE UNIQUE INDEX "Pago_uuidComplemento_key" ON "Pago"("uuidComplemento");

-- CreateIndex
CREATE UNIQUE INDEX "Pago_facturapiId_key" ON "Pago"("facturapiId");

-- CreateIndex
CREATE INDEX "Pago_facturaId_idx" ON "Pago"("facturaId");

-- CreateIndex
CREATE UNIQUE INDEX "FacturaGlobal_uuid_key" ON "FacturaGlobal"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "FacturaGlobal_facturapiId_key" ON "FacturaGlobal"("facturapiId");

-- CreateIndex
CREATE INDEX "FacturaGlobal_profesionalId_idx" ON "FacturaGlobal"("profesionalId");

-- CreateIndex
CREATE UNIQUE INDEX "Suscripcion_profesionalId_periodo_key" ON "Suscripcion"("profesionalId", "periodo");

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultorio" ADD CONSTRAINT "Consultorio_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Concepto" ADD CONSTRAINT "Concepto_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Concepto" ADD CONSTRAINT "Concepto_maestroId_fkey" FOREIGN KEY ("maestroId") REFERENCES "ConceptoMaestro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Paciente" ADD CONSTRAINT "Paciente_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LinkPaciente" ADD CONSTRAINT "LinkPaciente_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LinkPaciente" ADD CONSTRAINT "LinkPaciente_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LinkPaciente" ADD CONSTRAINT "LinkPaciente_facturaId_fkey" FOREIGN KEY ("facturaId") REFERENCES "Factura"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_consultorioId_fkey" FOREIGN KEY ("consultorioId") REFERENCES "Consultorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_sustitutaId_fkey" FOREIGN KEY ("sustitutaId") REFERENCES "Factura"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_facturaGlobalId_fkey" FOREIGN KEY ("facturaGlobalId") REFERENCES "FacturaGlobal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptoFactura" ADD CONSTRAINT "ConceptoFactura_facturaId_fkey" FOREIGN KEY ("facturaId") REFERENCES "Factura"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptoFactura" ADD CONSTRAINT "ConceptoFactura_conceptoId_fkey" FOREIGN KEY ("conceptoId") REFERENCES "Concepto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pago" ADD CONSTRAINT "Pago_facturaId_fkey" FOREIGN KEY ("facturaId") REFERENCES "Factura"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FacturaGlobal" ADD CONSTRAINT "FacturaGlobal_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Suscripcion" ADD CONSTRAINT "Suscripcion_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

