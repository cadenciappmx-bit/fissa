// Fotografías, objetos 3D, logotipo y fuentes originales del diseño (assets/), importados para que Next.js
// les ponga dirección con huella (caché larga) y medidas, y genere tamaños más chicos donde conviene.
import localFont from "next/font/local";
import type { StaticImageData } from "next/image";
import type { Slug } from "./datos";

import logo from "./assets/fissa.png";
import fotoFisioterapia from "./assets/fotos/fisioterapia.webp";
import fotoMedicina from "./assets/fotos/medicina.webp";
import fotoNutricion from "./assets/fotos/nutricion.webp";
import fotoOdontologia from "./assets/fotos/odontologia.webp";
import fotoOptometria from "./assets/fotos/optometria.webp";
import fotoPodologia from "./assets/fotos/podologia.webp";
import fotoPsicologia from "./assets/fotos/psicologia.webp";
import fotoVeterinaria from "./assets/fotos/veterinaria.webp";
import objFisioterapia from "./assets/objetos/fisioterapia.webp";
import objMedicina from "./assets/objetos/medicina.webp";
import objNutricion from "./assets/objetos/nutricion.webp";
import objOdontologia from "./assets/objetos/odontologia.webp";
import objOptometria from "./assets/objetos/optometria.webp";
import objPodologia from "./assets/objetos/podologia.webp";
import objPsicologia from "./assets/objetos/psicologia.webp";
import objVeterinaria from "./assets/objetos/veterinaria.webp";

export { logo };

type ConRecursos = "nutricion" | "psicologia" | "odontologia" | "medicina" | "fisioterapia" | "podologia" | "optometria" | "veterinaria";

const FOTOS: Record<ConRecursos, StaticImageData> = {
  nutricion: fotoNutricion, psicologia: fotoPsicologia, odontologia: fotoOdontologia, medicina: fotoMedicina,
  fisioterapia: fotoFisioterapia, podologia: fotoPodologia, optometria: fotoOptometria, veterinaria: fotoVeterinaria,
};
const OBJETOS: Record<ConRecursos, StaticImageData> = {
  nutricion: objNutricion, psicologia: objPsicologia, odontologia: objOdontologia, medicina: objMedicina,
  fisioterapia: objFisioterapia, podologia: objPodologia, optometria: objOptometria, veterinaria: objVeterinaria,
};

/** Los perfiles genéricos usan la foto y el objeto de Medicina general, como en el diseño. */
export const fotoDe = (slug: Slug) => FOTOS[slug as ConRecursos] ?? FOTOS.medicina;
export const objetoDe = (slug: Slug) => OBJETOS[slug as ConRecursos] ?? OBJETOS.medicina;

/** Calidad para las imágenes que Next.js reduce (también en next.config.ts → images.qualities). */
export const CALIDAD = 90;

// Las fuentes del diseño (WOFF originales, licencia OFL en assets/licencias): solo se cargan en la landing.
// next/font/local nombra la familia como la constante: con «sora» o «inter» se mezclaría con la Sora y la Inter de
// Google que usa el resto de la app (los nombres de familia no distinguen mayúsculas) y cambiaría el grosor.
export const soraLanding = localFont({ src: "./assets/fuentes/sora-700.woff", weight: "700", variable: "--fl-sora", display: "swap" });
export const interLanding = localFont({
  src: [
    { path: "./assets/fuentes/inter-400.woff", weight: "400" },
    { path: "./assets/fuentes/inter-500.woff", weight: "500" },
    { path: "./assets/fuentes/inter-600.woff", weight: "600" },
    { path: "./assets/fuentes/inter-700.woff", weight: "700" },
  ],
  variable: "--fl-inter",
  display: "swap",
});
