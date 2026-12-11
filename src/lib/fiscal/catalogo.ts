import "server-only";
import { db } from "../db";
import * as precarga from "./precarga";

export const catalogoDeProfesion = (profesion: string) => precarga.catalogoDeProfesion(db, profesion);
export const precargarCatalogo = (profesionalId: string, profesion: string) =>
  precarga.precargarCatalogo(db, profesionalId, profesion);
