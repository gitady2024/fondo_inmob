import { describe, it, expect } from 'vitest';
import { calcularResumenCostosProyectoUsd, calcularFraccionM2 } from './calculoFiduciario';

describe('calculoFiduciario - Fuente única de verdad P&L -> m² en USD', () => {
  it('calcula costo total, valor del m², unidad completa y fracción proporcional desde P&L', () => {
    const resumen = calcularResumenCostosProyectoUsd({
      datosNegocio: {
        monedaBase: 'USD',
        compraLote: { presupuestado: 200000, ejecutado: 200000 },
        costoConstruccionDirecto: { presupuestado: 600000, ejecutado: 150000 },
        tasasMunicipales: { presupuestado: 50000, ejecutado: 25000 },
        equipoTecnico: { presupuestado: 50000, ejecutado: 10000 },
        gastosAdministrativos: { presupuestado: 25000, ejecutado: 5000 },
        pagosEscribania: { presupuestado: 25000, ejecutado: 0 },
        otrosGastos: { presupuestado: 25000, ejecutado: 0 },
        partidasPersonalizadas: [
          {
            id: 'p1',
            concepto: 'Seguro de caución extra',
            categoria: 'gasto',
            subcategoria: 'Seguros',
            montoPresupuestado: 25000,
            montoRealEjecutado: 10000
          },
          {
            id: 'p2',
            concepto: 'Interés bancario ganado',
            categoria: 'ingreso',
            subcategoria: 'Financiero',
            montoPresupuestado: 99999,
            montoRealEjecutado: 99999
          }
        ]
      },
      costoDeptoFallbackUsd: 75000,
      cantidadDeptos: 10,
      superficieTotalM2: 1000,
      superficiePropiaM2: 80,
      plazoCuotas: 40,
      anticipoPorcentaje: 20,
      gastosFiduciariosUnidadUsd: 4000
    });

    // Suma solo gastos: 200+600+50+50+25+25+25+25 = 1.000.000 USD
    expect(resumen.origen).toBe('pnl');
    expect(resumen.monedaBase).toBe('USD');
    expect(resumen.costoTotalProyectoUsd).toBe(1000000);
    expect(resumen.valorM2Usd).toBe(1000);
    expect(resumen.costoUnidadCompletaUsd).toBe(80000);

    // Fracción del 25%
    const fr = calcularFraccionM2(resumen, 25);
    expect(fr.m2Adquiridos).toBe(20);
    expect(fr.costoFraccionUsd).toBe(20000);
    expect(fr.anticipoMes0Usd).toBe(4000);
    expect(fr.cuotaPuraMensualUsd).toBe(400); // (20000 - 4000) / 40
    expect(fr.gastosFiduciariosFraccionUsd).toBe(1000);
  });

  it('usa el fallback de parámetros cuando la obra aún no tiene rubros P&L cargados', () => {
    const resumen = calcularResumenCostosProyectoUsd({
      costoDeptoFallbackUsd: 75000,
      cantidadDeptos: 10,
      superficieTotalM2: 750,
      superficiePropiaM2: 75,
      plazoCuotas: 36,
      anticipoPorcentaje: 10,
      gastosFiduciariosUnidadUsd: 3000
    });

    expect(resumen.origen).toBe('parametros');
    expect(resumen.costoTotalProyectoUsd).toBe(750000);
    expect(resumen.valorM2Usd).toBe(1000);
    expect(resumen.costoUnidadCompletaUsd).toBe(75000);

    const fr = calcularFraccionM2(resumen, 10);
    expect(fr.m2Adquiridos).toBe(7.5);
    expect(fr.costoFraccionUsd).toBe(7500);
    expect(fr.anticipoMes0Usd).toBe(750);
    expect(fr.gastosFiduciariosFraccionUsd).toBe(300);
  });
});
