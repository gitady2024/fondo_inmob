import React, { useMemo, useState, useEffect } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Building2,
  TrendingUp
} from 'lucide-react';
import type { CondicionSalidaFraccion } from '../types/fondo';
import {
  calcularFraccionM2,
  fmtUsd,
  type ResumenCostosProyectoUsd,
  type CalculoFraccionM2Result
} from '../utils/calculoFiduciario';

const OPCIONES_PORCENTAJE = [10, 20, 25, 50] as const;

export interface ReservarFraccionPayload {
  unidadCodigo: string;
  porcentaje: number;
  condicionSalida: CondicionSalidaFraccion;
  calculo: CalculoFraccionM2Result;
  resumen: ResumenCostosProyectoUsd;
}

interface InvertiEnM2CardProps {
  unidadCodigo: string;
  resumenCostos: ResumenCostosProyectoUsd;
  porcentajeOcupado?: number;
  onReservarFraccion: (payload: ReservarFraccionPayload) => Promise<void> | void;
  reservando?: boolean;
  feedback?: { type: 'success' | 'error'; text: string } | null;
}

export const InvertiEnM2Card: React.FC<InvertiEnM2CardProps> = ({
  unidadCodigo,
  resumenCostos,
  porcentajeOcupado = 0,
  onReservarFraccion,
  reservando = false,
  feedback = null
}) => {
  const ocupado = Math.min(100, Math.max(0, Math.round(porcentajeOcupado * 100) / 100));
  const disponible = Math.max(0, Math.round((100 - ocupado) * 100) / 100);

  const primeraDisponible = useMemo(
    () => OPCIONES_PORCENTAJE.find((p) => p <= disponible) ?? 10,
    [disponible]
  );

  const [porcentajeSeleccionado, setPorcentajeSeleccionado] = useState<number>(primeraDisponible);
  const [condicionSalida, setCondicionSalida] = useState<CondicionSalidaFraccion>('VENTA_FINAL');

  useEffect(() => {
    if (porcentajeSeleccionado > disponible && disponible >= 10) {
      setPorcentajeSeleccionado(primeraDisponible);
    }
  }, [disponible, porcentajeSeleccionado, primeraDisponible]);

  const calculo = useMemo(
    () => calcularFraccionM2(resumenCostos, porcentajeSeleccionado),
    [resumenCostos, porcentajeSeleccionado]
  );

  const sinDisponibilidad = disponible < 10;

  return (
    <section
      id="inverti-en-m2-card"
      className="rounded-3xl border border-slate-800 bg-[#0d1424] p-5 sm:p-7 shadow-xl space-y-6"
    >
      {/* 1. ENCABEZADO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-extrabold uppercase tracking-wider">
              <Layers className="w-3 h-3" />
              <span>Unidad {unidadCodigo}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 text-[10px] font-bold">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>Art. 1666 CCCN</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
              <RefreshCw className="w-3 h-3 text-emerald-400" />
              <span>Sincronizado con P&amp;L</span>
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
            Invertí en m² — Participación Fraccionada
          </h3>
          <p className="text-xs text-slate-400">
            Valores en <strong>USD</strong> en modo solo lectura, calculados directamente desde{' '}
            <em>Negocio (P&amp;L) → 2. Gastos &amp; Erogaciones del Proyecto</em>.
          </p>
        </div>

        <span className="text-[11px] font-mono text-slate-400 bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-xl shrink-0">
          Origen: <strong className="text-emerald-400 uppercase">{resumenCostos.origen === 'pnl' ? 'P&L Real' : 'Parámetros Base'}</strong>
        </span>
      </div>

      {/* 2. TRES KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* KPI 1: Valor m² Base */}
        <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-1">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Valor del m² Base
          </span>
          <strong className="text-xl sm:text-2xl font-black text-emerald-400 font-mono tabular-nums block">
            {fmtUsd(resumenCostos.valorM2Usd)}
          </strong>
          <span className="text-[11px] text-slate-400 block">
            Costo proyecto: {fmtUsd(resumenCostos.costoTotalProyectoUsd)} / {resumenCostos.superficieTotalM2} m²
          </span>
        </div>

        {/* KPI 2: Costo y m² de la fracción */}
        <div className="rounded-2xl bg-slate-950/70 border border-emerald-500/30 p-4 space-y-1">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Fracción Seleccionada ({calculo.porcentaje}%)
          </span>
          <strong className="text-xl sm:text-2xl font-black text-white font-mono tabular-nums block">
            {fmtUsd(calculo.costoFraccionUsd)}
          </strong>
          <span className="text-[11px] text-emerald-300 block font-semibold">
            {calculo.m2Adquiridos.toLocaleString('es-AR')} m² propios (de {resumenCostos.superficiePropiaM2} m²)
          </span>
        </div>

        {/* KPI 3: Barra de disponibilidad */}
        <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-400 uppercase tracking-wider">
              Módulos Libres
            </span>
            <span className="font-mono font-bold text-emerald-400">
              {disponible}% disp.
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${ocupado}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>Ocupado: {ocupado}%</span>
            <span>
              Estado:{' '}
              <strong className={sinDisponibilidad ? 'text-amber-400' : 'text-emerald-400'}>
                {ocupado >= 100 ? 'COMPLETA' : ocupado > 0 ? 'PARCIAL' : 'DISPONIBLE'}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* 3. SELECTORES: PORCENTAJE Y CONDICIÓN DE SALIDA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Selector de porcentaje */}
        <div className="space-y-2.5">
          <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
            1. Elegí tu porcentaje de participación
          </label>
          <div className="grid grid-cols-4 gap-2">
            {OPCIONES_PORCENTAJE.map((pct) => {
              const disabled = pct > disponible;
              const selected = porcentajeSeleccionado === pct && !disabled;
              return (
                <button
                  key={pct}
                  type="button"
                  disabled={disabled}
                  onClick={() => setPorcentajeSeleccionado(pct)}
                  className={`py-2.5 px-2 rounded-xl text-sm font-extrabold font-mono border transition ${
                    disabled
                      ? 'bg-slate-900/40 border-slate-800 text-slate-600 cursor-not-allowed line-through'
                      : selected
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-sm cursor-pointer'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-emerald-500/40 hover:text-white cursor-pointer'
                  }`}
                >
                  {pct}%
                </button>
              );
            })}
          </div>
        </div>

        {/* Selector de condición de salida */}
        <div className="space-y-2.5">
          <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
            2. Condición de salida preferida
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCondicionSalida('VENTA_FINAL')}
              className={`px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                condicionSalida === 'VENTA_FINAL'
                  ? 'bg-emerald-500/15 border-emerald-400 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-bold leading-tight">Venta al finalizar obra</span>
            </button>
            <button
              type="button"
              onClick={() => setCondicionSalida('RENTA_ALQUILER')}
              className={`px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                condicionSalida === 'RENTA_ALQUILER'
                  ? 'bg-emerald-500/15 border-emerald-400 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-bold leading-tight">Renta por alquiler</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. DESGLOSE FINANCIERO EN USD + CTA */}
      <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
          <div>
            <span className="text-[11px] text-slate-400 block">
              Anticipo Mes 0 ({resumenCostos.anticipoPorcentaje}%)
            </span>
            <strong className="text-base sm:text-lg font-extrabold text-white font-mono tabular-nums">
              {fmtUsd(calculo.anticipoMes0Usd)}
            </strong>
          </div>
          <div>
            <span className="text-[11px] text-slate-400 block">
              Cuota Pura Mensual ({resumenCostos.plazoCuotas} meses)
            </span>
            <strong className="text-base sm:text-lg font-extrabold text-emerald-400 font-mono tabular-nums">
              {fmtUsd(calculo.cuotaPuraMensualUsd)}
            </strong>
          </div>
          <div>
            <span className="text-[11px] text-slate-400 block">
              Gastos Fiduciarios Proporcionales
            </span>
            <strong className="text-base sm:text-lg font-extrabold text-slate-200 font-mono tabular-nums">
              {fmtUsd(calculo.gastosFiduciariosFraccionUsd)}
            </strong>
          </div>
        </div>

        <button
          type="button"
          id="btn-reservar-fraccion-m2"
          disabled={sinDisponibilidad || reservando}
          onClick={() =>
            onReservarFraccion({
              unidadCodigo,
              porcentaje: calculo.porcentaje,
              condicionSalida,
              calculo,
              resumen: resumenCostos
            })
          }
          className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer disabled:cursor-not-allowed transition whitespace-nowrap shrink-0"
        >
          <span>
            {sinDisponibilidad
              ? 'Unidad Completa (100%)'
              : reservando
              ? 'Reservando...'
              : `Reservar Fracción (${calculo.porcentaje}%)`}
          </span>
          {!sinDisponibilidad && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl px-4 py-2.5 text-xs border ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
};
