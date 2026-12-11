-- AlterTable
ALTER TABLE "Factura" ADD COLUMN     "correoAlTimbrar" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "correoEnviado" TIMESTAMP(3),
ADD COLUMN     "correoEnviadoA" TEXT,
ADD COLUMN     "correoError" TEXT,
ADD COLUMN     "descargaCifrado" TEXT,
ADD COLUMN     "descargaToken" TEXT,
ADD COLUMN     "descargaVence" TIMESTAMP(3),
ADD COLUMN     "noCertificado" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Factura_descargaToken_key" ON "Factura"("descargaToken");

