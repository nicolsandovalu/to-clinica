/**
 * Casos del plan PL (límites) y PE (estrés) que dependen solo de la lógica de la app:
 * PL-01 a PL-05, PL-07, PL-09 a PL-12, PE-01, PE-02 y PE-04. Se ejecutan sobre el SQLite
 * real de Node (sin SQLCipher) y un servidor simulado. PL-06, PL-02 (servidor) y PE-03
 * están en el backend. PL-08 ya lo cubre pantallaRegistro.test.tsx.
 * No reemplazan la prueba en el teléfono.
 * @jest-environment node
 */
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';

import type { OperacionColaSync, ResultadoOperacionSync } from '../src/data/tipos';
import { ErrorApi } from '../src/modules/acceso/api';
import { ControladorBloqueo, LIMITE_INACTIVIDAD_MS, LIMITE_SEGUNDO_PLANO_MS } from '../src/modules/acceso/controladorBloqueo';
import { MENSAJES_RANGO, compilarBorradorDePaciente, validarRango } from '../src/modules/informes/pdf';
import {
  combinarFechaHora,
  existeCitaIgual,
  listarCitasDelDia,
  obtenerResumenUltimaSesion,
} from '../src/modules/pacientes-agenda/servicio';
import {
  horaValida,
  normalizarFecha,
  normalizarYValidarTelefonoChileno,
} from '../src/modules/pacientes-agenda/validaciones';
import { guardarSesion } from '../src/modules/registro/servicio';
import { ApiSync, MonitorRed, MotorSync } from '../src/modules/sincronizacion/motorSync';
import { crearRepositorioSQLitePrueba } from './ayudas/entorno';

const R: Record<string, unknown> = {};
afterAll(() => {
  writeFileSync('/tmp/resultados_plpe.json', JSON.stringify(R, null, 2));
  console.log(JSON.stringify(R, null, 2));
});

async function medir<T>(f: () => Promise<T> | T): Promise<[T, number]> {
  const t = performance.now();
  const r = await f();
  return [r, performance.now() - t];
}

// ---------------- PL: límites ----------------

describe('PL-01 a PL-05 (validaciones)', () => {
  it('PL-01: teléfono +569 con 7, 8 y 9 dígitos: solo se acepta con 8', () => {
    const r = ['+5691234567', '+56912345678', '+569123456789'].map((t) => normalizarYValidarTelefonoChileno(t).valido);
    R['PL-01'] = r;
    expect(r).toEqual([false, true, false]);
  });

  it('PL-03: 29-02-2026 y 31-04-2026 se rechazan; 29-02-2028 se acepta', () => {
    const r = [normalizarFecha('29-02-2026'), normalizarFecha('31-04-2026'), normalizarFecha('29-02-2028')];
    R['PL-03'] = r;
    expect(r).toEqual([null, null, '2028-02-29']);
  });

  it('PL-04: hora 00:00 y 23:59 se aceptan; 24:00 y 12:60 se rechazan', () => {
    const r = ['00:00', '23:59', '24:00', '12:60'].map(horaValida);
    R['PL-04'] = r;
    expect(r).toEqual([true, true, false, false]);
    expect(combinarFechaHora('2026-03-02', '24:00')).toBeNull();
  });

  it('PL-05: período con inicio igual al término es válido; con inicio posterior da error', () => {
    expect(validarRango('2026-03-02', '2026-03-02')).toBeNull();
    expect(validarRango('2026-03-03', '2026-03-02')).toBe(MENSAJES_RANGO.orden);
    R['PL-05'] = 'igual: válido; posterior: ' + MENSAJES_RANGO.orden;
  });
});

describe('PL-07, PL-09, PL-11 y PL-12 (datos y bloqueo)', () => {
  jest.setTimeout(120_000);

  it('PL-07: borrador con 0, 1, 30 y 31 sesiones', async () => {
    const salida: Record<string, unknown> = {};
    for (const n of [0, 1, 30, 31]) {
      const { repositorio: repo } = crearRepositorioSQLitePrueba();
      await repo.inicializar();
      const p = await repo.crearPaciente({ propietaria_id: '1', nombre: `P${n}` });
      for (let i = 0; i < n; i++) {
        const c = await repo.crearCita({ paciente_id: p.id, fecha_hora: new Date(2026, 2, 1 + (i % 28), 9, i).toISOString() });
        await guardarSesion(repo, c.id, { observaciones: `o${i}`, objetivos_cumplidos: `g${i}`, retroalimentacion_familia: `f${i}` });
      }
      const [b, ms] = await medir(() => compilarBorradorDePaciente(repo, p.id, '2026-01-01', '2026-12-31', 'Prof'));
      salida[`n${n}`] = { sesiones: b?.total_sesiones ?? 0, borrador_nulo: b === null, ms: +ms.toFixed(1) };
      if (n === 0) expect(b === null || b.total_sesiones === 0).toBe(true);
      else expect(b?.total_sesiones).toBe(n);
      expect(ms).toBeLessThan(10_000);
    }
    R['PL-07'] = salida;
  });

  it('PL-09: 5.000 caracteres por categoría se guardan completos y quedan en la cola', async () => {
    const { repositorio: repo } = crearRepositorioSQLitePrueba();
    await repo.inicializar();
    const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Texto largo' });
    const c = await repo.crearCita({ paciente_id: p.id, fecha_hora: new Date(2026, 2, 2, 9, 0).toISOString() });
    const t = (x: string) => x.repeat(5000);
    const guardado = await guardarSesion(repo, c.id, { observaciones: t('a'), objetivos_cumplidos: t('b'), retroalimentacion_familia: t('c') });
    const leido = await repo.obtenerRegistroSesionPorCita(c.id);
    const cola = (await repo.listarColaSync()).filter((o) => o.entidad === 'registro_sesion');
    const datos = JSON.stringify(cola.at(-1)?.datos ?? {});
    R['PL-09'] = { largos: [guardado.observaciones.length, guardado.objetivos_cumplidos.length, guardado.retroalimentacion_familia.length], en_cola_completo: datos.includes('a'.repeat(5000)) };
    expect(leido?.observaciones.length).toBe(5000);
    expect(leido?.retroalimentacion_familia.length).toBe(5000);
    expect(datos.includes('c'.repeat(5000))).toBe(true);
  });

  it('PL-11: dos citas del mismo paciente a la misma hora no se permiten (la cancelada no cuenta)', async () => {
    const { repositorio: repo } = crearRepositorioSQLitePrueba();
    await repo.inicializar();
    const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Duplicada' });
    const hora = new Date(2026, 2, 2, 10, 0).toISOString();
    const c = await repo.crearCita({ paciente_id: p.id, fecha_hora: hora });
    expect(await existeCitaIgual(repo, p.id, hora)).toBe(true);
    expect(await existeCitaIgual(repo, p.id, hora, c.id)).toBe(false);
    await repo.actualizarCita(c.id, { estado: 'cancelada' });
    expect(await existeCitaIgual(repo, p.id, hora)).toBe(false);
    R['PL-11'] = 'duplicado detectado; la cancelada no bloquea';
  });

  it('PL-12: segundo plano 59 y 61 s; inactividad 4:59 y 5:01', () => {
    const salida: Record<string, boolean> = {};
    const caso = (nombre: string, accion: (c: ControladorBloqueo, avanzar: (ms: number) => void) => void) => {
      let t = 1_000_000;
      const c = new ControladorBloqueo({ alBloquear: () => undefined, ahora: () => t });
      c.desbloquear();
      accion(c, (ms) => { t += ms; });
      salida[nombre] = c.estaBloqueada();
      c.detener();
    };
    caso('segundo_plano_59s', (c, av) => { c.alCambiarEstadoApp('background'); av(LIMITE_SEGUNDO_PLANO_MS - 1000); c.alCambiarEstadoApp('active'); });
    caso('segundo_plano_61s', (c, av) => { c.alCambiarEstadoApp('background'); av(LIMITE_SEGUNDO_PLANO_MS + 1000); c.alCambiarEstadoApp('active'); });
    caso('inactividad_4_59', (c, av) => { av(LIMITE_INACTIVIDAD_MS - 1000); c.registrarActividad(); });
    caso('inactividad_5_01', (c, av) => { av(LIMITE_INACTIVIDAD_MS + 1000); c.registrarActividad(); });
    R['PL-12_bloqueada'] = salida;
    expect(salida).toEqual({ segundo_plano_59s: false, segundo_plano_61s: true, inactividad_4_59: false, inactividad_5_01: true });
  });
});

// ---------------- Servidor y red simulados ----------------

class RedFalsa implements MonitorRed {
  private o: ((c: boolean) => void) | null = null;
  suscribir(oyente: (c: boolean) => void) { this.o = oyente; return () => { this.o = null; }; }
  emitir(c: boolean) { this.o?.(c); }
}

class ServidorFalso implements ApiSync {
  recibidas = new Set<string>();
  aplicadas: OperacionColaSync[] = [];
  duplicadas = 0;
  lotes = 0;
  perderRespuesta = false;
  retardoMs = 0;
  async enviarOperaciones(_t: string, ops: readonly OperacionColaSync[]) {
    this.lotes++;
    if (this.retardoMs) await new Promise((r) => setTimeout(r, this.retardoMs));
    const res = ops.map((op): ResultadoOperacionSync => {
      if (this.recibidas.has(op.op_id)) { this.duplicadas++; return { op_id: op.op_id, estado: 'duplicada', codigo_http: 200 }; }
      this.recibidas.add(op.op_id); this.aplicadas.push(op);
      return { op_id: op.op_id, estado: 'aplicada', codigo_http: 200 };
    });
    if (this.perderRespuesta) { this.perderRespuesta = false; throw new ErrorApi('red'); }
    return res;
  }
  async descargarInstantanea(): Promise<never> { throw new Error('no usado'); }
}

function armar() {
  const { repositorio: repo } = crearRepositorioSQLitePrueba();
  const servidor = new ServidorFalso();
  const red = new RedFalsa();
  const motor = new MotorSync({ repositorio: repo, api: servidor, red, obtenerToken: async () => 't', programar: () => () => undefined });
  return { repo, servidor, red, motor };
}

describe('PL-10, PE-01, PE-02 y PE-04', () => {
  jest.setTimeout(170_000);

  it('PL-10: cortar la red durante un envío deja la operación pendiente y no duplica al reintentar', async () => {
    const { repo, servidor, red, motor } = armar();
    await repo.inicializar();
    motor.iniciar(); red.emitir(true);
    const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Corte' });
    servidor.perderRespuesta = true; // el servidor procesa el lote pero la respuesta se pierde
    await motor.notificarCambioLocal(); await motor.enReposo();
    const trasCorte = (await repo.listarColaSync()).length;
    expect(trasCorte).toBeGreaterThan(0);
    red.emitir(false); red.emitir(true); await motor.enReposo(); await motor.sincronizar();
    const finalCola = (await repo.listarColaSync()).length;
    R['PL-10'] = { pendientes_tras_corte: trasCorte, pendientes_al_reintentar: finalCola, aplicadas_unicas: servidor.aplicadas.length, reenvios_detectados_como_duplicada: servidor.duplicadas };
    expect(finalCola).toBe(0);
    expect(servidor.aplicadas.filter((o) => o.registro_id === p.id)).toHaveLength(1);
    motor.detener();
  });

  it('PE-02: 100 operaciones pendientes sin red y reconexión: cola en 0, sin pérdidas ni duplicados', async () => {
    const { repo, servidor, red, motor } = armar();
    await repo.inicializar();
    motor.iniciar(); red.emitir(false);
    const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Cola larga' });
    for (let i = 0; i < 50; i++) {
      const c = await repo.crearCita({ paciente_id: p.id, fecha_hora: new Date(2026, 2, 1 + (i % 28), 8, i).toISOString() });
      await guardarSesion(repo, c.id, { observaciones: `s${i}`, objetivos_cumplidos: '', retroalimentacion_familia: '' });
    }
    const antes = (await repo.listarColaSync()).length;
    expect(antes).toBeGreaterThanOrEqual(100);
    const [, ms] = await medir(async () => { red.emitir(true); await motor.enReposo(); await motor.sincronizar(); });
    const despues = (await repo.listarColaSync()).length;
    const ids = servidor.aplicadas.map((o) => o.op_id);
    R['PE-02'] = { operaciones_en_cola: antes, cola_final: despues, aplicadas: ids.length, duplicadas: ids.length - new Set(ids).size, lotes: servidor.lotes, ms: +ms.toFixed(0) };
    expect(despues).toBe(0);
    expect(ids.length).toBe(antes);
    expect(new Set(ids).size).toBe(ids.length);
    motor.detener();
  });

  it('PE-04: 20 guardados seguidos con la sincronización activa no pierden ninguno', async () => {
    const { repo, servidor, red, motor } = armar();
    await repo.inicializar();
    servidor.retardoMs = 15;
    motor.iniciar(); red.emitir(true);
    const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Seguidos' });
    const tiempos: number[] = [];
    const citas: string[] = [];
    for (let i = 0; i < 20; i++) {
      const c = await repo.crearCita({ paciente_id: p.id, fecha_hora: new Date(2026, 2, 2, 8, i).toISOString() });
      citas.push(c.id);
      const [, ms] = await medir(async () => {
        await guardarSesion(repo, c.id, { observaciones: `seguido ${i}`, objetivos_cumplidos: '', retroalimentacion_familia: '' });
        void motor.notificarCambioLocal();
      });
      tiempos.push(ms);
    }
    await motor.enReposo(); await motor.sincronizar(); await motor.enReposo();
    let guardadas = 0;
    for (const id of citas) if ((await repo.obtenerRegistroSesionPorCita(id)) !== null) guardadas++;
    const regsServidor = servidor.aplicadas.filter((o) => o.entidad === 'registro_sesion').length;
    R['PE-04'] = { guardadas, registros_en_servidor: regsServidor, cola_final: (await repo.listarColaSync()).length, peor_guardado_ms: +Math.max(...tiempos).toFixed(1) };
    expect(guardadas).toBe(20);
    expect((await repo.listarColaSync()).length).toBe(0);
    motor.detener();
  });

  it('PE-01: 1.000 sesiones: agenda, resumen y borrador sin cierres', async () => {
    const { repositorio: repo } = crearRepositorioSQLitePrueba();
    await repo.inicializar();
    const p = await repo.crearPaciente({ propietaria_id: '1', nombre: 'Mil sesiones' });
    const hoy = new Date();
    for (let i = 0; i < 1000; i++) {
      const c = await repo.crearCita({ paciente_id: p.id, fecha_hora: new Date(2024, 0, 1, 0, i).toISOString() });
      await guardarSesion(repo, c.id, { observaciones: `Obs ${i} `.repeat(20), objetivos_cumplidos: `Obj ${i}`, retroalimentacion_familia: `Fam ${i}` });
    }
    const hoyCita = await repo.crearCita({ paciente_id: p.id, fecha_hora: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 23, 0).toISOString() });
    expect(hoyCita).toBeDefined();
    const [agenda, msAgenda] = await medir(() => listarCitasDelDia(repo, hoy));
    const [resumen, msResumen] = await medir(() => obtenerResumenUltimaSesion(repo, p.id));
    const [borrador, msBorrador] = await medir(() => compilarBorradorDePaciente(repo, p.id, '2024-01-01', '2024-12-31', 'Prof'));
    R['PE-01'] = { sesiones: 1000, agenda_ms: +msAgenda.toFixed(1), citas_hoy: agenda.length, resumen_ms: +msResumen.toFixed(1), borrador_ms: +msBorrador.toFixed(1), sesiones_en_borrador: borrador?.total_sesiones };
    expect(resumen).not.toBeNull();
    expect(borrador?.total_sesiones).toBe(1000);
    expect(msResumen).toBeLessThan(2000);
    expect(msBorrador).toBeLessThan(10_000);
  });
});
