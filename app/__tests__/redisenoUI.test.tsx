/** Rediseño UI: navegación sin «Salir», cierre de sesión confirmado, selectores nativos y nombre del PDF. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

import { construirHtml, generarYCompartirPdf, nombreArchivoInforme, type BorradorInforme } from '../src/modules/informes/pdf';
import { FormularioPaciente } from '../src/pantallas/Formularios';
import { Principal } from '../src/pantallas/Principal';
import { CampoFecha, CampoHora, aIsoFecha, desdeIsoFecha, mostrarFecha } from '../src/ui/selectoresFecha';
import { crearRepositorioMemoria } from './ayudas/entorno';
import { elegirEnSelector } from './ayudas/selectores';

jest.mock('../src/modules/sincronizacion/useSincronizacion', () => ({
  useSincronizacion: () => ({
    conectado: true,
    pendientes: 0,
    notificarCambioLocal: async () => undefined,
  }),
}));

describe('Principal: navegación y cierre de sesión', () => {
  const gestor = { cerrarSesion: jest.fn(async () => undefined) };
  const sesion = { usuaria_id: '1', email: 'prof@example.com', token: 't' };

  beforeEach(() => {
    gestor.cerrarSesion.mockClear();
  });

  async function montar() {
    await render(
      <Principal
        repositorio={crearRepositorioMemoria()}
        motor={{} as never}
        gestor={gestor as never}
        sesion={sesion as never}
      />,
    );
  }

  it('la barra inferior ya no incluye «Salir»', async () => {
    await montar();
    expect(screen.queryByTestId('nav-salir')).toBeNull();
    expect(screen.getByTestId('nav-agenda')).toBeTruthy();
    expect(screen.getByTestId('nav-pacientes')).toBeTruthy();
    expect(screen.getByTestId('nav-informe')).toBeTruthy();
  });

  it('el ícono de salir del encabezado pide confirmación antes de cerrar la sesión', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await montar();
    await fireEvent.press(screen.getByTestId('boton-salir'));
    expect(gestor.cerrarSesion).not.toHaveBeenCalled();
    expect(alerta).toHaveBeenCalledTimes(1);
    const botones = alerta.mock.calls[0]?.[2] ?? [];
    expect(botones.map((b) => b.text)).toEqual(['Cancelar', 'Cerrar sesión']);
    botones[1]?.onPress?.();
    expect(gestor.cerrarSesion).toHaveBeenCalledTimes(1);
    alerta.mockRestore();
  });
});

describe('selectores nativos de fecha y hora', () => {
  it('muestra DD-MM-AAAA y entrega AAAA-MM-DD', async () => {
    const alCambiar = jest.fn();
    await render(<CampoFecha etiqueta="Fecha" valor="2026-11-25" alCambiar={alCambiar} testID="f" />);
    expect(screen.getByText('25-11-2026')).toBeTruthy();
    await elegirEnSelector('f', new Date(2027, 0, 5));
    expect(alCambiar).toHaveBeenCalledWith('2027-01-05');
  });

  it('la hora se entrega como HH:MM', async () => {
    const alCambiar = jest.fn();
    await render(<CampoHora etiqueta="Hora" valor="" alCambiar={alCambiar} testID="h" />);
    expect(screen.getByText('Seleccionar hora')).toBeTruthy();
    await elegirEnSelector('h', new Date(2026, 0, 1, 9, 5));
    expect(alCambiar).toHaveBeenCalledWith('09:05');
  });

  it('cancelar no cambia el valor y las fechas opcionales se pueden quitar', async () => {
    const alCambiar = jest.fn();
    await render(<CampoFecha etiqueta="Nacimiento" valor="2020-02-29" alCambiar={alCambiar} testID="n" opcional />);
    await fireEvent.press(screen.getByTestId('n'));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(alCambiar).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Quitar Nacimiento' }));
    expect(alCambiar).toHaveBeenCalledWith('');
  });

  it('ayudas de fecha: rechazan fechas inexistentes', () => {
    expect(desdeIsoFecha('2026-02-31')).toBeNull();
    expect(mostrarFecha('2026-02-31')).toBe('');
    expect(aIsoFecha(new Date(2026, 0, 9))).toBe('2026-01-09');
  });

  it('la ficha de paciente guarda la fecha de nacimiento elegida', async () => {
    const repo = crearRepositorioMemoria();
    const terminar = jest.fn();
    await render(<FormularioPaciente repositorio={repo} propietariaId="1" alTerminar={terminar} alCancelar={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText('Nombre del paciente'), 'Paciente Ficticio');
    await elegirEnSelector('fecha-nacimiento', new Date(2015, 4, 3));
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Nuevo paciente');
    expect(terminar).toHaveBeenCalled();
    const [paciente] = await repo.listarPacientes();
    expect(paciente?.fecha_nacimiento).toBe('2015-05-03');
  });
});

describe('nombre del PDF exportado', () => {
  it('usa Informe_TO_[Paciente]_[fecha].pdf sin tildes ni espacios', () => {
    const emitido = new Date(2026, 11, 3, 10, 0).toISOString();
    expect(nombreArchivoInforme('María José Peña-Ñuñez', emitido)).toBe('Informe_TO_Maria_Jose_Pena_Nunez_2026-12-03.pdf');
    expect(nombreArchivoInforme('  <script>/../x  ', emitido)).toBe('Informe_TO_script_x_2026-12-03.pdf');
    expect(nombreArchivoInforme('???', emitido)).toBe('Informe_TO_Paciente_2026-12-03.pdf');
  });

  it('generarYCompartirPdf entrega el nombre al generador y comparte el archivo renombrado', async () => {
    const borrador: BorradorInforme = {
      paciente_nombre: 'Ana Pérez',
      fecha_nacimiento: null,
      profesional: 'Prof',
      fecha_inicio: '2026-01-01',
      fecha_fin: '2026-12-31',
      emitido_en: new Date(2026, 11, 3, 10, 0).toISOString(),
      total_sesiones: 1,
      antecedentes: '',
      motivo_consulta: '',
      evolucion: { observaciones: [], objetivos_cumplidos: [], retroalimentacion_familia: [] },
      evaluacion: '',
      diagnostico_ocupacional: '',
      recomendaciones: '',
    };
    const deps = {
      imprimirAArchivo: jest.fn(async (_html: string, nombre: string) => `file:///cache/${nombre}`),
      compartirDisponible: jest.fn(async () => true),
      compartir: jest.fn(async (_uri: string) => undefined),
    };
    await generarYCompartirPdf(borrador, deps);
    expect(deps.imprimirAArchivo).toHaveBeenCalledWith(construirHtml(borrador), 'Informe_TO_Ana_Perez_2026-12-03.pdf');
    expect(deps.compartir).toHaveBeenCalledWith('file:///cache/Informe_TO_Ana_Perez_2026-12-03.pdf');
  });
});

describe('Botón «Volver a la agenda»', () => {
  it('aparece en el registro de sesión y no en la agenda', async () => {
    const repo = crearRepositorioMemoria();
    await render(
      <Principal
        repositorio={repo}
        motor={{} as never}
        gestor={{ cerrarSesion: jest.fn() } as never}
        sesion={{ usuaria_id: '1', email: 'p@example.com', token: 't' } as never}
        rutaInicial={{ pantalla: 'borrador' }}
      />,
    );
    expect(screen.getByLabelText('Volver a la agenda')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('volver-agenda'));
    expect(screen.queryByTestId('volver-agenda')).toBeNull();
  });
});
