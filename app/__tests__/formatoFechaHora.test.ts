import {
  autoformatearFecha,
  autoformatearHora,
  errorFechaAlEscribir,
  errorHoraAlEscribir,
} from '../src/modules/pacientes-agenda/validaciones';

describe('O-02: ayuda de formato al escribir fechas y horas', () => {
  it('inserta los guiones al escribir solo dígitos', () => {
    expect(autoformatearFecha('2')).toBe('2');
    expect(autoformatearFecha('28')).toBe('28');
    expect(autoformatearFecha('280')).toBe('28-0');
    expect(autoformatearFecha('2802')).toBe('28-02');
    expect(autoformatearFecha('28022')).toBe('28-02-2');
    expect(autoformatearFecha('28022022')).toBe('28-02-2022');
  });

  it('no toca el texto si la persona ya escribió separadores, y permite borrar', () => {
    expect(autoformatearFecha('28-')).toBe('28-');
    expect(autoformatearFecha('28-02-2022')).toBe('28-02-2022');
    expect(autoformatearFecha('2022-02-28')).toBe('2022-02-28');
    expect(autoformatearFecha('28/02/2022')).toBe('28/02/2022');
  });

  it('limita a ocho dígitos', () => {
    expect(autoformatearFecha('280220221234')).toBe('28-02-2022');
  });

  it('inserta los dos puntos en la hora', () => {
    expect(autoformatearHora('1')).toBe('1');
    expect(autoformatearHora('13')).toBe('13');
    expect(autoformatearHora('133')).toBe('13:3');
    expect(autoformatearHora('1330')).toBe('13:30');
    expect(autoformatearHora('13:')).toBe('13:');
    expect(autoformatearHora('13:30')).toBe('13:30');
  });

  it('valida al instante solo cuando el texto está completo', () => {
    const m = 'mensaje';
    expect(errorFechaAlEscribir('28-02', m)).toBeNull();
    expect(errorFechaAlEscribir('28-02-2022', m)).toBeNull();
    expect(errorFechaAlEscribir('31-02-2022', m)).toBe(m);
    expect(errorFechaAlEscribir('99-99-2022', m)).toBe(m);
    expect(errorHoraAlEscribir('13:', m)).toBeNull();
    expect(errorHoraAlEscribir('13:30', m)).toBeNull();
    expect(errorHoraAlEscribir('25:30', m)).toBe(m);
    expect(errorHoraAlEscribir('13:75', m)).toBe(m);
  });
});
