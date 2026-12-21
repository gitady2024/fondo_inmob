import type { DatosNegocioProyecto, ValoresPartida } from '../types/fondo';

export interface ParametrosCalculoM2Input {
  datosNegocio?: DatosNegocioProyecto;
  costoDeptoFallbackUsd: number;
  cantidadDeptos: number;
  superficieTotalM2: number;
  superficiePropiaM2: number;
  plazoCuotas: number;
  anticipoPorcentaje: number;
  gastosFiduciariosUnidadUsd: number;
}

export interface ResumenCostosProyectoUsd {
  monedaBase: 'USD';
  origen: 'pnl' | 'parametros';
  costoTotalProyectoUsd: number;
  totalEjecutadoUsd: number;
  superficieTotalM2: number;
  superficiePropiaM2: number;
  valorM2Usd: number;
  costoUnidadCompletaUsd: number;
  plazoCuotas: number;
  anticipoPorcentaje: number;
  gastosFiduciariosUnidadUsd: number;
}

export interface CalculoFraccionM2Result {
  porcentaje: number;
  m2Adquiridos: number;
  costoFraccionUsd: number;
  anticipoMes0Usd: number;
  cuotaPuraMensualUsd: number;
  gastosFiduciariosFraccionUsd: number;
}

const RUBROS_GASTO_PNL: Array<keyof DatosNegocioProyecto> = [
  'compraLote',
  'tasasMunicipales',
  'equipoTecnico',
  'costoConstruccionDirecto',
  'gastosAdministrativos',
  'pagosEscribania',
  'otrosGastos'
];

function getPresupuestadoUsd(v?: ValoresPartida): number | null {
  if (!v) return null;
  if (typeof v.presupuestadoUsd === 'number' && Number.isFinite(v.presupuestadoUsd)) {
    return v.presupuestadoUsd;
  }
  if (typeof v.presupuestado === 'number' && Number.isFinite(v.presupuestado)) {
    return v.presupuestado;
  }
  return null;
}

function getEjecutadoUsd(v?: ValoresPartida): number {
  if (!v) return 0;
  if (typeof v.ejecutadoUsd === 'number' && Number.isFinite(v.ejecutadoUsd)) {
    return v.ejecutadoUsd;
  }
  if (typeof v.ejecutado === 'number' && Number.isFinite(v.ejecutado)) {
    return v.ejecutado;
  }
  return 0;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/**
 * Fuente única de verdad para el cálculo de costos en USD desde "Negocio (P&L) -> 2. Gastos & Erogaciones".
 */
export function calcularResumenCostosProyectoUsd(
  input: ParametrosCalculoM2Input
): ResumenCostosProyectoUsd {
  const deptos = Math.max(1, Number(input.cantidadDeptos) || 1);
  const superficieTotalM2 = Math.max(1, Number(input.superficieTotalM2) || deptos * 65);
  const superficiePropiaM2 = Math.max(
    1,
    Number(input.superficiePropiaM2) || superficieTotalM2 / deptos
  );
  const plazoCuotas = Math.max(1, Math.round(Number(input.plazoCuotas) || 36));
  const anticipoPorcentaje = Math.min(100, Math.max(0, Number(input.anticipoPorcentaje) || 0));
  const gastosFiduciariosUnidadUsd = Math.max(0, Number(input.gastosFiduciariosUnidadUsd) || 0);

  const dn = input.datosNegocio;
  let sumaPnlPres = 0;
  let sumaPnlEjec = 0;
  let tieneDatosPnl = false;

  if (dn) {
    for (const key of RUBROS_GASTO_PNL) {
      const val = dn[key] as ValoresPartida | undefined;
      const pres = getPresupuestadoUsd(val);
      if (pres !== null) {
        tieneDatosPnl = true;
        sumaPnlPres += pres;
        sumaPnlEjec += getEjecutadoUsd(val);
      }
    }

    const partidasGasto = (dn.partidasPersonalizadas || []).filter((p) => p.categoria === 'gasto');
    for (const p of partidasGasto) {
      tieneDatosPnl = true;
      sumaPnlPres +=
        typeof p.presupuestadoUsd === 'number' && Number.isFinite(p.presupuestadoUsd)
          ? p.presupuestadoUsd
          : Number(p.montoPresupuestado) || 0;
      sumaPnlEjec +=
        typeof p.ejecutadoUsd === 'number' && Number.isFinite(p.ejecutadoUsd)
          ? p.ejecutadoUsd
          : Number(p.montoRealEjecutado) || 0;
    }
  }

  const costoTotalProyectoUsd = round2(
    tieneDatosPnl && sumaPnlPres > 0
      ? sumaPnlPres
      : Math.max(0, (Number(input.costoDeptoFallbackUsd) || 0) * deptos)
  );
  const valorM2Usd = round2(costoTotalProyectoUsd / superficieTotalM2);
  const costoUnidadCompletaUsd = round2(valorM2Usd * superficiePropiaM2);

  return {
    monedaBase: 'USD',
    origen: tieneDatosPnl && sumaPnlPres > 0 ? 'pnl' : 'parametros',
    costoTotalProyectoUsd,
    totalEjecutadoUsd: round2(sumaPnlEjec),
    superficieTotalM2: round2(superficieTotalM2),
    superficiePropiaM2: round2(superficiePropiaM2),
    valorM2Usd,
    costoUnidadCompletaUsd,
    plazoCuotas,
    anticipoPorcentaje,
    gastosFiduciariosUnidadUsd: round2(gastosFiduciariosUnidadUsd)
  };
}

/**
 * Calcula los importes exactos en USD para una fracción porcentual `p%` de una unidad.
 */
export function calcularFraccionM2(
  resumen: ResumenCostosProyectoUsd,
  porcentaje: number
): CalculoFraccionM2Result {
  const p = Math.min(100, Math.max(0, Number(porcentaje) || 0));
  const factor = p / 100;

  const m2Adquiridos = round2(resumen.superficiePropiaM2 * factor);
  const costoFraccionUsd = round2(resumen.costoUnidadCompletaUsd * factor);
  const anticipoMes0Usd = round2(costoFraccionUsd * (resumen.anticipoPorcentaje / 100));
  const cuotaPuraMensualUsd = round2((costoFraccionUsd - anticipoMes0Usd) / resumen.plazoCuotas);
  const gastosFiduciariosFraccionUsd = round2(resumen.gastosFiduciariosUnidadUsd * factor);

  return {
    porcentaje: round2(p),
    m2Adquiridos,
    costoFraccionUsd,
    anticipoMes0Usd,
    cuotaPuraMensualUsd,
    gastosFiduciariosFraccionUsd
  };
}

export function fmtUsd(valor: number): string {
  const num = Number.isFinite(valor) ? valor : 0;
  return `USD $${num.toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}
