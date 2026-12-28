-- AlterTable
ALTER TABLE "CatConcepto" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatFuente" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatInsumo" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatOpcion" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatPerfil" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatPlantilla" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatProducto" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatProfesion" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CatRegla" ADD COLUMN     "posicion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ConceptoPersonal" ALTER COLUMN "actualizado" DROP DEFAULT;

