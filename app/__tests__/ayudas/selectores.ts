import { fireEvent, screen } from '@testing-library/react-native';

/** Abre el selector nativo simulado del campo, elige el valor y confirma con «Listo» (ruta iOS). */
export async function elegirEnSelector(testIdCampo: string, valor: Date): Promise<void> {
  await fireEvent.press(screen.getByTestId(testIdCampo));
  await fireEvent(await screen.findByTestId('selector-nativo'), 'valueChange', {}, valor);
  await fireEvent.press(screen.getByTestId('selector-listo'));
}
