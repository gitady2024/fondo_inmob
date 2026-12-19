import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  DollarSign,
  FileSpreadsheet,
  FileText,
  HardHat,
  Home,
  Key,
  Layers,
  MapPin,
  Printer,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  AlertCircle,
  Ban
} from 'lucide-react';
import type { FondoGuardado } from '../services/fondoService';
import { calcularFlujoIndividual, calcularGastos, fmtMoneda } from '../utils/calculations';
import { calcularMetricasDossier } from '../utils/dossierMetrics';
import { DossierShareButtons } from './DossierShareButtons';

interface DossierInversoresPageProps {
  proyectos?: FondoGuardado[];
  proyectoActivoId?: string;
  onVolverInicio: () => void;
  onStartSimulation: (proyecto?: FondoGuardado) => void;
  onOpenObraDetalle?: (obraId: string) => void;
  autoPrint?: boolean;
  onAutoPrintConsumed?: () => void;
}

const SECCIONES_INDICE = [
  { id: 'dossier-sec-1', num: '01', label: 'Portada Ejecutiva' },
  { id: 'dossier-sec-2', num: '02', label: 'Inverfondo vs. UVA' },
  { id: 'dossier-sec-3', num: '03', label: 'Fideicomiso al Costo' },
  { id: 'dossier-sec-4', num: '04', label: 'Condiciones (6)' },
  { id: 'dossier-sec-5', num: '05', label: 'Seguridad Jurídica' },
  { id: 'dossier-sec-6', num: '06', label: 'Portal Auditable' },
  { id: 'dossier-sec-7', num: '07', label: 'Proyecto Activo' },
  { id: 'dossier-sec-8', num: '08', label: 'Escenarios Inversión' },
  { id: 'dossier-sec-9', num: '09', label: 'Próximos Pasos' },
  { id: 'dossier-sec-10', num: '10', label: 'Disclaimer Legal' }
];

export const DossierInversoresPage: React.FC<DossierInversoresPageProps> = ({
  proyectos = [],
  proyectoActivoId,
  onVolverInicio,
  onStartSimulation,
  onOpenObraDetalle,
  autoPrint = false,
  onAutoPrintConsumed
}) => {
  const [seccionActiva, setSeccionActiva] = useState<string>('dossier-sec-1');

  useEffect(() => {
    if (!autoPrint) return;
    const timer = setTimeout(() => {
      window.print();
      onAutoPrintConsumed?.();
    }, 300);
    return () => clearTimeout(timer);
  }, [autoPrint, onAutoPrintConsumed]);

  // Scroll-spy automático para resaltar la sección visible en la barra izquierda al desplazarse
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setSeccionActiva(visible[0].target.id);
        }
      },
      { rootMargin: '-140px 0px -55% 0px', threshold: 0.05 }
    );
    SECCIONES_INDICE.forEach((sec) => {
      const el = document.getElementById(sec.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const proyectoFamily =
    proyectos.find((p) => p.nombre.toLowerCase().includes('family homes')) ||
    proyectos.find((p) => p.id === proyectoActivoId) ||
    proyectos[0];

  const costoDepto = proyectoFamily?.params?.costoDepto || 75000;
  const cantidadCuotas = proyectoFamily?.params?.cantidadCuotas || 36;
  const cantidadDeptos = proyectoFamily?.params?.cantidadDeptos || 10;
  const cuotaPuraBase = Math.round(costoDepto / Math.max(1, cantidadCuotas)) || 2083;
  const ubicacionProyecto =
    proyectoFamily?.datosTecnicos?.direccionObra ||
    'Av. Roque Sáenz Peña esq. 12 de Octubre, Santa Lucía';

  const etapas = proyectoFamily?.datosTecnicos?.etapas || [];
  const avanceCalculado =
    etapas.length > 0
      ? Math.round(etapas.reduce((acc, e) => acc + (e.porcentajeReal || 0), 0) / etapas.length)
      : 30;
  const avanceCertificado = avanceCalculado > 0 ? avanceCalculado : 30;

  const gastosProyecto = proyectoFamily
    ? calcularGastos(costoDepto, proyectoFamily.gastos, cantidadCuotas)
    : { recargoGastosPorCuota: 60, pagoFinalGastos: 600 };

  const flujoUnitario = calcularFlujoIndividual(
    1,
    costoDepto,
    10000,
    cantidadCuotas,
    'reducir_cuota',
    gastosProyecto.recargoGastosPorCuota || 60,
    { activo: false, mes: 1, monto: 0, estrategia: 'reducir_cuota' },
    Math.round(cantidadCuotas / 3),
    gastosProyecto.pagoFinalGastos || 600,
    []
  );

  const metricasInversor = calcularMetricasDossier({
    unidades: 2,
    costoUnitario: costoDepto,
    anticipoUnitario: 10000,
    cantidadCuotas,
    superficieTotalM2: proyectoFamily?.datosTecnicos?.superficieTotalM2 || 1250,
    cantidadDeptosProyecto: cantidadDeptos,
    flujoUnitario
  });

  const irASeccion = (id: string) => {
    setSeccionActiva(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div id="dossier-inversores-view" className="w-full text-slate-100 pb-16 print:pb-0">
      {/* BARRA SUPERIOR STICKY DE NAVEGACIÓN, COMPARTIR Y DESCARGA PDF */}
      <div className="sticky top-16 sm:top-[68px] z-30 mb-6 bg-slate-950/95 backdrop-blur-xl border border-slate-800 rounded-2xl p-3 sm:px-5 shadow-xl no-print print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onVolverInicio}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al Inicio</span>
            </button>
            <div className="hidden xl:flex items-center gap-2 text-xs text-slate-400">
              <FileText className="w-4 h-4 text-emerald-400" />
              <span className="font-bold text-white">Dossier Ejecutivo para Inversores</span>
              <span className="text-slate-600">•</span>
              <span>10 Secciones</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            <DossierShareButtons variant="inline" />

            <button
              type="button"
              id="btn-dossier-print-pdf"
              onClick={() => window.print()}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-lg shadow-emerald-600/25 cursor-pointer transition"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Descargar / Imprimir PDF</span>
              <span className="sm:hidden">PDF</span>
            </button>
          </div>
        </div>

        {/* Navegación rápida horizontal en mobile/tablet */}
        <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pt-2.5 mt-2.5 border-t border-slate-800/80 pb-1">
          {SECCIONES_INDICE.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => irASeccion(sec.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition border ${
                seccionActiva === sec.id
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {sec.num}. {sec.label}
            </button>
          ))}
        </div>
      </div>

      {/* LAYOUT PRINCIPAL: ÍNDICE LATERAL (DESKTOP) + 10 SECCIONES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Índice lateral sticky (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-36 bg-slate-900/80 border border-slate-800 rounded-3xl p-4 space-y-1.5 print:hidden">
          <div className="px-2 pb-2 mb-2 border-b border-slate-800">
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400">
              Índice del Dossier
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Inverfondo • Art. 1666 CCCN
            </div>
          </div>
          {SECCIONES_INDICE.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => irASeccion(sec.id)}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition ${
                seccionActiva === sec.id
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <span className="font-mono text-[10px] text-slate-500">{sec.num}</span>
              <span className="truncate">{sec.label}</span>
            </button>
          ))}
        </aside>

        {/* Contenedor de las 10 Secciones del Dossier */}
        <div className="lg:col-span-9 print:col-span-12 space-y-6 print:space-y-0">
          {/* ============================================================== */}
          {/* SECCIÓN 1: PORTADA                                             */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-1"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-10 space-y-6 relative overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Sección 01 • Dossier Oficial para Socios e Inversores</span>
              </span>
              <span className="text-xs font-mono text-slate-400">
                Inverfondo • Fideicomiso al Costo (Art. 1666 CCCN) • {new Date().toLocaleDateString('es-AR')}
              </span>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
                Dejá de alquilar plata al banco.{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">
                  Comprá Ladrillos.
                </span>
              </h1>
              <p className="text-sm sm:text-lg text-slate-300 leading-relaxed max-w-3xl">
                Ingresá al mercado inmobiliario al costo real de construcción con un anticipo desde{' '}
                <strong className="text-white">USD 10.000</strong>. Sin la trampa de la inflación UVA, sin intereses
                usureros y con la libertad jurídica de ceder o vender tu posición contractual cuando quieras.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Tasa Bancaria</div>
                <div className="text-lg font-extrabold text-emerald-400 mt-0.5">0% Interés</div>
                <div className="text-[11px] text-slate-400">Capital directo a obra</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Ingreso Base</div>
                <div className="text-lg font-extrabold text-amber-400 mt-0.5">USD 10.000</div>
                <div className="text-[11px] text-slate-400">Anticipo flexible</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Blindaje Legal</div>
                <div className="text-lg font-extrabold text-indigo-300 mt-0.5">Art. 1666 CCCN</div>
                <div className="text-[11px] text-slate-400">Patrimonio separado</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Obra Activa</div>
                <div className="text-lg font-extrabold text-white mt-0.5">{avanceCertificado}% Avance</div>
                <div className="text-[11px] text-slate-400">Family Homes La Lucía</div>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 2: COMPARATIVA FIDEICOMISO AL COSTO vs CRÉDITO UVA     */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-2"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                Sección 02 • Comparativa Financiera
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                ¿Por qué el Fideicomiso al Costo vence al Crédito UVA?
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Comparativa real entre un crédito bancario indexado y nuestro esquema de fideicomiso inmobiliario al costo (Arts. 1666–1707 CCCN).
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-4">Concepto</th>
                    <th className="py-3 px-4 text-emerald-400 font-bold bg-emerald-950/20 rounded-tl-xl">
                      Inverfondo (Inversión Fiduciaria Inmobiliaria)
                    </th>
                    <th className="py-3 px-4 text-rose-400 font-bold">Crédito Hipotecario UVA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  <tr>
                    <td className="py-3 px-4 font-semibold text-white">Tasa de Interés</td>
                    <td className="py-3 px-4 text-emerald-300 bg-emerald-950/20 font-semibold">
                      0% Tasa de Interés (Sin Usura)
                    </td>
                    <td className="py-3 px-4 text-rose-300">UVA + 5.5% a 8.5% anual en dólares</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-white">Ajuste de Capital</td>
                    <td className="py-3 px-4 text-emerald-300 bg-emerald-950/20">
                      Costo real de obra (CAC)
                    </td>
                    <td className="py-3 px-4 text-rose-300">Inflación IPC + Dólar bancario</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-white">Adjudicación & Posesión</td>
                    <td className="py-3 px-4 text-emerald-300 bg-emerald-950/20">
                      Por orden de cuota y sorteo/licitación
                    </td>
                    <td className="py-3 px-4 text-slate-400">Inmediata pero hipotecada a 20–30 años</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-white">Salida Anticipada</td>
                    <td className="py-3 px-4 text-emerald-300 bg-emerald-950/20 font-semibold">
                      Cesión de boleto CCCN sin penalización
                    </td>
                    <td className="py-3 px-4 text-rose-300">Cancelación forzosa con altas comisiones</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-white">Requisitos de Ingreso</td>
                    <td className="py-3 px-4 text-emerald-300 bg-emerald-950/20">
                      DNI y justificación de fondos
                    </td>
                    <td className="py-3 px-4 text-rose-300">Demostrar ingresos elevados en blanco</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 3: CÓMO FUNCIONA EL FIDEICOMISO AL COSTO (3 PASOS)     */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-3"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-400">
                Sección 03 • Mecánica Fiduciaria (Arts. 1666–1707 CCCN)
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                Cómo Funciona el Fideicomiso Inmobiliario al Costo
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Un patrimonio de afectación separado (Art. 1685 CCCN) donde cada aporte se destina exclusivamente a la obra y adjudicación de tu unidad.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-extrabold">
                  1
                </div>
                <h3 className="text-base font-bold text-white">Adhesión al Fideicomiso</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Elegís el proyecto activo, definís tu anticipo (desde USD 10.000 o integración prorrateada) y abonás tu cuota pura mensual al costo estricto de construcción.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-extrabold">
                  2
                </div>
                <h3 className="text-base font-bold text-white">Avance y Adjudicación</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  La obra avanza con el aporte colectivo auditado. Las unidades se adjudican por orden preestablecido, anticipo o licitación anticipada dentro del fideicomiso.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-extrabold">
                  3
                </div>
                <h3 className="text-base font-bold text-white">Posesión o Cesión</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Tomás posesión para habitar o alquilar tu departamento terminado, o vendés/cedés tu posición contractual en el mercado capturando toda la plusvalía de obra.
                </p>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 4: CONDICIONES DE ADHESIÓN Y OPERATORIA (6 CARDS)      */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-4"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
                Sección 04 • Reglas Claras
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                Condiciones de Adhesión y Operatoria
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Las 6 reglas esenciales establecidas formalmente en el contrato marco de fideicomiso al costo.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <DollarSign className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Moneda de Pago (USD / CAC)</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  La integración de anticipos y cuotas se realiza en <strong>dólares estadounidenses (USD)</strong> con referencia al costo real de obra (CAC), preservando el poder de compra de materiales.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <FileText className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Documentación Requerida</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Para suscribir se solicita: <strong>DNI o CUIT del titular</strong>, <strong>constancia de domicilio</strong> actualizada, condición fiscal y <strong>garantía</strong> para perfeccionar el contrato.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
                  <Ban className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Permuta de Vehículos</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Por el momento <strong>no se aceptan permutas de vehículos</strong> ni rodados como medio de pago directo de obra; todos los aportes se integran en flujo líquido para construcción.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <AlertCircle className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Mora o Retraso</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Ante atrasos en las cuotas se aplica estrictamente la <strong>prima de retraso prevista en el contrato</strong>, resguardando el flujo financiero y ritmo de avance de toda la obra.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Home className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Terminaciones de Obra</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Las terminaciones, artefactos y especificaciones constructivas responden a la <strong>memoria técnica certificada del contrato</strong>, asegurando el estándar comprometido.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400">
                  <Key className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Posesión y Escrituración</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Pueden <strong>integrarse al momento de la entrega o prorratearse entre las cuotas</strong> según la modalidad definida expresamente en el contrato inicial de adhesión.
                </p>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 5: SEGURIDAD JURÍDICA ABSOLUTA                         */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-5"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-400">
                Sección 05 • Marco Legal CCCN
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                Seguridad Jurídica Absoluta
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Tu inversión está protegida por normas expresas del Código Civil y Comercial de la Nación Argentina.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-slate-950/60 border border-indigo-500/30 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-400">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-indigo-300">Patrimonio Separado</div>
                    <h3 className="text-base font-extrabold text-white">Fideicomiso (Art. 1666 CCCN)</h3>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Los bienes fideicomitidos y los aportes de los socios constituyen un <strong>patrimonio de afectación separado e inembargable</strong> (Arts. 1666 y 1685 CCCN), blindado frente a acreedores particulares de la desarrolladora o del administrador.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-emerald-500/30 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                    <Scale className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-emerald-300">Liquidez Sin Penalidad</div>
                    <h3 className="text-base font-extrabold text-white">Cesión Contractual (Art. 1614 CCCN)</h3>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Podés transferir o vender tu <strong>posición contractual (Art. 1614 CCCN)</strong> en cualquier etapa del proyecto a otro socio o inversor externo, recuperando el capital integrado más la plusvalía acumulada sin comisiones bancarias ni multas de cancelación.
                </p>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 6: PORTAL DEL SOCIO 100% AUDITABLE                     */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-6"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                Sección 06 • Control Digital 24/7
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                Portal del Socio 100% Auditable
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Trazabilidad financiera, documental y de obra en tiempo real para socios aportantes e inversores externos.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Simulador en Tiempo Real</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Modelá anticipos, adelantamiento de cuotas, fecha estimada de posesión y compará impacto por reducción de cuota o acortamiento de plazo antes de suscribir.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-400">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Estado de Cuenta PDF / Excel</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Descargá tu cuenta corriente individual completa en PDF o CSV/Excel, cargá comprobantes y recibí recibos provisorios y facturas oficiales con trazabilidad inmediata.
                </p>
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-400">
                  <HardHat className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">Legajo Técnico y Avance</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Consultá planos, memoria descriptiva, permisos municipales, avance físico certificado por etapa y canal directo de mensajería con Dirección Técnica y Administración.
                </p>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 7: PROYECTO ACTIVO - FAMILY HOMES LA LUCÍA             */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-7"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-amber-500/30 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-extrabold uppercase">
                  <HardHat className="w-3.5 h-3.5" />
                  <span>Sección 07 • Obra en Marcha Activa</span>
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white pt-1">
                  {proyectoFamily?.nombre || 'Family Homes La Lucía (36 meses)'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{ubicacionProyecto}</span>
                </p>
              </div>

              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                Quedan 1 de {cantidadDeptos} cupos
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Avance Certificado</div>
                <div className="text-xl font-extrabold text-emerald-400 mt-0.5">{avanceCertificado}%</div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${avanceCertificado}%` }} />
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Valor Unidad Costo</div>
                <div className="text-xl font-extrabold text-white mt-0.5">{fmtMoneda(costoDepto)}</div>
                <div className="text-[11px] text-slate-400">Dólares estadounidenses</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Plazo del Fondo</div>
                <div className="text-xl font-extrabold text-white mt-0.5">{cantidadCuotas} cuotas</div>
                <div className="text-[11px] text-slate-400">Integración mensual</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <div className="text-[10px] uppercase font-bold text-slate-400">Cuota Pura Base</div>
                <div className="text-xl font-extrabold text-amber-400 mt-0.5">{fmtMoneda(cuotaPuraBase)}</div>
                <div className="text-[11px] text-slate-400">0% tasa financiera</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 col-span-2 sm:col-span-1">
                <div className="text-[10px] uppercase font-bold text-slate-400">Disponibilidad</div>
                <div className="text-xl font-extrabold text-indigo-300 mt-0.5">1 / {cantidadDeptos}</div>
                <div className="text-[11px] text-slate-400">Última unidad disponible</div>
              </div>
            </div>

            {onOpenObraDetalle && proyectoFamily && (
              <div className="pt-1 print:hidden">
                <button
                  type="button"
                  onClick={() => onOpenObraDetalle(proyectoFamily.id)}
                  className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1.5 cursor-pointer transition"
                >
                  <span>Ver ficha técnica completa, planos y fotos de avance de {proyectoFamily.nombre}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 8: ESCENARIOS DE INVERSIÓN (AHORRISTA vs INVERSOR)     */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-8"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                Sección 08 • Perfiles de Participación
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                Escenarios de Inversión: Ahorrista vs. Inversor Externo
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Dos caminos claros según tu objetivo: acceder a tu unidad al costo o invertir capital en múltiples unidades para renta y plusvalía.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Perfil Ahorrista */}
              <div className="bg-slate-950/70 border border-emerald-500/30 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-emerald-400">Perfil 1 • Usuario Final</span>
                      <h3 className="text-base font-extrabold text-white">Ahorrista (desde USD 10.000)</h3>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Pensado para quienes buscan su vivienda propia o capitalizar ahorros mensuales en ladrillos al costo real, dejando atrás alquileres y créditos UVA.
                </p>
                <ul className="space-y-2 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Anticipo inicial desde <strong>USD 10.000</strong> + cuotas puras de obra.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Cuota reducida estimada: <strong>{fmtMoneda(flujoUnitario.cuotaInmInicial)}/mes</strong> en {cantidadCuotas} meses.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Posesión programada y escrituración con ahorro directo vs. mercado terminado.</span>
                  </li>
                </ul>
              </div>

              {/* Perfil Inversor Externo */}
              <div className="bg-slate-950/70 border border-indigo-500/35 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-400">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-indigo-400">Perfil 2 • Multi-Unidad / Renta / Reventa</span>
                      <h3 className="text-base font-extrabold text-white">Inversor (Permuta / Cesión de Posición)</h3>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Diseñado para inversores externos que adquieren 2 o más unidades para capturar el spread de costo a mercado, generar renta pasiva o ejecutar permuta/cesión contractual (Art. 1614 CCCN).
                </p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 uppercase">Spread Entrada</div>
                    <div className="text-sm font-extrabold text-emerald-400">{metricasInversor.spreadEntradaPct}%</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 uppercase">MOIC Est.</div>
                    <div className="text-sm font-extrabold text-white">{metricasInversor.moic.toFixed(2)}x</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 uppercase">TIR Anual Est.</div>
                    <div className="text-sm font-extrabold text-indigo-300">{metricasInversor.tirAnualPct}%</div>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    <span>Ejemplo paquete 2 unidades: renta bruta est. <strong>{fmtMoneda(metricasInversor.rentaMensualTotal)}/mes</strong> (Cash-on-Cash {metricasInversor.cashOnCashPct}%).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    <span>Salida flexible vía <strong>cesión/permuta de boleto (Art. 1614 CCCN)</strong> o alquiler administrado por Red Partner.</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 9: PRÓXIMOS PASOS Y CTA                                */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-9"
            className="dossier-section-print scroll-mt-36 bg-slate-900/70 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                Sección 09 • Próximos Pasos
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                ¿Listo para ingresar al Fideicomiso?
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                Reservá tu unidad en 3 pasos simples: (1) Simulá tu flujo a medida, (2) Agendá una reunión técnica/contractual de 15 minutos, y (3) Suscribí tu adhesión con respaldo fiduciario.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3.5 pt-1 print:hidden">
              <button
                type="button"
                id="dossier-cta-simular"
                onClick={() => onStartSimulation(proyectoFamily)}
                className="w-full sm:w-auto bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold py-3.5 px-6 rounded-xl shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>Simular Plan a Medida</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href="https://calendar.app.google/RK4A7AcDY8dNk8ht8"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 px-6 rounded-xl shadow-lg flex items-center justify-center gap-2 text-xs sm:text-sm transition"
              >
                <Calendar className="w-4 h-4" />
                <span>Agendar Videollamada (Google Meet)</span>
              </a>
            </div>

            <div className="hidden print:block text-xs text-slate-700 border border-slate-300 rounded-xl p-3">
              <strong>Contacto y Simulación Online:</strong> Ingresá a <strong>www.inverfondo.com</strong> para simular tu flujo personalizado o agendar tu entrevista fiduciaria virtual.
            </div>
          </section>

          {/* ============================================================== */}
          {/* SECCIÓN 10: DISCLAIMER LEGAL OFICIAL (IGJ, CNV Y/O BCRA)       */}
          {/* ============================================================== */}
          <section
            id="dossier-sec-10"
            className="dossier-section-print scroll-mt-36 bg-slate-950/90 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              <Building2 className="w-4 h-4 text-slate-500" />
              <span>Sección 10 • Disclaimer Legal Oficial</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              El presente Dossier tiene carácter exclusivamente informativo y de simulación técnica-financiera sobre contratos asociativos y fideicomisos inmobiliarios de administración y construcción al costo regidos por los <strong>Arts. 1666 a 1707 del Código Civil y Comercial de la Nación (CCCN)</strong> y disposiciones concordantes.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              <strong>Inverfondo</strong> no realiza oferta pública de valores negociables ni intermediación financiera habitual en los términos de las normativas de la <strong>Comisión Nacional de Valores (CNV)</strong>, el <strong>Banco Central de la República Argentina (BCRA)</strong> ni la <strong>Inspección General de Justicia (IGJ)</strong> respecto de sistemas de ahorro previo para fines determinados; cada proyecto opera bajo contrato de fideicomiso inmobiliario específico, con patrimonio de afectación independiente y sujeto a disponibilidad de unidades, suscripción formal y verificación documental (DNI/CUIT y origen lícito de fondos). Las proyecciones de renta, plusvalía, TIR y MOIC constituyen estimaciones ilustrativas basadas en valores vigentes y no garantizan rendimientos futuros.
            </p>
            <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>© {new Date().getFullYear()} Inverfondo • Inversión Fiduciaria Inmobiliaria</span>
              <span>www.inverfondo.com</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
