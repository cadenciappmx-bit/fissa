/*
  Warnings:

  - Added the required column `tokenCifrado` to the `LinkPaciente` table without a default value. This is not possible if the table is not empty.
  - Made the column `pacienteId` on table `LinkPaciente` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "LinkPaciente" DROP CONSTRAINT "LinkPaciente_pacienteId_fkey";

-- DropIndex
DROP INDEX "Paciente_profesionalId_idx";

-- AlterTable
ALTER TABLE "LinkPaciente" ADD COLUMN     "tokenCifrado" TEXT NOT NULL,
ALTER COLUMN "pacienteId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Paciente" ADD COLUMN     "actualizado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "confirmado" TIMESTAMP(3),
ADD COLUMN     "desdeConstancia" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "LinkPaciente_pacienteId_estado_idx" ON "LinkPaciente"("pacienteId", "estado");

-- CreateIndex
CREATE INDEX "Paciente_profesionalId_nombre_idx" ON "Paciente"("profesionalId", "nombre");

-- CreateIndex
CREATE INDEX "Paciente_profesionalId_rfc_idx" ON "Paciente"("profesionalId", "rfc");

-- AddForeignKey
ALTER TABLE "LinkPaciente" ADD CONSTRAINT "LinkPaciente_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
