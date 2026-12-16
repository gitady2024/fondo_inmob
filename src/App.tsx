import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import type {
  ParametrosFondoState,
  GastosConfigState,
  CesionConfigState,
  AdelantoConfigState,
  AjusteCuota,
  FlujoSocioCalculado,
  EstadoPlanFondo
} from './types/fondo';
import type { UserProfile, UserRole } from './types/auth';
import { ADMIN_USER, TECNICO_USER, GUEST_SOCIO_USER } from './types/auth';
import { calcularGastos, calcularFlujoIndividual, resolverGastosUnidad } from './utils/calculations';
import {
  getAllFondos,
  saveFondo,
  createFondoFromTemplate,
  crearSimulacionDesdeCero,
  duplicateFondo,
  deleteFondo,
  eliminarSimulacionDeBase,
  esSimulacion,
  getStoredCurrentFondoId,
  setStoredCurrentFondoId,
  getStoredFondosSync,
  PLANTILLAS_PREDEFINIDAS
} from './services/fondoService';
import type { FondoGuardado } from './services/fondoService';
import { verificarEstadoSocio } from './services/userService';
import { HeaderPrincipal } from './components/HeaderPrincipal';
import { FundSwitcher } from './components/FundSwitcher';
import { NewFundModal } from './components/NewFundModal';
import { LoginModal } from './components/LoginModal';
import { PortalSocio } from './components/PortalSocio';
import { AdminDashboard } from './components/AdminDashboard';
import { PortalAccesoPerfiles } from './components/PortalAccesoPerfiles';
import { ParametrosFondo } from './components/ParametrosFondo';
import { GastosAdjudicacion } from './components/GastosAdjudicacion';
import { MatrizAnticipos } from './components/MatrizAnticipos';
import { CesionContractual } from './components/CesionContractual';
import { AdelantoCapital } from './components/AdelantoCapital';
import { AjustesMayoresCostos } from './components/AjustesMayoresCostos';
import { CuentaIndividual } from './components/CuentaIndividual';
import { ResumenConsolidado } from './components/ResumenConsolidado';
import { SupabaseModal } from './components/SupabaseModal';
import { DossierModal } from './components/DossierModal';
import { DossierInversoresPage } from './components/DossierInversoresPage';
import { ModuloTecnico } from './components/ModuloTecnico';
import { PortalInmobiliaria } from './components/PortalInmobiliaria';
import { ContratoModal } from './components/ContratoModal';
import { CentroMensajes } from './components/CentroMensajes';
import { Footer } from './components/Footer';
import { ChatbotAsesor } from './components/ChatbotAsesor';
import { StickyKPIs } from './components/StickyKPIs';
import { CapitalFlowChart } from './components/CapitalFlowChart';
import { PossessionTimeline } from './components/PossessionTimeline';
import { ScenarioToolbar } from './components/common/ScenarioToolbar';
import { Toast } from './components/common/Toast';
import { SkeletonChart, SkeletonTimeline, SkeletonSummaryCard, SkeletonTableRow } from './components/common/SkeletonLoader';
import { useUrlState, type UrlScenarioParams } from './hooks/useUrlState';
import { exportarReporteEjecutivoPDF } from './utils/exportToPDF';
import { exportarCuadroMarchaCSV } from './utils/exportToCSV';
import { getUnreadCount } from './services/mensajeService';
import type { DatosTecnicosProyecto } from './types/tecnico';
import { DATOS_TECNICOS_DEFAULT } from './types/tecnico';
import { HardHat, LogOut, ArrowLeft, Shield } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { LandingPage } from './components/LandingPage';
import { trackSimuladorInicio, trackSimulacionCompartida } from './services/analyticsService';
import { ObrasAdminModal } from './components/ObrasAdminModal';
import { ObraDetallePage } from './components/ObraDetallePage';
import { ObrasEnMarchaPage } from './components/ObrasEnMarchaPage';
import { PreinscripcionModal } from './components/PreinscripcionModal';

export const App: React.FC = () => {
  const {
    userProfile: authProfile,
    signIn: handleSupabaseSignIn,
    signUp: handleSupabaseSignUp,
    signOut: handleSupabaseSignOut,
    setDevUser
  } = useAuth();

  const [devUser, setDevUserOverride] = useState<UserProfile | null>(null);
  const currentUser: UserProfile | null = authProfile || devUser;

  // Verificación reactiva de admisión fiduciaria para socios inversores
  const verificacionSocio = useMemo(() => {
    return currentUser ? verificarEstadoSocio(currentUser) : null;
  }, [currentUser]);

  // Si el usuario tiene rol 'socio' pero aún no cumple los requisitos fiduciarios (Art. 1666 CCCN),
  // conserva su identidad de cuenta activa (sin isGuest forzado) pero sin unidad fija asignada hasta ser admitido
  const currentUserEfectivo = useMemo(() => {
    if (!currentUser) return null;
    const esVisitanteAnonimo =
      currentUser.id === 'invitado' || (!currentUser.email && Boolean(currentUser.isGuest));
    if (currentUser.role === 'socio') {
      const verif = verificarEstadoSocio(currentUser);
      if (!verif.esAprobado) {
        return {
          ...currentUser,
          isGuest: esVisitanteAnonimo,
          socioId: undefined, // Nunca tiene unidad fija asignada hasta ser admitido formalmente
          estadoSocio: verif.estado
        };
      }
    }
    return {
      ...currentUser,
      isGuest: esVisitanteAnonimo
    };
  }, [currentUser]);
  const [loginInitialRole, setLoginInitialRole] = useState<UserRole>('admin');
  const [isLoginOpen, setIsLoginOpen] = useState<boolean>(false);
  const currentFondoRef = useRef<FondoGuardado | null>(null);

  // Manejador centralizado para salir de la cuenta en cualquier perfil
  const handleSignOutAll = useCallback(async () => {
    const activeFondo = currentFondoRef.current;
    if (activeFondo && (activeFondo.estadoPlan === 'simulacion' || esSimulacion(activeFondo))) {
      await eliminarSimulacionDeBase(activeFondo.id);
      setFondosList((prev) => prev.filter((f) => f.id !== activeFondo.id));
    }
    await handleSupabaseSignOut();
    setDevUserOverride(null);
    setDevUser(null);
    setToastMessage('👋 Sesión cerrada correctamente.');
  }, [handleSupabaseSignOut, setDevUser]);

  // Detección de ruta inicial: Separación de entornos (/ vs /dossier vs /obras vs /app vs /obra o /obra-detalle vs /gestion-fiduciaria)
  const getInitialRoute = (): 'landing' | 'app' | 'obra-detalle' | 'obras' | 'gestion-fiduciaria' | 'dossier' => {
    if (typeof window === 'undefined') return 'landing';
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    if (
      path.includes('/gestion-fiduciaria') ||
      path.includes('/admin') ||
      hash.includes('/gestion-fiduciaria') ||
      hash.includes('/admin')
    ) {
      return 'gestion-fiduciaria';
    }
    if (path.includes('/dossier') || hash.includes('/dossier')) {
      return 'dossier';
    }
    if (path.includes('/obras') || hash.includes('/obras') || hash.includes('obras-en-marcha')) {
      return 'obras';
    }
    if (path.includes('/obra') || hash.includes('/obra') || hash.includes('obra-detalle')) {
      return 'obra-detalle';
    }
    if (
      path.includes('/app') ||
      path.includes('/acceso') ||
      hash.includes('/app') ||
      hash.includes('/acceso')
    ) {
      return 'app';
    }
    return 'landing';
  };

  const [currentRoute, setCurrentRoute] = useState<'landing' | 'app' | 'obra-detalle' | 'obras' | 'gestion-fiduciaria' | 'dossier'>(getInitialRoute);
  const [dossierAutoPrint, setDossierAutoPrint] = useState<boolean>(false);
  const [obraDetalleId, setObraDetalleId] = useState<string | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    try {
      const searchStr = window.location.search || (window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '');
      const urlParams = new URLSearchParams(searchStr);
      return urlParams.get('id') || undefined;
    } catch {
      return undefined;
    }
  });

  // Navegación fluida entre la landing pública (/), la página de obras (/obras), el detalle de obra (/obra), el portal del socio (/app) y la gestión fiduciaria (/gestion-fiduciaria)
  const navigateTo = useCallback(
    (
      route: 'landing' | 'app' | 'obra-detalle' | 'obras' | 'gestion-fiduciaria' | 'dossier',
      options?: { openLoginRole?: UserRole; guestSim?: boolean; obraId?: string }
    ) => {
      setCurrentRoute(route);
      if (options?.obraId) {
        setObraDetalleId(options.obraId);
      }
      const targetPath =
        route === 'landing'
          ? '/'
          : route === 'dossier'
          ? '/dossier'
          : route === 'gestion-fiduciaria'
          ? '/gestion-fiduciaria'
          : route === 'app'
          ? '/app'
          : route === 'obras'
          ? '/obras'
          : options?.obraId
          ? `/obra?id=${encodeURIComponent(options.obraId)}`
          : '/obra';

      const hashTarget =
        route === 'landing'
          ? '#/'
          : route === 'dossier'
          ? '#/dossier'
          : route === 'gestion-fiduciaria'
          ? '#/gestion-fiduciaria'
          : route === 'app'
          ? '#/app'
          : route === 'obras'
          ? '#/obras'
          : `#/obra${options?.obraId ? `?id=${encodeURIComponent(options.obraId)}` : ''}`;

      try {
        if (window.location.protocol === 'file:') {
          window.location.hash = hashTarget;
        } else {
          window.history.pushState({ route, obraId: options?.obraId }, '', targetPath);
        }
      } catch {
        window.location.hash = hashTarget;
      }

      // Reiniciar scroll al tope absoluto de la ventana (header) al cambiar de ruta
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      } catch {
        window.scrollTo(0, 0);
      }

      // Si salimos de la app hacia otra ruta (landing, obras, obra-detalle) y el fondo activo es una simulación temporal, eliminarla de la base
      if (route !== 'app' && route !== 'gestion-fiduciaria') {
        const activeFondo = currentFondoRef.current;
        if (activeFondo && (activeFondo.estadoPlan === 'simulacion' || esSimulacion(activeFondo))) {
          eliminarSimulacionDeBase(activeFondo.id);
          setFondosList((prev) => prev.filter((f) => f.id !== activeFondo.id));
        }
      }

      if (route === 'landing' || route === 'obras') {
        if (devUser?.isGuest || devUser?.id === 'invitado') {
          setDevUserOverride(null);
          setDevUser(null);
        }
      } else if (route === 'app') {
        if (options?.guestSim) {
          setDevUserOverride(GUEST_SOCIO_USER);
          setDevUser(GUEST_SOCIO_USER);
        }
        if (options?.openLoginRole) {
          setLoginInitialRole(options.openLoginRole);
          setIsLoginOpen(true);
        }
      } else if (route === 'gestion-fiduciaria') {
        if (options?.openLoginRole) {
          setLoginInitialRole(options.openLoginRole);
          setIsLoginOpen(true);
        }
      }
    },
    [devUser, setDevUser]
  );

  // Manejo de selección de portales desde el menú de la cabecera
  const handleSelectPortal = useCallback(
    (portal: 'admin' | 'socio' | 'tecnico' | 'inmobiliaria') => {
      if (portal === 'admin') {
        if (currentUser?.role === 'admin') {
          navigateTo('gestion-fiduciaria');
        } else {
          setLoginInitialRole('admin');
          setIsLoginOpen(true);
        }
      } else if (portal === 'socio') {
        if (currentUser?.role === 'socio') {
          navigateTo('app');
        } else {
          setLoginInitialRole('socio');
          setIsLoginOpen(true);
        }
      } else if (portal === 'tecnico') {
        if (currentUser?.role === 'tecnico') {
          navigateTo('app');
        } else {
          setLoginInitialRole('tecnico');
          setIsLoginOpen(true);
        }
      } else if (portal === 'inmobiliaria') {
        if (currentUser?.role === 'inmobiliaria') {
          navigateTo('app');
        } else {
          setLoginInitialRole('inmobiliaria');
          setIsLoginOpen(true);
        }
      }
    },
    [currentUser, navigateTo, setDevUser]
  );

  // Navegación fluida a secciones fijas de la landing (Inverfondo vs UVA, Cómo Funciona, Seguridad) desde cualquier página
  const handleNavigateSection = useCallback(
    (sectionId: string) => {
      if (currentRoute !== 'landing') {
        navigateTo('landing');
        setTimeout(() => {
          const el = document.getElementById(sectionId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 150);
      } else {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    },
    [currentRoute, navigateTo]
  );

  // Desactivar la restauración automática de scroll del navegador para evitar saltos a secciones previas
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Asegurar que al cambiar de ruta siempre se vuelva al header superior
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
    const timer = setTimeout(() => {
      window.scrollTo(0, 0);
    }, 50);
    const raf = requestAnimationFrame(() => {
      window.scrollTo(0, 0);
    });
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [currentRoute]);

  // Sincronizar navegación atrás/adelante del navegador
  useEffect(() => {
    const handleLocationChange = () => {
      setCurrentRoute(getInitialRoute());
      try {
        const searchStr = window.location.search || (window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '');
        const urlParams = new URLSearchParams(searchStr);
        const idParam = urlParams.get('id');
        if (idParam) {
          setObraDetalleId(idParam);
        }
      } catch {
        // no-op
      }
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);
  const [isContratoOpen, setIsContratoOpen] = useState<boolean>(false);
  const [isDossierOpen, setIsDossierOpen] = useState<boolean>(false);
  const [isMensajesOpen, setIsMensajesOpen] = useState<boolean>(false);
  const [fondosList, setFondosList] = useState<FondoGuardado[]>(getStoredFondosSync);
  const [currentFondoId, setCurrentFondoId] = useState<string>(() => {
    const list = getStoredFondosSync();
    const storedId = getStoredCurrentFondoId();
    const initial = list.find((f) => f.id === storedId) || list[0];
    return initial ? initial.id : '';
  });
  const [socioSeleccionado, setSocioSeleccionado] = useState<number>(1);
  const [isPersistenciaOpen, setIsPersistenciaOpen] = useState<boolean>(false);
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isCalculating, setIsCalculating] = useState<boolean>(false);
  const [isObrasAdminOpen, setIsObrasAdminOpen] = useState<boolean>(false);
  const [editObraId, setEditObraId] = useState<string | undefined>(undefined);
  const [modalPreinscripcionOpen, setModalPreinscripcionOpen] = useState<boolean>(false);
  const [preinscripcionTarget, setPreinscripcionTarget] = useState<{
    nombre: string;
    id: string;
    cuota?: number;
    anticipo?: number;
  }>({ nombre: '', id: '' });
  /** Cuando es true, al renderizar el portal del usuario se abre directo en la vista de simulación */
  const [goToSimulador, setGoToSimulador] = useState<boolean>(false);

  // Sincronizar fondos con Supabase en segundo plano al montar sin bloquear el primer render
  useEffect(() => {
    let isMounted = true;
    const initFondos = async () => {
      const list = await getAllFondos();
      if (!isMounted || !list || list.length === 0) return;
      setFondosList(list);
      const storedId = getStoredCurrentFondoId();
      const initial = list.find((f) => f.id === storedId) || list[0];
      if (initial) {
        setCurrentFondoId(initial.id);
        setStoredCurrentFondoId(initial.id);
      }
    };
    initFondos();
    return () => {
      isMounted = false;
    };
  }, []);

  // Recarga la lista de fondos (usada por ObrasAdminModal tras crear/editar/borrar)
  const recargarFondos = async (preferredActiveId?: string) => {
    const syncList = getStoredFondosSync();
    const list = syncList.length > 0 ? syncList : await getAllFondos();
    setFondosList(list);
    const targetId = preferredActiveId || getStoredCurrentFondoId();
    if (targetId && list.some((f) => f.id === targetId)) {
      setCurrentFondoId(targetId);
      setStoredCurrentFondoId(targetId);
      setObraDetalleId(targetId);
    } else if (list.length > 0 && !list.some((f) => f.id === currentFondoId)) {
      setCurrentFondoId(list[0].id);
      setStoredCurrentFondoId(list[0].id);
      setObraDetalleId(list[0].id);
    }
  };

  // Si el usuario cambia a rol 'socio', asegurar que socioSeleccionado sea su socioId
  useEffect(() => {
    if (currentUser?.role === 'socio' && currentUser.socioId) {
      setSocioSeleccionado(currentUser.socioId);
    }
  }, [currentUser]);

  // Fondo actual activo
  const currentFondo: FondoGuardado = useMemo(() => {
    return (
      fondosList.find((f) => f.id === currentFondoId) ||
      fondosList[0] || {
        id: 'default',
        updated_at: new Date().toISOString(),
        ...PLANTILLAS_PREDEFINIDAS[0]
      }
    );
  }, [fondosList, currentFondoId]);

  useEffect(() => {
    currentFondoRef.current = currentFondo;
  }, [currentFondo]);

  // Si el usuario cierra la pestaña o navega fuera del sitio mientras está en una simulación, purgarla de localStorage
  useEffect(() => {
    const handleBeforeUnload = () => {
      const active = currentFondoRef.current;
      if (active && (active.estadoPlan === 'simulacion' || esSimulacion(active))) {
        try {
          const raw = localStorage.getItem('fondo_inmobil_saved_circles');
          if (raw) {
            let list = JSON.parse(raw);
            list = list.filter((f: any) => f.id !== active.id && !esSimulacion(f));
            localStorage.setItem('fondo_inmobil_saved_circles', JSON.stringify(list));
          }
        } catch {}
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Contador de mensajes no leídos
  const refreshUnreadCount = useCallback(() => {
    if (!currentUser) {
      setUnreadCount(0);
      return;
    }
    setUnreadCount(getUnreadCount(currentFondo.id, currentUser));
  }, [currentFondo.id, currentUser]);

  useEffect(() => {
    refreshUnreadCount();
  }, [refreshUnreadCount]);

  // Feedback visual de recálculo ultrarápido (microinteracción sin congelamiento)
  useEffect(() => {
    setIsCalculating(true);
    const timer = setTimeout(() => {
      setIsCalculating(false);
    }, 100);
    return () => clearTimeout(timer);
  }, [
    currentFondo.params,
    currentFondo.gastos,
    currentFondo.anticipos,
    currentFondo.ajustes,
    currentFondo.adelanto,
    currentFondo.cesion,
    currentFondo.adjudicacionFijada
  ]);

  // Sincronizar actualización de campos en el fondo activo
  const updateCurrentFondo = (updater: (prev: FondoGuardado) => FondoGuardado) => {
    // Si el fondo activo es una Obra en Marcha (no es simulación), el ÚNICO que puede modificarla es el Administrador
    if (currentFondo.estadoPlan !== 'simulacion' && (!currentUser || currentUser.role !== 'admin')) {
      return; // Bloqueo estricto: nadie salvo el Administrador puede editar o modificar una Obra en Marcha
    }
    setFondosList((prevList) => {
      const index = prevList.findIndex((f) => f.id === currentFondo.id);
      if (index === -1) return prevList;
      const updated = updater(prevList[index]);
      const newList = [...prevList];
      newList[index] = updated;

      saveFondo(
        updated.nombre,
        updated.params,
        updated.gastos,
        updated.anticipos,
        updated.adjudicacionFijada,
        updated.cesion,
        updated.adelanto,
        updated.id,
        updated.descripcion,
        updated.datosTecnicos,
        updated.contratoPersonalizado,
        updated.ajustes,
        updated.estadoPlan,
        updated.fotos,
        updated.datosNegocio
      );

      return newList;
    });
  };

  const handleContratoChange = (nuevoTexto: string) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      contratoPersonalizado: nuevoTexto,
      updated_at: new Date().toISOString()
    }));
  };

  // Handlers para cambios individuales
  const handleParamsChange = (newParams: Partial<ParametrosFondoState>) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      params: { ...prev.params, ...newParams },
      updated_at: new Date().toISOString()
    }));
  };

  const handleGastosChange = (newGastos: Partial<GastosConfigState>) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      gastos: { ...prev.gastos, ...newGastos },
      updated_at: new Date().toISOString()
    }));
  };

  const handleAnticipoChange = (index: number, monto: number) => {
    updateCurrentFondo((prev) => {
      const copy = [...prev.anticipos];
      while (copy.length <= index) copy.push(0);
      copy[index] = monto;
      return {
        ...prev,
        anticipos: copy,
        updated_at: new Date().toISOString()
      };
    });
  };

  const handleSetAllAnticipos = (monto: number) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      anticipos: new Array(prev.params.cantidadDeptos).fill(monto),
      updated_at: new Date().toISOString()
    }));
  };

  const handleAdjudicacionChange = (socioId: number, cuota: number) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      adjudicacionFijada: {
        ...prev.adjudicacionFijada,
        [socioId]: cuota
      },
      updated_at: new Date().toISOString()
    }));
  };

  const handleCesionChange = (newCesion: Partial<CesionConfigState>) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      cesion: { ...prev.cesion, ...newCesion },
      updated_at: new Date().toISOString()
    }));
  };

  const handleAdelantoChange = (newAdelanto: Partial<AdelantoConfigState>) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      adelanto: { ...prev.adelanto, ...newAdelanto },
      updated_at: new Date().toISOString()
    }));
  };

  const handleDatosTecnicosChange = (newDatos: DatosTecnicosProyecto) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      datosTecnicos: newDatos,
      updated_at: new Date().toISOString()
    }));
  };

  const handleAjustesChange = (nuevosAjustes: AjusteCuota[]) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      ajustes: nuevosAjustes,
      updated_at: new Date().toISOString()
    }));
  };

  const handleToggleEstadoPlan = (_id: string, nuevoEstado: EstadoPlanFondo) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      estadoPlan: nuevoEstado,
      updated_at: new Date().toISOString()
    }));
    setToastMessage(
      nuevoEstado === 'activo'
        ? '✅ Plan perfeccionado y marcado como ACTIVO (Condiciones cerradas para socios).'
        : '🧪 Plan configurado en modo SIMULACIÓN (Variables desbloqueadas para socios).'
    );
  };

  // Acciones de Gestión de Planes
  const handleSelectFondo = (id: string) => {
    // Si el fondo activo actual es una simulación temporal y cambiamos a otro fondo, eliminarla de la base
    if ((currentFondo.estadoPlan === 'simulacion' || esSimulacion(currentFondo)) && currentFondo.id !== id) {
      eliminarSimulacionDeBase(currentFondo.id);
      setFondosList((prev) => prev.filter((f) => f.id !== currentFondo.id));
    }
    setCurrentFondoId(id);
    setStoredCurrentFondoId(id);
    setObraDetalleId(id);
    setSocioSeleccionado(1);
  };

  const handleCreateFromTemplate = async (templateIndex: number, customName: string) => {
    const nuevo = await createFondoFromTemplate(templateIndex, customName);
    setFondosList((prev) => [nuevo, ...prev]);
    setCurrentFondoId(nuevo.id);
    setStoredCurrentFondoId(nuevo.id);
    setSocioSeleccionado(1);
  };

  /**
   * INICIAR SIMULACIÓN DESDE CERO (Unificada para todo el sistema)
   * Garantiza apertura instantánea (0 ms) mediante navegación optimista
   * y persistencia local inmediata sin bloqueos de red.
   */
  const handleIniciarNuevaSimulacion = async (opciones?: { obraBase?: FondoGuardado }) => {
    trackSimuladorInicio({ label: opciones?.obraBase ? 'obra-base' : 'nueva-desde-cero' });

    const baseParams = {
      costoDepto: 0, // Inicia estrictamente en 0 para simulación limpia
      cantidadDeptos: opciones?.obraBase?.params.cantidadDeptos || 10,
      cantidadCuotas: 0, // Estrictamente en 0 por defecto para que el usuario elija
      fechaInicio: opciones?.obraBase?.params.fechaInicio
    };

    const nombreSim = opciones?.obraBase
      ? `Simulación en ${opciones.obraBase.nombre}`
      : 'Nueva Simulación de Plan';

    // 1. Navegación INMEDIATA y asignación de perfil (cero latencia de respuesta al clic)
    if (!currentUser) {
      setDevUserOverride(GUEST_SOCIO_USER);
      setDevUser(GUEST_SOCIO_USER);
    }
    setGoToSimulador(true);
    navigateTo('app');

    // 2. Creación instantánea en memoria / LocalStorage
    const nuevaSim = await crearSimulacionDesdeCero(nombreSim, baseParams);

    // 3. Incorporar al listado y activar
    setFondosList((prev) => [nuevaSim, ...prev.filter((f) => f.id !== nuevaSim.id)]);
    setCurrentFondoId(nuevaSim.id);
    setStoredCurrentFondoId(nuevaSim.id);
    setSocioSeleccionado(1);

    setTimeout(() => setGoToSimulador(false), 250);
    setToastMessage('✨ Nueva simulación iniciada desde cero. Todos los datos están listos para configurar.');
  };

  const handleCreateBlank = async (name: string) => {
    const nueva = await crearSimulacionDesdeCero(name, {
      costoDepto: 0,
      cantidadCuotas: 0,
      cantidadDeptos: 10
    });
    setFondosList((prev) => [nueva, ...prev]);
    setCurrentFondoId(nueva.id);
    setStoredCurrentFondoId(nueva.id);
    setSocioSeleccionado(1);
    setToastMessage('✨ Nuevo plan en blanco iniciado desde cero.');
  };

  const handleDuplicate = async (id: string) => {
    const duplicado = await duplicateFondo(id);
    if (duplicado) {
      setFondosList((prev) => [duplicado, ...prev]);
      setCurrentFondoId(duplicado.id);
      setStoredCurrentFondoId(duplicado.id);
      setSocioSeleccionado(1);
    }
  };

  const handleRename = (_id: string, newName: string) => {
    updateCurrentFondo((prev) => ({
      ...prev,
      nombre: newName,
      updated_at: new Date().toISOString()
    }));
  };

  const handleDelete = async (id: string) => {
    if (fondosList.length <= 1) return;
    await deleteFondo(id);
    const remaining = fondosList.filter((f) => f.id !== id);
    setFondosList(remaining);
    setCurrentFondoId(remaining[0].id);
    setStoredCurrentFondoId(remaining[0].id);
    setSocioSeleccionado(1);
  };

  const handleDeleteObra = async (id: string, nombre: string) => {
    if (currentUser?.role !== 'admin') {
      setToastMessage('❌ Solo el Administrador tiene permisos para eliminar obras.');
      return;
    }
    try {
      await deleteFondo(id);
      await recargarFondos();
      if (currentRoute === 'obra-detalle' && (obraDetalleId === id || currentFondoId === id)) {
        navigateTo('landing');
      }
      setToastMessage(`🗑️ Obra en marcha "${nombre}" eliminada exitosamente.`);
    } catch {
      setToastMessage('❌ Error al eliminar la obra.');
    }
  };

  const handleResetCurrent = () => {
    updateCurrentFondo((prev) => ({
      ...prev,
      ...PLANTILLAS_PREDEFINIDAS[0],
      nombre: prev.nombre,
      id: prev.id,
      updated_at: new Date().toISOString()
    }));
  };

  // Asegurar que anticipos tenga el tamaño correcto si cambia cantidadDeptos
  const anticiposNormalizados = useMemo(() => {
    const arr = [...(currentFondo.anticipos || [])];
    while (arr.length < currentFondo.params.cantidadDeptos) arr.push(0);
    return arr.slice(0, currentFondo.params.cantidadDeptos);
  }, [currentFondo.anticipos, currentFondo.params.cantidadDeptos]);

  // Cálculos de gastos
  const gastosCalculados = useMemo(() => {
    return calcularGastos(
      currentFondo.params.costoDepto,
      currentFondo.gastos,
      currentFondo.params.cantidadCuotas
    );
  }, [currentFondo.params.costoDepto, currentFondo.gastos, currentFondo.params.cantidadCuotas]);

  // Cálculo de flujos de todos los socios
  const flujosSocios = useMemo((): FlujoSocioCalculado[] => {
    const list: FlujoSocioCalculado[] = [];
    const cicloPorDefecto =
      currentFondo.params.cantidadDeptos > 0
        ? Math.round(currentFondo.params.cantidadCuotas / currentFondo.params.cantidadDeptos)
        : 10;

    for (let i = 1; i <= currentFondo.params.cantidadDeptos; i++) {
      const ant = anticiposNormalizados[i - 1] || 0;
      const mPosesion =
        currentFondo.adjudicacionFijada[i] !== undefined
          ? currentFondo.adjudicacionFijada[i]
          : (currentFondo.estadoPlan === 'simulacion' ? 0 : Math.max(1, Math.min(Math.round(i * cicloPorDefecto), currentFondo.params.cantidadCuotas)));

      const configAdelantoSocio = {
        activo: currentFondo.adelanto.activo && i === currentFondo.adelanto.socioAdelanta,
        mes: currentFondo.adelanto.cuota,
        monto: currentFondo.adelanto.monto,
        estrategia: currentFondo.adelanto.estrategia
      };

      const gastosUnidad = resolverGastosUnidad(currentFondo.gastos, currentFondo.gastosPorUnidad, i);
      const gastosUnidadCalc = calcularGastos(
        currentFondo.params.costoDepto,
        gastosUnidad,
        currentFondo.params.cantidadCuotas
      );

      const flujoCalculado = calcularFlujoIndividual(
        i,
        currentFondo.params.costoDepto,
        ant,
        currentFondo.params.cantidadCuotas,
        currentFondo.params.modalidadAnticipo,
        gastosUnidadCalc.recargoGastosPorCuota,
        configAdelantoSocio,
        mPosesion,
        gastosUnidadCalc.pagoFinalGastos,
        currentFondo.ajustes || []
      );

      list.push(flujoCalculado);
    }
    return list;
  }, [
    currentFondo.params,
    currentFondo.gastos,
    currentFondo.gastosPorUnidad,
    currentFondo.adjudicacionFijada,
    currentFondo.adelanto,
    currentFondo.ajustes,
    anticiposNormalizados,
    gastosCalculados
  ]);

  const activeSocioIndex = (currentUser?.role === 'socio' && currentUser.socioId ? currentUser.socioId : socioSeleccionado) - 1;
  const socioActual = flujosSocios[activeSocioIndex] || flujosSocios[0];

  // Métricas reactivas para el Sticky KPI Dashboard
  const kpiCuotaPura = socioActual?.cuotaInmInicial || currentFondo.params.valorCuotaBase;
  const kpiCuotaPostPosesion = useMemo(() => {
    if (!socioActual || !socioActual.flujo) return 0;
    const post = socioActual.flujo.find((m) => m.mes > socioActual.cuotaPosesion);
    return post ? post.abonadoMes : (socioActual.cuotaFinInicial || 0);
  }, [socioActual]);
  const kpiCostoTotalPlan = socioActual?.totalAbonado || (currentFondo.params.costoDepto + gastosCalculados.gastosTotales);
  const kpiPorcentajeIntegrado = useMemo(() => {
    if (!socioActual || socioActual.totalAbonado <= 0) return 0;
    return (socioActual.anticipoMes0 / socioActual.totalAbonado) * 100;
  }, [socioActual]);

  const flujoBaseDossier = useMemo(() => {
    const posObjetivo = Math.round((currentFondo.params.cantidadCuotas || 36) / 3);
    return calcularFlujoIndividual(
      1,
      currentFondo.params.costoDepto,
      0,
      currentFondo.params.cantidadCuotas,
      'reducir_cuota',
      gastosCalculados.recargoGastosPorCuota,
      { activo: false, mes: 1, monto: 0, estrategia: 'reducir_cuota' },
      posObjetivo,
      gastosCalculados.pagoFinalGastos,
      []
    );
  }, [currentFondo.params, gastosCalculados]);

  // Notificación Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sincronización del estado vía URL (Fase 4: Shareable Links)
  const handleApplyInitialUrlParams = useCallback((urlParams: UrlScenarioParams) => {
    if (urlParams.socioId) {
      setSocioSeleccionado(urlParams.socioId);
    }
    if (urlParams.fondoId) {
      setCurrentFondoId(urlParams.fondoId);
    }
    if (urlParams.role) {
      if (urlParams.role === 'tecnico') {
        setDevUserOverride(TECNICO_USER);
        setDevUser(TECNICO_USER);
      } else if (urlParams.role === 'admin') {
        setDevUserOverride(ADMIN_USER);
        setDevUser(ADMIN_USER);
      }
    }
    updateCurrentFondo((prev) => ({
      ...prev,
      params: {
        ...prev.params,
        ...(urlParams.costoDepto ? { costoDepto: urlParams.costoDepto } : {}),
        ...(urlParams.cantidadCuotas ? { cantidadCuotas: urlParams.cantidadCuotas } : {}),
        ...(urlParams.cantidadDeptos ? { cantidadDeptos: urlParams.cantidadDeptos } : {}),
        ...(urlParams.fechaInicio ? { fechaInicio: urlParams.fechaInicio } : {}),
        ...(urlParams.modalidadAnticipo ? { modalidadAnticipo: urlParams.modalidadAnticipo } : {})
      }
    }));
  }, []);

  const { getShareableUrl } = useUrlState(
    currentFondo.params,
    socioSeleccionado,
    currentFondo.id,
    handleApplyInitialUrlParams
  );

  const handleShareScenario = async () => {
    const url = await getShareableUrl();
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(url).catch(() => {});
    }
    // Track: simulación compartida con parámetros de valor
    trackSimulacionCompartida(
      currentFondo.params.costoDepto,
      socioActual?.cuotaInmInicial ?? 0,
      currentFondo.nombre
    );
    setToastMessage(`✅ Link corto generado (${url}). Copiado al portapapeles.`);
  };

  const handleExportPDF = async () => {
    if (!socioActual) return;
    await exportarReporteEjecutivoPDF(
      socioActual,
      currentFondo.params,
      currentFondo.gastos,
      currentFondo.params.fechaInicio,
      currentFondo.nombre
    );
    setToastMessage('📄 Reporte Ejecutivo en PDF generado y descargado.');
  };

  const handleExportCSV = () => {
    if (!socioActual) return;
    exportarCuadroMarchaCSV(
      socioActual,
      currentFondo.params,
      currentFondo.gastos,
      currentFondo.params.fechaInicio,
      currentFondo.nombre
    );
    setToastMessage('📊 Cuadro de marcha exportado en formato Excel / CSV.');
  };

    const renderAdminDashboard = () => (
    <AdminDashboard
      currentUser={currentUser!}
      currentFondo={currentFondo}
      fondosList={fondosList}
      onSelectFondo={handleSelectFondo}
      onOpenNewModal={() => setIsNewModalOpen(true)}
      onShowToast={(msg) => setToastMessage(msg)}
      onSignOut={handleSignOutAll}
      onNavigateLanding={() => navigateTo('landing')}
      onNavigateApp={() => navigateTo('app')}
      onEditCurrentObra={() => {
        setEditObraId(currentFondoId);
        setIsObrasAdminOpen(true);
      }}
      onTransformarEnObraActiva={() => {
        handleToggleEstadoPlan(currentFondo.id, 'activo');
      }}
      onFondoCreated={async () => {
        await recargarFondos();
      }}
      onUpdateDatosNegocio={(nuevosDatos) => {
        updateCurrentFondo((prev) => ({
          ...prev,
          datosNegocio: nuevosDatos,
          updated_at: new Date().toISOString()
        }));
      }}
      onSwitchUser={(targetUser) => {
        setDevUserOverride(targetUser);
        setDevUser(targetUser);
        if (targetUser.role === 'socio') {
          setSocioSeleccionado(targetUser.socioId || 1);
          navigateTo('app');
        } else if (targetUser.role === 'tecnico') {
          navigateTo('app');
        }
      }}
      unreadCount={unreadCount}
      initialModule={goToSimulador ? 'simulador' : 'cobranzas'}
      childrenSimulador={
        <>
          {/* Selector y Gestor de Múltiples Fondos / Planes */}
          <FundSwitcher
            currentFondo={currentFondo}
            fondosList={fondosList}
            onSelectFondo={handleSelectFondo}
            onOpenNewModal={() => setIsNewModalOpen(true)}
            onDuplicate={handleDuplicate}
            onRename={handleRename}
            onDelete={handleDelete}
            onToggleEstadoPlan={handleToggleEstadoPlan}
          />

          {/* Barra de Herramientas del Escenario (Compartir Link, PDF, CSV, Imprimir) */}
          <ScenarioToolbar
            onShare={handleShareScenario}
            onExportPDF={handleExportPDF}
            onExportCSV={handleExportCSV}
            onPrint={() => window.print()}
          />

          {/* Fila 1: Parámetros del Fondo y Gastos de Adjudicación */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 no-print">
            <div className="lg:col-span-2">
              <ParametrosFondo
                params={currentFondo.params}
                onChange={handleParamsChange}
              />
            </div>
            <div className="lg:col-span-1">
              <GastosAdjudicacion
                costoDepto={currentFondo.params.costoDepto}
                cantidadDeptos={currentFondo.params.cantidadDeptos}
                cantidadCuotas={currentFondo.params.cantidadCuotas}
                gastos={currentFondo.gastos}
                onChange={handleGastosChange}
              />
            </div>
          </div>

          {/* Matriz Anticipos */}
          <MatrizAnticipos
            cantidadSocios={currentFondo.params.cantidadDeptos}
            anticipos={anticiposNormalizados}
            onChangeAnticipo={handleAnticipoChange}
            onSetAll={handleSetAllAnticipos}
          />

          {/* Cesión de Posición Contractual */}
          <CesionContractual
            cantidadSocios={currentFondo.params.cantidadDeptos}
            cesion={currentFondo.cesion}
            flujosSocios={flujosSocios}
            fechaInicio={currentFondo.params.fechaInicio}
            pagoFinalGastos={gastosCalculados.pagoFinalGastos}
            onChange={handleCesionChange}
          />

          {/* Adelanto de Capital / Licitación */}
          <AdelantoCapital
            cantidadSocios={currentFondo.params.cantidadDeptos}
            adelanto={currentFondo.adelanto}
            fechaInicio={currentFondo.params.fechaInicio}
            maxCuotas={currentFondo.params.cantidadCuotas}
            onChange={handleAdelantoChange}
          />

          {/* Ajuste por Mayores Costos e Inflación Técnica */}
          <AjustesMayoresCostos
            ajustes={currentFondo.ajustes || []}
            cantidadCuotas={currentFondo.params.cantidadCuotas}
            fechaInicio={currentFondo.params.fechaInicio}
            costoDepto={currentFondo.params.costoDepto}
            onChangeAjustes={handleAjustesChange}
          />

          {/* 2. Sticky KPI Dashboard (Siempre visible en el scroll) */}
          <StickyKPIs
            cuotaPura={kpiCuotaPura}
            cuotaPostPosesion={kpiCuotaPostPosesion}
            costoTotalPlan={kpiCostoTotalPlan}
            porcentajeIntegrado={kpiPorcentajeIntegrado}
            mesPosesion={socioActual?.cuotaPosesion}
            socioLabel={`Socio D${socioSeleccionado}`}
            isCalculating={isCalculating}
            onScrollToChart={() => {
              document.getElementById('grafico-flujo-capital')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onScrollToTable={() => {
              document.getElementById('seccionCuentaIndividual')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />

          {/* 3. Gráfico de Flujo de Capital */}
          {isCalculating ? (
            <SkeletonChart />
          ) : socioActual ? (
            <CapitalFlowChart
              flujoSocio={socioActual}
              fechaInicio={currentFondo.params.fechaInicio}
              isCalculating={false}
              costoDepto={currentFondo.params.costoDepto}
            />
          ) : null}

          {/* 4. Línea de Tiempo de Posesiones y Adjudicación */}
          {isCalculating ? (
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 shadow-xl">
              <SkeletonTimeline />
            </div>
          ) : (
            <PossessionTimeline
              flujosSocios={flujosSocios}
              fechaInicio={currentFondo.params.fechaInicio}
              socioSeleccionado={socioSeleccionado}
              onSelectSocio={(id) => setSocioSeleccionado(id)}
            />
          )}

          {/* 5. Tablas Detalladas */}
          <div className="space-y-6">
            {/* Estado de Cuenta Individual (Vista Admin) */}
            {isCalculating ? (
              <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl overflow-hidden shadow-xl">
                <div className="p-5 border-b border-slate-700/80">
                  <div className="animate-pulse space-y-2">
                    <div className="h-4 w-48 bg-slate-700/60 rounded-lg" />
                    <div className="h-3 w-72 bg-slate-700/40 rounded-lg" />
                  </div>
                </div>
                <table className="w-full">
                  <tbody>
                    {Array.from({ length: 8 }).map((_, i) => (
                      <SkeletonTableRow key={i} cols={6} />
                    ))}
                  </tbody>
                </table>
              </div>
            ) : socioActual ? (
              <CuentaIndividual
                cantidadSocios={currentFondo.params.cantidadDeptos}
                socioSeleccionado={socioSeleccionado}
                flujoSocio={socioActual}
                fechaInicio={currentFondo.params.fechaInicio}
                costoDepto={currentFondo.params.costoDepto}
                formaPagoGastos={currentFondo.gastos.formaPagoGastos}
                params={currentFondo.params}
                gastos={currentFondo.gastos}
                onSelectSocio={(id) => setSocioSeleccionado(id)}
                onAdjudicacionChange={handleAdjudicacionChange}
              />
            ) : null}

            {/* Resumen Consolidado */}
            {isCalculating ? (
              <SkeletonSummaryCard />
            ) : (
              <ResumenConsolidado
                flujosSocios={flujosSocios}
                fechaInicio={currentFondo.params.fechaInicio}
                params={currentFondo.params}
                gastos={currentFondo.gastos}
                adjudicacionFijada={currentFondo.adjudicacionFijada}
                cesionActiva={currentFondo.cesion.activo}
                socioCedente={currentFondo.cesion.socioCedente}
                cuotaSalidaCesion={currentFondo.cesion.cuotaSalida}
                adelantoActivo={currentFondo.adelanto.activo}
                socioAdelanta={currentFondo.adelanto.socioAdelanta}
                cuotaAdelanto={currentFondo.adelanto.cuota}
                onSelectSocio={(id) => setSocioSeleccionado(id)}
              />
            )}
          </div>
        </>
      }
      childrenTecnico={
        <ModuloTecnico
          datosTecnicos={currentFondo.datosTecnicos || DATOS_TECNICOS_DEFAULT}
          fondoNombre={currentFondo.nombre}
          fondoId={currentFondo.id}
          currentUser={currentUser}
          isReadOnly={false}
          onUpdateDatosTecnicos={handleDatosTecnicosChange}
        />
      }
      childrenMensajeria={
        <div className="space-y-4">
          <CentroMensajes
            user={currentUser}
            fondoId={currentFondo.id}
            fondoNombre={currentFondo.nombre}
            cantidadSocios={currentFondo.params.cantidadDeptos}
            isEmbedded={true}
            initialContactRole="socio"
            initialSocioId={socioSeleccionado}
            onRefreshBadges={refreshUnreadCount}
          />
        </div>
      }
    />
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col overflow-x-hidden max-w-full">
      {/* HEADER INSTITUCIONAL UNIFICADO Y FIJO DE MANERA PERMANENTE EN TODAS LAS PÁGINAS Y SECCIONES */}
      <HeaderPrincipal
        user={currentUserEfectivo}
        currentRoute={currentRoute}
        proyectoActivoId={currentFondoId}
        unreadCount={unreadCount}
        onNavigateLanding={() => navigateTo('landing')}
        onNavigateObras={() => navigateTo('obras')}
        onNavigateDossier={() => {
          setDossierAutoPrint(false);
          navigateTo('dossier');
        }}
        onNavigateGestionFiduciaria={() => navigateTo('gestion-fiduciaria')}
        onNavigateSection={handleNavigateSection}
        onStartSimulation={(proyecto) => {
          handleIniciarNuevaSimulacion(proyecto ? { obraBase: proyecto } : undefined);
        }}
        onOpenLogin={(role) => {
          setLoginInitialRole(role || 'socio');
          setIsLoginOpen(true);
        }}
        onSelectPortal={handleSelectPortal}
        onNavigateApp={() => navigateTo('app')}
        onSignOut={currentUser ? handleSignOutAll : undefined}
        onOpenContrato={() => setIsContratoOpen(true)}
        onPrint={() => setIsDossierOpen(true)}
        onReset={handleResetCurrent}
        onOpenObrasAdmin={
          currentUser?.role === 'admin'
            ? () => {
                setEditObraId(undefined);
                setIsObrasAdminOpen(true);
              }
            : undefined
        }
        onEditObra={
          currentUser?.role === 'admin'
            ? (obraId) => {
                const targetId = obraId || currentFondoId;
                setEditObraId(targetId);
                setIsObrasAdminOpen(true);
              }
            : undefined
        }
        onOpenMensajes={() => setIsMensajesOpen(true)}
        onOpenPersistencia={() => setIsPersistenciaOpen(true)}
      />

      {/* CONTENEDOR PRINCIPAL CON PADDING SUPERIOR PARA EL HEADER FIJO */}
      <div className={`flex-1 w-full ${currentRoute === 'gestion-fiduciaria' ? 'max-w-7xl mx-auto px-2 sm:px-4 md:px-6' : 'max-w-7xl mx-auto px-3 sm:px-6 md:px-8'} pb-12 pt-16 sm:pt-20 ${isDossierOpen ? 'print:hidden' : ''}`}>
        
        {/* ------------------------------------------------------------------ */}
        {/* ENTORNO 1: GESTIÓN FIDUCIARIA EN PÁGINA APARTE (/gestion-fiduciaria)*/}
        {/* ------------------------------------------------------------------ */}
        {currentRoute === 'gestion-fiduciaria' ? (
          currentUser?.role === 'admin' ? (
            renderAdminDashboard()
          ) : (
            <div className="max-w-xl mx-auto py-12 px-4 text-center">
              <div className="bg-slate-900 border border-amber-500/30 rounded-3xl p-8 sm:p-10 shadow-2xl backdrop-blur-xl">
                <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Shield className="w-8 h-8" />
                </div>
                <span className="text-[11px] font-black uppercase tracking-widest text-amber-400 bg-amber-400/10 border border-amber-400/25 px-3 py-1 rounded-full inline-block mb-3">
                  Acceso Restringido • Art. 1666 CCCN
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white mb-2">Portal de Gestión Fiduciaria</h2>
                <p className="text-sm text-slate-400 mb-6 leading-relaxed">
                  Este entorno es de acceso reservado exclusivamente al Órgano Fiduciario y Administradores de Fondos Inmobiliarios.
                  Iniciá sesión con tus credenciales fiduciarias autorizadas para acceder al backoffice de cobranzas, socios y tesorería.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginInitialRole('admin');
                      setIsLoginOpen(true);
                    }}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-500/20 active:scale-95 transition cursor-pointer"
                  >
                    Ingresar como Administrador Fiduciario
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('landing')}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs sm:text-sm border border-slate-700 active:scale-95 transition cursor-pointer"
                  >
                    Volver a Inicio
                  </button>
                </div>
              </div>
            </div>
          )
        ) : currentRoute === 'obras' ? (
          <>
            <ObrasEnMarchaPage
              proyectos={fondosList}
              currentUser={currentUser}
              onSelectObra={(id) => {
                setObraDetalleId(id);
                setCurrentFondoId(id);
                setStoredCurrentFondoId(id);
                navigateTo('obra-detalle', { obraId: id });
              }}
              onVolverInicio={() => navigateTo('landing')}
              onSimularObra={(obraTarget) => {
                handleIniciarNuevaSimulacion({ obraBase: obraTarget });
              }}
              onPreinscribirObra={(obraTarget, cuota) => {
                setPreinscripcionTarget({
                  nombre: obraTarget.nombre,
                  id: obraTarget.id,
                  cuota: cuota,
                  anticipo: obraTarget.params.costoDepto * 0.2
                });
                setModalPreinscripcionOpen(true);
              }}
              onOpenLogin={(role) => {
                setLoginInitialRole(role || 'socio');
                setIsLoginOpen(true);
              }}
              onSelectPortal={handleSelectPortal}
              onSignOut={currentUser ? handleSignOutAll : undefined}
              isAdmin={currentUser?.role === 'admin'}
              onEditObra={
                currentUser?.role === 'admin'
                  ? (id) => {
                      setEditObraId(id);
                      setIsObrasAdminOpen(true);
                    }
                  : undefined
              }
              onDeleteObra={currentUser?.role === 'admin' ? handleDeleteObra : undefined}
            />

            {/* Modal de Preinscripción Oficial para la Obra */}
            <PreinscripcionModal
              isOpen={modalPreinscripcionOpen}
              onClose={() => setModalPreinscripcionOpen(false)}
              proyectoNombre={preinscripcionTarget.nombre}
              proyectoId={preinscripcionTarget.id}
              cuotaEstimada={preinscripcionTarget.cuota}
              anticipoEstimado={preinscripcionTarget.anticipo}
            />
          </>
        ) : currentRoute === 'obra-detalle' ? (
          <>
            <ObraDetallePage
              obra={fondosList.find((f) => f.id === (obraDetalleId || currentFondoId)) || currentFondo}
              proyectosActivos={fondosList.filter((f) => !esSimulacion(f))}
              onSelectObra={(id) => {
                setObraDetalleId(id);
                setCurrentFondoId(id);
                setStoredCurrentFondoId(id);
                navigateTo('obra-detalle', { obraId: id });
              }}
              onVolverInicio={() => navigateTo('landing')}
              onVolverObras={() => navigateTo('obras')}
              onSimularObra={(obraTarget) => {
                handleIniciarNuevaSimulacion({ obraBase: obraTarget });
              }}
              onPreinscribirObra={(obraTarget, cuota) => {
                setPreinscripcionTarget({
                  nombre: obraTarget.nombre,
                  id: obraTarget.id,
                  cuota: cuota,
                  anticipo: obraTarget.params.costoDepto * 0.2
                });
                setModalPreinscripcionOpen(true);
              }}
              onEditarObra={
                currentUser?.role === 'admin'
                  ? (id) => {
                      setEditObraId(id);
                      setIsObrasAdminOpen(true);
                    }
                  : undefined
              }
              isAdmin={currentUser?.role === 'admin'}
              currentUser={currentUser}
              onIrAPortalPartner={currentUser?.role === 'inmobiliaria' ? () => navigateTo('app') : undefined}
              onDeleteObra={currentUser?.role === 'admin' ? handleDeleteObra : undefined}
            />

            {/* Modal de Preinscripción Oficial para la Obra */}
            <PreinscripcionModal
              isOpen={modalPreinscripcionOpen}
              onClose={() => setModalPreinscripcionOpen(false)}
              proyectoNombre={preinscripcionTarget.nombre}
              proyectoId={preinscripcionTarget.id}
              cuotaEstimada={preinscripcionTarget.cuota}
              anticipoEstimado={preinscripcionTarget.anticipo}
            />
          </>
        ) : currentRoute === 'dossier' ? (
          <DossierInversoresPage
            proyectos={fondosList.filter((f) => !esSimulacion(f))}
            proyectoActivoId={currentFondoId}
            onVolverInicio={() => navigateTo('landing')}
            onStartSimulation={(proyecto) => {
              handleIniciarNuevaSimulacion(proyecto ? { obraBase: proyecto } : undefined);
            }}
            onOpenObraDetalle={(obraId) => {
              navigateTo('obra-detalle', { obraId });
            }}
            autoPrint={dossierAutoPrint}
            onAutoPrintConsumed={() => setDossierAutoPrint(false)}
          />
        ) : currentRoute === 'landing' ? (
          <LandingPage
            proyectos={fondosList}
            proyectoActivoId={currentFondoId}
            user={currentUser}
            onOpenLogin={() => {
              setLoginInitialRole('socio');
              setIsLoginOpen(true);
            }}
            onSelectPortal={handleSelectPortal}
            onNavigateObras={() => navigateTo('obras')}
            onOpenObraDetalle={(obraId) => {
              const targetId = obraId || currentFondoId;
              navigateTo('obra-detalle', { obraId: targetId });
            }}
            onVerDetallesPlan={(obraId) => {
              const targetId = obraId || currentFondoId;
              navigateTo('obra-detalle', { obraId: targetId });
            }}
            onEditObra={
              currentUser?.role === 'admin'
                ? (obraId) => {
                    const targetId = obraId || currentFondoId;
                    setEditObraId(targetId);
                    setIsObrasAdminOpen(true);
                  }
                : undefined
            }
            onAdoptarProyecto={(p) => {
              handleIniciarNuevaSimulacion({ obraBase: p });
            }}
            onStartSimulation={(proyecto) => {
              handleIniciarNuevaSimulacion(proyecto ? { obraBase: proyecto } : undefined);
            }}
            onOpenContrato={() => setIsContratoOpen(true)}
            onPrint={() => setIsDossierOpen(true)}
            onReset={handleResetCurrent}
            onNavigateDossier={(autoPrint) => {
              setDossierAutoPrint(Boolean(autoPrint));
              navigateTo('dossier');
            }}
            onOpenObrasAdmin={
              currentUser?.role === 'admin'
                ? () => {
                    setEditObraId(undefined);
                    setIsObrasAdminOpen(true);
                  }
                : undefined
            }
            onSignOut={currentUser ? handleSignOutAll : undefined}
            onDeleteObra={currentUser?.role === 'admin' ? handleDeleteObra : undefined}
            onNavigateApp={() => navigateTo('app')}
          />
        ) : (
          /* ------------------------------------------------------------------ */
          /* ENTORNO 2: SISTEMA PRIVADO Y GESTIÓN EN LA RUTA (/app o /acceso)   */
          /* ------------------------------------------------------------------ */
          <div className="space-y-6">
              {!currentUser ? (
              /* SELECTOR DE PERFILES PRIVADO EN /app o /acceso */
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => navigateTo('landing')}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black shadow-md shadow-amber-500/25 transition-all inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                  <span>Volver a Inicio</span>
                </button>
                <PortalAccesoPerfiles
                  currentFondoNombre={currentFondo.nombre}
                  cantidadSocios={currentFondo.params.cantidadDeptos}
                  onSimularLibre={() => {
                    handleIniciarNuevaSimulacion();
                  }}
                  onSelectSocio={(socioId) => {
                    const socioUser: UserProfile = {
                      id: `socio-${socioId}`,
                      role: 'socio',
                      socioId: socioId,
                      nombre: `Socio Unidad ${socioId}`,
                      email: `socio${socioId}@fondoinmobil.com`
                    };
                    setDevUserOverride(socioUser);
                    setDevUser(socioUser);
                    setSocioSeleccionado(socioId);
                    setToastMessage(`👋 Bienvenido al Portal del Socio (Unidad D${socioId})`);
                  }}
                  onSelectTecnico={() => {
                    setLoginInitialRole('tecnico');
                    setIsLoginOpen(true);
                  }}
                  onSelectAdmin={() => {
                    if (currentUser?.role === 'admin') {
                      navigateTo('gestion-fiduciaria');
                    } else {
                      navigateTo('gestion-fiduciaria', { openLoginRole: 'admin' });
                    }
                  }}
                  onOpenLoginModal={(role) => {
                    setLoginInitialRole(role || 'socio');
                    setIsLoginOpen(true);
                  }}
                  onOpenContrato={() => setIsContratoOpen(true)}
                />
              </div>
            ) : currentUser.role === 'admin' ? (
              /* CASO ADMIN EN /app: AVISO CON ACCESO DIRECTO A GESTION FIDUCIARIA + VISTA DEL SOCIO */
              <div className="space-y-6">
                <div className="bg-gradient-to-r from-amber-500/15 via-slate-900 to-amber-500/10 border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg backdrop-blur-md">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                          Sesión Administrador Fiduciario
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 font-medium mt-0.5">
                        Estás en la vista del socio / inversor. El panel completo de cobranzas, morosidad y métricas ejecutivas se gestiona en la página de Gestión Fiduciaria.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('gestion-fiduciaria')}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer active:scale-95"
                  >
                    <span>Abrir Gestión Fiduciaria</span>
                    <ArrowLeft className="w-4 h-4 rotate-180" />
                  </button>
                </div>

                <PortalSocio
                  user={currentUser}
                  currentFondo={currentFondo}
                  flujoSocio={socioActual}
                  fechaInicio={currentFondo.params.fechaInicio}
                  params={currentFondo.params}
                  gastos={currentFondo.gastos}
                  onUpdateGastos={handleGastosChange}
                  onOpenContrato={() => setIsContratoOpen(true)}
                  onSignOut={handleSignOutAll}
                  onLogin={() => setIsLoginOpen(true)}
                  initialTab="simulacion"
                />
              </div>
        ) : currentUser.role === 'socio' ? (
          /* CASO 3: USUARIO LOGUEADO Y ES SOCIO -> PORTAL DEL SOCIO */
          <div className="space-y-6 animate-fade-in">
            <PortalSocio
              user={currentUserEfectivo || currentUser}
              verificacionSocio={verificacionSocio || undefined}
              onSolicitudEnviada={(actualizado) => {
                setDevUserOverride(actualizado);
                setDevUser(actualizado);
                setToastMessage('✅ Solicitud de admisión enviada a la Administración Fiduciaria para revisión.');
              }}
              currentFondo={currentFondo}
              flujoSocio={socioActual}
              fechaInicio={currentFondo.params.fechaInicio}
              params={currentFondo.params}
              gastos={currentFondo.gastos}
              onUpdateGastos={handleGastosChange}
              onOpenContrato={() => setIsContratoOpen(true)}
              onSignOut={handleSignOutAll}
              onLogin={() => setIsLoginOpen(true)}
              initialTab="simulacion"
            />
          </div>
        ) : currentUser.role === 'tecnico' && (esSimulacion(currentFondo) || goToSimulador) ? (
          /* Rol Técnico simulando un plan: misma experiencia de Simulación de Plan con acceso rápido de retorno */
          <div className="space-y-6 animate-fade-in">
            <div className="bg-gradient-to-r from-amber-500/15 via-slate-900 to-amber-500/10 border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                  <HardHat className="w-5 h-5" />
                </div>
                <div className="text-center sm:text-left">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                    Sesión Equipo Técnico / Constructor
                  </span>
                  <p className="text-xs sm:text-sm text-slate-200 font-medium mt-1">
                    Estás probando el Simulador de Plan. Podés volver en cualquier momento a Dirección Técnica y Gestoría Pública.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const obraReal = fondosList.find((f) => !esSimulacion(f));
                  if (obraReal) {
                    handleSelectFondo(obraReal.id);
                  }
                  if (esSimulacion(currentFondo)) {
                    eliminarSimulacionDeBase(currentFondo.id);
                    setFondosList((prev) => prev.filter((f) => f.id !== currentFondo.id));
                  }
                  setGoToSimulador(false);
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <HardHat className="w-4 h-4 shrink-0" />
                <span>Volver a Dirección Técnica</span>
              </button>
            </div>

            <PortalSocio
              user={currentUser}
              currentFondo={currentFondo}
              flujoSocio={socioActual}
              fechaInicio={currentFondo.params.fechaInicio}
              params={currentFondo.params}
              gastos={currentFondo.gastos}
              onUpdateGastos={handleGastosChange}
              onOpenContrato={() => setIsContratoOpen(true)}
              onSignOut={handleSignOutAll}
              onLogin={() => setIsLoginOpen(true)}
              initialTab="simulacion"
            />
          </div>
        ) : currentUser.role === 'inmobiliaria' ? (
          <PortalInmobiliaria
            user={currentUser}
            onSignOut={handleSignOutAll}
            onShowToast={setToastMessage}
          />
        ) : (
          /* Rol Técnico: Herramientas Técnicas Completas (Trámites, Cronograma, Planos, Memoria y Mensajes) */
          <div className="space-y-6 animate-fade-in">
            {/* Cabecera y Selector de Obra / Proyecto */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <HardHat className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                    {currentFondo.estadoPlan === 'simulacion'
                      ? 'Obra en Estructuración Técnica y Proyecto Ejecutivo'
                      : 'Proyecto Fiduciario Perfeccionado y Activo'}
                  </span>
                  <strong className="text-sm sm:text-base text-white">{currentFondo.nombre}</strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {fondosList.filter((f) => !esSimulacion(f)).length > 1 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 font-semibold hidden sm:inline">Cambiar Obra:</span>
                    <select
                      value={currentFondo.id}
                      onChange={(e) => handleSelectFondo(e.target.value)}
                      className="bg-slate-950 border border-slate-700 hover:border-amber-500/50 text-xs text-white rounded-xl px-3 py-2 outline-none font-bold cursor-pointer"
                    >
                      {fondosList
                        .filter((f) => !esSimulacion(f))
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            🏗️ {f.nombre}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSignOutAll}
                  className="bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 hover:text-white border border-rose-500/40 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
                  title="Cerrar sesión de Equipo Técnico"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-400" />
                  <span>Salir de la cuenta</span>
                </button>
              </div>
            </div>

            {/* Módulo Técnico Integral con todas las herramientas */}
            <ModuloTecnico
              datosTecnicos={currentFondo.datosTecnicos || DATOS_TECNICOS_DEFAULT}
              fondoNombre={currentFondo.nombre}
              fondoId={currentFondo.id}
              currentUser={currentUser}
              isReadOnly={false}
              onUpdateDatosTecnicos={handleDatosTecnicosChange}
              onSignOut={handleSignOutAll}
            />
          </div>
        )}
      </div>
    )}

        <LoginModal
          isOpen={isLoginOpen}
          onClose={() => setIsLoginOpen(false)}
          cantidadSocios={currentFondo.params.cantidadDeptos}
          currentFondoNombre={currentFondo.nombre}
          initialRole={loginInitialRole}
          onLogin={(user) => {
            setDevUserOverride(user);
            setDevUser(user);
            if (user.role === 'admin') {
              navigateTo('gestion-fiduciaria');
            }
          }}
          onSupabaseSignIn={handleSupabaseSignIn}
          onSupabaseSignUp={handleSupabaseSignUp}
        />

        {/* Modal de Creación de Nuevo Plan */}
        <NewFundModal
          isOpen={isNewModalOpen}
          onClose={() => setIsNewModalOpen(false)}
          onCreateFromTemplate={handleCreateFromTemplate}
          onCreateBlank={handleCreateBlank}
        />

        {/* Modal de Persistencia y Supabase */}
        <SupabaseModal
          isOpen={isPersistenciaOpen}
          onClose={() => setIsPersistenciaOpen(false)}
          params={currentFondo.params}
          gastos={currentFondo.gastos}
          anticipos={anticiposNormalizados}
          adjudicacionFijada={currentFondo.adjudicacionFijada}
          cesion={currentFondo.cesion}
          adelanto={currentFondo.adelanto}
          onLoadFondo={(f) => {
            handleSelectFondo(f.id);
          }}
        />

        {/* Modal de Contrato Tripartito Oficial */}
        <ContratoModal
          isOpen={isContratoOpen}
          onClose={() => setIsContratoOpen(false)}
          user={currentUser || ADMIN_USER}
          fondoNombre={currentFondo.nombre}
          params={currentFondo.params}
          gastos={currentFondo.gastos}
          anticipos={anticiposNormalizados}
          datosTecnicos={currentFondo.datosTecnicos || DATOS_TECNICOS_DEFAULT}
          contratoPersonalizado={currentFondo.contratoPersonalizado}
          onSaveContrato={handleContratoChange}
        />

        {/* Modal Generador de Dossier Ejecutivo (Socio Aportante / Inversor Externo) */}
        <DossierModal
          isOpen={isDossierOpen}
          onClose={() => setIsDossierOpen(false)}
          fondoNombre={currentFondo.nombre}
          proyectoActivo={currentFondo}
          costoDepto={currentFondo.params.costoDepto}
          cantidadCuotas={currentFondo.params.cantidadCuotas}
          cantidadDeptos={currentFondo.params.cantidadDeptos}
          fechaInicio={currentFondo.params.fechaInicio}
          anticipoMes0={socioActual?.anticipoMes0 ?? anticiposNormalizados[0] ?? Math.round(currentFondo.params.costoDepto * 0.1)}
          modalidadAnticipo={currentFondo.params.modalidadAnticipo}
          flujoSimulado={socioActual || flujoBaseDossier}
          flujoBaseSinAnticipo={flujoBaseDossier}
          initialPerfil={currentUser?.role === 'socio' ? 'socio' : 'inversor'}
        />

        {/* Modal del Centro de Mensajes Fiduciarios */}
        <CentroMensajes
          isOpen={isMensajesOpen}
          onClose={() => {
            setIsMensajesOpen(false);
            refreshUnreadCount();
          }}
          onRefreshBadges={refreshUnreadCount}
          user={currentUser || ADMIN_USER}
          fondoId={currentFondo.id}
          fondoNombre={currentFondo.nombre}
          cantidadSocios={currentFondo.params.cantidadDeptos}
          initialContactRole={currentUser?.role === 'tecnico' ? 'tecnico' : 'socio'}
          initialSocioId={socioSeleccionado}
        />

        {/* Footer Institucional y Disclaimer Legal Argentino */}
        {currentRoute !== 'gestion-fiduciaria' ? (
          <Footer
            onOpenContrato={() => setIsContratoOpen(true)}
            onOpenPersistencia={() => setIsPersistenciaOpen(true)}
            onOpenAccesoPrivado={() => navigateTo('gestion-fiduciaria', { openLoginRole: 'admin' })}
          />
        ) : (
          <footer className="mt-12 pt-6 pb-4 border-t border-slate-800/80 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3 px-4">
            <div className="flex items-center gap-2 text-slate-400 font-semibold">
              <Shield className="w-4 h-4 text-amber-500" />
              <span>Backoffice de Gestión Fiduciaria • Sujeto a la Ley 24.441 y Arts. 1666 a 1707 CCCN</span>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-500">
              <button
                type="button"
                onClick={() => navigateTo('landing')}
                className="hover:text-amber-400 transition cursor-pointer"
              >
                Sitio Público
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => navigateTo('app')}
                className="hover:text-emerald-400 transition cursor-pointer"
              >
                Simulador del Socio
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={handleSignOutAll}
                className="hover:text-rose-400 transition cursor-pointer"
              >
                Cerrar Sesión
              </button>
            </div>
          </footer>
        )}

        {/* Asesor Virtual Fiduciario con IA (Google Gemini + Contexto Dinámico de Obras en Tiempo Real) */}
        <ChatbotAsesor
          proyectosActivos={fondosList.filter((f) => !esSimulacion(f))}
          currentFondo={currentFondo}
          onNavigate={(route) => navigateTo(route)}
          onOpenSimulador={() => handleIniciarNuevaSimulacion()}
        />

        {/* Notificación Toast para Copiar Link y Feedback de Exportación */}
        <Toast
          message={toastMessage || ''}
          isVisible={!!toastMessage}
          onClose={() => setToastMessage(null)}
        />
      </div>

      {/* ── MODAL ADMIN: GESTIÓN DE OBRAS ACTIVAS (solo admin) ── */}
      <ObrasAdminModal
        isOpen={isObrasAdminOpen && currentUser?.role === 'admin'}
        isAdmin={currentUser?.role === 'admin'}
        activeFondoId={currentFondoId}
        onSelectActiveFondo={(id) => {
          handleSelectFondo(id);
          const target = fondosList.find((f) => f.id === id);
          setToastMessage(`⭐ "${target?.nombre || 'Obra'}" ha sido establecida como la Obra Activa principal.`);
        }}
        onSimularFondo={(proyecto) => {
          handleIniciarNuevaSimulacion({ obraBase: proyecto });
          setIsObrasAdminOpen(false);
          setEditObraId(undefined);
        }}
        onClose={() => {
          setIsObrasAdminOpen(false);
          setEditObraId(undefined);
        }}
        proyectos={fondosList}
        onProyectosChange={recargarFondos}
        initialEditId={editObraId}
      />

    </div>
  );
};

export default App;
