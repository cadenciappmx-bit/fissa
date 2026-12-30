// Convierte la lectura de una constancia de situación fiscal en valores para el formulario del paciente.
// La usan el link del paciente (habla de «tu constancia») y el panel del profesional («su constancia»).
// El archivo se lee en memoria y no se guarda ni se manda a nadie: quien captura revisa y confirma lo leído.
import type { ValoresFiscales } from "@/components/campos-fiscales";
import { usoSugerido } from "@/lib/pacientes/datos";
import { leerConstancia, MENSAJE_CONSTANCIA, TAMANO_MAXIMO_CONSTANCIA, type ResultadoConstancia } from "@/lib/sat/constancia";

export type LecturaConstancia = {
  error?: string;
  valores?: ValoresFiscales;
  regimenes?: string[];
  avisos?: string[];
  leido?: number; // cambia en cada lectura para volver a montar el formulario con lo leído
};

type Quien = "paciente" | "profesional";
type ErrorConstancia = Extract<ResultadoConstancia, { ok: false }>["error"];

const MENSAJE_PANEL: Record<ErrorConstancia, string> = {
  "no-pdf": "El archivo no es un PDF. Pídele al paciente la constancia como la descargó del SAT.",
  "muy-grande": "El archivo pesa más de 3 MB. La constancia del SAT pesa mucho menos: revisa que sea la correcta.",
  ilegible: "No pudimos leer el texto del PDF (puede ser una foto o un escaneo). Escribe sus datos abajo.",
  "no-constancia": "Ese PDF no parece una constancia de situación fiscal del SAT. Escribe sus datos abajo.",
};

const NOMBRES_FALTANTES = { rfc: "el RFC", nombre: "el nombre", codigoPostal: "el código postal", regimen: "el régimen" } as const;

export async function lecturaParaFormulario(archivo: FormDataEntryValue | null, quien: Quien): Promise<LecturaConstancia> {
  const tu = quien === "paciente";
  if (!(archivo instanceof File) || archivo.size === 0) return { error: tu ? "Elige el PDF de tu constancia." : "Elige el PDF de su constancia." };
  // Se corta antes de leerlo a memoria si es demasiado grande.
  if (archivo.size > TAMANO_MAXIMO_CONSTANCIA) return { error: (tu ? MENSAJE_CONSTANCIA : MENSAJE_PANEL)["muy-grande"], leido: Date.now() };
  const r = await leerConstancia(new Uint8Array(await archivo.arrayBuffer()));
  if (!r.ok) return { error: (tu ? MENSAJE_CONSTANCIA : MENSAJE_PANEL)[r.error], leido: Date.now() };

  const { datos, faltantes } = r;
  const regimen = datos.regimenes.length === 1 ? datos.regimenes[0] : "";
  const avisos: string[] = [];
  if (faltantes.length) {
    const lista = faltantes.map((f) => NOMBRES_FALTANTES[f]).join(", ").replace(/, ([^,]*)$/, " ni $1");
    avisos.push(`No encontramos ${lista} en ${tu ? "tu" : "su"} constancia: complétalo abajo.`);
  }
  if (datos.estatus && datos.estatus !== "ACTIVO") {
    const estatus = datos.estatus.toLowerCase();
    avisos.push(
      tu
        ? `Tu constancia dice que tu RFC está ${estatus}. Revisa con el SAT: la factura podría no poder hacerse.`
        : `Su constancia dice que su RFC está ${estatus}. Pídele que lo revise con el SAT: la factura podría no poder hacerse.`,
    );
  }
  return {
    leido: Date.now(),
    regimenes: datos.regimenes,
    avisos,
    valores: {
      rfc: datos.rfc ?? "",
      nombre: datos.nombre ?? "",
      codigoPostal: datos.codigoPostal ?? "",
      regimenFiscal: regimen,
      usoCfdi: regimen ? usoSugerido(regimen, datos.tipo) : "",
    },
  };
}
