import { describe, expect, it } from "vitest";
import { opcionesDeConexion } from "@/lib/db-conexion";

describe("conexión a la base", () => {
  it("en local no toca nada", () => {
    expect(opcionesDeConexion("postgresql://fissa:fissa@localhost:5432/fissa")).toEqual({ connectionString: "postgresql://fissa:fissa@localhost:5432/fissa" });
  });
  it("con el pooler de Supabase cifra sin exigir la cadena de certificados", () => {
    const url = "postgresql://postgres.abc:clave@aws-2-us-east-1.pooler.supabase.com:6543/postgres";
    expect(opcionesDeConexion(url).ssl).toEqual({ rejectUnauthorized: false });
  });
  it("respeta el sslmode que ponga la dirección", () => {
    expect(opcionesDeConexion("postgresql://u:p@db.abc.supabase.co:5432/postgres?sslmode=verify-full").ssl).toBeUndefined();
  });
});
