// Ayudas para la pantalla Nueva factura. El botón principal de la vista previa es «Revisar factura» (abre la
// revisión y ahí se confirma con «Timbrar factura»), «Registrar venta» o «Guardar y pedirle sus datos».
// Con varios consultorios y sin preferencia guardada, la pantalla pide elegir uno: se elige el primero.
const vista = (p) => p.getByRole('complementary', { name: 'Vista previa' });
const principal = (p) => vista(p).locator('[data-accion=principal]');

async function elegirConsultorio(p) {
  const grupo = p.getByRole('radiogroup', { name: 'Consultorio' });
  if ((await grupo.count()) && !(await grupo.locator('[aria-checked=true]').count())) await grupo.getByRole('radio').first().click();
}

const boton = (p) => ({
  isDisabled: async () => {
    await elegirConsultorio(p);
    return principal(p).isDisabled();
  },
  innerText: () => principal(p).innerText(),
  click: async () => {
    await elegirConsultorio(p);
    await principal(p).click();
    const confirmar = p.locator('dialog[open]').getByRole('button', { name: 'Timbrar factura' });
    if (await confirmar.count()) await confirmar.click();
  },
});

module.exports = { vista, boton, elegirConsultorio };
