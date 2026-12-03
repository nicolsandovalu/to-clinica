/**
 * PI-01, PI-02 y PI-03: motor de sincronización y cliente HTTP reales de la app contra
 * la API Django y PostgreSQL reales. Se simulan el teléfono (SQLite de Node, sin
 * SQLCipher) y la señal de red. Se activa solo con API_PRUEBA definida.
 * @jest-environment node
 */
import { request } from 'node:http';

import { crearClienteApi } from '../src/modules/acceso/api';
import { MotorSync } from '../src/modules/sincronizacion/motorSync';
import { crearRepositorioSQLitePrueba } from './ayudas/entorno';

const API = process.env.API_PRUEBA ?? '';
const SERVIDOR_CAIDO = 'http://127.0.0.1:9'; // puerto sin servicio: conexión rechazada
const describir = API ? describe : describe.skip;

/** Jest de Expo reemplaza `fetch`; aquí se necesita red real, así que se usa `node:http`. */
function fetchReal(url: string, init: RequestInit): Promise<Response> {
  return new Promise((resolver, rechazar) => {
    const headers = { ...(init.headers as Record<string, string>) };
    // Sin longitud, Node envía el cuerpo en bloques y el servidor de desarrollo lo recibe vacío.
    if (typeof init.body === 'string') headers['Content-Length'] = String(Buffer.byteLength(init.body));
    const peticion = request(url, { method: init.method, headers }, (r) => {
      let cuerpo = '';
      r.setEncoding('utf8');
      r.on('data', (parte: string) => (cuerpo += parte));
      r.on('end', () => {
        const status = r.statusCode ?? 0;
        resolver({ status, ok: status >= 200 && status < 300, json: async () => JSON.parse(cuerpo) } as Response);
      });
    });
    peticion.on('error', rechazar);
    if (typeof init.body === 'string') peticion.write(init.body);
    peticion.end();
  });
}

describir('integración app - API - PostgreSQL', () => {
  jest.setTimeout(150_000);
  let caido = false;
  const api = crearClienteApi({
    urlBase: API || 'http://127.0.0.1:8765',
    permitirHttp: true,
    fetch: (url, init) => fetchReal(caido ? url.replace(API, SERVIDOR_CAIDO) : url, init),
  });
  const origen = crearRepositorioSQLitePrueba().repositorio;
  let token = '';
  let usuaria = '';
  let red: (c: boolean) => void = () => undefined;
  const motor = new MotorSync({
    repositorio: origen,
    api,
    red: { suscribir: (o) => { red = o; o(false); return () => undefined; } },
    obtenerToken: async () => token,
    programar: () => () => undefined,
  });

  beforeAll(async () => {
    await origen.inicializar();
    const r = await api.login('integracion@ejemplo.cl', process.env.CLAVE_PRUEBA ?? '');
    token = r.token;
    usuaria = r.sesion.usuaria_id;
    motor.iniciar();
    const p = await origen.crearPaciente({ propietaria_id: usuaria, nombre: 'Paciente Ficticio' });
    for (let i = 0; i < 20; i += 1) {
      const cita = await origen.crearCita({
        paciente_id: p.id,
        fecha_hora: new Date(Date.UTC(2026, 9, 1 + i, 13)).toISOString(),
      });
      await origen.crearRegistroSesion({ cita_id: cita.id, observaciones: `Registro ficticio ${i}` });
    }
  });
  afterAll(() => motor.detener());

  const sesionesPendientes = async () =>
    (await origen.listarColaSync()).filter((o) => o.entidad === 'registro_sesion').length;

  it('PI-01a sin red conserva los 20 registros pendientes', async () => {
    await motor.sincronizar();
    expect(await sesionesPendientes()).toBe(20);
  });

  it('PI-01b con red y servidor detenido siguen pendientes', async () => {
    caido = true;
    red(true);
    await motor.enReposo();
    expect(await sesionesPendientes()).toBe(20);
    expect(motor.obtenerEstado().ultimoError).toBe('red');
  });

  it('PI-01c al volver el servidor la cola llega a 0 en 120 s o menos', async () => {
    caido = false;
    const inicio = Date.now();
    await motor.sincronizar();
    await motor.enReposo();
    const ms = Date.now() - inicio;
    process.stdout.write(`PI-01 cola vaciada en ${ms} ms\n`);
    expect(await origen.listarColaSync()).toHaveLength(0);
    expect(ms).toBeLessThanOrEqual(120_000);
  });

  it('PI-02 reenviar la misma operación no duplica', async () => {
    await origen.crearPaciente({ propietaria_id: usuaria, nombre: 'Paciente Repetido' });
    const cola = await origen.listarColaSync();
    const primera = await api.enviarOperaciones(token, cola);
    const segunda = await api.enviarOperaciones(token, cola);
    expect(primera.map((r) => r.estado)).toEqual(['aplicada']);
    expect(segunda.map((r) => r.estado)).toEqual(['duplicada']);
    const copia = await api.descargarInstantanea(token);
    expect(copia.pacientes.filter((p) => p.nombre === 'Paciente Repetido')).toHaveLength(1);
    await motor.sincronizar();
  });

  it('PI-03 un repositorio vacío recupera el 100 % de lo sincronizado', async () => {
    const destino = crearRepositorioSQLitePrueba().repositorio;
    await destino.inicializar();
    const nuevo = new MotorSync({
      repositorio: destino, api,
      red: { suscribir: () => () => undefined },
      obtenerToken: async () => token,
    });
    await nuevo.restaurarDesdeServidor();
    const pacientes = await destino.listarPacientes({ incluirArchivados: true });
    expect(pacientes.map((p) => p.nombre).sort()).toEqual(['Paciente Ficticio', 'Paciente Repetido']);
    let comparados = 0;
    for (const p of await origen.listarPacientes()) {
      for (const cita of await origen.listarCitasDePaciente(p.id)) {
        const a = await origen.obtenerRegistroSesionPorCita(cita.id);
        const b = await destino.obtenerRegistroSesionPorCita(cita.id);
        expect(b?.id).toBe(a?.id);
        expect(b?.observaciones).toBe(a?.observaciones);
        comparados += 1;
      }
    }
    expect(comparados).toBe(20);
  });
});
