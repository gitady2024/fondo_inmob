import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { UserProfile } from '../types/auth';
import { saveFondo, esSimulacion, type FondoGuardado } from '../services/fondoService';
import {
  fetchFondoParticipacionesYCuotas,
  togglePagoCuotaEnSupabase,
  crearYGuardarFondoEnSupabase,
  type AdminCuotaRow,
  type AdminFondoHealth
} from '../services/adminService';
import { formatMonedaARS } from './SocioPortal';
import { GestionNegocioProyecto } from './GestionNegocioProyecto';
import { GestionSociosAdmin } from './GestionSociosAdmin';
import { GestionUsuariosAdmin } from './GestionUsuariosAdmin';
import { InformesAdmin } from './InformesAdmin';
import { RecibosAdmin } from './RecibosAdmin';
import { MarketingAdmin } from './MarketingAdmin';
import { InmobiliariasAdmin } from './InmobiliariasAdmin';
import type { DatosNegocioProyecto } from '../types/fondo';
import {
  checkBackendHealth,
  apiGetAlertas,
  apiEjecutarAlertas,
  apiEnviarAlertaManual,
  apiNotificarCambioCuenta,
  getSocioEmailFromLocalStorage,
  type AlertaEnviadaRegistro
} from '../services/apiClient';
import { getUsuariosRegistrados } from '../services/userService';
import { getSociosPorFondo } from '../services/socioAdminService';
import type { SocioFiduciario } from '../types/socio';
import {
  Shield,
  Building2,
  Database,
  BarChart3,
  Wallet,
  AlertTriangle,
  Key,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  Check,
  RefreshCw,
  CloudUpload,
  Plus,
  Calculator,
  HardHat,
  MessageSquare,
  ChevronDown,
  LogOut,
  Pencil,
  Sparkles,
  Rocket,
  TrendingUp,
  Users,
  ArrowLeft,
  ArrowRight,
  Eye,
  FileText,
  X,
  Mail,
  Bell,
  History
} from 'lucide-react';

interface AdminDashboardProps {
  currentUser: UserProfile;
  currentFondo: FondoGuardado;
  fondosList: FondoGuardado[];
  onSelectFondo: (fondoId: string) => void;
  onOpenNewModal: () => void;
  onSaveCurrentFondo?: () => void;
  onFondoCreated?: (nuevoFondo: FondoGuardado) => void;
  onUpdateDatosNegocio?: (datos: DatosNegocioProyecto) => void;
  onShowToast: (msg: string) => void;
  onSignOut?: () => void;
  onEditCurrentObra?: () => void;
  onTransformarEnObraActiva?: () => void;
  childrenSimulador?: React.ReactNode;
  childrenTecnico?: React.ReactNode;
  childrenMensajeria?: React.ReactNode;
  unreadCount?: number;
  onSwitchUser?: (user: UserProfile) => void;
  onNavigateLanding?: () => void;
  onNavigateApp?: () => void;
  /** Módulo inicial al montar (para ir directo al simulador sin cambiar sesión) */
  initialModule?: 'cobranzas' | 'socios' | 'usuarios' | 'simulador' | 'tecnico' | 'mensajeria' | 'negocio' | 'informes' | 'recibos' | 'marketing' | 'inmobiliarias';
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  currentFondo,
  fondosList,
  onSelectFondo,
  onOpenNewModal,
  onFondoCreated,
  onUpdateDatosNegocio,
  onShowToast,
  onSignOut,
  onEditCurrentObra,
  onTransformarEnObraActiva,
  childrenSimulador,
  childrenTecnico,
  childrenMensajeria,
  unreadCount = 0,
  onSwitchUser,
  onNavigateLanding,
  onNavigateApp,
  initialModule = 'cobranzas'
}) => {
  const [activeModule, setActiveModule] = useState<'cobranzas' | 'socios' | 'usuarios' | 'simulador' | 'tecnico' | 'mensajeria' | 'negocio' | 'informes' | 'recibos' | 'marketing' | 'inmobiliarias'>(initialModule);
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'mes_actual' | 'morosos' | 'pagados'>('mes_actual');
  const [busquedaSocio, setBusquedaSocio] = useState<string>('');
  const [isLoadingCuotas, setIsLoadingCuotas] = useState<boolean>(true);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [updatingCuotaId, setUpdatingCuotaId] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<{ online: boolean; checked: boolean }>({ online: false, checked: false });
  const [cuotaModalComprobante, setCuotaModalComprobante] = useState<AdminCuotaRow | null>(null);
  const [modalComprobanteUrl, setModalComprobanteUrl] = useState<string>('');
  const [modalComprobanteNombre, setModalComprobanteNombre] = useState<string>('');
  const [modalComprobanteRef, setModalComprobanteRef] = useState<string>('');
  const [cuotaVisor, setCuotaVisor] = useState<{ titulo: string; url: string; nombre: string } | null>(null);
  const [showImpagosModal, setShowImpagosModal] = useState<boolean>(false);
  const [fichaSocioHistorica, setFichaSocioHistorica] = useState<{
    socioKey: string;
    socioNombre: string;
    socioUnidad: string;
    socioEmail: string;
    socioNum: number;
  } | null>(null);
  const [showAlertasModal, setShowAlertasModal] = useState<boolean>(false);
  const [alertasData, setAlertasData] = useState<{
    remitente: string;
    smtpConfigurado: boolean;
    alertas: AlertaEnviadaRegistro[];
  }>({ remitente: 'gestion.inverfondo@gmail.com', smtpConfigurado: false, alertas: [] });
  const [ejecutandoAlertas, setEjecutandoAlertas] = useState<boolean>(false);
  const [enviandoAvisoManual, setEnviandoAvisoManual] = useState<boolean>(false);
  const [accionesOpen, setAccionesOpen] = useState<boolean>(false);
  const accionesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (accionesRef.current && !accionesRef.current.contains(e.target as Node)) {
        setAccionesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const cargarAlertas = useCallback(async () => {
    const res = await apiGetAlertas();
    if (res) {
      setAlertasData(res);
    }
  }, []);

  // Verificar estado del Servidor Central AWS Lightsail
  useEffect(() => {
    checkBackendHealth().then((res) => {
      setBackendStatus({ online: res.online, checked: true });
    });
  }, []);

  // Dejar como vigentes únicamente las Obras en Marcha reales (excluyendo cualquier simulación)
  const fondosVigentes = useMemo(() => {
    const soloObras = fondosList.filter((f) => !esSimulacion(f));
    return soloObras.length > 0 ? soloObras : [currentFondo];
  }, [fondosList, currentFondo]);

  // Si el fondo activo es una simulación temporal, conmutar inmediatamente a la primera Obra en Marcha real
  useEffect(() => {
    if (esSimulacion(currentFondo) && fondosVigentes.length > 0 && !esSimulacion(fondosVigentes[0])) {
      onSelectFondo(fondosVigentes[0].id);
    }
  }, [currentFondo, fondosVigentes, onSelectFondo]);

  // Cuando el padre pide ir al simulador (ej. botón "Simular Plan"), actualizar el módulo activo
  useEffect(() => {
    if (initialModule && initialModule !== 'cobranzas') {
      setActiveModule(initialModule);
    }
  }, [initialModule]);


  const [cuotasList, setCuotasList] = useState<AdminCuotaRow[]>([]);
  const [sociosPadronList, setSociosPadronList] = useState<SocioFiduciario[]>([]);

  useEffect(() => {
    getSociosPorFondo(
      currentFondo.id,
      currentFondo.params.cantidadDeptos,
      currentFondo.params.costoDepto,
      currentFondo.anticipos
    )
      .then((list) => setSociosPadronList(list))
      .catch(() => {});
  }, [currentFondo.id, currentFondo.params.cantidadDeptos, showImpagosModal, activeModule]);

  // Agrupación de socios impagos (con al menos una cuota vencida)
  const sociosImpagosList = useMemo(() => {
    const usuarios = getUsuariosRegistrados();
    const map = new Map<
      string,
      {
        socioKey: string;
        socioNombre: string;
        socioUnidad: string;
        socioEmail: string;
        socioNum: number;
        cuotasVencidas: number;
        montoAdeudado: number;
        primeraCuotaVencida: AdminCuotaRow;
      }
    >();

    for (const c of cuotasList) {
      if (c.pagado || c.estado_calculado !== 'vencido') continue;
      const key = c.socio_id || c.socio_nombre;
      const numMatch = c.socio_unidad.match(/\d+/);
      const socioNum = numMatch ? Number(numMatch[0]) : 1;
      const padronMatch = sociosPadronList.find((p) => Number(p.numeroSocio) === socioNum);
      const userMatch = usuarios.find(
        (u) => u.role === 'socio' && Number(u.socioId) === socioNum && u.estadoSocio === 'aprobado'
      );
      const nombreVisible =
        padronMatch?.nombreCompleto && !padronMatch.nombreCompleto.startsWith('Inversor Adjudicado')
          ? padronMatch.nombreCompleto
          : userMatch?.nombre || padronMatch?.nombreCompleto || c.socio_nombre;
      const emailVisible = padronMatch?.email || userMatch?.email || '';

      const existing = map.get(key);
      if (existing) {
        existing.cuotasVencidas += 1;
        existing.montoAdeudado += c.monto;
      } else {
        map.set(key, {
          socioKey: key,
          socioNombre: nombreVisible,
          socioUnidad: c.socio_unidad,
          socioEmail: emailVisible,
          socioNum,
          cuotasVencidas: 1,
          montoAdeudado: c.monto,
          primeraCuotaVencida: c
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.montoAdeudado - a.montoAdeudado);
  }, [cuotasList, sociosPadronList]);
  const [healthData, setHealthData] = useState<AdminFondoHealth>({
    capitalRecaudado: 0,
    capitalPendiente: 0,
    tasaMorosidadPorcentaje: 0,
    montoMorosidad: 0,
    cantidadMorosos: 0,
    proximasPosesiones: []
  });

  // 1. Cargar datos del fondo seleccionado desde Supabase
  const loadFondoData = useCallback(async () => {
    setIsLoadingCuotas(true);
    try {
      const res = await fetchFondoParticipacionesYCuotas(currentFondo.id, currentFondo.params.fechaInicio);
      setCuotasList(res.cuotas);
      setHealthData(res.health);
    } catch (err) {
      console.warn('Error al cargar datos del fondo en AdminDashboard:', err);
    } finally {
      setIsLoadingCuotas(false);
    }
  }, [currentFondo.id, currentFondo.params.fechaInicio]);

  useEffect(() => {
    loadFondoData();
  }, [loadFondoData]);

  // 2. Acción Rápida: Mutation optimista para marcar cuota como Pagado / Pendiente (exige comprobante)
  const handleTogglePago = async (
    cuota: AdminCuotaRow,
    comprobanteOverride?: { url: string; nombre: string; referencia?: string }
  ) => {
    const nuevoEstado = !cuota.pagado;
    if (nuevoEstado && !cuota.comprobante_url && !comprobanteOverride?.url) {
      setCuotaModalComprobante(cuota);
      setModalComprobanteUrl('');
      setModalComprobanteNombre('');
      setModalComprobanteRef('');
      return;
    }

    setUpdatingCuotaId(cuota.id);

    // Optimistic UI Update inmediato
    const prevCuotas = [...cuotasList];
    const updatedCuotas: AdminCuotaRow[] = cuotasList.map((c) => {
      if (c.id === cuota.id) {
        return {
          ...c,
          pagado: nuevoEstado,
          estado_calculado: (nuevoEstado ? 'pagado' : 'pendiente') as 'pagado' | 'pendiente',
          fecha_pago: nuevoEstado ? new Date().toISOString() : null,
          comprobante_url: comprobanteOverride?.url || c.comprobante_url,
          comprobante_nombre: comprobanteOverride?.nombre || c.comprobante_nombre,
          comprobante_referencia: comprobanteOverride?.referencia || c.comprobante_referencia,
          estado_revision: nuevoEstado ? 'aprobado' : 'pendiente'
        };
      }
      return c;
    });

    setCuotasList(updatedCuotas);

    // Recalcular métricas de salud localmente para feedback en tiempo real
    let capitalRecaudado = 0;
    let montoMorosidad = 0;
    const morososSet = new Set<string>();

    updatedCuotas.forEach((c) => {
      if (c.pagado) {
        capitalRecaudado += c.monto;
      } else if (c.estado_calculado === 'vencido') {
        montoMorosidad += c.monto;
        morososSet.add(c.socio_nombre);
      }
    });

    setHealthData((prev) => ({
      ...prev,
      capitalRecaudado,
      montoMorosidad,
      cantidadMorosos: morososSet.size
    }));

    // Enriquecer datos del socio para emisión automática de recibo provisorio y notificación por email
    const numMatch = cuota.socio_unidad.match(/\d+/);
    const socioNum = numMatch ? Number(numMatch[0]) : 1;
    const padronMatch = sociosPadronList.find((p) => Number(p.numeroSocio) === socioNum);
    const userMatch = getUsuariosRegistrados().find(
      (u) => u.role === 'socio' && Number(u.socioId) === socioNum
    );
    const socioEmailReal = padronMatch?.email || userMatch?.email || getSocioEmailFromLocalStorage(socioNum) || '';
    const socioNombreReal =
      (padronMatch?.nombreCompleto && !padronMatch.nombreCompleto.startsWith('Inversor Adjudicado')
        ? padronMatch.nombreCompleto
        : userMatch?.nombre) || cuota.socio_nombre;

    let comprobanteConSocio:
      | {
          url?: string;
          nombre?: string;
          referencia?: string;
          monto?: number;
          nroCuota?: number;
          socioId?: number;
          socioNombre?: string;
          socioEmail?: string;
        }
      | undefined = comprobanteOverride;
    if (comprobanteOverride?.url) {
      comprobanteConSocio = {
        ...comprobanteOverride,
        monto: cuota.monto,
        nroCuota: cuota.nro_mes,
        socioId: socioNum,
        socioNombre: socioNombreReal,
        socioEmail: socioEmailReal
      };
    }

    // Persistir mutación en Base Central AWS Lightsail (y respaldo local)
    const res = await togglePagoCuotaEnSupabase(cuota.id, nuevoEstado, currentFondo.id, comprobanteConSocio);
    setUpdatingCuotaId(null);

    if (res.success) {
      apiNotificarCambioCuenta({
        usuarioEmail: socioEmailReal || currentUser.email || '',
        usuarioNombre: socioNombreReal,
        usuarioRol: 'socio',
        destinatariosExtra: socioEmailReal ? [socioEmailReal] : [],
        accion: nuevoEstado
          ? `Cuota #${cuota.nro_mes} acreditada como PAGADA`
          : `Cuota #${cuota.nro_mes} marcada como PENDIENTE`,
        detalle: `Proyecto: ${currentFondo.nombre} | Unidad: ${cuota.socio_unidad} | Cuota #${cuota.nro_mes} | Monto: $${Number(cuota.monto || 0).toLocaleString('es-AR')}${
          comprobanteOverride?.url ? ' | Con recibo provisorio adjunto' : ''
        }`
      });

      onShowToast(
        nuevoEstado
          ? comprobanteOverride?.url
            ? `✅ Cuota #${cuota.nro_mes} cobrada y recibo provisorio enviado por email al socio.`
            : `✅ Cuota #${cuota.nro_mes} de ${cuota.socio_nombre} marcada como cobrada.`
          : `↩️ Cuota #${cuota.nro_mes} de ${cuota.socio_nombre} marcada como pendiente.`
      );
    } else {
      // Revertir estado si falló
      setCuotasList(prevCuotas);
      onShowToast(`❌ Error al actualizar en la base central: ${res.error}`);
    }
  };

  // 3. Guardar y Crear Nueva Obra en Marcha activa (Local + Supabase)
  const handleCrearYGuardarFondoReal = async () => {
    setIsPublishing(true);
    try {
      // 1. Guardar y registrar como Obra en Marcha Activa (estadoPlan: 'activo')
      await saveFondo(
        currentFondo.nombre,
        currentFondo.params,
        currentFondo.gastos,
        currentFondo.anticipos,
        currentFondo.adjudicacionFijada,
        currentFondo.cesion,
        currentFondo.adelanto,
        currentFondo.id,
        currentFondo.descripcion,
        currentFondo.datosTecnicos,
        currentFondo.contratoPersonalizado,
        currentFondo.ajustes,
        'activo', // Asegurar que sea una Obra en Marcha Activa
        currentFondo.fotos,
        currentFondo.datosNegocio,
        currentFondo.gastosPorUnidad
      );

      // 2. Crear las cuotas y estructura en Supabase (si está configurado)
      const res = await crearYGuardarFondoEnSupabase(
        currentFondo.nombre,
        currentFondo.params,
        currentFondo.gastos,
        currentFondo.anticipos,
        currentFondo.adjudicacionFijada,
        currentFondo.cesion,
        currentFondo.adelanto,
        currentFondo.ajustes || [],
        currentUser.id
      );

      // 3. Notificar al sistema para actualizar listas de fondos y obras en marcha
      if (onFondoCreated) {
        onFondoCreated({
          ...currentFondo,
          estadoPlan: 'activo',
          updated_at: new Date().toISOString()
        });
      } else if (onTransformarEnObraActiva) {
        onTransformarEnObraActiva();
      }

      if (res.success) {
        onShowToast(`🎉 ¡Nueva Obra en Marcha "${currentFondo.nombre}" guardada y activada con éxito!`);
      } else {
        onShowToast(`🎉 ¡Obra en Marcha "${currentFondo.nombre}" activada con éxito! (${res.error || 'Guardado local completado'})`);
      }

      // Recargar datos
      loadFondoData();
    } catch (err: any) {
      onShowToast(`❌ Error al guardar obra en marcha: ${err.message}`);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleCopyTecnicoInviteLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?role=tecnico&fondo=${currentFondo.id}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    onShowToast('👷 Enlace de acceso al Equipo Técnico copiado. ¡Listo para compartir por WhatsApp o Email!');
  };

  // Filtrado de cuotas en la tabla interactiva
  const mesActualReferencia = 4; // Mes de ejercicio actual

  const cuotasFiltradas = useMemo(() => {
    return cuotasList.filter((c) => {
      // Filtro por texto de socio
      if (busquedaSocio) {
        const query = busquedaSocio.toLowerCase();
        const coincideSocio =
          c.socio_nombre.toLowerCase().includes(query) ||
          c.socio_unidad.toLowerCase().includes(query) ||
          c.nro_mes.toString().includes(query);
        if (!coincideSocio) return false;
      }

      // Filtro por estado
      if (filtroEstado === 'mes_actual') {
        return c.nro_mes === mesActualReferencia;
      }
      if (filtroEstado === 'morosos') {
        return c.estado_calculado === 'vencido';
      }
      if (filtroEstado === 'pagados') {
        return c.pagado;
      }
      return true; // 'todos'
    });
  }, [cuotasList, busquedaSocio, filtroEstado, mesActualReferencia]);

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* ==================================================================== */}
      {/* 1. TOP HEADER & FUND SELECTOR                                        */}
      {/* ==================================================================== */}
      <header className="bg-slate-900/70 border border-slate-800 rounded-3xl p-4 sm:p-7 shadow-xl backdrop-blur-md relative z-30">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 sm:gap-5">
          
          <div className="flex items-start sm:items-center gap-3 w-full min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center text-white shadow-lg shadow-indigo-600/20 shrink-0">
              <Shield className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                  Admin Backoffice
                </h1>
                {backendStatus.checked && (
                  backendStatus.online ? (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full whitespace-nowrap" title="Base de Datos Centralizada en AWS Lightsail activa">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      AWS Central: Conectado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full whitespace-nowrap" title="Operando en almacenamiento local del navegador">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      Modo Local
                    </span>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Selector de Fondo y Desplegable Único de Acciones */}
          <div className="flex flex-wrap sm:flex-nowrap items-end justify-center sm:justify-end gap-2.5 w-full lg:w-auto">
            {/* Select Dropdown de Fondos */}
            <div className="w-full sm:w-auto sm:min-w-[230px]">
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                Fondo Seleccionado
              </label>
              <div className="relative">
                <select
                  value={currentFondo.id}
                  onChange={(e) => onSelectFondo(e.target.value)}
                  className="w-full appearance-none bg-slate-950 border border-slate-700 hover:border-indigo-500 rounded-xl pl-3.5 pr-9 py-2 text-xs font-bold text-white outline-none cursor-pointer truncate"
                >
                  {fondosVigentes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.estadoPlan === 'simulacion' ? `🧪 ${f.nombre} (Simulación en curso)` : `🏢 ${f.nombre}`}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-2.5 pointer-events-none text-slate-400">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Desplegable Único de Acciones Administrativas */}
            <div className="relative w-full sm:w-auto" ref={accionesRef}>
              <button
                type="button"
                onClick={() => setAccionesOpen((prev) => !prev)}
                className="w-full sm:w-auto justify-center px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl border border-slate-700 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>Acciones</span>
                {unreadCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center font-extrabold">
                    {unreadCount}
                  </span>
                )}
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${accionesOpen ? 'rotate-180' : ''}`} />
              </button>

              {accionesOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl py-1.5 z-50 text-xs">
                  <button
                    type="button"
                    disabled={isPublishing}
                    onClick={() => {
                      setAccionesOpen(false);
                      handleCrearYGuardarFondoReal();
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-emerald-300 hover:bg-emerald-500/10 flex items-center gap-2.5 font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <CloudUpload className={`w-4 h-4 shrink-0 ${isPublishing ? 'animate-bounce' : ''}`} />
                    <span>{isPublishing ? 'Guardando Obra en Marcha...' : 'Guardar y crear nueva Obra en Marcha'}</span>
                  </button>

                  {onEditCurrentObra && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccionesOpen(false);
                        onEditCurrentObra();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-amber-300 hover:bg-amber-500/10 flex items-center gap-2.5 font-semibold cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 shrink-0" />
                      <span>Editar Obra</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAccionesOpen(false);
                      onOpenNewModal();
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-slate-200 hover:bg-slate-800 flex items-center gap-2.5 font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>Nueva Obra / Plantilla</span>
                  </button>

                  {backendStatus.online && (
                    <a
                      href="/api/backup"
                      download="inverfondo_db_backup.json"
                      onClick={() => setAccionesOpen(false)}
                      className="w-full text-left px-3.5 py-2.5 text-emerald-300 hover:bg-emerald-500/10 flex items-center gap-2.5 font-semibold cursor-pointer"
                    >
                      <Database className="w-4 h-4 shrink-0" />
                      <span>Backup DB (JSON)</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAccionesOpen(false);
                      setActiveModule('mensajeria');
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-purple-300 hover:bg-purple-500/10 flex items-center justify-between font-semibold cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <MessageSquare className="w-4 h-4 shrink-0" />
                      <span>Mensajería</span>
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {onNavigateLanding && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccionesOpen(false);
                        onNavigateLanding();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-slate-300 hover:bg-slate-800 flex items-center gap-2.5 font-semibold cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Ir al Sitio Web</span>
                    </button>
                  )}

                  {onSignOut && (
                    <div className="mt-1 pt-1 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setAccionesOpen(false);
                          onSignOut();
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 font-semibold cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Salir de la cuenta</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>
      </header>

      {/* ==================================================================== */}
      {/* 2. DASHBOARD GENERAL (HEALTH KPIS DEL ADMINISTRADOR)                 */}
      {/* ==================================================================== */}
      {activeModule !== 'mensajeria' && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          
          {/* KPI 1: CAPITAL TOTAL RECAUDADO */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Capital Total Recaudado
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {formatMonedaARS(healthData.capitalRecaudado)}
              </div>
              <p className="text-xs text-emerald-400 font-medium mt-1 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Acreditado e imputado a costo de obra</span>
              </p>
            </div>
          </div>

          {/* KPI 2: TASA DE MOROSIDAD */}
          <div className={`rounded-2xl p-5 sm:p-6 space-y-3 shadow-sm border transition-all ${
            healthData.cantidadMorosos > 0
              ? 'bg-gradient-to-br from-slate-900/90 to-rose-950/20 border-rose-500/30'
              : 'bg-slate-900/60 border-slate-800'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Morosidad y Cuotas Vencidas
              </span>
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                healthData.cantidadMorosos > 0
                  ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}>
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-rose-300 tracking-tight">
                {formatMonedaARS(healthData.montoMorosidad)}
              </div>
              <p className="text-xs text-rose-400 font-medium mt-1 flex items-center gap-1.5">
                <span>{healthData.cantidadMorosos} socios con cuotas en mora ({healthData.tasaMorosidadPorcentaje}% del devengado)</span>
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    cargarAlertas();
                    setShowImpagosModal(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition active:scale-95"
                >
                  <History className="w-3.5 h-3.5 text-rose-400" />
                  <span>Ver Socios Impagos ({sociosImpagosList.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cargarAlertas();
                    setShowAlertasModal(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition active:scale-95"
                  title="Configuración y registro de alertas por email"
                >
                  <Bell className="w-3.5 h-3.5 text-amber-400" />
                  <span>Alertas Email</span>
                </button>
              </div>
            </div>
          </div>

          {/* KPI 3: PRÓXIMAS POSESIONES */}
          <div className="bg-slate-900/60 border border-indigo-500/30 rounded-2xl p-5 sm:p-6 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                Próximas Posesiones (Próx. Meses)
              </span>
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                <Key className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="space-y-1.5">
                {healthData.proximasPosesiones.map((p, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-800">
                    <span className="font-bold text-white">{p.socio_nombre}</span>
                    <span className="text-indigo-300 font-mono">Mes #{p.mes_posesion} ({p.fecha_posesion})</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                🔔 Alerta fiduciaria de entrega técnica de llaves
              </p>
            </div>
          </div>

        </section>
      )}

      {/* ==================================================================== */}
      {/* 3. BARRA DE NAVEGACIÓN DE MÓDULOS DEL ADMINISTRADOR                  */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 bg-slate-900 border border-slate-800 p-1.5 rounded-2xl gap-1.5 sm:gap-2 shadow-lg no-print">
        {/* Fila 1: Operación Fiduciaria y Finanzas */}
        <button
          onClick={() => setActiveModule('cobranzas')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'cobranzas'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Wallet className="w-4 h-4 shrink-0" />
          <span>Cobranzas</span>
          {healthData.cantidadMorosos > 0 && (
            <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center font-extrabold animate-pulse shrink-0">
              {healthData.cantidadMorosos}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveModule('socios')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'socios'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>Socios</span>
        </button>

        <button
          onClick={() => setActiveModule('recibos')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'recibos'
              ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>Recibos y Facturas</span>
        </button>

        <button
          onClick={() => setActiveModule('simulador')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'simulador'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Calculator className="w-4 h-4 shrink-0" />
          <span>Simulador</span>
        </button>

        <button
          onClick={() => setActiveModule('negocio')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'negocio'
              ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span>Negocio (P&L)</span>
        </button>

        {/* Fila 2: Gestión, Obra y Comercialización */}
        <button
          onClick={() => setActiveModule('usuarios')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'usuarios'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Key className="w-4 h-4 shrink-0" />
          <span>Usuarios y Accesos</span>
        </button>

        <button
          onClick={() => setActiveModule('tecnico')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'tecnico'
              ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <HardHat className="w-4 h-4 shrink-0" />
          <span>Gestión Técnica</span>
        </button>

        <button
          onClick={() => setActiveModule('inmobiliarias')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'inmobiliarias'
              ? 'bg-cyan-700 text-white shadow-md shadow-cyan-700/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span>Inmobiliarias</span>
        </button>

        <button
          onClick={() => setActiveModule('marketing')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'marketing'
              ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Rocket className="w-4 h-4 shrink-0" />
          <span>Marketing IA</span>
        </button>

        <button
          onClick={() => setActiveModule('informes')}
          className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
            activeModule === 'informes'
              ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" />
          <span>Informes</span>
        </button>
      </div>

      {/* ==================================================================== */}
      {/* 4. MÓDULO ACTIVO: COBRANZAS (DATA GRID INTERACTIVA)                  */}
      {/* ==================================================================== */}
      {activeModule === 'cobranzas' && (
        <section className="bg-slate-900/60 border border-slate-800 rounded-3xl overflow-hidden shadow-xl space-y-0">
          
          {/* Barra de Filtros Rápidos y Buscador */}
          <div className="p-4 sm:p-6 border-b border-slate-800 bg-slate-900/80 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            
            {/* Filtros Rápidos tipo Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5 mr-1">
                <Filter className="w-3.5 h-3.5" />
                <span>Filtrar:</span>
              </span>

              <button
                onClick={() => setFiltroEstado('mes_actual')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filtroEstado === 'mes_actual'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Mes Actual (#{mesActualReferencia})
              </button>

              <button
                onClick={() => setFiltroEstado('morosos')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  filtroEstado === 'morosos'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-slate-800 text-rose-400 hover:bg-slate-700'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Vencidas ({healthData.cantidadMorosos})</span>
              </button>

              <button
                onClick={() => setFiltroEstado('pagados')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filtroEstado === 'pagados'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-800 text-emerald-400 hover:bg-slate-700'
                }`}
              >
                Abonadas ✅
              </button>

              <button
                onClick={() => setFiltroEstado('todos')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filtroEstado === 'todos'
                    ? 'bg-slate-700 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Todas las Cuotas
              </button>
            </div>

            {/* Input de Búsqueda de Socio */}
            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={busquedaSocio}
                onChange={(e) => setBusquedaSocio(e.target.value)}
                placeholder="Buscar socio, depto o cuota..."
                className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl pl-9 pr-3.5 py-2 text-xs text-white outline-none"
              />
            </div>

          </div>

          {/* Tabla / Data Grid Interactiva de Cobranzas */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-bold">
                <tr>
                  <th className="py-3.5 px-3 sm:px-4 text-left">Socio / Unidad</th>
                  <th className="py-3.5 px-2.5 xl:px-3 text-center">Nro. Cuota</th>
                  <th className="py-3.5 px-2.5 xl:px-3 text-center">Monto a Pagar</th>
                  <th className="py-3.5 px-2.5 xl:px-3 text-center">Vencimiento</th>
                  <th className="py-3.5 px-2.5 xl:px-3 text-center">Estado</th>
                  <th className="py-3.5 px-2.5 xl:px-3 text-center">Comprobante</th>
                  <th className="py-3.5 px-2.5 xl:px-4 text-center">Acción Rápida (1-Clic)</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-800/60 font-medium">
                {isLoadingCuotas ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto text-indigo-400 mb-2" />
                      <span>Cargando datos de cobranzas desde Base Central AWS...</span>
                    </td>
                  </tr>
                ) : cuotasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No se encontraron cuotas para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  cuotasFiltradas.map((cuota) => {
                    const isUpdatingThis = updatingCuotaId === cuota.id;

                    return (
                      <tr
                        key={cuota.id}
                        className={`transition-colors ${
                          cuota.estado_calculado === 'vencido'
                            ? 'bg-rose-950/10 hover:bg-rose-950/20'
                            : cuota.pagado
                            ? 'bg-emerald-950/5 hover:bg-emerald-950/15'
                            : 'hover:bg-slate-850/50'
                        }`}
                      >
                        {/* Socio / Unidad */}
                        <td className="py-3.5 px-3 sm:px-4">
                          <div className="font-bold text-white text-sm">
                            {cuota.socio_nombre}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {cuota.socio_unidad}
                          </span>
                        </td>

                        {/* Nro Cuota */}
                        <td className="py-3.5 px-2.5 xl:px-3 font-mono font-bold text-slate-200 text-center whitespace-nowrap">
                          Cuota #{cuota.nro_mes}
                        </td>

                        {/* Monto */}
                        <td className="py-3.5 px-2.5 xl:px-3 font-extrabold text-white text-sm text-center whitespace-nowrap">
                          {formatMonedaARS(cuota.monto)}
                        </td>

                        {/* Vencimiento */}
                        <td className="py-3.5 px-2.5 xl:px-3 text-slate-300 text-center whitespace-nowrap">
                          {cuota.fecha_vencimiento}
                        </td>

                        {/* Estado */}
                        <td className="py-3.5 px-2.5 xl:px-3 text-center whitespace-nowrap">
                          {cuota.pagado ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Pagado</span>
                            </span>
                          ) : cuota.estado_revision === 'en_revision' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              <Clock className="w-3 h-3" />
                              <span>En Revisión</span>
                            </span>
                          ) : cuota.estado_calculado === 'vencido' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Vencida</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                              <Clock className="w-3 h-3" />
                              <span>Pendiente</span>
                            </span>
                          )}
                        </td>

                        {/* Comprobante */}
                        <td className="py-3.5 px-2.5 xl:px-3 text-center whitespace-nowrap">
                          {cuota.comprobante_url ? (
                            <button
                              type="button"
                              onClick={() =>
                                setCuotaVisor({
                                  titulo: `Comprobante Cuota #${cuota.nro_mes} - ${cuota.socio_nombre}`,
                                  url: cuota.comprobante_url!,
                                  nombre: cuota.comprobante_nombre || `comprobante_cuota_${cuota.nro_mes}.pdf`
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Ver</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-500 italic">Sin adjunto</span>
                          )}
                        </td>

                        {/* Acción Rápida (1-Clic Mutation) */}
                        <td className="py-3.5 px-2.5 xl:px-4 text-center whitespace-nowrap">
                          <button
                            onClick={() => handleTogglePago(cuota)}
                            disabled={isUpdatingThis}
                            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all inline-flex items-center justify-center gap-1.5 mx-auto cursor-pointer shadow-sm disabled:opacity-50 ${
                              cuota.pagado
                                ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
                            }`}
                          >
                            {isUpdatingThis ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : cuota.pagado ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Cobrado</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Marcar Pagado</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex justify-between items-center text-xs text-slate-400">
            <span>
              Mostrando <strong>{cuotasFiltradas.length}</strong> de {cuotasList.length} cuotas registradas
            </span>
            <span className="text-[11px]">
              💡 Las mutaciones de cobranza se aplican instantáneamente (Optimistic UI) y se sincronizan con la Base Central AWS Lightsail.
            </span>
          </div>

        </section>
      )}

      {/* ==================================================================== */}
      {/* 4.1. MÓDULO: GESTIÓN DE SOCIOS Y CONTRATOS FIRMADAS                  */}
      {/* ==================================================================== */}
      {activeModule === 'socios' && (
        <GestionSociosAdmin
          currentFondo={currentFondo}
          onShowToast={onShowToast}
        />
      )}

      {/* ==================================================================== */}
      {/* 4.2. MÓDULO: GESTIÓN DE USUARIOS Y ACCESOS AL SISTEMA                 */}
      {/* ==================================================================== */}
      {activeModule === 'usuarios' && (
        <GestionUsuariosAdmin
          currentUser={currentUser}
          onShowToast={onShowToast}
          onSwitchUser={onSwitchUser}
          cantidadDeptos={currentFondo.params.cantidadDeptos}
        />
      )}

      {/* ==================================================================== */}
      {/* 5. MÓDULO: SIMULADOR FINANCIERO COMPLETO (INYECCIÓN DE HIJOS)        */}
      {/* ==================================================================== */}
      {activeModule === 'simulador' && (
        <div className="space-y-6 animate-fade-in">
          {currentFondo.estadoPlan === 'simulacion' && onTransformarEnObraActiva && (
            <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-emerald-950/40 border border-amber-500/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg shadow-amber-500/5">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-amber-400 uppercase tracking-wider">
                      Modo Simulación / Estructuración
                    </span>
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-bold">
                      Laboratorio Abierto
                    </span>
                  </div>
                  <h4 className="text-sm sm:text-base font-extrabold text-white">
                    ¿Este plan está listo para lanzarse al mercado?
                  </h4>
                  <p className="text-xs text-slate-400 max-w-xl">
                    Podés transformar esta simulación en una <strong>Obra Activa</strong> para fijar las condiciones del fideicomiso, habilitar la recaudación del Mes 0 y publicarla en la sección de Obras en Marcha.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onTransformarEnObraActiva}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition-all flex items-center gap-2 shrink-0 cursor-pointer active:scale-95"
              >
                <Rocket className="w-4 h-4" />
                <span>Transformar en Obra Activa</span>
              </button>
            </div>
          )}
          {childrenSimulador}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 6. MÓDULO: GESTIÓN TÉCNICA                                           */}
      {/* ==================================================================== */}
      {activeModule === 'tecnico' && childrenTecnico && (
        <div className="space-y-6 animate-fade-in">
          {/* Banner de gestión y enlaces de invitación para profesionales de obra */}
          <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-amber-950/30 border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <HardHat className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Portal del Equipo Técnico & Dirección de Obra</span>
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-semibold">
                    Acceso Colaborativo
                  </span>
                </h4>
                <p className="text-xs text-slate-400">
                  Permite a arquitectos, agrimensores y constructores actualizar certificados de avance y expedientes sin acceso a finanzas.
                </p>
              </div>
            </div>

            <button
              onClick={handleCopyTecnicoInviteLink}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 shrink-0 cursor-pointer active:scale-95"
              title="Copiar enlace directo para enviar al arquitecto o jefe de obra"
            >
              <HardHat className="w-3.5 h-3.5" />
              <span>Copiar Enlace de Acceso Técnico</span>
            </button>
          </div>

          {childrenTecnico}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 7. MÓDULO: MENSAJERÍA FIDUCIARIA                                     */}
      {/* ==================================================================== */}
      {activeModule === 'mensajeria' && childrenMensajeria && (
        <div className="space-y-6 animate-fade-in">
          {childrenMensajeria}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 8. MÓDULO: GESTIÓN DEL NEGOCIO TOTAL (ESTADO DE RESULTADOS & P&L)   */}
      {/* ==================================================================== */}
      {activeModule === 'negocio' && (
        <GestionNegocioProyecto
          currentFondo={currentFondo}
          cuotasList={cuotasList}
          healthData={healthData}
          onUpdateDatosNegocio={onUpdateDatosNegocio || (() => {})}
          onShowToast={onShowToast}
        />
      )}

      {/* ==================================================================== */}
      {/* 9. MÓDULO: INFORMES PERSONALIZADOS A ELECCIÓN                        */}
      {/* ==================================================================== */}
      {activeModule === 'informes' && (
        <InformesAdmin
          fondosVigentes={fondosVigentes}
          currentFondo={currentFondo}
          cuotasList={cuotasList}
          healthData={healthData}
          onShowToast={onShowToast}
        />
      )}

      {/* ==================================================================== */}
      {/* 10. MÓDULO: GESTIÓN INTEGRAL DE RECIBOS Y FACTURAS OFICIALES         */}
      {/* ==================================================================== */}
      {activeModule === 'recibos' && (
        <RecibosAdmin
          currentFondo={currentFondo}
          onShowToast={(_title, msg) => onShowToast(msg)}
        />
      )}

      {/* ==================================================================== */}
      {/* 11. MÓDULO: MARKETING IA & PROSPECTOS (MODO STAND-BY)                */}
      {/* ==================================================================== */}
      {activeModule === 'marketing' && (
        <MarketingAdmin
          currentFondo={currentFondo}
          onShowToast={onShowToast}
        />
      )}

      {/* ==================================================================== */}
      {/* 12. MÓDULO: INMOBILIARIAS PARTNERS (ARRIENDOS Y VENTAS)              */}
      {/* ==================================================================== */}
      {activeModule === 'inmobiliarias' && (
        <InmobiliariasAdmin
          currentFondo={currentFondo}
          onShowToast={onShowToast}
        />
      )}

      {/* MODAL OBLIGATORIO: ADJUNTAR COMPROBANTE AL MARCAR PAGO */}
      {cuotaModalComprobante && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 bg-slate-950/85 backdrop-blur-sm overflow-y-auto">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-[calc(100vw-1rem)] sm:max-w-md w-full p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  <span>Comprobante Obligatorio de Pago</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {cuotaModalComprobante.socio_nombre} • Cuota #{cuotaModalComprobante.nro_mes} ({formatMonedaARS(cuotaModalComprobante.monto)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCuotaModalComprobante(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Referencia / N° de Operación (Opcional)
                </label>
                <input
                  type="text"
                  value={modalComprobanteRef}
                  onChange={(e) => setModalComprobanteRef(e.target.value)}
                  placeholder="Ej: TR-20261201-445"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Archivo del Comprobante (PDF o Imagen) <span className="text-rose-400">*</span>
                </label>
                <label className="block border-2 border-dashed border-emerald-500/40 hover:border-emerald-400 rounded-xl p-4 text-center cursor-pointer bg-slate-950/70 transition">
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 5 * 1024 * 1024) {
                        onShowToast('❌ El archivo no puede superar los 5 MB.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        setModalComprobanteUrl(String(reader.result || ''));
                        setModalComprobanteNombre(file.name);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  {modalComprobanteUrl ? (
                    <span className="text-xs font-bold text-emerald-300 block truncate">
                      ✅ {modalComprobanteNombre} (Clic para cambiar)
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-amber-300 block">
                      📎 Clic para adjuntar el comprobante de pago (Obligatorio)
                    </span>
                  )}
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCuotaModalComprobante(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!modalComprobanteUrl}
                onClick={async () => {
                  const target = cuotaModalComprobante;
                  const payload = {
                    url: modalComprobanteUrl,
                    nombre: modalComprobanteNombre,
                    referencia: modalComprobanteRef.trim()
                  };
                  setCuotaModalComprobante(null);
                  await handleTogglePago(target, payload);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                Aprobar y Marcar Pagado
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL VISOR DE COMPROBANTE DE CUOTA */}
      {cuotaVisor && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 bg-slate-950/90 backdrop-blur-md overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-[calc(100vw-1rem)] sm:max-w-2xl w-full p-3.5 sm:p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-white truncate">{cuotaVisor.titulo}</h3>
              <div className="flex items-center gap-2">
                <a
                  href={cuotaVisor.url}
                  download={cuotaVisor.nombre}
                  className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  Descargar
                </a>
                <button
                  type="button"
                  onClick={() => setCuotaVisor(null)}
                  className="text-slate-400 hover:text-white p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[70vh] overflow-auto bg-slate-950 rounded-xl p-2 flex items-center justify-center">
              {cuotaVisor.url.startsWith('data:application/pdf') ? (
                <iframe src={cuotaVisor.url} title={cuotaVisor.nombre} className="w-full h-[65vh] rounded-lg" />
              ) : (
                <img src={cuotaVisor.url} alt={cuotaVisor.nombre} className="max-h-[65vh] object-contain rounded-lg" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE SOCIOS IMPAGOS Y MOROSIDAD */}
      {showImpagosModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
          <div className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-[calc(100vw-1rem)] sm:max-w-3xl w-full p-3.5 sm:p-5 shadow-2xl space-y-4 max-h-[calc(100vh-5rem)] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Socios Impagos y Cuotas Vencidas</h3>
                  <p className="text-xs text-slate-400">
                    Obra: {currentFondo.nombre} • {sociosImpagosList.length} socios con cuotas vencidas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowImpagosModal(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto overflow-x-auto flex-1">
              {sociosImpagosList.length === 0 ? (
                <div className="py-10 text-center text-sm text-emerald-400 font-semibold">
                  ✅ No hay socios con cuotas vencidas en esta obra.
                </div>
              ) : (
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">Socio / Unidad</th>
                      <th className="py-2.5 px-3">Email</th>
                      <th className="py-2.5 px-3 text-center">Cuotas Vencidas</th>
                      <th className="py-2.5 px-3 text-right">Monto en Mora</th>
                      <th className="py-2.5 px-3 text-right">Ficha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {sociosImpagosList.map((item) => (
                      <tr key={item.socioKey} className="hover:bg-slate-800/30">
                        <td className="py-3 px-3">
                          <strong className="text-white block">{item.socioNombre}</strong>
                          <span className="text-[11px] text-slate-400">{item.socioUnidad}</span>
                        </td>
                        <td className="py-3 px-3 text-slate-300 font-mono text-[11px]">
                          {item.socioEmail || 'Sin email registrado'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold">
                            {item.cuotasVencidas}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-rose-300">
                          {formatMonedaARS(item.montoAdeudado)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setFichaSocioHistorica({
                                socioKey: item.socioKey,
                                socioNombre: item.socioNombre,
                                socioUnidad: item.socioUnidad,
                                socioEmail: item.socioEmail,
                                socioNum: item.socioNum
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Abrir Ficha Histórica</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL FICHA HISTÓRICA DE MOVIMIENTOS DEL SOCIO */}
      {fichaSocioHistorica && (() => {
        const movimientos = cuotasList
          .filter((c) => (c.socio_id || c.socio_nombre) === fichaSocioHistorica.socioKey)
          .sort((a, b) => a.nro_mes - b.nro_mes);
        const totalPagado = movimientos.filter((m) => m.pagado).reduce((acc, m) => acc + m.monto, 0);
        const totalVencido = movimientos
          .filter((m) => !m.pagado && m.estado_calculado === 'vencido')
          .reduce((acc, m) => acc + m.monto, 0);
        const totalPendiente = movimientos.filter((m) => !m.pagado).reduce((acc, m) => acc + m.monto, 0);
        const primeraVencida = movimientos.find((m) => !m.pagado && m.estado_calculado === 'vencido');
        const avisoEnviadoReciente = primeraVencida
          ? alertasData.alertas.find(
              (a) =>
                a.estadoEmail === 'enviado' &&
                a.fondoId === currentFondo.id &&
                Number(a.socioId) === Number(fichaSocioHistorica.socioNum) &&
                Number(a.nroCuota) === Number(primeraVencida.nro_mes)
            )
          : undefined;
        const enviadoUltimas24h = Boolean(
          avisoEnviadoReciente &&
            Date.now() - new Date(avisoEnviadoReciente.fechaEnvio).getTime() < 24 * 60 * 60 * 1000
        );

        return (
          <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 bg-slate-950/90 backdrop-blur-md overflow-y-auto">
            <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl max-w-[calc(100vw-1rem)] sm:max-w-5xl w-full p-3.5 sm:p-5 shadow-2xl space-y-4 max-h-[calc(100vh-5rem)] flex flex-col">
              <div className="flex flex-col gap-3 border-b border-slate-800 pb-3 shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 block">
                      Ficha Histórica de Movimientos • {currentFondo.nombre}
                    </span>
                    <h3 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
                      {fichaSocioHistorica.socioNombre} ({fichaSocioHistorica.socioUnidad})
                    </h3>
                    {fichaSocioHistorica.socioEmail && (
                      <span className="text-xs text-slate-400 font-mono break-all">{fichaSocioHistorica.socioEmail}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFichaSocioHistorica(null)}
                    className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
                    title="Cerrar ficha"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {(avisoEnviadoReciente || (fichaSocioHistorica.socioEmail && primeraVencida)) && (
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    {avisoEnviadoReciente && (
                      <span
                        className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                        title={
                          avisoEnviadoReciente.messageId
                            ? `Confirmado por Gmail (${avisoEnviadoReciente.messageId})`
                            : 'Confirmado por servidor SMTP'
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>
                          Aviso enviado{' '}
                          {new Date(avisoEnviadoReciente.fechaEnvio).toLocaleString('es-AR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false
                          })}{' '}
                          hs
                        </span>
                      </span>
                    )}
                    {fichaSocioHistorica.socioEmail && primeraVencida && (
                      <button
                        type="button"
                        disabled={enviandoAvisoManual || enviadoUltimas24h}
                        onClick={async () => {
                          setEnviandoAvisoManual(true);
                          try {
                            const res = await apiEnviarAlertaManual({
                              fondoId: currentFondo.id,
                              fondoNombre: currentFondo.nombre,
                              socioId: fichaSocioHistorica.socioNum,
                              socioNombre: fichaSocioHistorica.socioNombre,
                              socioEmail: fichaSocioHistorica.socioEmail,
                              nroCuota: primeraVencida.nro_mes,
                              fechaVencimiento: primeraVencida.fecha_vencimiento,
                              tipo: 'cuota_vencida'
                            });
                            if (res) {
                              await cargarAlertas();
                              if (res.alreadySent) {
                                onShowToast('ℹ️ Este aviso ya fue enviado en las últimas 24 horas (protección anti-duplicados).');
                              } else if (res.estadoEmail === 'enviado') {
                                onShowToast(`📧 Aviso de cuota vencida entregado a Gmail para ${fichaSocioHistorica.socioEmail}`);
                              } else {
                                onShowToast('📝 Alerta registrada en sistema (verificá SMTP en AWS).');
                              }
                            }
                          } finally {
                            setEnviandoAvisoManual(false);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                          enviadoUltimas24h
                            ? 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                            : 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-50'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {enviandoAvisoManual
                            ? 'Enviando...'
                            : enviadoUltimas24h
                            ? 'Aviso enviado hoy'
                            : 'Enviar Aviso de Mora'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
                <div className="bg-emerald-950/25 border border-emerald-500/30 rounded-xl p-3 text-center sm:text-left">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase block">Total Abonado</span>
                  <strong className="text-lg font-black text-white">{formatMonedaARS(totalPagado)}</strong>
                </div>
                <div className="bg-rose-950/25 border border-rose-500/30 rounded-xl p-3 text-center sm:text-left">
                  <span className="text-[10px] font-bold text-rose-400 uppercase block">Monto en Mora</span>
                  <strong className="text-lg font-black text-rose-300">{formatMonedaARS(totalVencido)}</strong>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-center sm:text-left">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Saldo Total Pendiente</span>
                  <strong className="text-lg font-black text-slate-200">{formatMonedaARS(totalPendiente)}</strong>
                </div>
              </div>

              <div className="overflow-y-auto overflow-x-auto flex-1">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 whitespace-nowrap">Cuota</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Vencimiento</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Monto</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Estado</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Aviso Email</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Fecha Pago</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Comprobante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {movimientos.map((m) => {
                      const alertaCuota = alertasData.alertas.find(
                        (a) =>
                          a.estadoEmail === 'enviado' &&
                          a.fondoId === currentFondo.id &&
                          Number(a.socioId) === Number(fichaSocioHistorica.socioNum) &&
                          Number(a.nroCuota) === Number(m.nro_mes)
                      );
                      return (
                        <tr key={m.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 px-3 font-mono font-bold text-white whitespace-nowrap">Cuota #{m.nro_mes}</td>
                          <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{m.fecha_vencimiento}</td>
                          <td className="py-2.5 px-3 font-bold text-white whitespace-nowrap">{formatMonedaARS(m.monto)}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {m.pagado ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-bold whitespace-nowrap">✅ Pagado</span>
                            ) : m.estado_revision === 'en_revision' ? (
                              <span className="inline-flex items-center gap-1 text-sky-300 font-bold whitespace-nowrap">🔎 En Revisión</span>
                            ) : m.estado_calculado === 'vencido' ? (
                              <span className="inline-flex items-center gap-1 text-rose-400 font-bold whitespace-nowrap">⚠️ Vencida</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-300 font-bold whitespace-nowrap">⏳ Pendiente</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {alertaCuota ? (
                              <div className="inline-flex flex-col whitespace-nowrap">
                                <span className="text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                                  ✓ Enviado ({alertaCuota.tipo === 'cuota_vencida' ? 'Mora' : 'Previo 10d'})
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap">
                                  {new Date(alertaCuota.fechaEnvio).toLocaleString('es-AR', {
                                    day: '2-digit',
                                    month: '2-digit',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false
                                  })}{' '}
                                  hs
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                            {m.fecha_pago ? String(m.fecha_pago).slice(0, 10) : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {m.comprobante_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setCuotaVisor({
                                    titulo: `Comprobante Cuota #${m.nro_mes} - ${fichaSocioHistorica.socioNombre}`,
                                    url: m.comprobante_url!,
                                    nombre: m.comprobante_nombre || `comprobante_${m.nro_mes}.pdf`
                                  })
                                }
                                className="px-2 py-1 rounded bg-indigo-500/20 text-indigo-300 text-[11px] font-bold cursor-pointer"
                              >
                                Ver
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-600">—</span>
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
        );
      })()}

      {/* MODAL PANEL DE ALERTAS AUTOMÁTICAS POR EMAIL */}
      {showAlertasModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-[calc(100vw-1rem)] sm:max-w-3xl w-full p-3.5 sm:p-5 shadow-2xl space-y-4 max-h-[calc(100vh-5rem)] flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3 shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400" />
                  <span>Alertas Automáticas de Vencimiento y Mora</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Remitente: <strong className="text-slate-200">{alertasData.remitente}</strong> • Estado SMTP:{' '}
                  {alertasData.smtpConfigurado ? (
                    <span className="text-emerald-400 font-bold">🟢 Gmail SMTP Activo</span>
                  ) : (
                    <span className="text-amber-300 font-bold">🟡 Falta configurar SMTP_PASS en Lightsail</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={ejecutandoAlertas}
                  onClick={async () => {
                    setEjecutandoAlertas(true);
                    const res = await apiEjecutarAlertas();
                    setEjecutandoAlertas(false);
                    if (res) {
                      await cargarAlertas();
                      onShowToast(`📧 Verificación completada (${res.hoyIso}): ${res.generadas} alertas nuevas generadas (${res.enviadasEmail} enviadas por email).`);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer"
                >
                  {ejecutandoAlertas ? 'Verificando...' : 'Verificar y Enviar Ahora'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAlertasModal(false)}
                  className="text-slate-400 hover:text-white p-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 space-y-2">
              {alertasData.alertas.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Aún no se registraron alertas automáticas enviadas. El servidor verifica cada 30 minutos (10 días antes del vencimiento y a las 00:00 hs del día siguiente al vencimiento).
                </div>
              ) : (
                alertasData.alertas.map((a) => (
                  <div key={a.id} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            a.tipo === 'cuota_vencida'
                              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {a.tipo === 'cuota_vencida' ? 'Cuota Vencida' : 'Aviso 10 días antes'}
                        </span>
                        <strong className="text-white">{a.socioNombre}</strong>
                        <span className="text-slate-400 font-mono text-[11px]">({a.socioEmail})</span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-300">
                        {a.estadoEmail === 'enviado'
                          ? '🟢 Email enviado'
                          : a.estadoEmail === 'pendiente_smtp'
                          ? '🟡 Guardado (sin SMTP_PASS)'
                          : `🔴 Error: ${a.errorEmail || 'SMTP'}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{a.fondoNombre}</span>
                      <span>•</span>
                      <span className="whitespace-nowrap">Cuota #{a.nroCuota}</span>
                      <span>•</span>
                      <span className="whitespace-nowrap">Vto: {a.fechaVencimiento}</span>
                      <span>•</span>
                      <span className="whitespace-nowrap font-mono">
                        {new Date(a.fechaEnvio).toLocaleString('es-AR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false
                        })}{' '}
                        hs
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminDashboard;
