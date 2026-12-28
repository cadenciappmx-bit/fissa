-- AlterTable
ALTER TABLE "CompraXml" ADD COLUMN     "iva" DECIMAL(14,2),
ADD COLUMN     "subtotal" DECIMAL(14,2);

-- CreateTable
CREATE TABLE "GastoMes" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "iva" DECIMAL(14,2) NOT NULL,
    "actualizado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GastoMes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnvioDeducibles" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "cifrado" TEXT NOT NULL,
    "vence" TIMESTAMP(3) NOT NULL,
    "correoEnviadoA" TEXT,
    "correoEnviado" TIMESTAMP(3),
    "compartido" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnvioDeducibles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GastoMes_profesionalId_anio_mes_key" ON "GastoMes"("profesionalId", "anio", "mes");

-- CreateIndex
CREATE UNIQUE INDEX "EnvioDeducibles_token_key" ON "EnvioDeducibles"("token");

-- CreateIndex
CREATE UNIQUE INDEX "EnvioDeducibles_pacienteId_anio_key" ON "EnvioDeducibles"("pacienteId", "anio");

-- AddForeignKey
ALTER TABLE "GastoMes" ADD CONSTRAINT "GastoMes_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnvioDeducibles" ADD CONSTRAINT "EnvioDeducibles_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnvioDeducibles" ADD CONSTRAINT "EnvioDeducibles_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
