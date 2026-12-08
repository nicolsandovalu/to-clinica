/**
 * PR-01 (carga) y casos de estrés de la capa de datos: 200 sesiones sobre el SQLite real
 * de Node (sin SQLCipher ni teléfono). Mide guardado, historial, borrador y HTML del PDF,
 * y revisa concurrencia e idempotencia. No reemplaza la medición en el teléfono.
 * @jest-environment node
 */
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';

import { compilarBorradorDePaciente, construirHtml } from '../src/modules/informes/pdf';
import {
  buscarSiguienteCita,
  CAMPOS_VACIOS,
  ErrorSesionVacia,
  guardarSesion,
  listarHistorial,
} from '../src/modules/registro/servicio';
import { crearRepositorioSQLitePrueba } from './ayudas/entorno';

const N = 200;
const resultados: Record<string, unknown> = {};

function percentil(valores: number[], p: number): number {
  const o = [...valores].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.ceil((p / 100) * o.length) - 1)] ?? 0;
}
function resumen(ms: number[]) {
  return {
    n: ms.length,
    mediana_ms: +percentil(ms, 50).toFixed(2),
    p95_ms: +percentil(ms, 95).toFixed(2),
    maximo_ms: +Math.max(...ms).toFixed(2),
    sobre_1000_ms: ms.filter((v) => v > 1000).length,
  };
}
async function medir<T>(f: () => Promise<T>): Promise<[T, number]> {
  const t = performance.now();
  const r = await f();
  return [r, performance.now() - t];
}
const texto = (i: number) =>
  `Sesión ${i}: trabajo de integración sensorial con juego simbólico, regulación y atención sostenida. `.repeat(4);

describe('PR-01 con 200 sesiones (SQLite de Node)', () => {
  jest.setTimeout(120_000);
  const { repositorio: repo } = crearRepositorioSQLitePrueba();
  let pacienteId = '';
  const citas: string[] = [];

  beforeAll(async () => {
    await repo.inicializar();
    const p = await repo.crearPaciente({
      propietaria_id: '1',
      nombre: 'Paciente de carga',
      fecha_nacimiento: '2019-05-04',
      antecedentes: 'Antecedentes de prueba',
      motivo_consulta: 'Integración sensorial',
    });
    pacienteId = p.id;
    const base = new Date(2026, 2, 5, 8, 0, 0).getTime(); // mismo día local: caso más pesado para «siguiente cita»
    for (let i = 0; i < N; i++) {
      const c = await repo.crearCita({ paciente_id: pacienteId, fecha_hora: new Date(base + i * 60_000).toISOString() });
      citas.push(c.id);
    }
  });

  afterAll(() => {
    writeFileSync('/tmp/resultados_carga.json', JSON.stringify(resultados, null, 2));
    console.log(JSON.stringify(resultados, null, 2));
  });

  it('guarda 200 sesiones seguidas y cada una queda con su operación en la cola', async () => {
    const tiempos: number[] = [];
    for (let i = 0; i < N; i++) {
      const [, ms] = await medir(() =>
        guardarSesion(repo, citas[i] ?? '', {
          observaciones: texto(i),
          objetivos_cumplidos: `Objetivo ${i}`,
          retroalimentacion_familia: `Familia ${i}`,
        }),
      );
      tiempos.push(ms);
    }
    resultados['guardar_200'] = resumen(tiempos);
    const cola = await repo.listarColaSync();
    resultados['cola_tras_200'] = cola.length;
    expect(cola.length).toBeGreaterThanOrEqual(N);
    expect(percentil(tiempos, 95)).toBeLessThan(1000);
  });

  it('D-01: costo de buscar la siguiente cita con 200 citas el mismo día', async () => {
    const t: number[] = [];
    for (let i = 0; i < 50; i++) {
      const [, ms] = await medir(() => buscarSiguienteCita(repo, citas[i] ?? ''));
      t.push(ms);
    }
    resultados['buscar_siguiente_50'] = resumen(t);
    expect(percentil(t, 95)).toBeLessThan(1000);
  });

  it('abre el historial de 200 sesiones', async () => {
    const t: number[] = [];
    for (let i = 0; i < 5; i++) {
      const [h, ms] = await medir(() => listarHistorial(repo, pacienteId));
      t.push(ms);
      expect(h.length).toBe(N);
    }
    resultados['historial_200_x5'] = resumen(t);
  });

  it('compila el borrador de informe y su HTML con 200 sesiones', async () => {
    const [borrador, msBorrador] = await medir(() =>
      compilarBorradorDePaciente(repo, pacienteId, '2026-01-01', '2026-12-31', 'Profesional de prueba'),
    );
    expect(borrador).not.toBeNull();
    const [html, msHtml] = await medir(async () => construirHtml(borrador!));
    resultados['borrador_200'] = { borrador_ms: +msBorrador.toFixed(1), html_ms: +msHtml.toFixed(1), sesiones: borrador!.total_sesiones, html_kb: Math.round(html.length / 1024) };
    expect(borrador!.total_sesiones).toBe(N);
    expect(msBorrador).toBeLessThan(2000);
  });

  it('estrés: 30 guardados seguidos de la misma cita (toques repetidos) dejan un solo registro', async () => {
    const c = await repo.crearCita({ paciente_id: pacienteId, fecha_hora: new Date(2026, 2, 6, 9, 0).toISOString() });
    for (let i = 0; i < 30; i++) await guardarSesion(repo, c.id, { ...CAMPOS_VACIOS, observaciones: `v${i}` });
    const registro = await repo.obtenerRegistroSesionPorCita(c.id);
    const historial = await listarHistorial(repo, pacienteId);
    resultados['repeticion_misma_cita'] = { registro_unico: registro !== null, ultima_version: registro?.observaciones };
    expect(registro?.observaciones).toBe('v29');
    expect(historial.filter((h) => h.cita.id === c.id)).toHaveLength(1);
  });

  it('D-13: una sesión con los tres campos vacíos se rechaza y no deja registro', async () => {
    const c = await repo.crearCita({ paciente_id: pacienteId, fecha_hora: new Date(2026, 2, 8, 9, 0).toISOString() });
    await expect(guardarSesion(repo, c.id, { ...CAMPOS_VACIOS })).rejects.toThrow(ErrorSesionVacia);
    resultados['D13_sesion_vacia_rechazada'] = (await repo.obtenerRegistroSesionPorCita(c.id)) === null;
    expect(await repo.obtenerRegistroSesionPorCita(c.id)).toBeNull();
  });
});
