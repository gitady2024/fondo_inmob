import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarChart3,
  Users,
  Wallet,
  Building2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  CheckSquare,
  Square,
  Sparkles
} from 'lucide-react';
import type { FondoGuardado } from '../services/fondoService';
import type { AdminCuotaRow, AdminFondoHealth } from '../services/adminService';
import { getUsuariosRegistrados, type UsuarioCuenta } from '../services/userService';
import { getPreinscripcionesGuardadas } from '../services/preinscripcionService';
import type { DatosPreinscripcion } from '../types/preinscripcion';
import { apiGetUsers, apiGetPreinscripciones } from '../services/apiClient';
import {
  METRICAS_INFORME_CATALOGO,
  calcularInformePersonalizado,
  formatearValorMetrica,
  exportarInformePersonalizadoPDF,
  exportarInformePersonalizadoCSV,
  type MetricaInformeId,
  type CategoriaMetricaInforme
} from '../services/informesService';

interface InformesAdminProps {
  fondosVigentes: FondoGuardado[];
  currentFondo: FondoGuardado;
  cuotasList: AdminCuotaRow[];
  healthData: AdminFondoHealth;
  onShowToast?: (msg: string) => void;
}

const PRESET_RECOMENDADO: MetricaInformeId[] = [
  'socios_aprobados',
  'prospectos_con_cuenta',
  'usuarios_sin_cuenta',
  'dinero_recaudado',
  'monto_mora',
  'socios_faltantes_plan',
  'socios_faltantes_total'
];

export const InformesAdmin: React.FC<InformesAdminProps> = ({
  fondosVigentes,
  currentFondo,
  cuotasList,
  healthData,
  onShowToast
}) => {
  const [selectedIds, setSelectedIds] = useState<MetricaInformeId[]>(PRESET_RECOMENDADO);
  const [usuarios, setUsuarios] = useState<UsuarioCuenta[]>(() => getUsuariosRegistrados());
  const [preinscripciones, setPreinscripciones] = useState<DatosPreinscripcion[]>(() => getPreinscripcionesGuardadas());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const cargarDatosCentrales = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [remoteUsers, remotePres] = await Promise.all([
        apiGetUsers(),
        apiGetPreinscripciones()
      ]);

      const localUsers = getUsuariosRegistrados();
      if (remoteUsers && remoteUsers.length > 0) {
        const mergedMap = new Map<string, UsuarioCuenta>();
        localUsers.forEach((u) => mergedMap.set(u.email.toLowerCase(), u));
        remoteUsers.forEach((u) => mergedMap.set(u.email.toLowerCase(), u));
        setUsuarios(Array.from(mergedMap.values()));
      } else {
        setUsuarios(localUsers);
      }

      const localPres = getPreinscripcionesGuardadas();
      if (remotePres && remotePres.length > 0) {
        const mergedPresMap = new Map<string, DatosPreinscripcion>();
        localPres.forEach((p) => mergedPresMap.set(p.id || `${p.email}-${p.dni}`, p));
        remotePres.forEach((p: any) => mergedPresMap.set(p.id || `${p.email}-${p.dni}`, p));
        setPreinscripciones(Array.from(mergedPresMap.values()));
      } else {
        setPreinscripciones(localPres);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    cargarDatosCentrales();
  }, [cargarDatosCentrales]);

  const resultado = useMemo(
    () =>
      calcularInformePersonalizado({
        fondosVigentes,
        currentFondo,
        cuotasList,
        healthData,
        usuarios,
        preinscripciones
      }),
    [fondosVigentes, currentFondo, cuotasList, healthData, usuarios, preinscripciones]
  );

  const metricasSeleccionadas = useMemo(
    () => METRICAS_INFORME_CATALOGO.filter((m) => selectedIds.includes(m.id)),
    [selectedIds]
  );

  const mostrarTablaObras = useMemo(
    () =>
      selectedIds.some((id) =>
        ['obras_activas', 'unidades_plan_actual', 'socios_faltantes_plan', 'socios_faltantes_total', 'avance_obra_pct'].includes(id)
      ),
    [selectedIds]
  );

  const toggleMetrica = (id: MetricaInformeId) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const seleccionarCategoria = (cat: CategoriaMetricaInforme) => {
    setSelectedIds(METRICAS_INFORME_CATALOGO.filter((m) => m.categoria === cat).map((m) => m.id));
  };

  const handleDescargarPDF = () => {
    if (metricasSeleccionadas.length === 0) {
      onShowToast?.('⚠️ Seleccioná al menos un indicador para generar el PDF.');
      return;
    }
    exportarInformePersonalizadoPDF(metricasSeleccionadas, resultado, currentFondo.nombre, mostrarTablaObras);
    onShowToast?.('📄 Informe PDF personalizado descargado.');
  };

  const handleDescargarCSV = () => {
    if (metricasSeleccionadas.length === 0) {
      onShowToast?.('⚠️ Seleccioná al menos un indicador para exportar a Excel.');
      return;
    }
    exportarInformePersonalizadoCSV(metricasSeleccionadas, resultado, currentFondo.nombre, mostrarTablaObras);
    onShowToast?.('📊 Planilla Excel (CSV) descargada.');
  };

  const categoriasConfig: {
    id: CategoriaMetricaInforme;
    titulo: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      id: 'usuarios',
      titulo: 'Usuarios, Socios y Sin Cuenta',
      icon: <Users className="w-4 h-4 text-sky-400" />,
      accent: 'border-sky-500/30 bg-sky-500/5'
    },
    {
      id: 'finanzas',
      titulo: 'Dinero Recaudado y Cobranzas',
      icon: <Wallet className="w-4 h-4 text-emerald-400" />,
      accent: 'border-emerald-500/30 bg-emerald-500/5'
    },
    {
      id: 'obras',
      titulo: 'Obras en Marcha y Cupos Faltantes',
      icon: <Building2 className="w-4 h-4 text-amber-400" />,
      accent: 'border-amber-500/30 bg-amber-500/5'
    }
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabecera del Generador de Informes */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">Informes Fiduciarios a Elección</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tildá exactamente los indicadores que querés consultar de{' '}
              <strong className="text-slate-200">{currentFondo.nombre}</strong> y del resto de tus obras en marcha.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={cargarDatosCentrales}
            disabled={isRefreshing}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar Datos</span>
          </button>
          <button
            type="button"
            onClick={handleDescargarCSV}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Excel (CSV)</span>
          </button>
          <button
            type="button"
            onClick={handleDescargarPDF}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg shadow-indigo-600/25 transition"
          >
            <Download className="w-4 h-4" />
            <span>Descargar PDF</span>
          </button>
        </div>
      </div>

      {/* Selector Rápido + Casillas por Categoría */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Elegí qué datos incluir ({selectedIds.length} seleccionados)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedIds(PRESET_RECOMENDADO)}
              className="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold cursor-pointer"
            >
              Recomendado
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(METRICAS_INFORME_CATALOGO.map((m) => m.id))}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold cursor-pointer"
            >
              Seleccionar Todo
            </button>
            <button
              type="button"
              onClick={() => seleccionarCategoria('usuarios')}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-[11px] font-bold cursor-pointer"
            >
              Solo Usuarios
            </button>
            <button
              type="button"
              onClick={() => seleccionarCategoria('finanzas')}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-[11px] font-bold cursor-pointer"
            >
              Solo Dinero
            </button>
            <button
              type="button"
              onClick={() => seleccionarCategoria('obras')}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[11px] font-bold cursor-pointer"
            >
              Solo Obras
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-400 border border-slate-800 text-[11px] font-bold cursor-pointer"
            >
              Limpiar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {categoriasConfig.map((cat) => {
            const items = METRICAS_INFORME_CATALOGO.filter((m) => m.categoria === cat.id);
            return (
              <div key={cat.id} className={`rounded-xl border p-3.5 space-y-2.5 ${cat.accent}`}>
                <div className="flex items-center gap-2 pb-1.5 border-b border-slate-800/70">
                  {cat.icon}
                  <h3 className="text-xs font-extrabold text-white uppercase tracking-wide">{cat.titulo}</h3>
                </div>
                <div className="space-y-1.5">
                  {items.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMetrica(m.id)}
                        className={`w-full text-left p-2 rounded-lg border transition flex items-start gap-2.5 cursor-pointer ${
                          checked
                            ? 'bg-slate-900/95 border-indigo-500/50 text-white'
                            : 'bg-slate-950/50 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-snug">{m.label}</div>
                          <div className="text-[10px] text-slate-400 leading-tight mt-0.5">{m.descripcion}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Vista Previa de Resultados Elegidos */}
      {metricasSeleccionadas.length === 0 ? (
        <div className="bg-slate-900/60 border border-dashed border-slate-700 rounded-2xl p-10 text-center text-sm text-slate-400">
          Marcá al menos una casilla arriba para generar la vista previa de tu informe.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {metricasSeleccionadas.map((m) => {
              const val = resultado.valores[m.id] ?? 0;
              const colorClass =
                m.categoria === 'finanzas'
                  ? m.id === 'monto_mora' || m.id === 'tasa_morosidad' || m.id === 'socios_morosos' || m.id === 'cuotas_vencidas'
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                  : m.categoria === 'obras'
                  ? 'text-amber-400'
                  : 'text-sky-400';

              return (
                <div
                  key={m.id}
                  className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-md flex flex-col justify-between gap-2"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      {m.label}
                    </span>
                    <div className={`text-2xl font-black mt-1 ${colorClass}`}>
                      {formatearValorMetrica(val, m.formato)}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{m.descripcion}</p>
                </div>
              );
            })}
          </div>

          {/* Desglose por Obra en Marcha: Cuántos socios faltan para completar el plan */}
          {mostrarTablaObras && resultado.obrasCupos.length > 0 && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-amber-400" />
                    Cupos y Socios Faltantes por Obra en Marcha
                  </h3>
                  <p className="text-xs text-slate-400">
                    Detalle de unidades cubiertas por socios aprobados y vacantes para completar cada fideicomiso.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950/70 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                      <th className="py-3 px-4">Obra en Marcha</th>
                      <th className="py-3 px-4 text-center">Unidades del Plan</th>
                      <th className="py-3 px-4 text-center">Socios Aprobados</th>
                      <th className="py-3 px-4 text-center">Faltan para Completar</th>
                      <th className="py-3 px-4">Ocupación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {resultado.obrasCupos.map((obra) => (
                      <tr key={obra.id} className="hover:bg-slate-800/30 transition">
                        <td className="py-3 px-4 font-bold text-white">{obra.nombre}</td>
                        <td className="py-3 px-4 text-center text-slate-300 font-semibold">{obra.unidadesTotales}</td>
                        <td className="py-3 px-4 text-center text-emerald-400 font-bold">{obra.sociosAprobados}</td>
                        <td className="py-3 px-4 text-center">
                          {obra.sociosFaltantes === 0 ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              Plan Completo (0)
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              Faltan {obra.sociosFaltantes} {obra.sociosFaltantes === 1 ? 'socio' : 'socios'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full"
                                style={{ width: `${obra.porcentajeCompletado}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-bold text-slate-300 w-9 text-right">
                              {obra.porcentajeCompletado}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
