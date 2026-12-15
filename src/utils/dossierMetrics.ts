import type { FlujoSocioCalculado } from '../types/fondo';

export type PerfilDossier = 'socio' | 'inversor';

export interface EscenarioInversion {
  nombre: 'Conservador' | 'Base' | 'Optimista';
  multiplicadorMercado: number;
  valorSalidaTotal: number;
  gananciaNeta: number;
  moic: number;
  tirAnualPct: number;
  rentaMensualTotal: number;
}

export interface DossierMetricsInput {
  unidades: number;
  costoUnitario: number;
  anticipoUnitario: number;
  cantidadCuotas: number;
  superficieTotalM2: number;
  cantidadDeptosProyecto: number;
  flujoUnitario: FlujoSocioCalculado;
  valorMercadoUnitarioEst?: number;
  rentaMensualUnitariaEst?: number;
}

export interface DossierMetricsResult {
  unidades: number;
  superficieUnitariaM2: number;
  costoPorM2: number;
  mercadoPorM2: number;
  spreadEntradaPct: number;
  anticipoTotal: number;
  costoTotalInversion: number;
  cuotaMensualTotal: number;
  valorMercadoUnitario: number;
  valorMercadoTotal: number;
  plusvaliaNetaTotal: number;
  moic: number;
  tirAnualPct: number;
  rentaMensualUnitaria: number;
  rentaMensualTotal: number;
  capRateBrutoPct: number;
  capRateNetoPct: number;
  cashOnCashPct: number;
  escenarios: EscenarioInversion[];
}

/**
 * Calcula la TIR mensual (por Newton-Raphson) y la anualiza.
 * cashflows[0] corresponde al Mes 0; el último elemento incluye el valor de salida.
 */
export function calcularTirAnual(cashflows: number[]): number {
  if (!cashflows || cashflows.length < 2) return 0;
  const tienePositivo = cashflows.some((c) => c > 0);
  const tieneNegativo = cashflows.some((c) => c < 0);
  if (!tienePositivo || !tieneNegativo) return 0;

  let rate = 0.015; // 1.5% mensual inicial
  for (let iter = 0; iter < 60; iter++) {
    let npv = 0;
    let dNpv = 0;
    for (let t = 0; t < cashflows.length; t++) {
      const denom = Math.pow(1 + rate, t);
      if (!Number.isFinite(denom) || denom === 0) break;
      npv += cashflows[t] / denom;
      if (t > 0) {
        dNpv -= (t * cashflows[t]) / Math.pow(1 + rate, t + 1);
      }
    }
    if (Math.abs(npv) < 1e-4) break;
    if (Math.abs(dNpv) < 1e-8) break;
    const nextRate = rate - npv / dNpv;
    if (!Number.isFinite(nextRate) || nextRate <= -0.95 || nextRate > 1.0) {
      break;
    }
    rate = nextRate;
  }

  const anual = (Math.pow(1 + rate, 12) - 1) * 100;
  return Number.isFinite(anual) ? Math.max(0, Math.round(anual * 10) / 10) : 0;
}

/**
 * Calcula todas las métricas financieras e institucionales (MOIC, TIR, Cap Rate,
 * Cash-on-Cash, Spread Costo-Mercado y Matriz de Escenarios) para el Dossier.
 */
export function calcularMetricasDossier(input: DossierMetricsInput): DossierMetricsResult {
  const unidades = Math.max(1, Math.round(input.unidades || 1));
  const deptos = Math.max(1, input.cantidadDeptosProyecto || 10);
  const superficieUnitariaM2 = Math.max(20, Math.round((input.superficieTotalM2 || 1000) / deptos));

  const costoTotalUnitario = input.flujoUnitario.totalAbonado || input.costoUnitario;
  const costoTotalInversion = Math.round(costoTotalUnitario * unidades);
  const anticipoTotal = Math.round(input.anticipoUnitario * unidades);
  const cuotaMensualTotal = Math.round(input.flujoUnitario.cuotaInmInicial * unidades);

  // Por defecto, una unidad terminada en mercado se estima ~35% por encima del costo fiduciario
  const valorMercadoUnitario = Math.round(
    input.valorMercadoUnitarioEst && input.valorMercadoUnitarioEst > 0
      ? input.valorMercadoUnitarioEst
      : input.costoUnitario * 1.35
  );
  const valorMercadoTotal = Math.round(valorMercadoUnitario * unidades);
  const plusvaliaNetaTotal = Math.round(valorMercadoTotal - costoTotalInversion);

  const costoPorM2 = Math.round(input.costoUnitario / superficieUnitariaM2);
  const mercadoPorM2 = Math.round(valorMercadoUnitario / superficieUnitariaM2);
  const spreadEntradaPct =
    valorMercadoUnitario > 0
      ? Math.round(((valorMercadoUnitario - input.costoUnitario) / valorMercadoUnitario) * 1000) / 10
      : 0;

  const moic =
    costoTotalInversion > 0
      ? Math.round((valorMercadoTotal / costoTotalInversion) * 100) / 100
      : 0;

  // Renta mensual estimada por defecto: ~0.55% mensual del valor de mercado (~6.6% anual bruto)
  const rentaMensualUnitaria = Math.round(
    input.rentaMensualUnitariaEst && input.rentaMensualUnitariaEst > 0
      ? input.rentaMensualUnitariaEst
      : valorMercadoUnitario * 0.0055
  );
  const rentaMensualTotal = Math.round(rentaMensualUnitaria * unidades);
  const rentaAnualBruta = rentaMensualTotal * 12;
  const rentaAnualNeta = rentaAnualBruta * 0.85; // 15% expensas/mantenimiento/vacancia

  const capRateBrutoPct =
    valorMercadoTotal > 0 ? Math.round((rentaAnualBruta / valorMercadoTotal) * 1000) / 10 : 0;
  const capRateNetoPct =
    valorMercadoTotal > 0 ? Math.round((rentaAnualNeta / valorMercadoTotal) * 1000) / 10 : 0;
  const cashOnCashPct =
    costoTotalInversion > 0 ? Math.round((rentaAnualNeta / costoTotalInversion) * 1000) / 10 : 0;

  // Flujo base para TIR (Mes 0 .. Mes N + salida al finalizar obra)
  const construirFlujoTir = (valorSalida: number): number[] => {
    const flujo: number[] = [-anticipoTotal];
    const cuotas = input.flujoUnitario.flujo || [];
    if (cuotas.length > 0) {
      for (let i = 0; i < cuotas.length; i++) {
        const aporteMes = -Math.round((cuotas[i].abonadoMes || 0) * unidades);
        if (i === cuotas.length - 1) {
          flujo.push(aporteMes + valorSalida);
        } else {
          flujo.push(aporteMes);
        }
      }
    } else {
      const n = Math.max(1, input.cantidadCuotas);
      const cuota = Math.round((costoTotalInversion - anticipoTotal) / n);
      for (let i = 1; i <= n; i++) {
        flujo.push(i === n ? -cuota + valorSalida : -cuota);
      }
    }
    return flujo;
  };

  const tirAnualPct = calcularTirAnual(construirFlujoTir(valorMercadoTotal));

  const configsEscenarios: Array<{
    nombre: 'Conservador' | 'Base' | 'Optimista';
    multValor: number;
    multRenta: number;
  }> = [
    { nombre: 'Conservador', multValor: 0.9, multRenta: 0.9 },
    { nombre: 'Base', multValor: 1.0, multRenta: 1.0 },
    { nombre: 'Optimista', multValor: 1.15, multRenta: 1.12 }
  ];

  const escenarios: EscenarioInversion[] = configsEscenarios.map((cfg) => {
    const valSalida = Math.round(valorMercadoTotal * cfg.multValor);
    return {
      nombre: cfg.nombre,
      multiplicadorMercado: cfg.multValor,
      valorSalidaTotal: valSalida,
      gananciaNeta: Math.round(valSalida - costoTotalInversion),
      moic: costoTotalInversion > 0 ? Math.round((valSalida / costoTotalInversion) * 100) / 100 : 0,
      tirAnualPct: calcularTirAnual(construirFlujoTir(valSalida)),
      rentaMensualTotal: Math.round(rentaMensualTotal * cfg.multRenta)
    };
  });

  return {
    unidades,
    superficieUnitariaM2,
    costoPorM2,
    mercadoPorM2,
    spreadEntradaPct,
    anticipoTotal,
    costoTotalInversion,
    cuotaMensualTotal,
    valorMercadoUnitario,
    valorMercadoTotal,
    plusvaliaNetaTotal,
    moic,
    tirAnualPct,
    rentaMensualUnitaria,
    rentaMensualTotal,
    capRateBrutoPct,
    capRateNetoPct,
    cashOnCashPct,
    escenarios
  };
}
