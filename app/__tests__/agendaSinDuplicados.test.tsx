/** Agenda sin citas repetidas, teléfono del apoderado y aviso silencioso del reconocedor. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { mensajeErrorDictado } from '../src/modules/registro/dictado';
import { existeCitaIgual, obtenerOCrearCitaDeHoy } from '../src/modules/pacientes-agenda/servicio';
import { Agenda } from '../src/pantallas/Agenda';
import { FormularioCita, FormularioPaciente, MENSAJES_FORMULARIO } from '../src/pantallas/Formularios';
import { elegirEnSelector } from './ayudas/selectores';
import { crearRepositorioMemoria } from './ayudas/entorno';

const AHORA = new Date(2026, 10, 24, 11, 40);

async function pacienteConRepo() {
  const repo = crearRepositorioMemoria();
  const paciente = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Paciente Ficticio' });
  return { repo, paciente };
}

describe('«Registrar sesión ahora» no multiplica citas', () => {
  it('crea una sola cita y la reutiliza en los toques siguientes', async () => {
    const { repo, paciente } = await pacienteConRepo();
    const a = await obtenerOCrearCitaDeHoy(repo, paciente.id, AHORA);
    const b = await obtenerOCrearCitaDeHoy(repo, paciente.id, AHORA);
    const c = await obtenerOCrearCitaDeHoy(repo, paciente.id, AHORA);
    expect(b.id).toBe(a.id);
    expect(c.id).toBe(a.id);
    expect(await repo.listarCitasDePaciente(paciente.id)).toHaveLength(1);
  });

  it('prefiere la cita de hoy que aún no tiene sesión registrada', async () => {
    const { repo, paciente } = await pacienteConRepo();
    const conSesion = await repo.crearCita({ paciente_id: paciente.id, fecha_hora: new Date(2026, 10, 24, 9, 0).toISOString() });
    const sinSesion = await repo.crearCita({ paciente_id: paciente.id, fecha_hora: new Date(2026, 10, 24, 10, 0).toISOString() });
    await repo.crearRegistroSesion({
      cita_id: conSesion.id,
      observaciones: 'x',
      objetivos_cumplidos: '',
      retroalimentacion_familia: '',
    });
    expect((await obtenerOCrearCitaDeHoy(repo, paciente.id, AHORA)).id).toBe(sinSesion.id);
  });

  it('ignora las canceladas y las de otros días', async () => {
    const { repo, paciente } = await pacienteConRepo();
    const cancelada = await repo.crearCita({ paciente_id: paciente.id, fecha_hora: new Date(2026, 10, 24, 9, 0).toISOString() });
    await repo.actualizarCita(cancelada.id, { estado: 'cancelada' });
    await repo.crearCita({ paciente_id: paciente.id, fecha_hora: new Date(2026, 10, 23, 9, 0).toISOString() });
    const nueva = await obtenerOCrearCitaDeHoy(repo, paciente.id, AHORA);
    expect(nueva.id).not.toBe(cancelada.id);
    expect(await repo.listarCitasDePaciente(paciente.id)).toHaveLength(3);
  });

  it('detecta una cita activa idéntica pero no una cancelada', async () => {
    const { repo, paciente } = await pacienteConRepo();
    const iso = new Date(2026, 10, 25, 12, 0).toISOString();
    const cita = await repo.crearCita({ paciente_id: paciente.id, fecha_hora: iso });
    expect(await existeCitaIgual(repo, paciente.id, iso)).toBe(true);
    expect(await existeCitaIgual(repo, paciente.id, iso, cita.id)).toBe(false);
    await repo.actualizarCita(cita.id, { estado: 'cancelada' });
    expect(await existeCitaIgual(repo, paciente.id, iso)).toBe(false);
  });

  it('el formulario rechaza agendar dos veces a la misma hora', async () => {
    const { repo, paciente } = await pacienteConRepo();
    const terminar = jest.fn();
    await render(<FormularioCita repositorio={repo} pacienteId={paciente.id} alTerminar={terminar} alVolver={jest.fn()} />);
    const guardar = async () => {
      await elegirEnSelector('cita-fecha', new Date(2026, 10, 25));
      await elegirEnSelector('cita-hora', new Date(2026, 10, 25, 12, 0));
      await fireEvent.press(screen.getByRole('button', { name: 'Guardar cita' }));
    };
    await guardar();
    await waitFor(() => expect(terminar).toHaveBeenCalledTimes(1));
    await guardar();
    await waitFor(() => expect(screen.getByText(MENSAJES_FORMULARIO.citaDuplicada)).toBeTruthy());
    expect(terminar).toHaveBeenCalledTimes(1);
    expect(await repo.listarCitasDePaciente(paciente.id)).toHaveLength(1);
  });
});

describe('teléfono del apoderado', () => {
  it('pide el nombre del apoderado en vez de descartar el teléfono en silencio', async () => {
    const repo = crearRepositorioMemoria();
    const terminar = jest.fn();
    await render(<FormularioPaciente repositorio={repo} propietariaId="1" alTerminar={terminar} alCancelar={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText('Nombre del paciente'), 'Paciente Ficticio');
    await fireEvent.changeText(screen.getByLabelText(/Teléfono del apoderado/), '+56912345678');
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.getByText(MENSAJES_FORMULARIO.apoderadoSinNombre)).toBeTruthy());
    expect(terminar).not.toHaveBeenCalled();
    expect(await repo.listarPacientes()).toHaveLength(0);
  });
});

describe('agenda: citas canceladas plegadas y atajo de teléfono', () => {
  it('oculta las canceladas, las muestra a pedido y ofrece agregar el teléfono', async () => {
    const { repo, paciente } = await pacienteConRepo();
    const viva = await repo.crearCita({ paciente_id: paciente.id, fecha_hora: new Date().toISOString() });
    const cancelada = await repo.crearCita({ paciente_id: paciente.id, fecha_hora: new Date().toISOString() });
    await repo.actualizarCita(cancelada.id, { estado: 'cancelada' });
    const editar = jest.fn();
    await render(<Agenda repositorio={repo} alRegistrarSesion={jest.fn()} alEditarPaciente={editar} />);

    expect(await screen.findByTestId(`cita-${viva.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`cita-${cancelada.id}`)).toBeNull();
    expect(screen.getByTestId('fecha-agenda').props.children.join('')).toContain('(1 cita)');

    await fireEvent.press(screen.getByTestId(`agregar-telefono-${viva.id}`));
    expect(editar).toHaveBeenCalledWith(paciente.id);

    await fireEvent.press(screen.getByTestId('agenda-alternar-canceladas'));
    expect(await screen.findByTestId(`cita-${cancelada.id}`)).toBeTruthy();
  });
});

describe('dictado: aviso del reconocedor al cerrarse', () => {
  it('no muestra el código «client» como si fuera un fallo', () => {
    expect(mensajeErrorDictado('client')).toBe('');
  });
});
