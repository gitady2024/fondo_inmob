import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Rocket,
  PauseCircle,
  Sparkles,
  Target,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  Trash2,
  MessageCircle,
  BarChart3,
  Layers,
  Users,
  RefreshCw,
  Video,
  Share2,
  Calendar,
  Plug,
  Send,
} from 'lucide-react';
import type { FondoGuardado } from '../services/fondoService';
import {
  type MarketingStateResponse,
  type CampanaMarketing,
  type CalendarioPiezaEditorial,
  apiGetMarketingState,
  apiToggleMarketingActivo,
  apiGenerarCampanaMultiAgente,
  apiActualizarCampana,
  apiEliminarCampana,
  apiGenerarCalendarioEditorial,
  apiActualizarPiezaCalendario,
  apiGuardarIntegracionesMarketing,
  apiDespacharWebhookCampana,
} from '../services/apiClient';

interface MarketingAdminProps {
  currentFondo: FondoGuardado;
  onShowToast?: (msg: string) => void;
}

type SubTab = 'tablero' | 'estudio' | 'campanas' | 'calendario' | 'crm' | 'integraciones';

const CANALES_DISPONIBLES = [
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'whatsapp', label: 'WhatsApp' },
];

export const MarketingAdmin: React.FC<MarketingAdminProps> = ({ currentFondo, onShowToast }) => {
  const [state, setState] = useState<MarketingStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<SubTab>('estudio');
  const [toggling, setToggling] = useState(false);

  // Brief Estudio Multi-Agente
  const [nombreCampana, setNombreCampana] = useState('');
  const [personaId, setPersonaId] = useState('ahorrista_usd');
  const [objetivo, setObjetivo] = useState(
    'Captar prospectos calificados hacia el Simulador con transparencia Art. 1666 CCCN'
  );
  const [presupuestoUsd, setPresupuestoUsd] = useState(600);
  const [canalesSeleccionados, setCanalesSeleccionados] = useState<string[]>([
    'linkedin',
    'instagram',
    'tiktok',
    'facebook',
    'whatsapp',
  ]);
  const [generando, setGenerando] = useState(false);
  const [campanaActivaVisor, setCampanaActivaVisor] = useState<CampanaMarketing | null>(null);
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null);
  const [toqueWhatsappIdx, setToqueWhatsappIdx] = useState<1 | 2 | 3 | 4>(1);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [metaPixelId, setMetaPixelId] = useState('');
  const [linkedinPartnerId, setLinkedinPartnerId] = useState('');
  const [whatsappCloudEnabled, setWhatsappCloudEnabled] = useState(false);

  const cargarEstado = useCallback(async () => {
    setLoading(true);
    const data = await apiGetMarketingState();
    if (data) {
      setState(data);
      if (data.config?.integraciones) {
        setWebhookUrl(data.config.integraciones.webhookUrl || '');
        setMetaPixelId(data.config.integraciones.metaPixelId || '');
        setLinkedinPartnerId(data.config.integraciones.linkedinPartnerId || '');
        setWhatsappCloudEnabled(Boolean(data.config.integraciones.whatsappCloudEnabled));
      }
      if (!campanaActivaVisor && data.campanas.length > 0) {
        setCampanaActivaVisor(data.campanas[0]);
      }
    }
    setLoading(false);
  }, [campanaActivaVisor]);

  useEffect(() => {
    cargarEstado();
  }, []);

  const handleToggleLargada = async () => {
    if (!state) return;
    setToggling(true);
    const nuevoEstado = !state.config.activo;
    const updated = await apiToggleMarketingActivo({ activo: nuevoEstado });
    setToggling(false);
    if (updated) {
      setState((prev) => (prev ? { ...prev, config: updated } : prev));
      onShowToast?.(
        nuevoEstado
          ? '🚀 ¡Botón de Largada activado! Campañas y tracking UTM en producción.'
          : '⏸️ Módulo pasado a modo STAND-BY (laboratorio seguro).'
      );
    }
  };

  const handleGenerarCampana = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerando(true);
    const res = await apiGenerarCampanaMultiAgente({
      nombre: nombreCampana.trim() || `Campaña ${currentFondo.nombre}`,
      fondoId: currentFondo.id,
      fondoNombre: currentFondo.nombre,
      objetivo,
      personaId,
      canales: canalesSeleccionados,
      presupuestoUsd,
      cacObjetivoUsd: state?.config.cacObjetivoUsd || 350,
      baseUrl: typeof window !== 'undefined' ? window.location.origin : 'https://inverfondo.com',
    });
    setGenerando(false);
    if (res.error || !res.data) {
      onShowToast?.(res.error || 'No se pudo generar la campaña.');
      return;
    }
    setState((prev) =>
      prev ? { ...prev, campanas: [res.data!, ...prev.campanas] } : prev
    );
    setCampanaActivaVisor(res.data);
    onShowToast?.('🤖 Agente Gerente + 3 Subagentes generaron el pack completo (guardado en DB).');
  };

  const copiarTexto = (key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiadoKey(key);
    setTimeout(() => setCopiadoKey(null), 1800);
    onShowToast?.('Copiado al portapapeles.');
  };

  const handleCambiarEstadoCampana = async (
    campanaId: string,
    estado: CampanaMarketing['estado']
  ) => {
    const updated = await apiActualizarCampana(campanaId, { estado });
    if (updated) {
      setState((prev) =>
        prev
          ? {
              ...prev,
              campanas: prev.campanas.map((c) => (c.id === campanaId ? updated : c)),
            }
          : prev
      );
      if (campanaActivaVisor?.id === campanaId) setCampanaActivaVisor(updated);
      onShowToast?.(`Estado actualizado a ${estado}.`);
    }
  };

  const handleEliminarCampana = async (campanaId: string) => {
    const ok = await apiEliminarCampana(campanaId);
    if (ok) {
      setState((prev) =>
        prev
          ? { ...prev, campanas: prev.campanas.filter((c) => c.id !== campanaId) }
          : prev
      );
      if (campanaActivaVisor?.id === campanaId) setCampanaActivaVisor(null);
      onShowToast?.('Campaña eliminada.');
    }
  };

  const metricas = useMemo(() => {
    const campanas = state?.campanas || [];
    const eventos = state?.eventos || [];
    const leads = state?.leads || [];
    const presupuestoTotal = campanas.reduce((acc, c) => acc + (Number(c.presupuestoUsd) || 0), 0);
    const simulaciones = eventos.filter((e) => e.tipo === 'simulador_iniciado' || e.tipo === 'simulador_completo').length;
    const preinscripciones = leads.length;
    const calientes = leads.filter((l) => l.categoria === 'caliente').length;
    const costoPorSimulacion = simulaciones > 0 ? presupuestoTotal / simulaciones : 0;
    const costoPorPreinscripcion = preinscripciones > 0 ? presupuestoTotal / preinscripciones : 0;
    return {
      campanasCount: campanas.length,
      presupuestoTotal,
      simulaciones,
      preinscripciones,
      calientes,
      costoPorSimulacion,
      costoPorPreinscripcion,
    };
  }, [state]);

  const buildWhatsappUrl = (leadName: string, phone: string, obra: string) => {
    const cleanPhone = String(phone || '').replace(/[^\d]/g, '');
    const camp = campanaActivaVisor || state?.campanas?.[0];
    const waTemplates = camp?.copiesPorCanal?.whatsapp;
    const rawMsg =
      toqueWhatsappIdx === 1
        ? waTemplates?.toque1Inmediato
        : toqueWhatsappIdx === 2
        ? waTemplates?.toque2_24h
        : toqueWhatsappIdx === 3
        ? waTemplates?.toque3_72h
        : waTemplates?.toque4Reactivacion7d;

    const msg = (
      rawMsg ||
      `Hola ${leadName}, te contactamos de Inverfondo por tu interés en ${obra} (Fideicomiso al Costo Art. 1666 CCCN).`
    ).replace(/\{\{nombre\}\}/g, leadName || 'Inversor');

    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  const isActivo = Boolean(state?.config?.activo);

  return (
    <div className="space-y-5">
      {/* BANNER MAESTRO: STAND-BY vs BOTÓN DE LARGADA */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 transition-colors ${
          isActivo
            ? 'bg-emerald-950/35 border-emerald-500/40'
            : 'bg-amber-950/30 border-amber-500/40'
        }`}
      >
        <div className="space-y-1 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
            {isActivo ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 whitespace-nowrap">
                <Rocket className="w-3.5 h-3.5" />
                MODO ACTIVO • EN PRODUCCIÓN
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 whitespace-nowrap">
                <PauseCircle className="w-3.5 h-3.5" />
                MODO STAND-BY • PRE-DISEÑO SEGURO
              </span>
            )}
            <span className="text-slate-400 text-[11px] hidden sm:inline">
              • CAC Objetivo: USD {state?.config?.cacObjetivoUsd || 350}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white">
            Centro de Comando Marketing IA & Captación de Prospectos
          </h2>
          <p className="text-xs sm:text-sm text-slate-300">
            {isActivo
              ? 'El tracking UTM, scoring de preinscripciones y secuencias de WhatsApp están operando en vivo.'
              : 'Podés diseñar, editar y guardar campañas multi-agente con total tranquilidad. El sitio público no se altera hasta que presiones el Botón de Largada.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={cargarEstado}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            disabled={toggling || !state}
            onClick={handleToggleLargada}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold shadow-lg transition-all whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              isActivo
                ? 'bg-amber-600 hover:bg-amber-500 text-slate-950 shadow-amber-600/25'
                : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 shadow-emerald-500/25'
            }`}
          >
            {isActivo ? <PauseCircle className="w-4 h-4" /> : <Rocket className="w-4 h-4" />}
            <span>{isActivo ? 'Pasar a Stand-by' : 'Botón de Largada (Activar)'}</span>
          </button>
        </div>
      </div>

      {/* SUB-NAVEGACIÓN */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap bg-slate-900 border border-slate-800 p-1.5 rounded-2xl gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab('estudio')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'estudio' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Estudio Multi-Agente</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('tablero')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'tablero' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Tablero & Unit Economics</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('campanas')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'campanas' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Campañas ({metricas.campanasCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('calendario')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'calendario' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Calendario ({state?.calendario?.length || 0})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('crm')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'crm' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>CRM & WhatsApp ({metricas.preinscripciones})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('integraciones')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'integraciones' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Plug className="w-4 h-4" />
          <span>Integraciones</span>
        </button>
      </div>

      {/* SUB-TAB 1: ESTUDIO MULTI-AGENTE IA */}
      {subTab === 'estudio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Brief al Agente Gerente */}
          <form
            onSubmit={handleGenerarCampana}
            className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 h-fit"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                1 Agente Gerente + 3 Subagentes
              </div>
              <h3 className="text-base font-bold text-white">Diseñar Campaña Omnicanal</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Genera hooks A/B, copies por red, guion vertical, UTMs y validación legal Art. 1666 CCCN.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Nombre de Campaña</label>
              <input
                type="text"
                value={nombreCampana}
                onChange={(e) => setNombreCampana(e.target.value)}
                placeholder={`Ej: Lanzamiento ${currentFondo.nombre}`}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Segmento / Buyer Persona
              </label>
              <select
                value={personaId}
                onChange={(e) => setPersonaId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {(state?.personas || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({p.nivelIntencion})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Objetivo & Ángulo de Campaña
              </label>
              <textarea
                rows={2}
                value={objetivo}
                onChange={(e) => setObjetivo(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Presupuesto Mensual Estimado (USD)
              </label>
              <input
                type="number"
                min={50}
                step={50}
                value={presupuestoUsd}
                onChange={(e) => setPresupuestoUsd(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Canales</label>
              <div className="flex flex-wrap gap-1.5">
                {CANALES_DISPONIBLES.map((c) => {
                  const active = canalesSeleccionados.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setCanalesSeleccionados((prev) =>
                          prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={generando}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generando ? 'Orquestando Agentes...' : 'Generar Pack con Agente Gerente'}</span>
            </button>
          </form>

          {/* Resultado del Agente Gerente + Subagentes */}
          <div className="lg:col-span-7 space-y-4">
            {!campanaActivaVisor ? (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-8 text-center space-y-2">
                <Target className="w-8 h-8 text-indigo-400 mx-auto" />
                <h4 className="text-sm font-bold text-white">Sin campaña seleccionada</h4>
                <p className="text-xs text-slate-400">
                  Completá el brief de la izquierda para que el Agente Gerente y los 3 Subagentes diseñen tu campaña y la guarden en Stand-by.
                </p>
              </div>
            ) : (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="text-[11px] font-mono text-indigo-300">
                      {campanaActivaVisor.personaNombre} • USD {campanaActivaVisor.presupuestoUsd}/mes
                    </div>
                    <h4 className="text-base font-bold text-white">{campanaActivaVisor.nombre}</h4>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold self-start sm:self-auto whitespace-nowrap ${
                      campanaActivaVisor.compliance.nivel === 'aprobado'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {campanaActivaVisor.compliance.nivel === 'aprobado' ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    Compliance Art. 1666: {campanaActivaVisor.compliance.nivel.toUpperCase()}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <strong className="text-indigo-300">Agente Gerente:</strong>{' '}
                  {campanaActivaVisor.resumenGerente}
                </p>

                {/* Hooks por etapa */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Hooks A/B por Etapa del Embudo
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                      <span className="text-sky-400 font-bold block">1. Awareness</span>
                      {campanaActivaVisor.hooksPorEtapa.awareness.map((h, i) => (
                        <p key={i} className="text-slate-300">• {h}</p>
                      ))}
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                      <span className="text-amber-400 font-bold block">2. Consideración</span>
                      {campanaActivaVisor.hooksPorEtapa.consideracion.map((h, i) => (
                        <p key={i} className="text-slate-300">• {h}</p>
                      ))}
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                      <span className="text-emerald-400 font-bold block">3. Decisión</span>
                      {campanaActivaVisor.hooksPorEtapa.decision.map((h, i) => (
                        <p key={i} className="text-slate-300">• {h}</p>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Copies por canal + UTM */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Copies por Red + Enlace UTM Trazable</span>
                  </div>
                  {(['linkedin', 'instagram', 'tiktok', 'facebook'] as const).map((canal) => {
                    const data = campanaActivaVisor.copiesPorCanal[canal];
                    const utm = campanaActivaVisor.utms[canal];
                    return (
                      <div
                        key={canal}
                        className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold uppercase text-sky-300">{canal}</span>
                          <button
                            type="button"
                            onClick={() => copiarTexto(`${canal}-A`, data.varianteA)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 whitespace-nowrap cursor-pointer"
                          >
                            {copiadoKey === `${canal}-A` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>Copiar Copy</span>
                          </button>
                        </div>
                        <p className="text-slate-300 whitespace-pre-line">{data.varianteA}</p>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-900">
                          <span>Formato: {data.formatoRecomendado}</span>
                          <button
                            type="button"
                            onClick={() => copiarTexto(`${canal}-utm`, utm)}
                            className="text-indigo-400 hover:text-indigo-300 underline cursor-pointer whitespace-nowrap"
                          >
                            Copiar Link UTM
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Guion de Video Vertical */}
                {campanaActivaVisor.guionesVideo?.[0] && (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-rose-300">
                      <Video className="w-4 h-4" />
                      <span>Guion Reels / TikTok: {campanaActivaVisor.guionesVideo[0].titulo}</span>
                    </div>
                    <div className="space-y-1.5">
                      {campanaActivaVisor.guionesVideo[0].escenas.map((esc, i) => (
                        <div key={i} className="grid grid-cols-1 sm:grid-cols-12 gap-1 bg-slate-900/70 p-2 rounded-lg">
                          <span className="sm:col-span-2 font-mono text-amber-300 font-bold">{esc.segundo}</span>
                          <span className="sm:col-span-4 text-slate-400">{esc.textoPantalla}</span>
                          <span className="sm:col-span-6 text-slate-200">"{esc.audio}"</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: TABLERO & UNIT ECONOMICS */}
      {subTab === 'tablero' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] uppercase text-slate-400 font-semibold">Presupuesto Asignado</div>
              <div className="text-2xl font-bold text-white mt-1">USD {metricas.presupuestoTotal}</div>
              <div className="text-xs text-slate-500 mt-0.5">{metricas.campanasCount} campañas guardadas</div>
            </div>
            <div className="bg-slate-900/90 border border-sky-500/30 rounded-2xl p-4">
              <div className="text-[11px] uppercase text-sky-400 font-semibold">Simulaciones UTM</div>
              <div className="text-2xl font-bold text-sky-300 mt-1">{metricas.simulaciones}</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Costo/Sim: {metricas.costoPorSimulacion > 0 ? `USD ${metricas.costoPorSimulacion.toFixed(1)}` : 'Stand-by'}
              </div>
            </div>
            <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4">
              <div className="text-[11px] uppercase text-emerald-400 font-semibold">Preinscripciones</div>
              <div className="text-2xl font-bold text-emerald-300 mt-1">{metricas.preinscripciones}</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Leads Calientes: {metricas.calientes}
              </div>
            </div>
            <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-4">
              <div className="text-[11px] uppercase text-indigo-400 font-semibold">CAC Objetivo</div>
              <div className="text-2xl font-bold text-indigo-300 mt-1">
                USD {state?.config?.cacObjetivoUsd || 350}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Tope por Socio Pleno</div>
            </div>
          </div>

          {(state?.alertas || []).length > 0 && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2">
              <h4 className="text-sm font-bold text-white">Alertas de Conversión & Protocolo A/B</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {(state?.alertas || []).map((a, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border ${
                      a.nivel === 'warning'
                        ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                        : a.nivel === 'success'
                        ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="font-bold">{a.titulo}</div>
                    <div className="text-[11px] opacity-85 mt-0.5">{a.detalle}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <h4 className="text-sm font-bold text-white">Buyer Personas & Objeciones Configuradas</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {(state?.personas || []).map((p) => (
                <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-white">{p.nombre}</strong>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-indigo-500/15 text-indigo-300 whitespace-nowrap">
                      {p.nivelIntencion}
                    </span>
                  </div>
                  <p className="text-slate-400">{p.perfil}</p>
                  <p className="text-amber-300/90">Objeción: {p.objecionPrincipal}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CAMPAÑAS GUARDADAS */}
      {subTab === 'campanas' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
          {(state?.campanas || []).length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Todavía no creaste campañas. Usá la pestaña "Estudio Multi-Agente" para generar la primera en modo Stand-by.
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {(state?.campanas || []).map((c) => (
                <div
                  key={c.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white text-sm">{c.nombre}</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-sky-300 whitespace-nowrap">
                        {c.personaNombre}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 whitespace-nowrap">
                        USD {c.presupuestoUsd}/mes
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{c.objetivo}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={c.estado}
                      onChange={(e) =>
                        handleCambiarEstadoCampana(
                          c.id,
                          e.target.value as CampanaMarketing['estado']
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-200 border border-slate-700"
                    >
                      <option value="borrador_standby">Borrador (Stand-by)</option>
                      <option value="lista_para_lanzar">Lista para lanzar</option>
                      <option value="activa">Activa</option>
                      <option value="pausada">Pausada</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setCampanaActivaVisor(c);
                        setSubTab('estudio');
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600/20 text-sky-300 border border-sky-500/40 cursor-pointer whitespace-nowrap"
                    >
                      Ver Pack
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const piezas = await apiGenerarCalendarioEditorial(c.id);
                        if (piezas) {
                          setState((prev) =>
                            prev ? { ...prev, calendario: [...piezas, ...(prev.calendario || []).filter((p) => p.campanaId !== c.id)] } : prev
                          );
                          setSubTab('calendario');
                          onShowToast?.('📅 Grilla editorial de 7 días generada.');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600/20 text-amber-300 border border-amber-500/40 cursor-pointer whitespace-nowrap"
                    >
                      Grilla 7d
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiDespacharWebhookCampana(c.id);
                        if (res?.blockedByStandby) {
                          onShowToast?.('⏸️ Dry-run en Stand-by: webhook simulado sin envío externo.');
                        } else if (res?.ok) {
                          onShowToast?.('✅ Campaña despachada al Webhook externo.');
                        } else {
                          onShowToast?.(res?.error || 'Configurá primero el Webhook URL en Integraciones.');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600/20 text-cyan-300 border border-cyan-500/40 cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                      <span>Webhook</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEliminarCampana(c.id)}
                      className="p-1.5 rounded-lg text-rose-300 bg-rose-600/15 border border-rose-500/30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: CALENDARIO EDITORIAL & PROTOCOLO A/B */}
      {subTab === 'calendario' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-white">Calendario Editorial & Testing A/B</h4>
              <p className="text-xs text-slate-400">
                Organizá las piezas semanales por canal y aprobá variantes A/B antes del lanzamiento.
              </p>
            </div>
          </div>

          {(state?.calendario || []).length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No hay piezas programadas todavía. Entrá en "Campañas" y presioná "Grilla 7d" en cualquier campaña guardada.
            </div>
          ) : (
            <div className="space-y-2.5">
              {(state?.calendario || []).map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-amber-300 whitespace-nowrap">
                        {item.fechaProgramada}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 font-bold uppercase whitespace-nowrap">
                        {item.canal}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 font-bold whitespace-nowrap">
                        Variante {item.variante}
                      </span>
                      <span className="text-slate-300 font-semibold">{item.formato}</span>
                    </div>
                    <p className="text-slate-400 line-clamp-2">{item.copy}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={item.estado}
                      onChange={async (e) => {
                        const updated = await apiActualizarPiezaCalendario(item.id, {
                          estado: e.target.value as CalendarioPiezaEditorial['estado'],
                        });
                        if (updated) {
                          setState((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  calendario: (prev.calendario || []).map((p) =>
                                    p.id === item.id ? updated : p
                                  ),
                                }
                              : prev
                          );
                          onShowToast?.('Estado editorial actualizado.');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-slate-200 border border-slate-700"
                    >
                      <option value="borrador">Borrador</option>
                      <option value="aprobado">Aprobado</option>
                      <option value="programado">Programado</option>
                      <option value="publicado">Publicado</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: CRM PROSPECTOS & WHATSAPP 4 TOQUES */}
      {subTab === 'crm' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-white">
                Cola de Próximas Acciones & Nurturing WhatsApp (4 Toques)
              </h4>
              <p className="text-xs text-slate-400">
                Elegí el toque de seguimiento para pre-rellenar el mensaje personalizado en 1 clic.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([1, 2, 3, 4] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setToqueWhatsappIdx(t)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    toqueWhatsappIdx === t
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  {t === 1 ? 'Toque 1 (Inmediato)' : t === 2 ? 'Toque 2 (+24h)' : t === 3 ? 'Toque 3 (+72h)' : 'Toque 4 (+7d)'}
                </button>
              ))}
            </div>
          </div>

          {(state?.leads || []).length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No hay preinscripciones capturadas todavía. Cuando entren prospectos, aparecerán aquí ordenados por Lead Score.
            </div>
          ) : (
            <div className="space-y-2.5">
              {[...(state?.leads || [])]
                .sort((a, b) => b.score - a.score)
                .map((lead, idx) => (
                  <div
                    key={lead.id || idx}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white text-sm">
                          {lead.nombreApellido || 'Prospecto'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase whitespace-nowrap ${
                            lead.categoria === 'caliente'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : lead.categoria === 'tibio'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          Score {lead.score} ({lead.categoria})
                        </span>
                        {lead.utmSource && (
                          <span className="text-[11px] font-mono text-sky-400 whitespace-nowrap">
                            UTM: {lead.utmSource}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        {lead.proyectoNombre || currentFondo.nombre} • {lead.email || '-'} • {lead.razones.join(' • ')}
                      </div>
                    </div>

                    {lead.telefono && (
                      <a
                        href={buildWhatsappUrl(
                          lead.nombreApellido || 'Inversor',
                          lead.telefono,
                          lead.proyectoNombre || currentFondo.nombre
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Enviar Toque {toqueWhatsappIdx}</span>
                      </a>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: INTEGRACIONES & WEBHOOKS (FASE 3 - EN STAND-BY) */}
      {subTab === 'integraciones' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const cfg = await apiGuardarIntegracionesMarketing({
              webhookUrl,
              metaPixelId,
              linkedinPartnerId,
              whatsappCloudEnabled,
            });
            if (cfg) {
              setState((prev) => (prev ? { ...prev, config: cfg } : prev));
              onShowToast?.('🔌 Integraciones guardadas (protegidas por modo Stand-by hasta activar largada).');
            }
          }}
          className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 max-w-2xl"
        >
          <div>
            <h4 className="text-base font-bold text-white">Conectores Externos & Webhooks (Fase 3)</h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Dejá configurados tus conectores (Make/n8n, Meta Pixel, LinkedIn Insight, WhatsApp Cloud). Mientras el Botón de Largada esté en Stand-by, no se enviará tráfico externo.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Webhook URL (Make / n8n / Zapier)
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hook.us1.make.com/..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Meta Pixel ID (IG / FB)</label>
              <input
                type="text"
                value={metaPixelId}
                onChange={(e) => setMetaPixelId(e.target.value)}
                placeholder="Ej: 123456789012345"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">LinkedIn Partner ID</label>
              <input
                type="text"
                value={linkedinPartnerId}
                onChange={(e) => setLinkedinPartnerId(e.target.value)}
                placeholder="Ej: 9876543"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={whatsappCloudEnabled}
              onChange={(e) => setWhatsappCloudEnabled(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950"
            />
            <span>Habilitar despacho automático por WhatsApp Business Cloud API al activar largada</span>
          </label>

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer"
          >
            Guardar Configuración de Integraciones
          </button>
        </form>
      )}
    </div>
  );
};
