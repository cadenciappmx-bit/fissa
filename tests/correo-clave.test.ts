import { describe, expect, it } from "vitest";
import { correoClave } from "@/lib/correo-clave";

describe("un correo, una cuenta", () => {
  it("en Gmail los puntos y el «+algo» no cambian el buzón", () => {
    for (const c of ["juanperez@gmail.com", "Juan.Perez@gmail.com", "j.u.a.n.perez+fissa@gmail.com", " juanperez+2@GoogleMail.com "]) {
      expect(correoClave(c)).toBe("juanperez@gmail.com");
    }
  });

  it("en los demás dominios se quita el «+algo», pero los puntos sí cuentan", () => {
    expect(correoClave("ana.lopez+prueba@outlook.com")).toBe("ana.lopez@outlook.com");
    expect(correoClave("ana.lopez@outlook.com")).not.toBe(correoClave("analopez@outlook.com"));
    expect(correoClave("Consultorio@Clinica.MX")).toBe("consultorio@clinica.mx");
  });
});
