import { describe, it, expect } from 'vitest';
import { calcularMetricasDossier, calcularTirAnual } from './dossierMetrics';
import { calcularFlujoIndividual } from './calculations';

describe('dossierMetrics - Cálculo de Métricas Institucionales para Dossier', () => {
  it('calcula una TIR anual positiva y coherente para un flujo de inversión real', () => {
    // Invierte -10.000 hoy y recibe +13.500 a los 12 meses -> ~35% anual
    const cashflows = [-10000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 13500];
    const tir = calcularTirAnual(cashflows);
    expect(tir).toBeGreaterThan(33);
    expect(tir).toBeLessThan(37);
  });

  it('calcula métricas multi-unidad (MOIC, TIR, Cap Rate, Cash-on-Cash y escenarios) para inversores externos', () => {
    const flujoUnitario = calcularFlujoIndividual(
      1,
      75000,
      7500,
      36,
      'reducir_cuota',
      50,
      { activo: false, mes: 1, monto: 0, estrategia: 'reducir_cuota' },
      12,
      500,
      []
    );

    const metrics = calcularMetricasDossier({
      unidades: 3,
      costoUnitario: 75000,
      anticipoUnitario: 7500,
      cantidadCuotas: 36,
      superficieTotalM2: 1200,
      cantidadDeptosProyecto: 10,
      flujoUnitario,
      valorMercadoUnitarioEst: 105000,
      rentaMensualUnitariaEst: 600
    });

    expect(metrics.unidades).toBe(3);
    expect(metrics.superficieUnitariaM2).toBe(120);
    expect(metrics.anticipoTotal).toBe(22500);
    expect(metrics.valorMercadoTotal).toBe(315000);
    expect(metrics.moic).toBeGreaterThan(1.2);
    expect(metrics.tirAnualPct).toBeGreaterThan(10);
    expect(metrics.rentaMensualTotal).toBe(1800);
    expect(metrics.capRateBrutoPct).toBeGreaterThan(6);
    expect(metrics.cashOnCashPct).toBeGreaterThan(metrics.capRateNetoPct);
    expect(metrics.escenarios).toHaveLength(3);
    expect(metrics.escenarios[0].nombre).toBe('Conservador');
    expect(metrics.escenarios[1].nombre).toBe('Base');
    expect(metrics.escenarios[2].nombre).toBe('Optimista');
    expect(metrics.escenarios[2].valorSalidaTotal).toBeGreaterThan(metrics.escenarios[1].valorSalidaTotal);
  });
});
