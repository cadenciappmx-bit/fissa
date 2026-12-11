import { startTransition, type FormEvent } from "react";

/**
 * Envía el formulario a la acción sin el reinicio automático de React 19.
 * Hace falta en formularios con selects o radios controlados: el reinicio regresa el DOM a la opción
 * por defecto aunque el estado siga diciendo otra, y lo que se envía después ya no es lo que se ve.
 */
export function enviarSinReiniciar(accion: (datos: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => accion(datos));
  };
}
