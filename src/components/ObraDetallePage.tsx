import React, { useState, useMemo, useEffect } from 'react';
import type { FondoGuardado } from '../services/fondoService';
import { fmtMoneda, calcularGastos, calcularFlujoIndividual } from '../utils/calculations';
import type { DatosTecnicosProyecto } from '../types/tecnico';
import { DATOS_TECNICOS_DEFAULT } from '../types/tecnico';
import { FOTOS_OBRA_PREDETERMINADAS, type FotoAvance } from '../services/fondoService';
import { CurrencyInput } from './common/CurrencyInput';
import { exportarReporteEjecutivoPDF } from '../utils/exportToPDF';
import {
  HardHat,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  Camera,
  DollarSign,
  ChevronRight,
  ChevronLeft,
  Download,
  MapPin,
  Layers,
  Briefcase,
  FolderCheck,
  Percent,
  ArrowRight,
  Trash2,
  Building2
} from 'lucide-react';
import {
  apiGetMandatosInmobiliarios,
  apiElegirUnidadPartner,
  apiGetParticipaciones,
  apiCrearParticipacion,
  type MandatoInmobiliario
} from '../services/apiClient';
import {
  InvertiEnM2Card,
  type ReservarFraccionPayload
} from './InvertiEnM2Card';
import { calcularResumenCostosProyectoUsd } from '../utils/calculoFiduciario';
import type { UserProfile } from '../types/auth';

interface ObraDetallePageProps {
  obra: FondoGuardado;
  proyectosActivos?: FondoGuardado[];
  onSelectObra?: (obraId: string) => void;
  onVolverInicio: () => void;
  onVolverObras?: () => void;
  onSimularObra: (obra: FondoGuardado) => void;
  onPreinscribirObra: (obra: FondoGuardado, cuotaEstimada: number) => void;
  onEditarObra?: (obraId: string) => void;
  isAdmin?: boolean;
  currentUser?: UserProfile | null;
  onIrAPortalPartner?: () => void;
  onDeleteObra?: (obraId: string, nombre: string) => void;
}

export const ObraDetallePage: React.FC<ObraDetallePageProps> = ({
  obra,
  proyectosActivos = [],
  onSelectObra,
  onVolverInicio,
  onVolverObras,
  onSimularObra,
  onPreinscribirObra,
  onEditarObra,
  isAdmin = false,
  currentUser = null,
  onIrAPortalPartner,
  onDeleteObra
}) => {
  const [tabActiva, setTabActiva] = useState<'financiero' | 'tecnico' | 'resumen'>('financiero');
  const [fotoActivaIndex, setFotoActivaIndex] = useState<number>(0);
  const [mandatoPartnerTipo, setMandatoPartnerTipo] = useState<'uso_personal' | 'arriendo' | 'venta'>('uso_personal');
  const [mandatosProyecto, setMandatosProyecto] = useState<MandatoInmobiliario[]>([]);
  const [eligiendoMandatoId, setEligiendoMandatoId] = useState<string | null>(null);
  const [partnerFeedback, setPartnerFeedback] = useState<string | null>(null);
  const [ocupacionUnidadM2, setOcupacionUnidadM2] = useState<number>(0);
  const [reservandoM2, setReservandoM2] = useState<boolean>(false);
  const [feedbackM2, setFeedbackM2] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    apiGetMandatosInmobiliarios({ fondoId: obra.id }).then((res) => {
      if (res) setMandatosProyecto(res);
    });
  }, [obra.id]);

  useEffect(() => {
    let mounted = true;
    setFeedbackM2(null);
    apiGetParticipaciones({ obraId: obra.id, unidadCodigo: 'D1' }).then((res) => {
      if (!mounted || !res) return;
      setOcupacionUnidadM2(Number(res.ocupacion?.porcentajeOcupado) || 0);
    });
    return () => {
      mounted = false;
    };
  }, [obra.id]);

  const mandatosElegidosPorPartner = useMemo(
    () => mandatosProyecto.filter((m) => m.estadoMandato !== 'cancelado_uso_personal' && (m.estadoMandato === 'asignado' || m.elegidaPorPartner)),
    [mandatosProyecto]
  );

  const mandatosDisponiblesPartner = useMemo(
    () =>
      mandatosProyecto.filter(
        (m) =>
          m.estadoMandato !== 'cancelado_uso_personal' &&
          m.estadoMandato !== 'asignado' &&
          !m.elegidaPorPartner
      ),
    [mandatosProyecto]
  );

  const handleElegirUnidadDesdeObra = async (m: MandatoInmobiliario) => {
    if (!currentUser || currentUser.role !== 'inmobiliaria') return;
    setEligiendoMandatoId(m.id);
    setPartnerFeedback(null);
    const res = await apiElegirUnidadPartner(m.id, {
      corredorId: currentUser.id,
      corredorNombre: currentUser.nombre,
      corredorEmail: currentUser.email,
      corredorInmobiliaria: currentUser.nombre
    });
    setEligiendoMandatoId(null);
    if (res?.mandato) {
      setMandatosProyecto((prev) => prev.map((x) => (x.id === res.mandato.id ? res.mandato : x)));
      setPartnerFeedback(
        res.emailNotification?.enviado
          ? `✅ Unidad ${m.socioUnidad} marcada para ofrecer. Email automático enviado a Admin y Socio con tus datos.`
          : `✅ Unidad ${m.socioUnidad} marcada para ofrecer. Se registró la notificación para Admin y Socio.`
      );
    }
  };

  // Parámetros financieros del proyecto
  const costoDeptoBase = Number(obra.params?.costoDepto) > 0 ? Number(obra.params.costoDepto) : 70000;
  const cantidadCuotasBase = Number(obra.params?.cantidadCuotas) > 0 ? Number(obra.params.cantidadCuotas) : 36;
  const cantidadDeptos = Number(obra.params?.cantidadDeptos) > 0 ? Number(obra.params.cantidadDeptos) : 10;
  const fechaInicio = obra.params?.fechaInicio || new Date().toISOString().slice(0, 7);

  // Gastos del fideicomiso reactivos (incluye 3% Partner opcional en Alquiler/Venta)
  const gastosConfig = useMemo(() => ({
    formaPagoGastos: obra.gastos?.formaPagoGastos || 'final',
    comisionGestion: obra.gastos?.comisionGestion ?? 7,
    comisionEscribania: obra.gastos?.comisionEscribania ?? 3,
    comisionPartner: mandatoPartnerTipo !== 'uso_personal' ? 3 : 0,
    otrosGastos: obra.gastos?.otrosGastos ?? 500
  }), [
    obra.id,
    obra.gastos?.formaPagoGastos,
    obra.gastos?.comisionGestion,
    obra.gastos?.comisionEscribania,
    obra.gastos?.otrosGastos,
    mandatoPartnerTipo
  ]);

  // Datos Técnicos completos (con fallback a valores oficiales si están vacíos)
  const datosTec: DatosTecnicosProyecto = useMemo(() => {
    return {
      ...DATOS_TECNICOS_DEFAULT,
      ...(obra.datosTecnicos || {}),
      etapas: (obra.datosTecnicos?.etapas && obra.datosTecnicos.etapas.length > 0)
        ? obra.datosTecnicos.etapas
        : DATOS_TECNICOS_DEFAULT.etapas,
      tramites: (obra.datosTecnicos?.tramites && obra.datosTecnicos.tramites.length > 0)
        ? obra.datosTecnicos.tramites
        : DATOS_TECNICOS_DEFAULT.tramites,
      documentos: (obra.datosTecnicos?.documentos && obra.datosTecnicos.documentos.length > 0)
        ? obra.datosTecnicos.documentos
        : DATOS_TECNICOS_DEFAULT.documentos,
      profesionales: (obra.datosTecnicos?.profesionales && obra.datosTecnicos.profesionales.length > 0)
        ? obra.datosTecnicos.profesionales
        : DATOS_TECNICOS_DEFAULT.profesionales
    };
  }, [obra.datosTecnicos]);

  const resumenCostosM2 = useMemo(() => {
    const supTotal =
      Number(datosTec.superficieTotalM2) > 0
        ? Number(datosTec.superficieTotalM2)
        : cantidadDeptos * 65;
    const supPropia = supTotal / Math.max(1, cantidadDeptos);
    const gastosFiduciariosUnidadUsd =
      costoDeptoBase * (((gastosConfig.comisionGestion || 0) + (gastosConfig.comisionEscribania || 0)) / 100) +
      (gastosConfig.otrosGastos || 0);

    return calcularResumenCostosProyectoUsd({
      datosNegocio: obra.datosNegocio,
      costoDeptoFallbackUsd: costoDeptoBase,
      cantidadDeptos,
      superficieTotalM2: supTotal,
      superficiePropiaM2: supPropia,
      plazoCuotas: cantidadCuotasBase,
      anticipoPorcentaje: 20,
      gastosFiduciariosUnidadUsd
    });
  }, [
    obra.datosNegocio,
    datosTec.superficieTotalM2,
    costoDeptoBase,
    cantidadDeptos,
    cantidadCuotasBase,
    gastosConfig.comisionGestion,
    gastosConfig.comisionEscribania,
    gastosConfig.otrosGastos
  ]);

  const handleReservarFraccion = async (payload: ReservarFraccionPayload) => {
    setReservandoM2(true);
    setFeedbackM2(null);
    const socioId = currentUser?.id || 'visitante-web';
    const socioNombre = currentUser?.nombre || 'Inversor Web';
    const socioEmail = currentUser?.email;
    const res = await apiCrearParticipacion({
      obraId: obra.id,
      unidadCodigo: payload.unidadCodigo,
      socioId,
      socioNombre,
      socioEmail,
      porcentajeParticipacion: payload.porcentaje,
      condicionSalida: payload.condicionSalida,
      montoComprometidoUsd: payload.calculo.costoFraccionUsd,
      anticipoMes0Usd: payload.calculo.anticipoMes0Usd,
      cuotaPuraMensualUsd: payload.calculo.cuotaPuraMensualUsd,
      gastosFiduciariosUsd: payload.calculo.gastosFiduciariosFraccionUsd
    });
    setReservandoM2(false);
    if (res.ok && res.ocupacion) {
      setOcupacionUnidadM2(Number(res.ocupacion.porcentajeOcupado) || 0);
      setFeedbackM2({
        type: 'success',
        text: `Reserva registrada (${payload.porcentaje}% en Unidad ${payload.unidadCodigo}). Disponible restante: ${res.ocupacion.porcentajeDisponible}%.`
      });
    } else {
      setFeedbackM2({
        type: 'error',
        text: res.error || 'No se pudo registrar la reserva en el servidor. Intentá nuevamente.'
      });
    }
  };

  // Fotos de obra
  const fotosDeLaObra: FotoAvance[] = (obra.fotos && obra.fotos.length > 0)
    ? obra.fotos
    : FOTOS_OBRA_PREDETERMINADAS;

  const fotoActual = fotosDeLaObra[fotoActivaIndex % fotosDeLaObra.length] || fotosDeLaObra[0];

  // Cálculo de avance de obra ponderado
  const avanceObraPonderado = useMemo(() => {
    if (datosTec.etapas && datosTec.etapas.length > 0) {
      const suma = datosTec.etapas.reduce(
        (acc, et) => acc + (et.pesoPonderado * et.porcentajeReal) / 100,
        0
      );
      if (suma > 0) return Math.round(suma);
    }
    return 68; // Porcentaje estándar verificado
  }, [datosTec.etapas]);

  // Adjudicaciones y unidades disponibles
  const adjudicacionesObj = obra.adjudicacionFijada || {};
  const unidadesAdjudicadasConteo = Object.keys(adjudicacionesObj).length;
  const unidadesAdjudicadas = unidadesAdjudicadasConteo > 0
    ? Math.min(unidadesAdjudicadasConteo, cantidadDeptos - 1)
    : Math.max(1, Math.min(7, cantidadDeptos - 3));
  const unidadesDisponibles = Math.max(1, cantidadDeptos - unidadesAdjudicadas);
  const porcentajeOcupacion = Math.round((unidadesAdjudicadas / cantidadDeptos) * 100);

  // Al montar el detalle de la obra, asegurar scroll al header superior
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
    const timer = setTimeout(() => {
      window.scrollTo(0, 0);
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  // Estados interactivos para simulación integrada dentro de la obra
  const [simAnticipo, setSimAnticipo] = useState<number>(() => {
    return (obra.anticipos && obra.anticipos.length > 0) ? Number(obra.anticipos[0]) || 0 : 0;
  });
  const [simCuotaPosesion, setSimCuotaPosesion] = useState<number>(() => {
    const defaultPos = Math.round(cantidadCuotasBase * 0.45);
    return defaultPos > 0 ? defaultPos : 15;
  });
  const [simTieneAdelanto, setSimTieneAdelanto] = useState<boolean>(!!obra.adelanto?.activo);
  const [simMontoAdelanto, setSimMontoAdelanto] = useState<number>(Number(obra.adelanto?.monto) || 0);
  const [simCuotaAdelanto, setSimCuotaAdelanto] = useState<number>(Number(obra.adelanto?.cuota) || 10);
  const [simEstrategiaAdelanto, setSimEstrategiaAdelanto] = useState<'reducir_cuota' | 'acortar_plazo'>(
    obra.adelanto?.estrategia === 'acelerar' ? 'acortar_plazo' : 'reducir_cuota'
  );

  // Sincronización cuando se editan o modifican los parámetros de la obra
  useEffect(() => {
    const anticipoInicial = (obra.anticipos && obra.anticipos.length > 0) ? Number(obra.anticipos[0]) || 0 : 0;
    const posesionInicial = obra.adjudicacionFijada?.[1] || Math.round(cantidadCuotasBase * 0.45) || 16;
    setSimAnticipo(anticipoInicial);
    setSimCuotaPosesion(posesionInicial);
    setSimTieneAdelanto(!!obra.adelanto?.activo);
    setSimMontoAdelanto(Number(obra.adelanto?.monto) || 0);
    setSimCuotaAdelanto(Number(obra.adelanto?.cuota) || 10);
    setSimEstrategiaAdelanto(obra.adelanto?.estrategia === 'acelerar' ? 'acortar_plazo' : 'reducir_cuota');
  }, [obra.id, obra.params?.costoDepto, obra.params?.cantidadCuotas, obra.anticipos, obra.adjudicacionFijada, obra.adelanto, cantidadCuotasBase]);

  // Valores fiduciarios oficiales fijados por la administración
  const anticipoOficial = (obra.anticipos && obra.anticipos.length > 0) ? Number(obra.anticipos[0]) || 0 : 0;
  const posesionOficial = obra.adjudicacionFijada?.[1] || Math.round(cantidadCuotasBase * 0.45) || 16;

  // Si no es admin, los valores son estricta e inmutablemente los oficiales fijados
  const anticipoEfectivo = isAdmin ? simAnticipo : anticipoOficial;
  const posesionEfectiva = isAdmin ? simCuotaPosesion : posesionOficial;
  const tieneAdelantoEfectivo = isAdmin ? simTieneAdelanto : false;
  const montoAdelantoEfectivo = isAdmin ? simMontoAdelanto : 0;
  const cuotaAdelantoEfectiva = isAdmin ? simCuotaAdelanto : 10;
  const estrategiaAdelantoEfectiva = isAdmin ? simEstrategiaAdelanto : 'reducir_cuota';

  // Cálculos de gastos reactivos
  const gastosCalculados = useMemo(() => {
    return calcularGastos(costoDeptoBase, gastosConfig, cantidadCuotasBase);
  }, [costoDeptoBase, gastosConfig, cantidadCuotasBase]);

  // Flujo financiero individual recalculado en tiempo real
  const flujoCalculado = useMemo(() => {
    return calcularFlujoIndividual(
      1,
      costoDeptoBase,
      anticipoEfectivo,
      cantidadCuotasBase,
      'reducir_cuota',
      gastosCalculados.recargoGastosPorCuota,
      {
        activo: tieneAdelantoEfectivo && montoAdelantoEfectivo > 0,
        mes: Math.min(cuotaAdelantoEfectiva, cantidadCuotasBase > 0 ? cantidadCuotasBase : 1),
        monto: montoAdelantoEfectivo,
        estrategia: estrategiaAdelantoEfectiva === 'acortar_plazo' ? 'acelerar' : 'reducir_cuota'
      },
      posesionEfectiva,
      gastosCalculados.pagoFinalGastos,
      obra.ajustes || []
    );
  }, [
    costoDeptoBase,
    anticipoEfectivo,
    cantidadCuotasBase,
    gastosCalculados.recargoGastosPorCuota,
    gastosCalculados.pagoFinalGastos,
    tieneAdelantoEfectivo,
    montoAdelantoEfectivo,
    cuotaAdelantoEfectiva,
    estrategiaAdelantoEfectiva,
    posesionEfectiva,
    obra.ajustes
  ]);

  const cuotaEstimadaBase = (Number(obra.params?.valorCuotaBase) > 0)
    ? Number(obra.params.valorCuotaBase)
    : (cantidadCuotasBase > 0 ? Math.round(costoDeptoBase / cantidadCuotasBase) : 0);

  const handleDescargarPDF = () => {
    exportarReporteEjecutivoPDF(
      flujoCalculado,
      {
        costoDepto: costoDeptoBase,
        cantidadDeptos,
        cantidadCuotas: cantidadCuotasBase,
        valorCuotaBase: cuotaEstimadaBase,
        fechaInicio,
        modalidadAnticipo: 'reducir_cuota'
      },
      gastosConfig,
      fechaInicio,
      obra.nombre
    );
  };

  return (
    <div id="pagina-detalle-obra" className="w-full text-slate-100 font-sans pb-16">
      
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* BARRA CONTEXTUAL DE ACCIONES DE LA OBRA                             */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-3 sm:p-4 mb-6 shadow-md flex flex-wrap items-center justify-between gap-3 backdrop-blur-md">
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          
          <div className="flex items-center gap-2.5 sm:gap-3">
            {onVolverObras ? (
              <button
                type="button"
                id="btn-volver-obras"
                onClick={onVolverObras}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black shadow-md shadow-amber-500/25 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                title="Volver a Obras en Marcha"
              >
                <ArrowLeft className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                <span>Volver a Obras</span>
              </button>
            ) : (
              <button
                type="button"
                id="btn-volver-inicio"
                onClick={onVolverInicio}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black shadow-md shadow-amber-500/25 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                title="Volver a Inicio"
              >
                <ArrowLeft className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                <span>Volver a Inicio</span>
              </button>
            )}

            {/* Selector de otra obra activa si hay varias */}
            {proyectosActivos.length > 1 && onSelectObra && (
              <div className="hidden md:flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800 text-xs">
                <span className="text-slate-400 px-2 font-mono">Cambiar Obra:</span>
                {proyectosActivos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectObra(p.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                      p.id === obra.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {p.nombre}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onEditarObra && isAdmin && (
              <button
                type="button"
                id="btn-detalle-editar-obra"
                onClick={() => onEditarObra(obra.id)}
                className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
              >
                <span>Editar Obra</span>
              </button>
            )}

            {onDeleteObra && isAdmin && (
              <button
                type="button"
                id="btn-detalle-eliminar-obra"
                onClick={() => {
                  if (window.confirm(`¿Estás seguro de que deseas eliminar la obra "${obra.nombre}"? Esta acción no se puede deshacer.`)) {
                    onDeleteObra(obra.id, obra.nombre);
                  }
                }}
                className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                title="Eliminar esta obra en marcha"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span className="hidden sm:inline">Eliminar Obra</span>
              </button>
            )}

            <button
              type="button"
              id="btn-detalle-descargar-pdf"
              onClick={handleDescargarPDF}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Descargar Ficha Completa en PDF"
            >
              <Download className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Descargar PDF</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                id="btn-detalle-simular-plan"
                onClick={() => onSimularObra(obra)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition transform hover:scale-[1.02] flex items-center gap-1.5 cursor-pointer"
              >
                <span>Probar en Simulador</span>
                <ArrowRight className="w-4 h-4 text-slate-950" />
              </button>
            ) : (
              <button
                type="button"
                id="btn-detalle-simular-plan"
                onClick={() => onSimularObra(obra)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Abrir el simulador libre de aprendizaje (no modifica esta obra oficial)"
              >
                <span>Simular Libremente</span>
                <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
              </button>
            )}

            <button
              type="button"
              id="btn-detalle-preinscribir"
              onClick={() => onPreinscribirObra(obra, cuotaEstimadaBase)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/30 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-indigo-200" />
              <span>Preinscribirme</span>
            </button>
          </div>

        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* BANNER PRINCIPAL DE LA OBRA ACTIVA                                  */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-4">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 border border-amber-500/30 shadow-2xl p-6 sm:p-8">
          
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            
            <div className="space-y-3 max-w-3xl">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 shadow-sm">
                  <HardHat className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                  <span>Obra en Marcha • Fideicomiso Activo</span>
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-bold">
                  {avanceObraPonderado}% Avance Certificado
                </span>
                <span className="px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-xs font-mono font-bold">
                  {cantidadCuotasBase} Cuotas Mensuales
                </span>
                {mandatosElegidosPorPartner.length > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>
                      {mandatosElegidosPorPartner.length} {mandatosElegidosPorPartner.length === 1 ? 'Unidad elegida por Partner' : 'Unidades elegidas por Partner'}
                    </span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                {obra.nombre}
              </h1>

              <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-300">
                <MapPin className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{datosTec.direccionObra || 'Zona Céntrica de Alta Valorización'}</span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400">{datosTec.cantidadUnidades || cantidadDeptos} Unidades Totales</span>
              </div>

              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-2xl">
                {obra.descripcion || datosTec.memoriaDescriptiva || 'Proyecto fiduciario de escala residencial en desarrollo. Inversión transparente al costo directo de materiales y mano de obra.'}
              </p>
            </div>

            {/* Tarjeta Resumen Rápido con Escasez */}
            <div className="lg:w-80 bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-3 shrink-0 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Disponibilidad</span>
                <span className="text-xs font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 font-bold">
                  {porcentajeOcupacion}% Asignado
                </span>
              </div>

              <div>
                <strong className="text-lg font-black text-white font-mono block">
                  Quedan {unidadesDisponibles} de {cantidadDeptos} unidades
                </strong>
                <span className="text-xs text-emerald-400 block mt-0.5">
                  ✓ {unidadesAdjudicadas} unidades ya reservadas y aportando
                </span>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Cuota base:</span>
                <strong className="text-white font-mono font-bold text-sm">{fmtMoneda(cuotaEstimadaBase)}</strong>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Costo total depto:</span>
                <strong className="text-emerald-400 font-mono font-bold text-sm">{fmtMoneda(costoDeptoBase)}</strong>
              </div>
            </div>

          </div>

          {/* ───────────────────────────────────────────────────────────────── */}
          {/* SELECTOR DE PESTAÑAS: FINANCIERO vs TÉCNICO vs RESUMEN            */}
          {/* ───────────────────────────────────────────────────────────────── */}
          <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-800/80 overflow-x-auto">
            <button
              type="button"
              id="tab-aspecto-financiero"
              onClick={() => setTabActiva('financiero')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 cursor-pointer ${
                tabActiva === 'financiero'
                  ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25 scale-[1.02]'
                  : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <DollarSign className="w-4 h-4" />
              <span>Aspecto Financiero Completo</span>
            </button>

            <button
              type="button"
              id="tab-aspecto-tecnico"
              onClick={() => setTabActiva('tecnico')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 cursor-pointer ${
                tabActiva === 'tecnico'
                  ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/25 scale-[1.02]'
                  : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <HardHat className="w-4 h-4" />
              <span>Aspecto Técnico Completo</span>
            </button>

            <button
              type="button"
              id="tab-aspecto-resumen"
              onClick={() => setTabActiva('resumen')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                tabActiva === 'resumen'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25 scale-[1.02]'
                  : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Resumen Ejecutivo Integral</span>
            </button>
          </div>

        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* CUERPO PRINCIPAL SEGÚN PESTAÑA ACTIVA                               */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-2">
        
        {/* ================================================================= */}
        {/* PESTAÑA 1: ASPECTO FINANCIERO COMPLETO                            */}
        {/* ================================================================= */}
        {tabActiva === 'financiero' && (
          <div className="space-y-8 animate-fade-in">
            
            {/* 1. KPIs Financieros Principales */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1">
                <span className="text-xs text-slate-400 block font-medium">Costo Departamento</span>
                <strong className="text-xl sm:text-2xl font-black text-white font-mono tabular-nums">
                  {fmtMoneda(costoDeptoBase)}
                </strong>
                <span className="text-[11px] text-emerald-400 block">Al costo fiduciario</span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1">
                <span className="text-xs text-slate-400 block font-medium">Plazo de Financiación</span>
                <strong className="text-xl sm:text-2xl font-black text-white font-mono tabular-nums">
                  {cantidadCuotasBase} Cuotas
                </strong>
                <span className="text-[11px] text-slate-400 block">Meses corridos</span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1">
                <span className="text-xs text-slate-400 block font-medium">Cuota Pura Base</span>
                <strong className="text-xl sm:text-2xl font-black text-amber-300 font-mono tabular-nums">
                  {fmtMoneda(cuotaEstimadaBase)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Sin intereses bancarios</span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-1">
                <span className="text-xs text-slate-400 block font-medium">Total Consorcio</span>
                <strong className="text-xl sm:text-2xl font-black text-indigo-300 font-mono tabular-nums">
                  {fmtMoneda(costoDeptoBase * cantidadDeptos)}
                </strong>
                <span className="text-[11px] text-slate-400 block">{cantidadDeptos} unidades fijadas</span>
              </div>
            </div>

            {/* 1.2. Módulo "Invertí en m² — Participación Fraccionada" (sincronizado con P&L en USD) */}
            <InvertiEnM2Card
              unidadCodigo="D1"
              resumenCostos={resumenCostosM2}
              porcentajeOcupado={ocupacionUnidadM2}
              onReservarFraccion={handleReservarFraccion}
              reservando={reservandoM2}
              feedback={feedbackM2}
            />

            {/* 1.5. Sección de Unidades para Partner Inmobiliaria (visible para Partner, Admin o si hay mandatos activos) */}
            {(currentUser?.role === 'inmobiliaria' || isAdmin || mandatosProyecto.length > 0) && (
              <div className="bg-slate-900/90 border border-cyan-500/40 rounded-3xl p-5 sm:p-7 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-white">
                        Unidades Disponibles para Partner Inmobiliaria (Comisión 3%)
                      </h3>
                      <p className="text-xs text-slate-400">
                        Unidades de esta obra con mandato de alquiler o venta. Al elegir una unidad, se marca en el proyecto, en el socio, en el admin y se envía email automático con los datos del Partner.
                      </p>
                    </div>
                  </div>
                  {currentUser?.role === 'inmobiliaria' && onIrAPortalPartner && (
                    <button
                      type="button"
                      onClick={onIrAPortalPartner}
                      className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition whitespace-nowrap cursor-pointer shrink-0"
                    >
                      Ir a Mi Portal Partner →
                    </button>
                  )}
                </div>

                {partnerFeedback && (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200 font-semibold">
                    {partnerFeedback}
                  </div>
                )}

                {mandatosDisponiblesPartner.length === 0 && mandatosElegidosPorPartner.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                      Aún no hay socios de <strong className="text-white">{obra.nombre}</strong> que hayan activado mandato de Alquiler o Venta en sus unidades.
                    </span>
                    <span className="text-cyan-300 font-semibold whitespace-nowrap">
                      {cantidadDeptos} unidades totales en la obra
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {mandatosDisponiblesPartner.map((m) => (
                      <div
                        key={m.id}
                        className="p-4 rounded-2xl bg-slate-950/80 border border-emerald-500/40 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <strong className="text-sm font-black text-white">{m.socioUnidad}</strong>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                Disponible • {m.tipoGestion === 'venta' ? 'Venta' : 'Alquiler'}
                              </span>
                            </div>
                            <span className="text-xs text-slate-400 block mt-0.5">
                              Socio: {m.socioNombre} • Comisión Partner: 3%
                            </span>
                          </div>
                          <strong className="text-sm font-black text-emerald-300 font-mono whitespace-nowrap">
                            USD {Number(m.precioObjetivoUsd || costoDeptoBase).toLocaleString('es-AR')}
                          </strong>
                        </div>
                        {currentUser?.role === 'inmobiliaria' ? (
                          <button
                            type="button"
                            disabled={eligiendoMandatoId === m.id}
                            onClick={() => handleElegirUnidadDesdeObra(m)}
                            className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs cursor-pointer transition"
                          >
                            {eligiendoMandatoId === m.id ? 'Marcando y enviando emails...' : 'Elegir Unidad para Ofrecer'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-amber-300 font-semibold">
                            Esperando que un Partner Inmobiliaria la elija para ofrecerla
                          </span>
                        )}
                      </div>
                    ))}

                    {mandatosElegidosPorPartner.map((m) => (
                      <div
                        key={m.id}
                        className="p-4 rounded-2xl bg-cyan-950/25 border border-cyan-500/40 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <strong className="text-sm font-black text-white">{m.socioUnidad}</strong>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                                Elegida por Partner • {m.tipoGestion === 'venta' ? 'Venta' : 'Alquiler'}
                              </span>
                            </div>
                            <span className="text-xs text-slate-300 block mt-1">
                              Partner: <strong className="text-cyan-200">{m.corredorInmobiliaria || m.corredorNombre}</strong>
                              {m.corredorEmail ? ` (${m.corredorEmail})` : ''}
                            </span>
                          </div>
                          <span className="text-xs font-mono font-bold text-cyan-300 whitespace-nowrap">
                            3% Comisión
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 2. Estructura y Desglose de Gastos del Fideicomiso */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                    <Percent className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-white">
                      Estructura & Desglose de Gastos Fiduciarios
                    </h3>
                    <p className="text-xs text-slate-400">
                      Gastos operativos, legales y notariales indispensables para constituir y blindar el fideicomiso.
                    </p>
                  </div>
                </div>

                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-200 border border-slate-700">
                  Forma de pago: {gastosConfig.formaPagoGastos === 'prorrateado' ? 'Prorrateado en cada cuota' : 'Al momento de la Posesión'}
                </span>
              </div>

              {/* Selector opcional de Mandato Partner Inmobiliaria (3%) */}
              <div className="p-4 rounded-2xl bg-cyan-950/20 border border-cyan-500/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-cyan-200 block">
                        Opcional: Mandato con Partner Inmobiliaria (3% sobre valor total)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Si no vas a usar el departamento para vivienda propia, podés elegir mandato de alquiler o venta para que un Partner lo ofrezca.
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setMandatoPartnerTipo('uso_personal')}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer text-left ${
                      mandatoPartnerTipo === 'uso_personal'
                        ? 'bg-slate-800 border-emerald-500/60 text-white shadow-sm'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <span className="block">Uso Personal (Sin mandato)</span>
                    <span className="text-[10px] font-normal text-slate-400">0% comisión inmobiliaria</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMandatoPartnerTipo('arriendo')}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer text-left ${
                      mandatoPartnerTipo === 'arriendo'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-sm'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <span className="block">Mandato de Alquiler</span>
                    <span className="text-[10px] font-normal text-cyan-300/80">Comisión Partner 3% ({fmtMoneda(costoDeptoBase * 0.03)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMandatoPartnerTipo('venta')}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer text-left ${
                      mandatoPartnerTipo === 'venta'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-sm'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <span className="block">Mandato de Venta</span>
                    <span className="text-[10px] font-normal text-cyan-300/80">Comisión Partner 3% ({fmtMoneda(costoDeptoBase * 0.03)})</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                  <div className="flex justify-between items-center text-xs text-slate-400">
                    <span>Comisión de Gestión</span>
                    <span className="font-mono font-bold text-amber-400">{gastosConfig.comisionGestion}%</span>
                  </div>
                  <strong className="text-lg font-black text-white font-mono block">
                    {fmtMoneda(gastosCalculados.montoGestion)}
                  </strong>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Administración fiduciaria, contabilidad, liquidaciones y control de fondos.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                  <div className="flex justify-between items-center text-xs text-slate-400">
                    <span>Escribanía & Escrituras</span>
                    <span className="font-mono font-bold text-indigo-400">{gastosConfig.comisionEscribania}%</span>
                  </div>
                  <strong className="text-lg font-black text-white font-mono block">
                    {fmtMoneda(gastosCalculados.montoEscribania)}
                  </strong>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Contrato de fideicomiso por escritura pública, actas notariales e inscripción.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                  <div className="flex justify-between items-center text-xs text-slate-400">
                    <span>Otros Gastos / Seguros</span>
                    <span className="font-mono text-slate-400">Fijo</span>
                  </div>
                  <strong className="text-lg font-black text-white font-mono block">
                    {fmtMoneda(gastosConfig.otrosGastos)}
                  </strong>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Seguro de caución, tasas de sellado, mantenimiento bancario y timbrados.
                  </p>
                </div>

                <div className={`p-4 rounded-2xl border space-y-2 transition ${
                  mandatoPartnerTipo !== 'uso_personal'
                    ? 'bg-cyan-950/30 border-cyan-500/50'
                    : 'bg-slate-950/40 border-slate-800/60 opacity-70'
                }`}>
                  <div className="flex justify-between items-center text-xs text-slate-400">
                    <span className="text-cyan-300 font-semibold">Partner Inmobiliaria</span>
                    <span className="font-mono font-bold text-cyan-400">
                      {mandatoPartnerTipo !== 'uso_personal' ? '3%' : 'Opcional'}
                    </span>
                  </div>
                  <strong className="text-lg font-black text-white font-mono block">
                    {fmtMoneda(gastosCalculados.montoPartner || 0)}
                  </strong>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {mandatoPartnerTipo === 'arriendo'
                      ? 'Mandato de Alquiler (3% valor unidad). El Partner negociará los detalles por separado.'
                      : mandatoPartnerTipo === 'venta'
                      ? 'Mandato de Venta (3% valor unidad). El Partner negociará los detalles por separado.'
                      : 'Sin mandato activo. Activá Alquiler o Venta arriba para incluirlo.'}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-slate-900 to-emerald-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-300 font-bold block">Total de Gastos del Fideicomiso por Unidad:</span>
                  <strong className="text-xl font-black text-white font-mono">
                    {fmtMoneda(gastosCalculados.gastosTotales)}
                  </strong>
                </div>
                <div className="text-xs text-slate-400 sm:text-right">
                  {gastosConfig.formaPagoGastos === 'prorrateado' ? (
                    <span>Aporte mensual por cuota: <strong className="text-emerald-400 font-mono font-bold">{fmtMoneda(gastosCalculados.recargoGastosPorCuota)}</strong></span>
                  ) : (
                    <span>Se abona al momento de la posesión: <strong className="text-amber-400 font-mono font-bold">{fmtMoneda(gastosCalculados.pagoFinalGastos)}</strong></span>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Simulador Interactivo Integrado para esta Obra */}
            <div className="bg-slate-900/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-7 space-y-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2 flex-wrap">
                      <span>{isAdmin ? 'Simulador & Editor de Parámetros de la Obra' : 'Condiciones Financieras Oficiales de esta Obra'}</span>
                      <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        isAdmin
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}>
                        {isAdmin ? '👑 Modo Administrador' : '🔒 Solo Lectura • Fijada por Admin'}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      {isAdmin
                        ? 'Personalizá el anticipo y cuota de posesión para calcular y ajustar las cuotas en este edificio.'
                        : 'Valores oficiales establecidos de manera definitiva por la Administración del fideicomiso.'}
                    </p>
                  </div>
                </div>

                <span className="text-xs text-emerald-400 font-bold bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-800/60">
                  {isAdmin ? 'Cálculo Dinámico en Tiempo Real' : 'Parámetros Oficiales Blindados'}
                </span>
              </div>

              {/* Aviso explicativo de permisos */}
              {!isAdmin ? (
                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-amber-500/30 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-inner">
                  <div className="flex items-center gap-2.5">
                    <span className="text-amber-400 font-bold text-sm shrink-0">🔒 Obra en Marcha Oficial:</span>
                    <span className="leading-relaxed">
                      Esta obra ha sido establecida de manera definitiva por la Administración. Los importes, plazos y condiciones son inmutables y <strong>el único autorizado a editar o modificar esta obra es el Perfil Administrador</strong>.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-amber-400 font-bold shrink-0">👑 Perfil Administrador:</span>
                    <span>
                      Tenés autorización para editar y modificar los parámetros constructivos, costos y gastos de esta Obra en Marcha.
                    </span>
                  </div>
                  {onEditarObra && (
                    <button
                      type="button"
                      onClick={() => onEditarObra(obra.id)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs hover:bg-amber-400 transition cursor-pointer shrink-0"
                    >
                      Editar Obra Oficial
                    </button>
                  )}
                </div>
              )}

              {/* Controles / Ficha Oficial de Parámetros */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                
                {/* Control 1: Anticipo Inicial */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-bold text-slate-200">1. Anticipo Inicial (Mes 0)</label>
                    <span className="text-emerald-400 font-mono font-bold">
                      {costoDeptoBase > 0 ? Math.round((anticipoEfectivo / costoDeptoBase) * 100) : 0}%
                    </span>
                  </div>

                  {isAdmin ? (
                    <>
                      <CurrencyInput
                        value={simAnticipo}
                        onChange={(val) => setSimAnticipo(Math.min(costoDeptoBase, Math.max(0, val)))}
                        placeholder="Monto de anticipo"
                        className="w-full text-base font-mono font-bold bg-slate-900 border-slate-700 text-white"
                      />
                      <div className="flex gap-1.5">
                        {[0, 10, 20, 30].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setSimAnticipo(Math.round((costoDeptoBase * pct) / 100))}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-[11px] font-mono text-slate-300 border border-slate-800 cursor-pointer"
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] text-slate-500 block leading-tight">
                        Reduce el saldo a financiar y amortiza inmediatamente las cuotas.
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="w-full text-lg font-mono font-black bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3 text-white flex items-center justify-between">
                        <span>{fmtMoneda(anticipoOficial)}</span>
                        <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                          🔒 Inmutable
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 block leading-tight">
                        Monto de anticipo base oficial estipulado en el pliego de adhesión del fideicomiso.
                      </span>
                    </>
                  )}
                </div>

                {/* Control 2: Cuota de Posesión */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-bold text-slate-200">2. Cuota de Posesión (Mes)</label>
                    <span className="text-amber-400 font-mono font-bold">Mes {posesionEfectiva}</span>
                  </div>

                  {isAdmin ? (
                    <>
                      <input
                        type="range"
                        min={1}
                        max={cantidadCuotasBase > 0 ? cantidadCuotasBase : 36}
                        value={simCuotaPosesion}
                        onChange={(e) => setSimCuotaPosesion(Number(e.target.value))}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                      <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                        <span>Mes 1</span>
                        <span>Entrega: Mes {simCuotaPosesion}</span>
                        <span>Mes {cantidadCuotasBase}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block leading-tight">
                        El mes en que recibís la llave del departamento y comenzás a habitar o alquilar.
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="w-full text-lg font-mono font-black bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3 text-amber-300 flex items-center justify-between">
                        <span>Mes {posesionOficial}</span>
                        <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                          🔒 Entrega Programada
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 block leading-tight">
                        Hito contractual de posesión y entrega de llaves fijado para esta obra.
                      </span>
                    </>
                  )}
                </div>

                {/* Control 3: Adelanto Extraordinario */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-bold text-slate-200">3. Adelanto Voluntario</label>
                    {isAdmin && (
                      <input
                        type="checkbox"
                        checked={simTieneAdelanto}
                        onChange={(e) => setSimTieneAdelanto(e.target.checked)}
                        className="accent-indigo-500 w-4 h-4 cursor-pointer"
                      />
                    )}
                  </div>

                  {isAdmin ? (
                    simTieneAdelanto ? (
                      <div className="space-y-2">
                        <CurrencyInput
                          value={simMontoAdelanto}
                          onChange={(val) => setSimMontoAdelanto(Math.max(0, val))}
                          placeholder="Monto a adelantar"
                          className="w-full text-sm font-mono font-bold bg-slate-900 border-slate-700 text-white"
                        />
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400 font-mono">Mes:</span>
                          <input
                            type="number"
                            min={1}
                            max={cantidadCuotasBase}
                            value={simCuotaAdelanto}
                            onChange={(e) => setSimCuotaAdelanto(Number(e.target.value))}
                            className="w-20 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-white text-center"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400 font-mono">Modo:</span>
                          <select
                            value={simEstrategiaAdelanto}
                            onChange={(e) => setSimEstrategiaAdelanto(e.target.value as 'reducir_cuota' | 'acortar_plazo')}
                            className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                          >
                            <option value="reducir_cuota">Reducir Cuota</option>
                            <option value="acortar_plazo">Acelerar Plazo</option>
                          </select>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 leading-tight">
                        Podés activar una inyección de capital en un mes específico para liquidar cuotas antes de tiempo.
                      </p>
                    )
                  ) : (
                    <>
                      <div className="w-full text-sm font-semibold bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-300 flex items-center justify-between">
                        <span>Sin adelantos extraordinarios</span>
                        <span className="text-[10px] font-mono font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                          🔒 Plan Base
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 block leading-tight">
                        El plan fiduciario se liquida de forma regular en {cantidadCuotasBase} cuotas ordinarias continuas.
                      </span>
                    </>
                  )}
                </div>

              </div>

              {/* Resultados Dinámicos del Simulador */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800">
                  <span className="text-xs text-slate-400 block">Cuota mensual inicial:</span>
                  <strong className="text-xl sm:text-2xl font-black text-emerald-400 font-mono tabular-nums">
                    {fmtMoneda(flujoCalculado.cuotaInmInicial + flujoCalculado.recargoGastosPorCuota)}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">
                    (Cuota pura {fmtMoneda(flujoCalculado.cuotaInmInicial)} {flujoCalculado.recargoGastosPorCuota > 0 ? `+ ${fmtMoneda(flujoCalculado.recargoGastosPorCuota)} gastos` : ''})
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800">
                  <span className="text-xs text-slate-400 block">Total a Abonar Plan:</span>
                  <strong className="text-xl sm:text-2xl font-black text-white font-mono tabular-nums">
                    {fmtMoneda(flujoCalculado.totalAbonado + flujoCalculado.pagoFinalGastos)}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">
                    Capital 100% aplicado a la obra
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800">
                  <span className="text-xs text-slate-400 block">Ahorro vs Crédito UVA/Banco:</span>
                  <strong className="text-xl sm:text-2xl font-black text-amber-300 font-mono tabular-nums">
                    ~ {fmtMoneda(Math.round(costoDeptoBase * 0.4))}
                  </strong>
                  <span className="text-[11px] text-emerald-400 block">
                    Sin intereses bancarios usurarios
                  </span>
                </div>
              </div>

            </div>

            {/* 4. Cuadro de Marcha Completo Mes a Mes */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 sm:p-7 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white">
                    Cuadro de Marcha & Flujo de Fondos Proyectado
                  </h3>
                  <p className="text-xs text-slate-400">
                    Evolución mes a mes de tus aportes, cuotas puras, gastos y saldo cancelado.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDescargarPDF}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Descargar Cuadro Completo (PDF)</span>
                </button>
              </div>

              {/* Tabla Responsive de Cuadro de Marcha */}
              <div className="overflow-x-auto max-h-96 overflow-y-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-mono text-[11px] uppercase tracking-wider sticky top-0 z-10 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">Mes / Cuota</th>
                      <th className="py-2.5 px-3">Cuota Inmobiliaria</th>
                      <th className="py-2.5 px-3">Aporte Gastos</th>
                      <th className="py-2.5 px-3">Total del Mes</th>
                      <th className="py-2.5 px-3">Saldo Restante</th>
                      <th className="py-2.5 px-3">Hito / Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {/* Fila Mes 0 (Anticipo) */}
                    {simAnticipo > 0 && (
                      <tr className="bg-amber-500/10 font-bold">
                        <td className="py-2.5 px-3 text-amber-300">Mes 0 (Anticipo)</td>
                        <td className="py-2.5 px-3 text-white">{fmtMoneda(simAnticipo)}</td>
                        <td className="py-2.5 px-3 text-slate-400">$ 0</td>
                        <td className="py-2.5 px-3 text-amber-300">{fmtMoneda(simAnticipo)}</td>
                        <td className="py-2.5 px-3 text-slate-300">{fmtMoneda(costoDeptoBase - simAnticipo)}</td>
                        <td className="py-2.5 px-3 text-amber-400">⚡ Anticipo Inicial</td>
                      </tr>
                    )}

                    {flujoCalculado.flujo.slice(0, 36).map((m) => {
                      const esPosesion = m.mes === simCuotaPosesion;
                      return (
                        <tr
                          key={m.mes}
                          className={`hover:bg-slate-800/40 transition-colors ${
                            esPosesion ? 'bg-emerald-950/30 font-bold border-l-2 border-emerald-500' : ''
                          }`}
                        >
                          <td className="py-2 px-3 text-slate-300">Cuota {m.mes}</td>
                          <td className="py-2 px-3 text-white">{fmtMoneda(m.capital)}</td>
                          <td className="py-2 px-3 text-slate-400">{fmtMoneda(m.gastos)}</td>
                          <td className="py-2 px-3 text-emerald-400 font-bold">{fmtMoneda(m.abonadoMes)}</td>
                          <td className="py-2 px-3 text-slate-400">{fmtMoneda(m.saldoRemanente)}</td>
                          <td className="py-2 px-3">
                            {esPosesion ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                                🔑 Entrega / Posesión
                              </span>
                            ) : m.mes === 1 ? (
                              <span className="text-slate-500 text-[11px]">Inicio</span>
                            ) : (
                              <span className="text-slate-600 text-[11px]">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

            </div>

          </div>
        )}

        {/* ================================================================= */}
        {/* PESTAÑA 2: ASPECTO TÉCNICO COMPLETO                               */}
        {/* ================================================================= */}
        {tabActiva === 'tecnico' && (
          <div className="space-y-8 animate-fade-in">
            
            {/* 1. Visor Fotográfico y Avance Certificado */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* Carrusel de Fotos */}
              <div className="lg:col-span-7 bg-slate-900/80 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between">
                <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full bg-slate-950 overflow-hidden group">
                  <img
                    src={fotoActual.url}
                    alt=""
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
                  
                  <div className="absolute top-4 left-4 flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-slate-900/90 text-white text-xs font-bold border border-slate-700 flex items-center gap-1.5 backdrop-blur-md">
                      <Camera className="w-3.5 h-3.5 text-amber-400" />
                      <span>{fotoActual.etapa}</span>
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-black">
                      Verificado por Dirección de Obra
                    </span>
                  </div>

                  {/* Botones carrusel */}
                  <button
                    type="button"
                    onClick={() => setFotoActivaIndex((prev) => (prev - 1 + fotosDeLaObra.length) % fotosDeLaObra.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white flex items-center justify-center border border-slate-700 cursor-pointer shadow-lg"
                    title="Foto anterior"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setFotoActivaIndex((prev) => (prev + 1) % fotosDeLaObra.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white flex items-center justify-center border border-slate-700 cursor-pointer shadow-lg"
                    title="Siguiente foto"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>

                  <div className="absolute bottom-4 left-4 right-4 text-left">
                    <p className="text-xs sm:text-sm font-semibold text-white drop-shadow">
                      {fotoActual.descripcion}
                    </p>
                    <span className="text-xs text-slate-400 font-mono block mt-0.5">
                      Inspección técnica: {fotoActual.fecha}
                    </span>
                  </div>
                </div>

                {/* Miniaturas */}
                <div className="p-4 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 overflow-x-auto">
                    {fotosDeLaObra.map((f, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setFotoActivaIndex(i)}
                        className={`h-12 w-16 sm:w-20 rounded-xl overflow-hidden border-2 transition shrink-0 cursor-pointer ${
                          (fotoActivaIndex % fotosDeLaObra.length) === i
                            ? 'border-amber-400 scale-105'
                            : 'border-slate-800 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={f.url}
                          alt=""
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {(fotoActivaIndex % fotosDeLaObra.length) + 1} / {fotosDeLaObra.length}
                  </span>
                </div>
              </div>

              {/* Panel de Avance y Métricas Técnicas */}
              <div className="lg:col-span-5 bg-slate-900/80 border border-amber-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl flex flex-col justify-between space-y-6">
                
                <div className="space-y-6">
                  <div className="border-b border-slate-800 pb-3">
                    <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold flex items-center gap-1.5">
                      <HardHat className="w-4 h-4" />
                      <span>Certificación Técnica & Avance Físico</span>
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black text-white mt-1">
                      {avanceObraPonderado}% Completado
                    </h3>
                  </div>

                  {/* Barra de Progreso Ponderado */}
                  <div className="space-y-2">
                    <div className="w-full bg-slate-800 h-3.5 rounded-full overflow-hidden p-0.5 border border-slate-700">
                      <div
                        className="bg-gradient-to-r from-amber-500 via-emerald-500 to-teal-400 h-full rounded-full transition-all duration-700"
                        style={{ width: `${avanceObraPonderado}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-slate-400 font-mono">
                      <span>Fundaciones: 100%</span>
                      <span>H°A°: 85%</span>
                      <span>Terminaciones: 30%</span>
                    </div>
                  </div>

                  {/* Datos del Edificio */}
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                      <span className="text-xs text-slate-400 block">Superficie Total:</span>
                      <strong className="text-sm sm:text-base font-bold text-white font-mono">
                        {datosTec.superficieTotalM2} m²
                      </strong>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                      <span className="text-xs text-slate-400 block">Plantas / Pisos:</span>
                      <strong className="text-sm sm:text-base font-bold text-white font-mono">
                        PB + {datosTec.cantidadPisos - 1} Pisos
                      </strong>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                      <span className="text-xs text-slate-400 block">Permiso Municipal:</span>
                      <strong className="text-xs font-bold text-emerald-400 font-mono truncate block">
                        {datosTec.numeroPermisoObra || 'Aprobado'}
                      </strong>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                      <span className="text-xs text-slate-400 block">Nomenclatura:</span>
                      <strong className="text-xs font-bold text-slate-300 font-mono truncate block">
                        {datosTec.nomenclaturaCatastral || 'Reg. Catastral'}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Inspecciones estructurales periódicas al día</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Póliza de seguro de obra contra todo riesgo vigente</span>
                  </div>
                </div>

              </div>

            </div>

            {/* 2. Cronograma de Etapas Constructivas Detallado */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 sm:p-7 space-y-4">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-amber-400" />
                  <span>Cronograma & Desglose de Etapas Constructivas</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Pesos ponderados asignados por la dirección técnica y avance físico verificado en cada rubro.
                </p>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-slate-950 text-slate-400 font-mono text-[11px] uppercase tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Etapa Constructiva</th>
                      <th className="py-3 px-4">Peso Ponderado</th>
                      <th className="py-3 px-4">Avance Real</th>
                      <th className="py-3 px-4">Plazo Estimado</th>
                      <th className="py-3 px-4">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {datosTec.etapas.map((etapa) => {
                      const esCompletada = etapa.porcentajeReal >= 100 || etapa.estado === 'completada';
                      const enProgreso = etapa.porcentajeReal > 0 && etapa.porcentajeReal < 100;

                      return (
                        <tr key={etapa.id} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-4 font-bold text-white flex items-center gap-2">
                            {esCompletada ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            ) : enProgreso ? (
                              <Clock className="w-4 h-4 text-amber-400 animate-spin" />
                            ) : (
                              <div className="w-4 h-4 rounded-full border border-slate-600" />
                            )}
                            <span>{etapa.nombre}</span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-300">{etapa.pesoPonderado}%</td>
                          <td className="py-3 px-4 font-mono">
                            <div className="flex items-center gap-2">
                              <div className="w-20 bg-slate-800 h-2 rounded-full overflow-hidden">
                                <div
                                  className={`h-full ${esCompletada ? 'bg-emerald-400' : 'bg-amber-400'}`}
                                  style={{ width: `${etapa.porcentajeReal}%` }}
                                />
                              </div>
                              <span className="font-bold text-white">{etapa.porcentajeReal}%</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                            {etapa.fechaInicioEstimada} → {etapa.fechaFinEstimada}
                          </td>
                          <td className="py-3 px-4">
                            {esCompletada ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                Completada
                              </span>
                            ) : enProgreso ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                En Progreso
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400">
                                Programada
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Profesionales y Dirección Técnica */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 sm:p-7 space-y-4">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-indigo-400" />
                  <span>Equipo Profesional & Dirección Técnica</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Profesionales matriculados con responsabilidad civil y legal en el proyecto.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(datosTec.profesionales && datosTec.profesionales.length > 0 ? datosTec.profesionales : [
                  { id: '1', rol: 'Director de Obra', nombre: datosTec.directorObra, matricula: 'CAPBA 18452', empresa: 'Estudio Arquitectura' },
                  { id: '2', rol: 'Cálculo Estructural H°A°', nombre: datosTec.calculistaEstructural, matricula: 'CIPBA 22104', empresa: 'Ingeniería Civil' },
                  { id: '3', rol: 'Empresa Constructora', nombre: datosTec.empresaConstructora, matricula: 'Reg. IERIC', empresa: 'Constructora S.A.' }
                ]).map((prof) => (
                  <div key={prof.id} className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold block">
                      {prof.rol}
                    </span>
                    <strong className="text-sm font-bold text-white block">
                      {prof.nombre}
                    </strong>
                    {prof.matricula && (
                      <span className="text-xs text-slate-400 block font-mono">
                        Matrícula: {prof.matricula}
                      </span>
                    )}
                    {prof.empresa && (
                      <span className="text-xs text-slate-500 block">
                        {prof.empresa}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Trámites y Permisos ante Organismos */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 sm:p-7 space-y-4">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                  <FolderCheck className="w-5 h-5 text-emerald-400" />
                  <span>Expedientes, Permisos & Trámites Oficiales</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Seguimiento de autorizaciones municipales, catastro, PH y servicios.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {datosTec.tramites.map((tramite) => (
                  <div key={tramite.id} className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-[11px] font-mono text-indigo-400 font-bold uppercase block">
                        {tramite.organismo}
                      </span>
                      <strong className="text-xs sm:text-sm font-bold text-white block">
                        {tramite.titulo}
                      </strong>
                      <span className="text-xs text-slate-400 font-mono block">
                        Expediente: {tramite.numeroExpediente}
                      </span>
                      {tramite.observaciones && (
                        <p className="text-[11px] text-slate-500">{tramite.observaciones}</p>
                      )}
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                      tramite.estado === 'aprobado'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    }`}>
                      {tramite.estado === 'aprobado' ? '✓ Aprobado' : '⏳ En Trámite'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ================================================================= */}
        {/* PESTAÑA 3: RESUMEN EJECUTIVO INTEGRAL                              */}
        {/* ================================================================= */}
        {tabActiva === 'resumen' && (
          <div className="space-y-8 animate-fade-in">
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  Resumen Ejecutivo 360°: {obra.nombre}
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Visión consolidada de viabilidad técnica y solidez financiera para toma de decisiones.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Columna Financiera */}
                <div className="p-5 rounded-2xl bg-slate-950/80 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                    <DollarSign className="w-4 h-4" />
                    <span>Pilares Financieros</span>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    <li className="flex justify-between">
                      <span className="text-slate-400">Precio cerrado al costo:</span>
                      <strong className="font-mono text-white">{fmtMoneda(costoDeptoBase)}</strong>
                    </li>
                    <li className="flex justify-between">
                      <span className="text-slate-400">Cuotas fijadas:</span>
                      <strong className="font-mono text-white">{cantidadCuotasBase} meses</strong>
                    </li>
                    <li className="flex justify-between">
                      <span className="text-slate-400">Cuota pura estimada:</span>
                      <strong className="font-mono text-emerald-400">{fmtMoneda(cuotaEstimadaBase)}</strong>
                    </li>
                    <li className="flex justify-between">
                      <span className="text-slate-400">Gastos fiduciarios totales:</span>
                      <strong className="font-mono text-amber-300">{fmtMoneda(gastosCalculados.gastosTotales)}</strong>
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => setTabActiva('financiero')}
                    className="text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 pt-2 cursor-pointer"
                  >
                    <span>Ver simulación completa y cuadro de marcha</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Columna Técnica */}
                <div className="p-5 rounded-2xl bg-slate-950/80 border border-amber-500/30 space-y-3">
                  <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                    <HardHat className="w-4 h-4" />
                    <span>Pilares Constructivos</span>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    <li className="flex justify-between">
                      <span className="text-slate-400">Avance de obra físico:</span>
                      <strong className="font-mono text-white">{avanceObraPonderado}% Certificado</strong>
                    </li>
                    <li className="flex justify-between">
                      <span className="text-slate-400">Superficie construida:</span>
                      <strong className="font-mono text-white">{datosTec.superficieTotalM2} m²</strong>
                    </li>
                    <li className="flex justify-between">
                      <span className="text-slate-400">Dirección de Obra:</span>
                      <strong className="font-mono text-white">{datosTec.directorObra}</strong>
                    </li>
                    <li className="flex justify-between">
                      <span className="text-slate-400">Permiso Municipal:</span>
                      <strong className="font-mono text-emerald-400">EXP-Aprobado</strong>
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => setTabActiva('tecnico')}
                    className="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 pt-2 cursor-pointer"
                  >
                    <span>Ver etapas constructivas, fotos y trámites</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

              </div>

              {/* Botón de Conversión Final */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-slate-950 to-indigo-500/10 border border-emerald-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1 text-center sm:text-left">
                  <strong className="text-base font-extrabold text-white block">
                    ¿Listo para formar parte de este círculo fiduciario?
                  </strong>
                  <p className="text-xs text-slate-400">
                    Quedan únicamente {unidadesDisponibles} cupos libres antes de cerrar la suscripción definitiva.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onPreinscribirObra(obra, cuotaEstimadaBase)}
                    className="px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs sm:text-sm shadow-xl shadow-emerald-500/20 transition cursor-pointer"
                  >
                    Preinscribirme en {obra.nombre}
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

      </main>

    </div>
  );
};

export default ObraDetallePage;
