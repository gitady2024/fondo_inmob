import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  calcularOcupacionUnidad,
  crearParticipacion,
  listarParticipaciones
} = require('./participacionesEngine.cjs');

describe('participacionesEngine - Validación backend de tope 100% por unidad', () => {
  it('permite reservas fraccionadas y bloquea cuando la suma supera 100%', () => {
    const DB: any = {};

    const r1 = crearParticipacion(DB, {
      obraId: 'obra-1',
      unidadCodigo: 'D1',
      socioId: 'socio-1',
      porcentajeParticipacion: 50,
      condicionSalida: 'VENTA_FINAL'
    });
    expect(r1.ok).toBe(true);
    expect(r1.ocupacion.porcentajeOcupado).toBe(50);
    expect(r1.ocupacion.estadoUnidad).toBe('PARCIAL');

    const r2 = crearParticipacion(DB, {
      obraId: 'obra-1',
      unidadCodigo: 'D1',
      socioId: 'socio-2',
      porcentajeParticipacion: 25,
      condicionSalida: 'RENTA_ALQUILER'
    });
    expect(r2.ok).toBe(true);
    expect(r2.ocupacion.porcentajeDisponible).toBe(25);

    // Intento que excede el 100% (50 + 25 + 50 = 125)
    const r3 = crearParticipacion(DB, {
      obraId: 'obra-1',
      unidadCodigo: 'D1',
      socioId: 'socio-3',
      porcentajeParticipacion: 50,
      condicionSalida: 'ADJUDICACION'
    });
    expect(r3.ok).toBe(false);
    expect(r3.statusCode).toBe(409);

    // Cierre exacto al 100%
    const r4 = crearParticipacion(DB, {
      obraId: 'obra-1',
      unidadCodigo: 'D1',
      socioId: 'socio-3',
      porcentajeParticipacion: 25,
      condicionSalida: 'ADJUDICACION'
    });
    expect(r4.ok).toBe(true);
    expect(r4.ocupacion.porcentajeOcupado).toBe(100);
    expect(r4.ocupacion.estadoUnidad).toBe('COMPLETA');

    expect(listarParticipaciones(DB, { obraId: 'obra-1', unidadCodigo: 'D1' })).toHaveLength(3);
  });

  it('no computa participaciones CEDIDAS dentro del tope del 100%', () => {
    const DB: any = {
      participacionesSocios: [
        {
          id: 'p-cedida',
          obraId: 'obra-1',
          unidadCodigo: 'D2',
          socioId: 's-old',
          porcentajeParticipacion: 50,
          condicionSalida: 'VENTA_FINAL',
          estado: 'CEDIDA'
        }
      ]
    };

    const occ = calcularOcupacionUnidad(DB, 'obra-1', 'D2');
    expect(occ.porcentajeOcupado).toBe(0);
    expect(occ.porcentajeDisponible).toBe(100);
    expect(occ.estadoUnidad).toBe('DISPONIBLE');
  });
});
