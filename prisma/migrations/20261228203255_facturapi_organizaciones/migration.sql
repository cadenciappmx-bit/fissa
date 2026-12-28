-- AlterTable
ALTER TABLE "Profesional" ADD COLUMN     "facturapiEstado" JSONB,
ADD COLUMN     "facturapiLlaveProduccion" TEXT,
ADD COLUMN     "facturapiRevisado" TIMESTAMP(3);
