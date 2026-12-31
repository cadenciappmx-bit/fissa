-- Correos de la prueba gratis ya enviados (para no repetirlos)
ALTER TABLE "Profesional" ADD COLUMN     "avisosPrueba" TEXT[] DEFAULT ARRAY[]::TEXT[];
