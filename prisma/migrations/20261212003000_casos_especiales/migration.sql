-- DropIndex
DROP INDEX "FacturaGlobal_profesionalId_idx";

-- AlterTable
ALTER TABLE "Factura" ADD COLUMN     "cancelacionError" TEXT,
ADD COLUMN     "cancelacionSolicitada" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "FacturaGlobal" ADD COLUMN     "anio" INTEGER NOT NULL,
ADD COLUMN     "cancelada" TIMESTAMP(3),
ADD COLUMN     "cfdi" JSONB,
ADD COLUMN     "consultorioId" TEXT NOT NULL,
ADD COLUMN     "emisorNombre" TEXT,
ADD COLUMN     "emisorRegimen" TEXT,
ADD COLUMN     "emisorRfc" TEXT,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "folio" INTEGER,
ADD COLUMN     "ivaTrasladado" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "lugarExpedicion" TEXT,
ADD COLUMN     "meses" TEXT NOT NULL,
ADD COLUMN     "motivoCancelacion" TEXT,
ADD COLUMN     "noCertificado" TEXT,
ADD COLUMN     "serie" TEXT,
ADD COLUMN     "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "total" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Pago" ADD COLUMN     "cancelado" TIMESTAMP(3),
ADD COLUMN     "cfdi" JSONB,
ADD COLUMN     "correoEnviado" TIMESTAMP(3),
ADD COLUMN     "correoEnviadoA" TEXT,
ADD COLUMN     "creadoPorId" TEXT,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "folio" INTEGER,
ADD COLUMN     "lugarExpedicion" TEXT,
ADD COLUMN     "noCertificado" TEXT,
ADD COLUMN     "saldoAnterior" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "saldoInsoluto" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "serie" TEXT,
ADD COLUMN     "timbrado" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Profesional" ADD COLUMN     "periodicidadGlobal" "Periodicidad" NOT NULL DEFAULT 'MENSUAL';

-- CreateIndex
CREATE INDEX "FacturaGlobal_profesionalId_inicio_idx" ON "FacturaGlobal"("profesionalId", "inicio");

-- AddForeignKey
ALTER TABLE "FacturaGlobal" ADD CONSTRAINT "FacturaGlobal_consultorioId_fkey" FOREIGN KEY ("consultorioId") REFERENCES "Consultorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "FacturaGlobal" ADD COLUMN     "formaPago" TEXT,
ADD COLUMN     "reexpedidaId" TEXT,
ADD COLUMN     "renglones" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX "FacturaGlobal_reexpedidaId_key" ON "FacturaGlobal"("reexpedidaId");

-- AddForeignKey
ALTER TABLE "FacturaGlobal" ADD CONSTRAINT "FacturaGlobal_reexpedidaId_fkey" FOREIGN KEY ("reexpedidaId") REFERENCES "FacturaGlobal"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- AlterTable
ALTER TABLE "Factura" ADD COLUMN     "deVentaPublico" BOOLEAN NOT NULL DEFAULT false;

