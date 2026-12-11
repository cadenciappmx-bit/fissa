// Validación del RFC: formato, fecha y dígito verificador (algoritmo publicado por el SAT).

export type TipoRfc = "FISICA" | "MORAL" | "GENERICO";

export type ResultadoRfc = { valido: true; rfc: string; tipo: TipoRfc } | { valido: false; rfc: string; error: string };

export const RFC_PUBLICO_GENERAL = "XAXX010101000";
export const RFC_EXTRANJERO = "XEXX010101000";

const DICCIONARIO = "0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ";

export function digitoVerificador(rfcSinDigito: string): string {
  const base = rfcSinDigito.length === 11 ? ` ${rfcSinDigito}` : rfcSinDigito; // persona moral: se antepone un espacio
  let suma = 0;
  for (let i = 0; i < 12; i++) {
    const valor = DICCIONARIO.indexOf(base[i]);
    suma += (valor < 0 ? 0 : valor) * (13 - i);
  }
  const resto = suma % 11;
  if (resto === 0) return "0";
  const d = 11 - resto;
  return d === 10 ? "A" : String(d);
}

function fechaValida(aammdd: string): boolean {
  const mm = Number(aammdd.slice(2, 4));
  const dd = Number(aammdd.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1) return false;
  const aa = Number(aammdd.slice(0, 2));
  // Cualquier siglo sirve para validar febrero 29: 2000 es bisiesto y 00 también lo es en 1900+100.
  const dias = new Date(Date.UTC(2000 + aa, mm, 0)).getUTCDate();
  return dd <= dias;
}

export function normalizarRfc(rfc: string): string {
  return rfc.toUpperCase().replace(/[\s-]/g, "");
}

export function validarRfc(entrada: string): ResultadoRfc {
  const rfc = normalizarRfc(entrada);
  if (rfc === RFC_PUBLICO_GENERAL || rfc === RFC_EXTRANJERO) return { valido: true, rfc, tipo: "GENERICO" };
  const m = rfc.match(/^([A-ZÑ&]{3,4})(\d{6})([A-Z\d]{2})([A\d])$/);
  if (!m) {
    return {
      valido: false,
      rfc,
      error:
        rfc.length === 13 || rfc.length === 12
          ? "El RFC no tiene el formato correcto: letras, fecha (AAMMDD) y homoclave."
          : "El RFC debe tener 13 caracteres (persona física) o 12 (empresa).",
    };
  }
  if (!fechaValida(m[2])) return { valido: false, rfc, error: "La fecha dentro del RFC no existe. Revisa los 6 números." };
  if (digitoVerificador(rfc.slice(0, -1)) !== rfc.slice(-1)) {
    return { valido: false, rfc, error: "El RFC no es válido: el último carácter no coincide. Revisa que esté bien escrito." };
  }
  return { valido: true, rfc, tipo: m[1].length === 4 ? "FISICA" : "MORAL" };
}
