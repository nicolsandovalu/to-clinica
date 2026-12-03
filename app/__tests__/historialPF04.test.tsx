/** PF-04 (HU-02): paciente sin sesiones y con varias, en orden descendente. */
import { render, screen } from '@testing-library/react-native';
import React from 'react';

import { Historial, TEXTO_SIN_SESIONES_HISTORIAL } from '../src/pantallas/Historial';
import { crearRepositorioMemoria } from './ayudas/entorno';

async function paciente() {
  const repo = crearRepositorioMemoria();
  const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Paciente Ficticio' });
  return { repo, p };
}

describe('PF-04 historial', () => {
  it('sin sesiones muestra el mensaje definido', async () => {
    const { repo, p } = await paciente();
    await render(<Historial repositorio={repo} pacienteId={p.id} alVolver={jest.fn()} />);
    expect(await screen.findByText(TEXTO_SIN_SESIONES_HISTORIAL)).toBeTruthy();
  });

  it('con varias sesiones las ordena de la más reciente a la más antigua', async () => {
    const { repo, p } = await paciente();
    for (const n of [1, 2, 3]) {
      const cita = await repo.crearCita({ paciente_id: p.id, fecha_hora: `2026-11-0${n}T13:00:00.000Z` });
      await repo.crearRegistroSesion({ cita_id: cita.id, observaciones: `Sesion ficticia ${n}` });
    }
    await render(<Historial repositorio={repo} pacienteId={p.id} alVolver={jest.fn()} />);
    const filas = await screen.findAllByText(/Sesion ficticia \d/);
    const orden = filas.map((f) => [f.props.children].flat().join('').match(/ficticia (\d)/)?.[1]);
    expect(orden).toEqual(['3', '2', '1']);
    expect(screen.queryByText(TEXTO_SIN_SESIONES_HISTORIAL)).toBeNull();
  });
});
