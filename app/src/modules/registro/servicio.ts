/** Registro de sesión e historial sobre el repositorio local. Sin DELETE: solo archivado lógico. */
import { ErrorRepositorio, type IRepositorioClinico } from '../../data/repositorio';
import { limitesDelDia } from '../pacientes-agenda/servicio';
import type { Cita, EstadoSync, Paciente, RegistroSesion } from '../../data/tipos';

export interface CamposSesion {
  readonly observaciones: string;
  readonly objetivos_cumplidos: string;
  readonly retroalimentacion_familia: string;
}

export const CAMPOS_VACIOS: CamposSesion = {
  observaciones: '',
  objetivos_cumplidos: '',
  retroalimentacion_familia: '',
};

export interface ContextoRegistro {
  readonly cita: Cita;
  readonly paciente: Paciente;
  /** Registro ya existente de la cita (relación 1 a 1), o `null` si aún no hay. */
  readonly registro: RegistroSesion | null;
}

/** Carga cita, paciente y registro previo; `null` si la cita o el paciente no existen. */
export async function cargarContextoRegistro(
  repo: IRepositorioClinico,
  citaId: string,
): Promise<ContextoRegistro | null> {
  const cita = await repo.obtenerCita(citaId);
  if (cita === null) return null;
  const paciente = await repo.obtenerPaciente(cita.paciente_id);
  if (paciente === null) return null;
  const registro = await repo.obtenerRegistroSesionPorCita(citaId);
  return { cita, paciente, registro: registro !== null && !registro.archivado ? registro : null };
}

export const MENSAJE_SESION_VACIA = 'Escribe o dicta al menos un campo antes de guardar la sesión.';

/** Se lanza al guardar una sesión sin texto en ninguna de las tres categorías (D-13). */
export class ErrorSesionVacia extends Error {
  constructor() {
    super(MENSAJE_SESION_VACIA);
    this.name = 'ErrorSesionVacia';
  }
}

/** Verdadero si las tres categorías están vacías o solo tienen espacios. */
export function esSesionVacia(campos: CamposSesion): boolean {
  return (
    campos.observaciones.trim() === '' &&
    campos.objetivos_cumplidos.trim() === '' &&
    campos.retroalimentacion_familia.trim() === ''
  );
}

/**
 * Guarda la sesión de una cita: crea el registro o, si ya existe, lo edita.
 * Rechaza con `ErrorSesionVacia` si las tres categorías están vacías (D-13).
 * El repositorio encola la operación en `cola_sync` en la misma transacción.
 */
export async function guardarSesion(
  repo: IRepositorioClinico,
  citaId: string,
  campos: CamposSesion,
): Promise<RegistroSesion> {
  if (esSesionVacia(campos)) throw new ErrorSesionVacia();
  const existente = await repo.obtenerRegistroSesionPorCita(citaId);
  if (existente !== null) return repo.actualizarRegistroSesion(existente.id, campos);
  try {
    return await repo.crearRegistroSesion({ cita_id: citaId, ...campos });
  } catch (error) {
    // Carrera: otro guardado creó el registro entre la lectura y la escritura.
    if (error instanceof ErrorRepositorio && error.codigo === 'duplicado') {
      const creado = await repo.obtenerRegistroSesionPorCita(citaId);
      if (creado !== null) return repo.actualizarRegistroSesion(creado.id, campos);
    }
    throw error;
  }
}

export interface EntradaHistorial {
  readonly registro: RegistroSesion;
  readonly cita: Cita;
  readonly estado_sync: EstadoSync;
}

/** Sesiones activas (no archivadas) del paciente, de la más reciente a la más antigua por `creado_en`. */
export async function listarHistorial(
  repo: IRepositorioClinico,
  pacienteId: string,
): Promise<EntradaHistorial[]> {
  const citas = await repo.listarCitasDePaciente(pacienteId);
  const entradas: EntradaHistorial[] = [];
  for (const cita of citas) {
    const registro = await repo.obtenerRegistroSesionPorCita(cita.id);
    if (registro === null || registro.archivado) continue;
    entradas.push({ registro, cita, estado_sync: registro.estado_sync });
  }
  return entradas.sort((a, b) => b.registro.creado_en.localeCompare(a.registro.creado_en));
}

/** Edita una sesión histórica: actualiza `modificado_en` y encola en `cola_sync`. */
export function editarSesionHistorica(
  repo: IRepositorioClinico,
  registroId: string,
  campos: CamposSesion,
): Promise<RegistroSesion> {
  return repo.actualizarRegistroSesion(registroId, campos);
}

/** Siguiente cita del mismo día, aún sin sesión registrada y sin cancelar; `null` si no queda ninguna. */
export interface SiguienteCita {
  readonly cita: Cita;
  readonly paciente: Paciente;
}

export async function buscarSiguienteCita(
  repo: IRepositorioClinico,
  citaId: string,
): Promise<SiguienteCita | null> {
  const actual = await repo.obtenerCita(citaId);
  if (actual === null) return null;
  const { desde, hasta } = limitesDelDia(new Date(actual.fecha_hora));
  const citas = (await repo.listarCitasEntre(desde, hasta))
    .filter((c) => c.id !== actual.id && c.estado !== 'cancelada' && c.fecha_hora > actual.fecha_hora)
    .sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));
  for (const cita of citas) {
    const paciente = await repo.obtenerPaciente(cita.paciente_id);
    if (paciente === null || paciente.archivado) continue;
    const registro = await repo.obtenerRegistroSesionPorCita(cita.id);
    if (registro !== null && !registro.archivado) continue;
    return { cita, paciente };
  }
  return null;
}
