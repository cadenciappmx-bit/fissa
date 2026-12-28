-- CreateTable
CREATE TABLE "LogoProfesional" (
    "profesionalId" TEXT NOT NULL,
    "datos" BYTEA NOT NULL,
    "tipo" TEXT NOT NULL,
    "ancho" INTEGER NOT NULL,
    "alto" INTEGER NOT NULL,
    "actualizado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogoProfesional_pkey" PRIMARY KEY ("profesionalId")
);

-- AddForeignKey
ALTER TABLE "LogoProfesional" ADD CONSTRAINT "LogoProfesional_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;
