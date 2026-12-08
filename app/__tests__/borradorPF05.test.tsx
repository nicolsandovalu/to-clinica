/** PF-05 (HU-05): borrador de un período con sesiones y de otro vacío (PDF nativo simulado). */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { CATEGORIAS_EVOLUCION, TEXTO_SIN_SESIONES_RANGO } from '../src/modules/informes/pdf';
import { Borrador } from '../src/pantallas/Borrador';
import { crearRepositorioMemoria } from './ayudas/entorno';
import { elegirEnSelector } from './ayudas/selectores';

async function preparar() {
  const repo = crearRepositorioMemoria();
  const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Paciente Ficticio' });
  const cita = await repo.crearCita({ paciente_id: p.id, fecha_hora: new Date().toISOString() });
  await repo.crearRegistroSesion({ cita_id: cita.id, observaciones: 'Observacion ficticia' });
  const pdf = {
    imprimirAArchivo: jest.fn(async (_html: string) => 'file:///ficticio.pdf'),
    compartirDisponible: jest.fn(async () => true),
    compartir: jest.fn(async (_uri: string) => undefined),
  };
  await render(
    <Borrador repositorio={repo} pacienteId={p.id} profesional="Profesional Ficticia"
      alVolver={jest.fn()} dependenciasPdf={pdf} />,
  );
  await screen.findByTestId(`informe-paciente-${p.id}`);
  return { pdf };
}

describe('PF-05 borrador de informe', () => {
  it('con sesiones muestra las secciones y genera el PDF', async () => {
    const { pdf } = await preparar();
    await fireEvent.press(screen.getByTestId('compilar'));
    expect(await screen.findByTestId('encabezado-informe')).toBeTruthy();
    expect(screen.getByTestId('campo-antecedentes')).toBeTruthy();
    expect(screen.getByTestId('campo-motivo_consulta')).toBeTruthy();
    for (const { titulo } of CATEGORIAS_EVOLUCION) {
      expect(screen.getAllByText(titulo).length).toBeGreaterThan(0);
    }
    await fireEvent.press(screen.getByTestId('generar-pdf'));
    await waitFor(() => expect(pdf.compartir).toHaveBeenCalledWith('file:///ficticio.pdf'));
    expect(pdf.imprimirAArchivo.mock.calls[0]?.[0]).toContain('Observacion ficticia');
  });

  it('en un período vacío avisa y no permite generar el PDF', async () => {
    const { pdf } = await preparar();
    await elegirEnSelector('fecha-inicio', new Date(2020, 0, 1));
    await elegirEnSelector('fecha-fin', new Date(2020, 0, 31));
    await fireEvent.press(screen.getByTestId('compilar'));
    expect(await screen.findByText(TEXTO_SIN_SESIONES_RANGO)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('generar-pdf'));
    expect(pdf.imprimirAArchivo).not.toHaveBeenCalled();
  });

  it('D-12: el PDF lleva el nombre escrito por la usuaria y «1 sesión» en singular', async () => {
    const { pdf } = await preparar();
    await fireEvent.changeText(screen.getByTestId('campo-profesional'), 'Nathaly Berríos, Terapeuta Ocupacional');
    await fireEvent.press(screen.getByTestId('compilar'));
    expect(await screen.findByTestId('encabezado-informe')).toBeTruthy();
    expect(screen.getByText(/Profesional: Nathaly Berríos, Terapeuta Ocupacional/)).toBeTruthy();
    expect(screen.getByText(/· 1 sesión$/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('generar-pdf'));
    await waitFor(() => expect(pdf.imprimirAArchivo).toHaveBeenCalled());
    const html = pdf.imprimirAArchivo.mock.calls[0]?.[0] ?? '';
    expect(html).toContain('Profesional: Nathaly Berríos, Terapeuta Ocupacional');
    expect(html).toContain('(1 sesión)');
    expect(html).not.toContain('1 sesiones');
  });
});
