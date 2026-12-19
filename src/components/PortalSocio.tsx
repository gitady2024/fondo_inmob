import React, { useState, useMemo, useEffect } from 'react';
import type { UserProfile } from '../types/auth';
import type {
  FlujoSocioCalculado,
  ParametrosFondoState,
  GastosConfigState,
  EstrategiaImpactoAdelanto
} from '../types/fondo';
import type { FondoGuardado } from '../services/fondoService';
import { FOTOS_OBRA_PREDETERMINADAS, type FotoAvance } from '../services/fondoService';
import {
  fmtMoneda,
  formatFecha,
  calcularFlujoIndividual,
  calcularGastos,
  resolverGastosUnidad
} from '../utils/calculations';
import { exportarFichaSocioPDF } from '../utils/exportReports';
import { enviarMensaje } from '../services/mensajeService';
import { CuentaIndividual } from './CuentaIndividual';
import { PanelSimuladorPlan } from './PanelSimuladorPlan';
import { ModuloTecnico } from './ModuloTecnico';
import { CentroMensajes } from './CentroMensajes';
import { DATOS_TECNICOS_DEFAULT } from '../types/tecnico';
import {
  verificarEstadoSocio,
  enviarSolicitudSocio,
  obtenerNombreVisible,
  type VerificacionSocio
} from '../services/userService';
import { subirComprobanteCuotaMensual } from '../services/adminService';
import {
  apiGetRecibos,
  type ReciboProvisorioRegistro,
  apiGetMandatosInmobiliarios,
  apiCrearMandatoInmobiliario,
  apiNotificarCambioCuenta,
  type MandatoInmobiliario,
} from '../services/apiClient';
import { trackMarketingFunnelEvent } from '../services/marketingAttribution';
import { descargarPdfReciboProvisorio } from './RecibosAdmin';
import {
  Building2,
  ScrollText,
  HardHat,
  MessageSquare,
  CheckCircle2,
  Calendar,
  Home,
  DollarSign,
  Copy,
  Check,
  Download,
  CreditCard,
  X,
  Send,
  AlertCircle,
  LogOut,
  LogIn,
  Calculator,
  ShieldCheck,
  Clock,
  User,
  ArrowRight,
  FileText,
  FileCheck2,
  Ban,
  Sparkles
} from 'lucide-react';

interface PortalSocioProps {
  user: UserProfile;
  currentFondo: FondoGuardado;
  flujoSocio: FlujoSocioCalculado;
  fechaInicio: string;
  params: ParametrosFondoState;
  gastos: GastosConfigState;
  onUpdateGastos?: (newGastos: Partial<GastosConfigState>) => void;
  onOpenContrato?: () => void;
  onSignOut?: () => void;
  onLogin?: () => void;
  /** Tab inicial para abrir directamente (por defecto 'simulacion') */
  initialTab?: 'simulacion' | 'obra' | 'mensajes' | 'recibos';
  /** Estado de verificación fiduciaria de admisión del socio */
  verificacionSocio?: VerificacionSocio;
  /** Callback para sincronizar cambios de solicitud en el usuario activo */
  onSolicitudEnviada?: (usuarioActualizado: UserProfile) => void;
}

export function obtenerPresentacionPortal(
  user: UserProfile,
  esSocioAprobado: boolean,
  socioId: number,
  infoNombre: { esNombreReal: boolean; nombreVisible: string }
) {
  const esVisitante = user.id === 'invitado' || (!user.email && Boolean(user.isGuest));
  if (esVisitante) {
    return {
      titulo: 'Hola, Inversor Invitado',
      badgeTipo: 'invitado' as const,
      badgeTexto: '⚪ Modo Invitado / Prospecto',
      kpiEstadoBadge: user.estadoSocio === 'pendiente_aprobacion' ? 'En Revisión' : 'Modo Invitado',
    };
  }

  const nombre = infoNombre.esNombreReal ? infoNombre.nombreVisible : 'Socio Inversor';
  if (esSocioAprobado) {
    return {
      titulo: `Bienvenido, ${nombre}`,
      badgeTipo: 'aprobado' as const,
      badgeTexto: `🟢 Suscripción Activa • Unidad D${socioId}`,
      kpiEstadoBadge: 'Socio Pleno',
    };
  }

  if (user.estadoSocio === 'pendiente_aprobacion') {
    return {
      titulo: `Bienvenido, ${nombre}`,
      badgeTipo: 'revision' as const,
      badgeTexto: '🟡 Solicitud en Revisión',
      kpiEstadoBadge: 'En Revisión',
    };
  }

  return {
    titulo: `Bienvenido, ${nombre}`,
    badgeTipo: 'cuenta_activa' as const,
    badgeTexto: '🔵 Cuenta Activa • Simulador',
    kpiEstadoBadge: 'Cuenta Activa',
  };
}

export const PortalSocio: React.FC<PortalSocioProps> = ({
  user,
  currentFondo,
  flujoSocio,
  fechaInicio,
  params,
  gastos,
  onUpdateGastos,
  onOpenContrato,
  onSignOut,
  onLogin,
  initialTab = 'simulacion',
  verificacionSocio,
  onSolicitudEnviada
}) => {
  const socioId = user.socioId || 1;
  const [activeTab, setActiveTab] = useState<'simulacion' | 'obra' | 'mensajes' | 'recibos'>(initialTab);
  const [misRecibos, setMisRecibos] = useState<ReciboProvisorioRegistro[]>([]);
  const [cargandoRecibos, setCargandoRecibos] = useState<boolean>(false);
  const [mandatoActual, setMandatoActual] = useState<MandatoInmobiliario | null>(null);
  const [destinoTipo, setDestinoTipo] = useState<'uso_personal' | 'arriendo' | 'venta'>('uso_personal');
  const [destinoPrecioUsd, setDestinoPrecioUsd] = useState<number>(800);
  const [destinoObs, setDestinoObs] = useState<string>('');
  const [guardandoDestino, setGuardandoDestino] = useState<boolean>(false);

  useEffect(() => {
    if (user.isGuest) return;
    let alive = true;
    setCargandoRecibos(true);
    apiGetRecibos(currentFondo.id, socioId).then((data) => {
      if (!alive) return;
      if (data) setMisRecibos(data);
      setCargandoRecibos(false);
    });
    apiGetMandatosInmobiliarios({ fondoId: currentFondo.id, socioId }).then((list) => {
      if (!alive || !list) return;
      const activo = list.find((m) => m.estadoMandato !== 'cancelado_uso_personal') || null;
      setMandatoActual(activo);
      if (activo) {
        setDestinoTipo(activo.tipoGestion);
        setDestinoPrecioUsd(activo.precioObjetivoUsd || 800);
        setDestinoObs(activo.observacionesSocio || '');
      }
    });
    return () => {
      alive = false;
    };
  }, [currentFondo.id, socioId, user.isGuest, activeTab]);

  // Verificación reactiva de requisitos fiduciarios para ser Socio Pleno
  const verificacion = useMemo(() => {
    return verificacionSocio || verificarEstadoSocio(user);
  }, [verificacionSocio, user]);

  const esSocioAprobado = verificacion.esAprobado;

  // Cuando el padre pide actualizar la pestaña activa
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Tracking silencioso de embudo (el backend lo ignora mientras Marketing esté en Stand-by)
  useEffect(() => {
    if (user.isGuest && activeTab === 'simulacion') {
      trackMarketingFunnelEvent('simulador_iniciado', currentFondo.id);
    }
  }, [user.isGuest, activeTab, currentFondo.id]);

  // Estados UI y Modales
  const [showModalPago, setShowModalPago] = useState<boolean>(false);
  const [copiadoCbu, setCopiadoCbu] = useState<boolean>(false);
  const [copiadoAlias, setCopiadoAlias] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Estados Formulario Notificación de Pago
  const [pagoBanco, setPagoBanco] = useState<string>('');
  const [pagoComprobante, setPagoComprobante] = useState<string>('');
  const [pagoComprobanteUrl, setPagoComprobanteUrl] = useState<string>('');
  const [pagoComprobanteNombre, setPagoComprobanteNombre] = useState<string>('');
  const [pagoNotas, setPagoNotas] = useState<string>('');
  const [enviandoPago, setEnviandoPago] = useState<boolean>(false);

  // Nombre legible garantizado (evita exponer el prefijo del correo en lugar de un nombre)
  const infoNombre = useMemo(() => obtenerNombreVisible(user), [user]);
  const presentacion = useMemo(
    () => obtenerPresentacionPortal(user, esSocioAprobado, socioId, infoNombre),
    [user, esSocioAprobado, socioId, infoNombre]
  );

  // Estados Formulario Solicitud de Admisión / Completar Requisitos de Socio
  const [showModalAdmision, setShowModalAdmision] = useState<boolean>(false);
  const [formNombre, setFormNombre] = useState<string>(
    infoNombre.esNombreReal && user.nombre ? user.nombre : ''
  );
  const [formDni, setFormDni] = useState<string>(user.dni || '');
  const [formDomicilio, setFormDomicilio] = useState<string>(user.domicilio || '');
  const [formGarantiaTipo, setFormGarantiaTipo] = useState<string>(user.garantiaTipo || 'Recibo de Sueldo');
  const [formGarantiaDetalle, setFormGarantiaDetalle] = useState<string>(user.garantiaDetalle || '');
  const [formAnticipoMonto, setFormAnticipoMonto] = useState<number>(user.pagoInicialMonto || 10000);
  const [formComprobante, setFormComprobante] = useState<string>('');
  const [formComprobanteUrl, setFormComprobanteUrl] = useState<string>('');
  const [formComprobanteNombre, setFormComprobanteNombre] = useState<string>('');
  const [enviandoSolicitud, setEnviandoSolicitud] = useState<boolean>(false);

  const leerArchivoComoDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (file.size > 5 * 1024 * 1024) {
        reject(new Error('El archivo no puede superar los 5 MB.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
      reader.readAsDataURL(file);
    });
  };

  // Sincronizar datos iniciales si cambia el usuario
  useEffect(() => {
    if (user) {
      const info = obtenerNombreVisible(user);
      if (info.esNombreReal && user.nombre) {
        setFormNombre(user.nombre);
      } else {
        setFormNombre('');
      }
      if (user.dni) setFormDni(user.dni);
      if (user.domicilio) setFormDomicilio(user.domicilio);
      if (user.garantiaTipo) setFormGarantiaTipo(user.garantiaTipo);
      if (user.garantiaDetalle) setFormGarantiaDetalle(user.garantiaDetalle);
      if (user.pagoInicialMonto) setFormAnticipoMonto(user.pagoInicialMonto);
    }
  }, [user]);

  // Manejador para enviar solicitud de admisión formal con requisitos
  const handleEnviarSolicitudAdmision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNombre.trim()) {
      showToast('❌ Por favor ingresá tu Nombre y Apellido completo.');
      return;
    }
    if (!formDni.trim() || !formDomicilio.trim()) {
      showToast('❌ Por favor completá tu DNI y constancia de domicilio.');
      return;
    }
    if (!formComprobanteUrl) {
      showToast('❌ Es obligatorio adjuntar el comprobante de pago inicial (PDF o imagen).');
      return;
    }

    setEnviandoSolicitud(true);
    try {
      const res = enviarSolicitudSocio(
        user.id,
        {
          nombre: formNombre.trim(),
          dni: formDni.trim(),
          domicilio: formDomicilio.trim(),
          garantiaTipo: formGarantiaTipo,
          garantiaDetalle: formGarantiaDetalle.trim(),
          pagoInicialMonto: Number(formAnticipoMonto),
          obraAsignadaNombre: currentFondo.nombre,
          comprobanteReferencia: formComprobante.trim(),
          pagoInicialComprobanteUrl: formComprobanteUrl,
          pagoInicialComprobanteNombre: formComprobanteNombre
        },
        user.email
      );

      if (res.success && res.usuario) {
        // Enviar notificación a la administración fiduciaria
        try {
          await enviarMensaje(
            {
              fondoId: currentFondo.id,
              receiverRole: 'admin',
              categoria: 'consulta_general',
              asunto: `Solicitud de Admisión de Socio Pleno - ${res.usuario.nombre}`,
              contenido: `Estimada Administración Fiduciaria:\n\nEl usuario ${res.usuario.nombre} (${res.usuario.email}) ha completado los requisitos de admisión fiduciaria (Art. 1666 CCCN):\n- DNI: ${res.usuario.dni}\n- Domicilio: ${res.usuario.domicilio}\n- Garantía: ${res.usuario.garantiaTipo} (${res.usuario.garantiaDetalle || 'Declarada'})\n- Anticipo Fiduciario Informado: USD ${Number(res.usuario.pagoInicialMonto || 10000).toLocaleString('es-AR')}\n- Obra Solicitada: ${currentFondo.nombre}\n${formComprobante.trim() ? `- Comprobante / Ref: ${formComprobante.trim()}\n` : ''}\nSolicito verificación y asignación formal de unidad en el Padrón de Socios Oficial.`
            },
            user
          );
        } catch {}

        setShowModalAdmision(false);
        showToast('✅ Solicitud y comprobante enviados. Te enviamos un recibo provisorio por email; en breve recibirás la factura oficial.');
        if (onSolicitudEnviada) {
          onSolicitudEnviada({
            ...user,
            nombre: res.usuario.nombre,
            dni: res.usuario.dni,
            domicilio: res.usuario.domicilio,
            garantiaTipo: res.usuario.garantiaTipo,
            garantiaDetalle: res.usuario.garantiaDetalle,
            pagoInicialMonto: res.usuario.pagoInicialMonto,
            pagoInicialAcreditado: res.usuario.pagoInicialAcreditado,
            obraAsignadaNombre: res.usuario.obraAsignadaNombre,
            estadoSocio: res.usuario.estadoSocio
          });
        }
      } else {
        showToast(`❌ Error: ${res.error || 'No se pudo enviar la solicitud'}`);
      }
    } catch (err: any) {
      showToast(`❌ Error: ${err?.message || 'Intente nuevamente'}`);
    } finally {
      setEnviandoSolicitud(false);
    }
  };


  // =========================================================
  // 5 PARÁMETROS DEL SIMULADOR DE PLAN (ORDEN DE IMPORTANCIA)
  // =========================================================
  // 1ero: Importe de la unidad (estrictamente en 0 si es simulación nueva)
  const [simImporteUnidad, setSimImporteUnidad] = useState<number>(params.costoDepto || 0);
  // 2do: Plazo / Cantidad de cuotas del plan (debe salir cero por defecto para que el usuario elija)
  const [simCantidadCuotas, setSimCantidadCuotas] = useState<number>(() => {
    if (currentFondo?.estadoPlan === 'simulacion' || !params.costoDepto || params.costoDepto === 0) {
      return 0;
    }
    return params.cantidadCuotas || 0;
  });
  // 3ero: Anticipo mes 0 integrado (estrictamente en 0 para nuevas simulaciones)
  const [simAnticipo, setSimAnticipo] = useState<number>(flujoSocio.anticipoMes0 || 0);
  // 4to: Adelanto específico (inactivo por defecto, monto en 0)
  const [simTieneAdelanto, setSimTieneAdelanto] = useState<boolean>(false);
  const [simMontoAdelanto, setSimMontoAdelanto] = useState<number>(0);
  const [simCuotaAdelanto, setSimCuotaAdelanto] = useState<number>(12);
  const [simEstrategiaAdelanto, setSimEstrategiaAdelanto] = useState<EstrategiaImpactoAdelanto>('reducir_cuota');
  // 5to: Entrega/adjudicación de la unidad (0 = a definir)
  const [simCuotaPosesion, setSimCuotaPosesion] = useState<number>(flujoSocio.cuotaPosesion || 0);
  // 6to: Gastos editables en la simulación (resuelve gastos personalizados de esta unidad si existen)
  const [simGastos, setSimGastos] = useState<GastosConfigState>(() => {
    const base = {
      formaPagoGastos: gastos.formaPagoGastos || 'final',
      comisionGestion: gastos.comisionGestion ?? 0,
      comisionEscribania: gastos.comisionEscribania ?? 0,
      otrosGastos: gastos.otrosGastos ?? 0
    };
    return resolverGastosUnidad(base, currentFondo?.gastosPorUnidad, socioId);
  });
  // 7mo: Cesión/venta de la unidad o participación (inactivo por defecto)
  const [simActivarCesion, setSimActivarCesion] = useState<boolean>(false);
  const [simCuotaCesion, setSimCuotaCesion] = useState<number>(24);
  const [simPorcentajePrimaCesion, setSimPorcentajePrimaCesion] = useState<number>(0);

  // Manejador para actualizar gastos en la simulación
  const handleSimGastosChange = (newGastos: Partial<GastosConfigState>) => {
    setSimGastos((prev) => {
      const updated = { ...prev, ...newGastos };
      if (onUpdateGastos) {
        onUpdateGastos(updated);
      }
      return updated;
    });
  };

  // Manejador reactivo cuando el usuario cambia la duración en cuotas del plan
  const handleCantidadCuotasChange = (nuevasCuotas: number) => {
    const cuotasValidadas = nuevasCuotas === 0 ? 0 : Math.max(1, Math.min(240, nuevasCuotas));
    setSimCantidadCuotas(cuotasValidadas);
    if (cuotasValidadas > 0 && simCuotaPosesion > cuotasValidadas) {
      setSimCuotaPosesion(cuotasValidadas);
    }
    if (cuotasValidadas > 0 && simCuotaAdelanto > cuotasValidadas) {
      setSimCuotaAdelanto(Math.max(1, Math.round(cuotasValidadas / 2)));
    }
    if (cuotasValidadas > 0 && simCuotaCesion > cuotasValidadas) {
      setSimCuotaCesion(Math.max(1, Math.round(cuotasValidadas / 2)));
    }
  };

  // Sincronizar si cambian los parámetros iniciales
  useEffect(() => {
    if (currentFondo?.estadoPlan === 'simulacion') {
      const isClean = !currentFondo.params?.costoDepto || currentFondo.params.costoDepto === 0;
      setSimImporteUnidad(currentFondo.params?.costoDepto || 0);
      setSimCantidadCuotas(isClean ? 0 : (currentFondo.params?.cantidadCuotas || 0));
      setSimAnticipo(0);
      setSimTieneAdelanto(false);
      setSimMontoAdelanto(0);
      setSimCuotaPosesion(currentFondo.adjudicacionFijada?.[socioId] || 0);
      setSimActivarCesion(false);
      setSimPorcentajePrimaCesion(0);
      setSimGastos({
        formaPagoGastos: currentFondo.gastos?.formaPagoGastos || 'final',
        comisionGestion: currentFondo.gastos?.comisionGestion ?? 0,
        comisionEscribania: currentFondo.gastos?.comisionEscribania ?? 0,
        otrosGastos: currentFondo.gastos?.otrosGastos ?? 0
      });
    } else {
      const isClean = !params.costoDepto || params.costoDepto === 0;
      setSimImporteUnidad(params.costoDepto || 0);
      setSimCantidadCuotas(isClean ? 0 : (params.cantidadCuotas || 0));
      setSimAnticipo(flujoSocio.anticipoMes0 || 0);
      setSimCuotaPosesion(flujoSocio.cuotaPosesion || 0);
      const baseGastos: GastosConfigState = {
        formaPagoGastos: gastos.formaPagoGastos || 'final',
        comisionGestion: gastos.comisionGestion ?? 0,
        comisionEscribania: gastos.comisionEscribania ?? 0,
        otrosGastos: gastos.otrosGastos ?? 0
      };
      setSimGastos(resolverGastosUnidad(baseGastos, currentFondo?.gastosPorUnidad, socioId));
    }
  }, [
    currentFondo?.id,
    currentFondo?.estadoPlan,
    currentFondo?.params?.costoDepto,
    currentFondo?.params?.cantidadCuotas,
    currentFondo?.gastos,
    currentFondo?.gastosPorUnidad,
    currentFondo?.adjudicacionFijada,
    socioId,
    params.costoDepto,
    params.cantidadCuotas,
    gastos,
    flujoSocio.anticipoMes0,
    flujoSocio.cuotaPosesion,
    socioId
  ]);

  // Cálculo dinámico de gastos según simGastos y plazo
  const gastosCalculados = useMemo(() => {
    return calcularGastos(simImporteUnidad, simGastos, simCantidadCuotas);
  }, [simImporteUnidad, simGastos, simCantidadCuotas]);

  // Recálculo reactivo y dinámico del plan de inversión
  const flujoActivo = useMemo(() => {
    const costoSeguro = Math.max(0, simImporteUnidad);
    const anticipoSeguro = Math.min(simAnticipo, costoSeguro);

    const recargoGastos = gastosCalculados.recargoGastosPorCuota;
    const pagoFinalGastos = gastosCalculados.pagoFinalGastos;

    return calcularFlujoIndividual(
      socioId,
      costoSeguro,
      anticipoSeguro,
      simCantidadCuotas,
      params.modalidadAnticipo,
      recargoGastos,
      {
        activo: simTieneAdelanto && simMontoAdelanto > 0,
        mes: Math.min(simCuotaAdelanto, simCantidadCuotas > 0 ? simCantidadCuotas : 1),
        monto: simMontoAdelanto,
        estrategia: simEstrategiaAdelanto
      },
      simCuotaPosesion,
      pagoFinalGastos,
      currentFondo.ajustes || []
    );
  }, [
    socioId,
    simImporteUnidad,
    simCantidadCuotas,
    simAnticipo,
    params.modalidadAnticipo,
    gastosCalculados,
    simTieneAdelanto,
    simMontoAdelanto,
    simCuotaAdelanto,
    simEstrategiaAdelanto,
    simCuotaPosesion,
    currentFondo.ajustes
  ]);

  const capitalAportadoHastaCesion = useMemo(() => {
    let sum = flujoActivo.anticipoMes0;
    for (const m of flujoActivo.flujo) {
      if (m.mes <= simCuotaCesion) {
        sum += m.abonadoMes;
      }
    }
    return sum;
  }, [flujoActivo, simCuotaCesion]);

  // ==========================================
  // CÁLCULO ESTIMADO DE CUOTA ACTUAL / PRÓXIMA
  // ==========================================
  const mesesTotales = flujoActivo.mesesTotales;
  const mPos = flujoActivo.cuotaPosesion;
  const fechaPos = formatFecha(fechaInicio, mPos);
  const dt = currentFondo.datosTecnicos || DATOS_TECNICOS_DEFAULT;

  const proximaCuotaNum = useMemo(() => {
    try {
      const [startYear, startMonth] = (fechaInicio || '2026-01').split('-').map(Number);
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const diff = (currentYear - startYear) * 12 + (currentMonth - startMonth) + 1;
      return Math.max(1, Math.min(mesesTotales, diff));
    } catch {
      return 1;
    }
  }, [fechaInicio, mesesTotales]);

  const [pagoCuotaSeleccionada, setPagoCuotaSeleccionada] = useState<number>(proximaCuotaNum);

  const proximaCuotaObj = flujoActivo.flujo[proximaCuotaNum - 1] || flujoActivo.flujo[0];
  const fechaProximaCuota = formatFecha(fechaInicio, proximaCuotaNum);

  // Monto acumulado y porcentaje de progreso
  const cuotasAbonadasEstimadas = Math.max(0, proximaCuotaNum - 1);
  const montoAbonadoEstimado = useMemo(() => {
    let sum = flujoActivo.anticipoMes0;
    for (let i = 0; i < cuotasAbonadasEstimadas && i < flujoActivo.flujo.length; i++) {
      sum += flujoActivo.flujo[i].abonadoMes;
    }
    return sum;
  }, [flujoActivo, cuotasAbonadasEstimadas]);

  const porcentajeCancelado = Math.min(
    100,
    Math.round((montoAbonadoEstimado / (flujoActivo.totalAbonado || 1)) * 100)
  );

  // ==========================================
  // DATOS DE LA UNIDAD
  // ==========================================
  const totalUnidades = params.cantidadDeptos || 10;
  const pisosTotales = dt.cantidadPisos || 5;
  const pisoAsignado = ((socioId - 1) % pisosTotales) + 1;
  const letraUnidad = String.fromCharCode(65 + ((socioId - 1) % Math.max(1, Math.ceil(totalUnidades / pisosTotales))));
  const supCubiertaUnidad = Math.round((dt.superficieCubiertaM2 || 1100) / totalUnidades);
  const supSemicubiertaUnidad = Math.round((dt.superficieSemicubiertaM2 || 150) / totalUnidades);
  const supTotalUnidad = supCubiertaUnidad + supSemicubiertaUnidad;
  const esTresAmbientes = socioId % 2 === 0;

  // Fotos de la obra
  const fotosDeLaObra: FotoAvance[] = (currentFondo.fotos && currentFondo.fotos.length > 0)
    ? currentFondo.fotos
    : FOTOS_OBRA_PREDETERMINADAS;

  // Avance global ponderado
  const avanceObraGlobal = useMemo(() => {
    if (!dt.etapas || dt.etapas.length === 0) return 32;
    const totalPonderado = dt.etapas.reduce(
      (acc, et) => acc + (et.pesoPonderado * et.porcentajeReal) / 100,
      0
    );
    return Math.round(totalPonderado);
  }, [dt.etapas]);

  // ==========================================
  // COORDENADAS BANCARIAS FIDUCIARIAS
  // ==========================================
  const nombreLimpioFondo = currentFondo.nombre.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'INMOBIL';
  const cbuOficial = '0720019200000001928345';
  const aliasOficial = `FONDO.${nombreLimpioFondo}.D${socioId}`;

  const copiarTexto = async (texto: string, tipo: 'cbu' | 'alias') => {
    try {
      await navigator.clipboard.writeText(texto);
      if (tipo === 'cbu') {
        setCopiadoCbu(true);
        setTimeout(() => setCopiadoCbu(false), 2500);
      } else {
        setCopiadoAlias(true);
        setTimeout(() => setCopiadoAlias(false), 2500);
      }
    } catch {
      // Fallback
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Enviar notificación formal de pago a Administración
  const handleEnviarAvisoPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pagoComprobante.trim()) {
      alert('Por favor ingresá el número de comprobante o referencia bancaria.');
      return;
    }
    if (!pagoComprobanteUrl) {
      alert('Es obligatorio adjuntar el archivo del comprobante de pago (PDF o imagen).');
      return;
    }

    setEnviandoPago(true);
    try {
      const cuotaElegidaObj = flujoSocio.flujo[pagoCuotaSeleccionada - 1] || proximaCuotaObj;
      const montoTotalPagar = cuotaElegidaObj?.abonadoMes || 0;
      const cuotaId = `sim-cuota-${socioId}-${pagoCuotaSeleccionada}`;

      await subirComprobanteCuotaMensual(currentFondo.id, cuotaId, {
        url: pagoComprobanteUrl,
        nombre: pagoComprobanteNombre || `comprobante_cuota_${pagoCuotaSeleccionada}`,
        referencia: pagoComprobante.trim(),
        monto: montoTotalPagar,
        socioNombre: infoNombre.nombreVisible,
        socioEmail: user.email,
        nroCuota: pagoCuotaSeleccionada,
        socioId
      });

      await enviarMensaje(
        {
          fondoId: currentFondo.id,
          receiverRole: 'admin',
          categoria: 'pago_cuota',
          asunto: `Aviso de Transferencia - Cuota #${pagoCuotaSeleccionada} (Unidad D${socioId})`,
          contenido: `Estimada Administración Fiduciaria:\n\nNotifico la realización de transferencia bancaria:\n- Unidad: Departamento ${socioId} (Piso ${pisoAsignado} "${letraUnidad}")\n- Cuota Imputada: #${pagoCuotaSeleccionada} (${formatFecha(fechaInicio, pagoCuotaSeleccionada).fechaCorta})\n- Monto Transferido: ${fmtMoneda(montoTotalPagar)}\n- Banco Emisor: ${pagoBanco || 'No especificado'}\n- N° de Comprobante / Transacción: ${pagoComprobante.trim()}\n- Archivo Adjunto: ${pagoComprobanteNombre || 'Adjuntado en sistema'}\n${pagoNotas ? `- Observaciones: ${pagoNotas.trim()}\n` : ''}\nSolicito verificación de acreditación e imputación en el Estado de Cuenta Individual Oficial.`
        },
        user
      );

      setShowModalPago(false);
      setPagoComprobante('');
      setPagoComprobanteUrl('');
      setPagoComprobanteNombre('');
      setPagoBanco('');
      setPagoNotas('');
      showToast(`✓ Comprobante de Cuota #${pagoCuotaSeleccionada} recibido. Te enviamos un recibo provisorio por email; en breve recibirás la factura oficial.`);
    } catch (err: any) {
      alert(`Error al enviar el aviso: ${err.message || 'Intente nuevamente'}`);
    } finally {
      setEnviandoPago(false);
    }
  };

  return (
    <div className="space-y-6">

      {/* TOAST FLOTANTE */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-950 border border-emerald-500/60 text-emerald-200 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMsg}</span>
        </div>
      )}

      {/* ── 1. BANNER / CUADRO PRINCIPAL DE REQUISITOS DE ADMISIÓN (AL TOPE DE LA PÁGINA) ── */}
      {!esSocioAprobado && (
        <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-indigo-950/40 border-2 border-amber-500/50 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden animate-fadeIn">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/15 border border-amber-500/40 text-amber-300">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Requisitos Obligatorios para Acceso como Socio Pleno (Art. 1666 CCCN)</span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white">
                {user.estadoSocio === 'pendiente_aprobacion'
                  ? 'Tu solicitud está siendo verificada por la Administración Fiduciaria'
                  : '¿Querés ser Socio Pleno y adjudicar tu departamento en obra?'}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {user.estadoSocio === 'pendiente_aprobacion'
                  ? 'Hemos recibido tus datos y la constancia de anticipo. Nuestro equipo está revisando la información para asignarte tu unidad oficial y habilitarte el pago de cuotas.'
                  : 'Actualmente tenés acceso en Modo Invitado / Prospecto para simular cuotas libremente. Para acceder al estado de cuenta individual oficial, posesión garantizada y pago de cuotas mensuales, se requiere:'}
              </p>

              {/* Checklist visual de 4 requisitos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div className="flex items-center gap-2 text-xs text-slate-200 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>1. Registro de Cuenta ({user.email || 'Validado'})</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
                  {user.dni && user.domicilio ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    2. {user.dni ? `DNI: ${user.dni}` : 'DNI y Constancia Domicilio'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
                  {user.pagoInicialAcreditado || (user.pagoInicialMonto && user.pagoInicialMonto >= 10000) ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    3. Anticipo USD 10.000 ({user.pagoInicialAcreditado ? 'Acreditado' : 'Pendiente'})
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
                  {user.garantiaTipo || user.garantiaDetalle ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    4. Garantía Exigida ({user.garantiaTipo ? 'Declarada' : 'Pendiente'})
                  </span>
                </div>
              </div>
            </div>

            {/* Botonera de acción destacada al tope */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowModalAdmision(true)}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-xl shadow-amber-500/25 transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <ShieldCheck className="w-4 h-4 text-slate-950" />
                <span>
                  {user.estadoSocio === 'pendiente_aprobacion'
                    ? 'Actualizar Documentación'
                    : 'Completar Requisitos de Socio'}
                </span>
              </button>
              <a
                href="https://wa.me/5492646272555?text=Hola%20Inverfondo,%20tengo%20mi%20cuenta%20en%20modo%20invitado/prospecto%20y%20quisiera%20completar%20mi%20ingreso%20como%20socio%20pleno."
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer border border-slate-700"
              >
                <span>Hablar por WhatsApp</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── 2. CABECERA EJECUTIVA DEL SOCIO (DASHBOARD MINIMALISTA) ──────────── */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900/95 to-slate-950 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden">
        {/* Glow de fondo decorativo */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

        <div className="relative z-10 space-y-5">
          {/* Fila Superior: Saludo y Datos de la Unidad */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center text-white font-black text-lg shadow-lg shadow-indigo-600/30">
                {esSocioAprobado ? `D${socioId}` : <User className="w-6 h-6 text-white" />}
              </div>
              <div className="text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    {presentacion.titulo}
                  </h2>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap inline-flex items-center gap-1 ${
                      presentacion.badgeTipo === 'aprobado'
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : presentacion.badgeTipo === 'revision'
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                        : presentacion.badgeTipo === 'cuenta_activa'
                        ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                        : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                    }`}
                  >
                    {presentacion.badgeTipo === 'revision' && <Clock className="w-3 h-3 text-amber-400 shrink-0" />}
                    <span>{presentacion.badgeTexto}</span>
                  </span>
                </div>
                {esSocioAprobado ? (
                  <p className="text-xs text-slate-400 mt-0.5">
                    Proyecto: <strong className="text-indigo-300">{currentFondo.nombre}</strong> • Unidad:{' '}
                    <strong className="text-white">Departamento {socioId}</strong> (Piso {pisoAsignado}° "{letraUnidad}")
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 mt-0.5">
                    Proyecto de Interés: <strong className="text-indigo-300">{currentFondo.nombre}</strong> •{' '}
                    <strong className="text-amber-300">Admisión Fiduciaria en Proceso (Requisitos Pendientes)</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions en Cabecera */}
            <div className="flex flex-wrap items-center gap-2">
              {esSocioAprobado ? (
                <button
                  type="button"
                  onClick={() => setShowModalPago(true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Pagar / Informar Transferencia</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowModalAdmision(true)}
                  className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-lg shadow-amber-500/25 transition cursor-pointer active:scale-95"
                >
                  <ShieldCheck className="w-4 h-4 text-slate-950" />
                  <span>
                    {user.estadoSocio === 'pendiente_aprobacion'
                      ? 'Ver Solicitud Enviada'
                      : 'Completar Requisitos de Socio'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => exportarFichaSocioPDF(flujoActivo, { ...params, cantidadCuotas: simCantidadCuotas, costoDepto: simImporteUnidad }, simGastos, fechaInicio, proximaCuotaNum)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                title="Descargar Simulación en PDF"
              >
                <Download className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Descargar Simulación</span>
              </button>

              {onOpenContrato && (
                <button
                  type="button"
                  onClick={onOpenContrato}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                  title="Ver Contrato Fiduciario de Adhesión"
                >
                  <ScrollText className="w-4 h-4 text-amber-400" />
                  <span className="hidden sm:inline">Mi Contrato</span>
                </button>
              )}

              {/* Botón: Ingresar al Perfil o Salir de la cuenta */}
              {user.isGuest && !user.email ? (
                onLogin && (
                  <button
                    type="button"
                    onClick={onLogin}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-md shadow-indigo-600/25"
                    title="Ingresar con tu cuenta de socio"
                  >
                    <LogIn className="w-4 h-4 text-white" />
                    <span>Ingresar al Perfil</span>
                  </button>
                )
              ) : (
                onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 hover:text-white border border-rose-500/40 font-bold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-sm"
                    title="Cerrar sesión y salir de la cuenta de socio"
                  >
                    <LogOut className="w-4 h-4 text-rose-400" />
                    <span>Salir de la cuenta</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* 3 KPIs Esenciales a Golpe de Vista */}
          {esSocioAprobado ? (
            /* KPIs PARA SOCIO PLENO APROBADO */
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              {/* KPI 1: Próxima Cuota */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                    Próxima Cuota #{flujoActivo.flujo.length > 0 ? proximaCuotaNum : 1}
                  </span>
                  <span className="text-[11px] font-mono text-indigo-300 font-bold">
                    {fechaProximaCuota.fechaCorta}
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-2xl font-black text-white font-mono">
                    {fmtMoneda(flujoActivo.flujo.length > 0 ? (proximaCuotaObj?.abonadoMes || 0) : 0)}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                    <span>Capital puro: {fmtMoneda(flujoActivo.flujo.length > 0 ? (proximaCuotaObj?.capital || 0) : 0)}</span>
                    <span className="text-emerald-400 font-medium">Al Día</span>
                  </div>
                </div>
              </div>

              {/* KPI 2: Progreso de Cancelación */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                    Progreso del Plan
                  </span>
                  <span className="text-emerald-400 font-mono font-bold text-xs">
                    {porcentajeCancelado}%
                  </span>
                </div>
                <div className="mt-2 space-y-1.5">
                  <div className="flex justify-between items-baseline text-xs font-mono">
                    <span className="text-white font-bold">{fmtMoneda(montoAbonadoEstimado)}</span>
                    <span className="text-slate-500">de {fmtMoneda(flujoActivo.totalAbonado)}</span>
                  </div>
                  {/* Barra de progreso */}
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 rounded-full transition-all duration-700"
                      style={{ width: `${porcentajeCancelado}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {cuotasAbonadasEstimadas} de {flujoActivo.flujo.length} cuotas computadas + anticipo
                  </p>
                </div>
              </div>

              {/* KPI 3: Tu Unidad Inmueble & Posesión */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Home className="w-3.5 h-3.5 text-amber-400" />
                    Posesión Programada
                  </span>
                  <span className="text-amber-300 font-mono font-bold text-xs">
                    {mPos > 0 ? `Cuota ${mPos}` : 'A definir'}
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-lg font-black text-amber-300 font-mono">
                    {mPos > 0 ? fechaPos.fechaLarga : 'Sin cuota asignada'}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Tipología: <strong className="text-slate-200">{esTresAmbientes ? '3 Amb.' : '2 Amb.'}</strong> ({supTotalUnidad} m²) • Llaves en mano
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* KPIs PARA MODO INVITADO / PROSPECTO */
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              {/* KPI 1: Anticipo Fiduciario Mínimo */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-amber-400" />
                    Anticipo Fiduciario Mínimo
                  </span>
                  <span className="text-[10px] uppercase font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    Requisito Base
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-2xl font-black text-white font-mono">
                    USD 10.000
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                    <span>
                      {user.pagoInicialAcreditado || (user.pagoInicialMonto && user.pagoInicialMonto >= 10000)
                        ? '🟢 Integración Acreditada'
                        : '🟡 Pendiente de Integración'}
                    </span>
                    <span className="text-slate-500 font-mono text-[10px]">Mínimo para Suscribirse</span>
                  </div>
                </div>
              </div>

              {/* KPI 2: Condición de Admisión */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                    Admisión Fiduciaria
                  </span>
                  <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                    user.estadoSocio === 'pendiente_aprobacion'
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      : !user.isGuest
                      ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                      : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                  }`}>
                    {presentacion.kpiEstadoBadge}
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-lg font-black text-white">
                    {user.estadoSocio === 'pendiente_aprobacion' ? 'Solicitud en Trámite' : 'Requisitos Incompletos'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {user.dni && user.domicilio
                      ? 'DNI y domicilio presentados'
                      : 'Pendiente: DNI, domicilio y garantía'}
                  </div>
                </div>
              </div>

              {/* KPI 3: Obra Seleccionada */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Home className="w-3.5 h-3.5 text-emerald-400" />
                    Obra en Marcha Oficial
                  </span>
                  <span className="text-emerald-400 font-mono font-bold text-xs">
                    Al Costo
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-base font-black text-white truncate" title={currentFondo.nombre}>
                    {currentFondo.nombre}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {params.cantidadCuotas || 36} cuotas mensuales en dólares • Sin interés bancario
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 3. NAVEGACIÓN POR PESTAÑAS DEL PORTAL ─────────────────────────── */}
      <div className="flex flex-wrap border-b border-slate-800 bg-slate-900/50 backdrop-blur-md rounded-2xl p-1 gap-1 max-w-2xl no-print">
        <button
          type="button"
          onClick={() => setActiveTab('simulacion')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'simulacion'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>{user.isGuest ? 'Simulación de Plan' : 'Mi Estado de Cuenta'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('obra')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'obra'
              ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <HardHat className="w-4 h-4" />
          <span>Avance y Mi Unidad</span>
        </button>

        {!user.isGuest && (
          <button
            type="button"
            onClick={() => setActiveTab('recibos')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'recibos'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Mis Recibos</span>
            {misRecibos.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-950/60 text-cyan-300 font-extrabold">
                {misRecibos.length}
              </span>
            )}
          </button>
        )}

        {!user.isGuest && (
          <button
            type="button"
            onClick={() => setActiveTab('mensajes')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'mensajes'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Mensajes & Consultas</span>
          </button>
        )}
      </div>

      {/* ── 3. PESTAÑA PRINCIPAL: SIMULACIÓN DE PLAN Y ESTADO DE CUENTA ───── */}
      {activeTab === 'simulacion' && (
        <div className="space-y-6">
          {/* Panel de Simulación con los 5 ítems en estricto orden de importancia */}
          <PanelSimuladorPlan
            importeUnidad={simImporteUnidad}
            onImporteChange={setSimImporteUnidad}
            anticipo={simAnticipo}
            onAnticipoChange={setSimAnticipo}
            tieneAdelanto={simTieneAdelanto}
            onTieneAdelantoChange={setSimTieneAdelanto}
            montoAdelanto={simMontoAdelanto}
            onMontoAdelantoChange={setSimMontoAdelanto}
            cuotaAdelanto={simCuotaAdelanto}
            onCuotaAdelantoChange={setSimCuotaAdelanto}
            estrategiaAdelanto={simEstrategiaAdelanto}
            onEstrategiaAdelantoChange={setSimEstrategiaAdelanto}
            cuotaPosesion={simCuotaPosesion}
            onCuotaPosesionChange={setSimCuotaPosesion}
            gastosAdjudicacion={gastosCalculados.gastosTotales}
            gastos={simGastos}
            onGastosChange={handleSimGastosChange}
            activarCesion={simActivarCesion}
            onActivarCesionChange={setSimActivarCesion}
            cuotaCesion={simCuotaCesion}
            onCuotaCesionChange={setSimCuotaCesion}
            porcentajePrimaCesion={simPorcentajePrimaCesion}
            onPorcentajePrimaCesionChange={setSimPorcentajePrimaCesion}
            cantidadCuotasTotal={simCantidadCuotas}
            onCantidadCuotasChange={handleCantidadCuotasChange}
            cuotaPosesionPrevistaObra={currentFondo?.estadoPlan === 'activo' ? currentFondo.adjudicacionFijada?.[socioId] : undefined}
            fechaInicio={fechaInicio}
            capitalAportadoHastaCesion={capitalAportadoHastaCesion}
          />

          {/* Cuadro de Simulación de Plan de Inversión (Refleja en vivo la elección) */}
          <CuentaIndividual
            cantidadSocios={params.cantidadDeptos}
            socioSeleccionado={socioId}
            flujoSocio={flujoActivo}
            fechaInicio={fechaInicio}
            costoDepto={simImporteUnidad}
            formaPagoGastos={simGastos.formaPagoGastos}
            params={{ ...params, cantidadCuotas: simCantidadCuotas, costoDepto: simImporteUnidad }}
            gastos={simGastos}
            onSelectSocio={() => {}} // Bloqueado para el socio
            onAdjudicacionChange={(_, cuota) => setSimCuotaPosesion(cuota)}
            userIsGuest={user.isGuest}
            cesionInfo={{
              activo: simActivarCesion,
              mes: simCuotaCesion,
              porcentajePrima: simPorcentajePrimaCesion,
              costoUnidad: simImporteUnidad
            }}
          />
        </div>
      )}

      {/* ── 6. PESTAÑA 4: AVANCE Y MI UNIDAD ──────────────────────────────── */}
      {activeTab === 'obra' && (
        <div className="space-y-6">
          {/* Ficha de la Unidad Inmueble */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950/30 to-slate-900 border-2 border-indigo-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/80 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shadow-inner">
                  <Home className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-black text-white">
                      Mi Unidad Inmueble Preadjudicada
                    </h3>
                    <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase">
                      Preadjudicación en Contrato
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Unidad Funcional asignada con derechos reales fiduciarios exclusivos
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="bg-slate-900/90 border border-indigo-500/30 px-3 py-1.5 rounded-xl text-xs font-mono">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Unidad</span>
                  <strong className="text-indigo-300 font-bold text-sm">
                    Departamento {socioId}
                  </strong>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-xl text-xs font-mono">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Piso & Letra</span>
                  <strong className="text-amber-300 font-bold text-sm">
                    Piso {pisoAsignado}° "{letraUnidad}"
                  </strong>
                </div>
              </div>
            </div>

            {/* Especificaciones Técnicas */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-4">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">
                  Tipología
                </span>
                <strong className="text-white text-sm block mt-1">
                  {esTresAmbientes ? '3 Ambientes' : '2 Ambientes'}
                </strong>
                <span className="text-[11px] text-slate-400">Balcón terraza con DVH</span>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">
                  Superficie Total
                </span>
                <strong className="text-indigo-300 text-sm font-mono block mt-1">
                  {supTotalUnidad} m² Totales
                </strong>
                <span className="text-[11px] text-slate-400">
                  {supCubiertaUnidad} m² cub. + {supSemicubiertaUnidad} m² balcón
                </span>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">
                  Posesión Programada
                </span>
                <strong className="text-amber-300 text-sm font-mono block mt-1">
                  Cuota {mPos}
                </strong>
                <span className="text-[11px] text-slate-400">{fechaPos.fechaLarga}</span>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">
                  Avance Físico Global
                </span>
                <strong className="text-emerald-400 text-sm font-mono block mt-1">
                  {avanceObraGlobal}% Certificado
                </strong>
                <span className="text-[11px] text-slate-400">Estructura y cerramientos</span>
              </div>
            </div>

            {/* Destino de Mi Unidad: Uso Personal / Arriendo / Venta con Inmobiliaria Partner */}
            {esSocioAprobado && (
              <div className="mt-5 pt-4 border-t border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Destino Comercial de Mi Unidad (Inmobiliaria Partner)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Si no vas a habitar tu departamento, solicitá gestión de arriendo o venta con una inmobiliaria autorizada. Comisión fija del <strong className="text-cyan-300">3%</strong> sobre el valor total de la unidad ({fmtMoneda((currentFondo.params?.costoDepto || 70000) * 0.03)}).
                    </p>
                  </div>
                  {mandatoActual && (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 whitespace-nowrap self-start sm:self-auto">
                      {mandatoActual.estadoMandato === 'asignado'
                        ? `Elegida por Partner: ${mandatoActual.corredorNombre} (${mandatoActual.estadoComercial.toUpperCase()})`
                        : 'Disponible para Partner Inmobiliaria (3%)'}
                    </span>
                  )}
                </div>

                {mandatoActual && mandatoActual.estadoMandato === 'asignado' && (
                  <div className="p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/40 text-xs space-y-1.5">
                    <div className="font-bold text-cyan-200 flex items-center justify-between flex-wrap gap-2">
                      <span>🏢 Tu unidad fue elegida por un Partner Inmobiliaria para ofrecerla</span>
                      <span className="text-[11px] font-mono text-cyan-300">Comisión fiduciaria: {mandatoActual.comisionPct || 3}%</span>
                    </div>
                    <div className="text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                      <span><strong>Partner:</strong> {mandatoActual.corredorInmobiliaria || mandatoActual.corredorNombre}</span>
                      {mandatoActual.corredorEmail && <span><strong>Email:</strong> {mandatoActual.corredorEmail}</span>}
                      {(mandatoActual.corredorTelefono || mandatoActual.corredorWhatsapp) && (
                        <span><strong>Tel/WhatsApp:</strong> {mandatoActual.corredorTelefono || mandatoActual.corredorWhatsapp}</span>
                      )}
                      {mandatoActual.corredorMatricula && <span><strong>Matrícula:</strong> {mandatoActual.corredorMatricula}</span>}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Podés comunicarte directamente con el Partner para solicitar información y negociar por separado los detalles comerciales.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'uso_personal', label: '🏠 Uso Personal' },
                      { id: 'arriendo', label: '🔑 Gestionar Arriendo' },
                      { id: 'venta', label: '🏷️ Gestionar Venta / Cesión' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDestinoTipo(opt.id);
                        if (opt.id === 'arriendo' && destinoPrecioUsd > 10000) setDestinoPrecioUsd(850);
                        if (opt.id === 'venta' && destinoPrecioUsd < 10000) setDestinoPrecioUsd(85000);
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                        destinoTipo === opt.id
                          ? 'bg-cyan-600/25 border-cyan-500 text-cyan-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {destinoTipo !== 'uso_personal' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {destinoTipo === 'arriendo' ? 'Alquiler Mensual (USD)' : 'Precio Venta / Cesión (USD)'}
                      </label>
                      <input
                        type="number"
                        min={50}
                        value={destinoPrecioUsd}
                        onChange={(e) => setDestinoPrecioUsd(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Detalles (cochera, piso, entrega)
                      </label>
                      <input
                        type="text"
                        value={destinoObs}
                        onChange={(e) => setDestinoObs(e.target.value)}
                        placeholder="Ej: Con cochera, disponible a la entrega"
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        disabled={guardandoDestino}
                        onClick={async () => {
                          setGuardandoDestino(true);
                          const res = await apiCrearMandatoInmobiliario({
                            fondoId: currentFondo.id,
                            fondoNombre: currentFondo.nombre,
                            socioId,
                            socioNombre: infoNombre.nombreVisible,
                            socioUnidad: `Departamento ${socioId}`,
                            socioEmail: user.email || '',
                            tipoGestion: destinoTipo,
                            precioObjetivoUsd: destinoPrecioUsd,
                            superficieM2: supTotalUnidad,
                            pisoLetra: `Piso ${pisoAsignado}° "${letraUnidad}"`,
                            avancePct: avanceObraGlobal,
                            observacionesSocio: destinoObs,
                            comisionPct: 3,
                          });
                          setGuardandoDestino(false);
                          if (res) {
                            setMandatoActual(res);
                            apiNotificarCambioCuenta({
                              usuarioEmail: user.email || '',
                              usuarioNombre: infoNombre.nombreVisible,
                              usuarioRol: user.role,
                              isGuest: user.isGuest,
                              destinatariosExtra: [mandatoActual?.corredorEmail || ''].filter(Boolean),
                              accion: `Solicitud de mandato inmobiliario (${destinoTipo.toUpperCase()})`,
                              detalle: `Proyecto: ${currentFondo.nombre} | Unidad: Departamento ${socioId} | Tipo: ${destinoTipo} | Valor objetivo: USD ${destinoPrecioUsd} | Comisión Partner: 3%`
                            });
                            showToast('✅ Solicitud de gestión inmobiliaria enviada a Administración.');
                          }
                        }}
                        className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {guardandoDestino ? 'Enviando...' : 'Solicitar Gestión'}
                      </button>
                    </div>
                  </div>
                )}

                {destinoTipo === 'uso_personal' && mandatoActual && (
                  <button
                    type="button"
                    disabled={guardandoDestino}
                    onClick={async () => {
                      setGuardandoDestino(true);
                      await apiCrearMandatoInmobiliario({
                        fondoId: currentFondo.id,
                        socioId,
                        tipoGestion: 'uso_personal',
                      });
                      setGuardandoDestino(false);
                      setMandatoActual(null);
                      apiNotificarCambioCuenta({
                        usuarioEmail: user.email || '',
                        usuarioNombre: infoNombre.nombreVisible,
                        usuarioRol: user.role,
                        isGuest: user.isGuest,
                        destinatariosExtra: [mandatoActual?.corredorEmail || ''].filter(Boolean),
                        accion: 'Cambio de destino a Uso Personal',
                        detalle: `Proyecto: ${currentFondo.nombre} | Unidad: Departamento ${socioId} | Mandato inmobiliario cancelado para uso personal.`
                      });
                      showToast('🏠 Tu unidad volvió a destino de Uso Personal.');
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                  >
                    Confirmar cambio a Uso Personal (cancelar mandato)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Galería de Fotos del Avance de Obra */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <HardHat className="w-4 h-4 text-amber-400" />
                  Registro Fotográfico de Avance de Obra
                </h4>
                <p className="text-xs text-slate-400">
                  Imágenes certificadas de las últimas etapas constructivas en ejecución
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {fotosDeLaObra.length} registros
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {fotosDeLaObra.map((foto, idx) => (
                <div
                  key={idx}
                  className="bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden group hover:border-slate-700 transition flex flex-col"
                >
                  <div className="h-40 overflow-hidden relative">
                    <img
                      src={foto.url}
                      alt={foto.etapa}
                      onError={(e) => {
                        e.currentTarget.src =
                          'https://images.unsplash.com/photo-1541888946425-d0fbb1861593?auto=format&fit=crop&w=800&q=80';
                      }}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute top-2 left-2 bg-slate-950/80 backdrop-blur-md px-2 py-0.5 rounded-lg text-[10px] font-bold text-slate-200">
                      {foto.fecha}
                    </div>
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between">
                    <div>
                      <strong className="text-xs text-white block font-bold leading-tight">
                        {foto.etapa}
                      </strong>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-tight">
                        {foto.descripcion}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Módulo Técnico en Acordeón */}
          <ModuloTecnico
            datosTecnicos={currentFondo.datosTecnicos || DATOS_TECNICOS_DEFAULT}
            fondoNombre={currentFondo.nombre}
            isReadOnly={true}
            onUpdateDatosTecnicos={() => {}}
          />
        </div>
      )}

      {/* ── 7. PESTAÑA 5: MENSAJES Y COMUNICACIONES DIRECTAS ──────────────── */}
      {activeTab === 'mensajes' && (
        <div className="space-y-4">
          <CentroMensajes
            user={user}
            fondoId={currentFondo.id}
            fondoNombre={currentFondo.nombre}
            cantidadSocios={params.cantidadDeptos}
            isEmbedded={true}
          />
        </div>
      )}

      {/* ── 7B. PESTAÑA: MIS RECIBOS PROVISORIOS Y FACTURAS OFICIALES ─────── */}
      {activeTab === 'recibos' && !user.isGuest && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="text-center sm:text-left">
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center justify-center sm:justify-start gap-2">
                <FileText className="w-5 h-5 text-cyan-400" />
                <span>Mis Recibos y Facturas Oficiales</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Constancias provisorias emitidas al informar tus pagos y facturas legales definitivas del fideicomiso.
              </p>
            </div>
            <span className="text-xs font-semibold text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-3 py-1.5 rounded-xl self-center sm:self-auto whitespace-nowrap">
              {misRecibos.length} comprobante(s)
            </span>
          </div>

          {cargandoRecibos ? (
            <div className="py-8 text-center text-xs text-slate-400">Cargando tus recibos...</div>
          ) : misRecibos.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">Todavía no tenés recibos emitidos</p>
              <p className="text-xs text-slate-500">
                Al informar un pago o cuando la gestión fiduciaria cargue tu comprobante, se emitirá automáticamente aquí y por email.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {misRecibos.map((r) => {
                const ciclo = r.estadoCiclo || 'provisorio';
                return (
                  <div
                    key={r.id}
                    className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="font-mono font-bold text-sm text-sky-300 whitespace-nowrap">
                          {r.numeroRecibo}
                        </span>
                        {ciclo === 'facturado' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
                            <FileCheck2 className="w-3 h-3" />
                            Factura Oficial: {r.facturaOficialNumero}
                          </span>
                        ) : ciclo === 'anulado' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 whitespace-nowrap">
                            <Ban className="w-3 h-3" />
                            Anulado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                            <Clock className="w-3 h-3" />
                            Provisorio (Factura en curso)
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-white">{r.concepto}</div>
                      <div className="text-xs text-slate-400">
                        <span className="text-emerald-300 font-bold">{r.montoTexto}</span> • Emitido:{' '}
                        <span className="whitespace-nowrap">{r.fechaEmisionTexto}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => descargarPdfReciboProvisorio(r)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Recibo PDF</span>
                      </button>

                      {r.facturaOficialUrl && (
                        <a
                          href={r.facturaOficialUrl}
                          download={r.facturaOficialNombre || `${r.facturaOficialNumero || 'factura'}.pdf`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 whitespace-nowrap"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Descargar Factura Oficial</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── 8. MODAL DE PAGO FIDUCIARIO & NOTIFICACIÓN DE TRANSFERENCIA ─────── */}
      {showModalPago && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-[calc(100vw-1rem)] sm:max-w-xl bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl shadow-black/70 overflow-hidden animate-fadeIn max-h-[calc(100vh-5rem)] flex flex-col">

            {/* Cabecera del Modal */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800 bg-slate-900/90 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Pago de Cuota & Datos Bancarios
                  </h3>
                  <p className="text-xs text-slate-400">
                    Fideicomiso Inmobiliario {currentFondo.nombre} • Unidad D{socioId}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowModalPago(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cuerpo del Modal */}
            <div className="p-4 sm:p-5 space-y-5 overflow-y-auto flex-1 overscroll-contain">

              {/* Bloque 1: Coordenadas Bancarias Fiduciarias con Copiado */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Cuenta Corriente Especial Fiduciaria
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 text-[10px] block">Razón Social:</span>
                    <strong className="text-white text-xs block truncate">
                      Fideicomiso Inmob. {currentFondo.nombre}
                    </strong>
                  </div>

                  <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 text-[10px] block">CUIT Fiduciario:</span>
                    <strong className="text-white text-xs font-mono block">30-71649281-9</strong>
                  </div>

                  <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 text-[10px] block">Banco / Entidad:</span>
                    <strong className="text-white text-xs block">Banco Santander Argentina</strong>
                  </div>

                  <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 text-[10px] block">Moneda de Pago:</span>
                    <strong className="text-emerald-400 text-xs block">Dólares USD / Pesos al tipo fiduciario</strong>
                  </div>
                </div>

                {/* CBU Copiable */}
                <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">CBU Fiduciario</span>
                    <span className="text-xs sm:text-sm font-mono text-white font-bold select-all">
                      {cbuOficial}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copiarTexto(cbuOficial, 'cbu')}
                    className="bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiadoCbu ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiadoCbu ? '¡Copiado!' : 'Copiar'}</span>
                  </button>
                </div>

                {/* Alias Copiable */}
                <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Alias CBU</span>
                    <span className="text-xs sm:text-sm font-mono text-indigo-300 font-black select-all">
                      {aliasOficial}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copiarTexto(aliasOficial, 'alias')}
                    className="bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiadoAlias ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiadoAlias ? '¡Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
              </div>

              {/* Bloque 2: Formulario de Notificación de Transferencia Realizada */}
              <form onSubmit={handleEnviarAvisoPago} className="space-y-3.5">
                <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                  Informar Transferencia Realizada a la Administración
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Cuota a Imputar
                    </label>
                    <select
                      value={pagoCuotaSeleccionada}
                      onChange={(e) => setPagoCuotaSeleccionada(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white font-mono font-bold outline-none cursor-pointer"
                    >
                      {flujoSocio.flujo.map((c) => (
                        <option key={c.mes} value={c.mes}>
                          Cuota #{c.mes} ({formatFecha(fechaInicio, c.mes).fechaCorta}) - {fmtMoneda(c.abonadoMes)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Banco / Billetera Emisora
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: Banco Galicia, Santander..."
                      value={pagoBanco}
                      onChange={(e) => setPagoBanco(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Número de Comprobante / Referencia de Transferencia <span className="text-emerald-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: 981240184 o TR-20261014-998"
                    value={pagoComprobante}
                    onChange={(e) => setPagoComprobante(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white font-mono font-bold outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Adjuntar Comprobante de Pago (Obligatorio - PDF o Imagen) <span className="text-rose-400">*</span>
                  </label>
                  <label className="block border-2 border-dashed border-emerald-500/40 hover:border-emerald-400 rounded-xl p-3 text-center cursor-pointer bg-slate-950/70 transition">
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await leerArchivoComoDataUrl(file);
                          setPagoComprobanteUrl(dataUrl);
                          setPagoComprobanteNombre(file.name);
                        } catch (err: any) {
                          showToast(`❌ ${err?.message || 'Error al leer el comprobante.'}`);
                        }
                      }}
                    />
                    {pagoComprobanteUrl ? (
                      <span className="text-xs font-bold text-emerald-300 block truncate">
                        ✅ Adjuntado: {pagoComprobanteNombre} (Clic para cambiar)
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-amber-300 block">
                        📎 Seleccionar foto o PDF del comprobante (máx. 5 MB)
                      </span>
                    )}
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Observaciones adicionales (Opcional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ej: Transferencia enviada desde cuenta cotitular..."
                    value={pagoNotas}
                    onChange={(e) => setPagoNotas(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white outline-none resize-none"
                  />
                </div>

                <div className="bg-indigo-950/20 border border-indigo-500/20 p-3 rounded-xl flex items-start gap-2 text-[11px] text-slate-400">
                  <AlertCircle className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    Al confirmar, se enviará una notificación oficial con tu aviso al Centro de Mensajes de la Administración Fiduciaria para validar e imputar tu pago en el Estado de Cuenta Oficial.
                  </span>
                </div>

                {/* Botones de Acción */}
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowModalPago(false)}
                    className="text-slate-400 hover:text-white font-bold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={enviandoPago || !pagoComprobanteUrl}
                    className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg shadow-emerald-600/30 transition flex items-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{enviandoPago ? 'Enviando...' : 'Enviar Notificación a Administración'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL SOLICITUD DE ADMISIÓN COMO SOCIO PLENO (ALINEADO ARRIBA SIN SCROLL) ── */}
      {showModalAdmision && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-2 sm:pt-6 pb-4 px-2 sm:px-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-fadeIn">
          <div className="bg-slate-900 border border-amber-500/40 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[96vh] mt-1 sm:mt-2">
            {/* Header del Modal */}
            <div className="bg-slate-950/95 border-b border-slate-800 px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                  <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5">
                    Solicitud de Admisión como Socio Pleno
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Requisitos estatutarios de suscripción fiduciaria (Art. 1666 CCCN)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModalAdmision(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800/60 transition cursor-pointer"
                title="Cerrar ventana"
              >
                ✕
              </button>
            </div>

            {/* Contenido del Formulario Compacto */}
            <form onSubmit={handleEnviarSolicitudAdmision} className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3">
              <div className="bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-xl text-[11px] text-amber-200/90 leading-relaxed">
                <p className="font-semibold mb-0.5 flex items-center gap-1.5 text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  Condiciones para suscripción de cuota parte
                </p>
                Completá los datos identificatorios, garantía y anticipo base de USD 10.000 para pasar de Modo Invitado a Socio Pleno con asignación de unidad privativa.
              </div>

              {/* Nombre y DNI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Nombre y Apellido <span className="text-amber-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formNombre}
                    onChange={(e) => setFormNombre(e.target.value)}
                    placeholder="Tu Nombre y Apellido completo (Ej: Adolfo Quiroga)"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    DNI / CUIT / Pasaporte <span className="text-amber-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formDni}
                    onChange={(e) => setFormDni(e.target.value)}
                    placeholder="Ej: 32.894.221"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                  />
                </div>
              </div>

              {/* Email y Domicilio */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Email Registrado
                  </label>
                  <input
                    type="email"
                    disabled
                    value={user.email || ''}
                    className="w-full bg-slate-950/60 border border-slate-800 text-slate-400 rounded-xl px-3 py-1.5 text-xs outline-none cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Domicilio Legal / Residencia <span className="text-amber-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formDomicilio}
                    onChange={(e) => setFormDomicilio(e.target.value)}
                    placeholder="Calle, Número, Ciudad, Provincia"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* Garantía */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Tipo de Garantía Exigida <span className="text-amber-400">*</span>
                  </label>
                  <select
                    value={formGarantiaTipo}
                    onChange={(e) => setFormGarantiaTipo(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-1.5 text-xs text-white outline-none cursor-pointer"
                  >
                    <option value="Recibo de Sueldo">Recibo de Sueldo / Ingresos Demostrables</option>
                    <option value="Garantía Propietaria">Garantía Propietaria / Inmueble</option>
                    <option value="Seguro de Caución">Seguro de Caución Fiduciario</option>
                    <option value="Fianza Bancaria">Fianza Bancaria / Aval</option>
                    <option value="Certificado de Ingresos">Certificado de Ingresos (CPCE)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Detalle / Empresa / Emisor
                  </label>
                  <input
                    type="text"
                    value={formGarantiaDetalle}
                    onChange={(e) => setFormGarantiaDetalle(e.target.value)}
                    placeholder="Ej: Empleador, matrícula o póliza"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* Anticipo USD 10.000 y Obra */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Anticipo Integrado / A Informar (USD) <span className="text-amber-400">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1.5 text-xs font-mono font-bold text-amber-400">USD</span>
                    <input
                      type="number"
                      min={10000}
                      step={500}
                      required
                      value={formAnticipoMonto}
                      onChange={(e) => setFormAnticipoMonto(Math.max(10000, Number(e.target.value)))}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl pl-12 pr-3 py-1.5 text-xs text-white font-mono font-bold outline-none"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400">Mínimo legal: USD 10.000</span>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Obra Fiduciaria Suscrita
                  </label>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="truncate font-semibold">{currentFondo.nombre}</span>
                  </div>
                </div>
              </div>

              {/* Comprobante de Anticipo */}
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Referencia / N° Transferencia de Anticipo
                  </label>
                  <input
                    type="text"
                    value={formComprobante}
                    onChange={(e) => setFormComprobante(e.target.value)}
                    placeholder="Ej: Transferencia Bancaria USD 10.000 / TR-982140"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Adjuntar Comprobante de Pago Inicial (Obligatorio - PDF o Imagen) <span className="text-rose-400">*</span>
                  </label>
                  <label className="block border-2 border-dashed border-amber-500/40 hover:border-amber-400 rounded-xl p-2.5 text-center cursor-pointer bg-slate-950/70 transition">
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await leerArchivoComoDataUrl(file);
                          setFormComprobanteUrl(dataUrl);
                          setFormComprobanteNombre(file.name);
                        } catch (err: any) {
                          showToast(`❌ ${err?.message || 'Error al leer el comprobante.'}`);
                        }
                      }}
                    />
                    {formComprobanteUrl ? (
                      <span className="text-xs font-bold text-emerald-300 block truncate">
                        ✅ Comprobante adjunto: {formComprobanteNombre} (Clic para cambiar)
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-amber-300 block">
                        📎 Clic para adjuntar el comprobante de pago inicial (Obligatorio)
                      </span>
                    )}
                  </label>
                </div>
              </div>

              <div className="bg-indigo-950/20 border border-indigo-500/20 p-2.5 rounded-xl flex items-start gap-2 text-[11px] text-slate-300">
                <AlertCircle className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  Al enviar la solicitud, tu estado pasará a <strong>"Pendiente de Aprobación"</strong>. El Administrador Fiduciario revisará la documentación, acreditará el depósito y te asignará la unidad de obra definitiva.
                </span>
              </div>

              {/* Botones de Acción */}
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModalAdmision(false)}
                  className="text-slate-400 hover:text-white font-bold text-xs px-3.5 py-2 rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={enviandoSolicitud || !formComprobanteUrl}
                  className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-50 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-lg shadow-amber-500/25 transition flex items-center gap-2 cursor-pointer active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{enviandoSolicitud ? 'Enviando...' : 'Enviar Solicitud a la Administración'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
