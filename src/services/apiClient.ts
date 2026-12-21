/**
 * INVERFONDO - CLIENTE DE CONEXIÓN CON SERVIDOR CENTRAL AWS LIGHTSAIL
 * Conecta el frontend con la Base de Datos Central compartida.
 * Cuenta con resiliencia automática y timeout seguro.
 */

import type { UserProfile } from '../types/auth';
import type { UsuarioCuenta } from './userService';
import type { FondoGuardado } from './fondoService';
import type { Mensaje as MensajeDirecto } from '../types/mensajes';
import type { DatosPreinscripcion as PreinscripcionFondo } from '../types/preinscripcion';

export const API_BASE_URL = typeof window !== 'undefined' ? (window.location.origin) : '';
const TOKEN_KEY = 'inverfondo_jwt_token';

export const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
};

export const setToken = (token: string | null): void => {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
};

/**
 * Petición con timeout seguro (máximo 4 segundos) para no congelar la UI
 */
async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 4000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(options.headers || {});
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal
    });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

/**
 * Comprueba si el servidor central de AWS está activo y respondiendo
 */
export async function checkBackendHealth(): Promise<{ online: boolean; version?: string; stats?: Record<string, number> }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/health`, { method: 'GET' }, 2000);
    if (!res.ok) return { online: false };
    const data = await res.json();
    return { online: true, version: data.version, stats: data.stats };
  } catch {
    return { online: false };
  }
}

// =========================================================================
// AUTENTICACIÓN
// =========================================================================

export async function apiLogin(email: string, password: string): Promise<{ success: boolean; user?: UsuarioCuenta; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || 'Credenciales inválidas' };
    }
    if (data.token) {
      setToken(data.token);
    }
    return { success: true, user: data.user };
  } catch (err: any) {
    return { success: false, error: err.message || 'Error de conexión con el servidor central' };
  }
}

export async function apiRegister(datos: { nombre: string; email: string; password: string }): Promise<{ success: boolean; user?: UsuarioCuenta; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos)
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || 'Error al crear la cuenta' };
    }
    if (data.token) {
      setToken(data.token);
    }
    return { success: true, user: data.user };
  } catch (err: any) {
    return { success: false, error: err.message || 'Error de conexión con el servidor central' };
  }
}

export async function apiGetCurrentUser(): Promise<UserProfile | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/auth/me`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// =========================================================================
// USUARIOS (ADMINISTRACIÓN)
// =========================================================================

export async function apiGetUsers(): Promise<UsuarioCuenta[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/users`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiUpdateUser(id: string, updates: Partial<UsuarioCuenta>): Promise<UsuarioCuenta | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiDeleteUser(id: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/users/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    return res.ok;
  } catch {
    return false;
  }
}

// =========================================================================
// FONDOS / OBRAS
// =========================================================================

export async function apiGetFondos(): Promise<FondoGuardado[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/fondos`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiSaveFondo(fondo: FondoGuardado): Promise<FondoGuardado | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/fondos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fondo)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiDeleteFondo(id: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/fondos/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    return res.ok;
  } catch {
    return false;
  }
}

// =========================================================================
// MENSAJES
// =========================================================================

export async function apiGetMensajes(fondoId?: string): Promise<MensajeDirecto[] | null> {
  try {
    const url = fondoId ? `${API_BASE_URL}/api/mensajes?fondoId=${encodeURIComponent(fondoId)}` : `${API_BASE_URL}/api/mensajes`;
    const res = await fetchWithTimeout(url, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiSaveMensaje(msg: MensajeDirecto): Promise<MensajeDirecto | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/mensajes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(msg)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// =========================================================================
// PREINSCRIPCIONES
// =========================================================================

export async function apiGetPreinscripciones(): Promise<PreinscripcionFondo[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/preinscripciones`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiSavePreinscripcion(pre: PreinscripcionFondo): Promise<PreinscripcionFondo | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/preinscripciones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pre)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// =========================================================================
// COBRANZAS Y PAGOS DE CUOTAS
// =========================================================================

export interface CuotaEstadoPersistido {
  pagado: boolean;
  fecha_pago?: string | null;
  comprobanteUrl?: string;
  comprobanteNombre?: string;
  comprobanteReferencia?: string;
  estadoRevision?: 'pendiente' | 'en_revision' | 'aprobado';
  updatedAt?: string;
}

export async function apiGetCuotasEstado(fondoId: string): Promise<Record<string, CuotaEstadoPersistido> | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/cuotas?fondoId=${encodeURIComponent(fondoId)}`, {
      method: 'GET'
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiToggleCuotaPago(
  fondoId: string,
  cuotaId: string,
  pagado: boolean,
  fechaPago: string | null,
  comprobante?: {
    url?: string;
    nombre?: string;
    referencia?: string;
    monto?: number;
    socioNombre?: string;
    socioEmail?: string;
    nroCuota?: number;
    socioId?: number;
  }
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/cuotas/${encodeURIComponent(cuotaId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fondoId,
        pagado,
        fecha_pago: fechaPago,
        ...(comprobante?.url ? { comprobanteUrl: comprobante.url } : {}),
        ...(comprobante?.nombre ? { comprobanteNombre: comprobante.nombre } : {}),
        ...(comprobante?.referencia ? { comprobanteReferencia: comprobante.referencia } : {}),
        ...(comprobante?.monto ? { monto: comprobante.monto } : {}),
        ...(comprobante?.socioNombre ? { socioNombre: comprobante.socioNombre } : {}),
        ...(comprobante?.socioEmail ? { socioEmail: comprobante.socioEmail } : {}),
        ...(comprobante?.nroCuota ? { nroCuota: comprobante.nroCuota } : {}),
        ...(comprobante?.socioId ? { socioId: comprobante.socioId } : {}),
        origenCarga: 'admin',
        estadoRevision: pagado ? 'aprobado' : 'pendiente'
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function apiSubirComprobanteCuota(
  fondoId: string,
  cuotaId: string,
  comprobante: {
    url: string;
    nombre: string;
    referencia?: string;
    monto?: number;
    socioNombre?: string;
    socioEmail?: string;
    nroCuota?: number;
    socioId?: number;
  }
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/cuotas/${encodeURIComponent(cuotaId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fondoId,
        pagado: false,
        comprobanteUrl: comprobante.url,
        comprobanteNombre: comprobante.nombre,
        comprobanteReferencia: comprobante.referencia || '',
        ...(comprobante.monto ? { monto: comprobante.monto } : {}),
        ...(comprobante.socioNombre ? { socioNombre: comprobante.socioNombre } : {}),
        ...(comprobante.socioEmail ? { socioEmail: comprobante.socioEmail } : {}),
        ...(comprobante.nroCuota ? { nroCuota: comprobante.nroCuota } : {}),
        ...(comprobante.socioId ? { socioId: comprobante.socioId } : {}),
        origenCarga: 'socio',
        estadoRevision: 'en_revision'
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}


// =========================================================================
// ALERTAS AUTOMÁTICAS Y RECORDATORIOS POR EMAIL
// =========================================================================

export interface AlertaEnviadaRegistro {
  id: string;
  tipo: 'previo_10_dias' | 'cuota_vencida';
  fondoId: string;
  fondoNombre: string;
  socioId: number;
  socioNombre: string;
  socioEmail: string;
  nroCuota: number;
  fechaVencimiento: string;
  asunto: string;
  texto: string;
  estadoEmail: 'enviado' | 'pendiente_smtp' | 'error';
  errorEmail?: string | null;
  messageId?: string | null;
  alreadySent?: boolean;
  fechaEnvio: string;
}

export async function apiGetAlertas(): Promise<{
  remitente: string;
  smtpConfigurado: boolean;
  alertas: AlertaEnviadaRegistro[];
} | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/alertas`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiEjecutarAlertas(hoyIso?: string): Promise<{
  hoyIso: string;
  generadas: number;
  enviadasEmail: number;
  pendientesSmtp: number;
  alertas: AlertaEnviadaRegistro[];
} | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/alertas/ejecutar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(hoyIso ? { hoyIso } : {})
    }, 10000);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiEnviarAlertaManual(payload: {
  fondoId: string;
  fondoNombre: string;
  socioId: number;
  socioNombre: string;
  socioEmail: string;
  nroCuota: number;
  fechaVencimiento: string;
  tipo?: 'previo_10_dias' | 'cuota_vencida';
}): Promise<AlertaEnviadaRegistro | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/alertas/enviar-manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 8000);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}


// =========================================================================
// PADRÓN FIDUCIARIO DE SOCIOS POR OBRA
// =========================================================================

export async function apiGetSociosPadron(fondoId: string): Promise<any[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/socios-padron?fondoId=${encodeURIComponent(fondoId)}`, {
      method: 'GET'
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiSaveSocioPadron(socio: any): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/socios-padron`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(socio)
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function apiSyncSociosPadron(fondoId: string, socios: any[]): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/socios-padron/sync`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fondoId, socios })
    });
    return res.ok;
  } catch {
    return false;
  }
}


// =========================================================================
// RECIBOS DE PAGO PROVISORIOS (NO OFICIALES)
// =========================================================================

export interface ReciboProvisorioRegistro {
  id: string;
  numeroRecibo: string;
  tipoPago: 'cuota_mensual' | 'pago_inicial';
  fondoId: string;
  fondoNombre: string;
  cuotaId?: string;
  nroCuota?: number | null;
  socioId: number;
  socioNombre: string;
  socioEmail: string;
  socioUnidad: string;
  monto: number;
  montoTexto: string;
  concepto: string;
  comprobanteNombre: string;
  comprobanteReferencia?: string;
  origenCarga: 'socio' | 'admin';
  fechaEmision: string;
  fechaEmisionTexto: string;
  estadoEmail: 'enviado' | 'pendiente_smtp' | 'error' | 'sin_email';
  estadoCiclo?: 'provisorio' | 'facturado' | 'anulado';
  facturaOficialNumero?: string;
  facturaOficialUrl?: string;
  facturaOficialNombre?: string;
  facturaOficialFecha?: string;
  facturaOficialFechaTexto?: string;
  facturaEstadoEmail?: 'enviado' | 'pendiente_smtp' | 'error' | 'sin_email';
  motivoAnulacion?: string;
  fechaAnulacion?: string;
  fechaUltimoReenvio?: string;
  texto: string;
  html?: string;
}

export async function apiGetRecibos(fondoId?: string, socioId?: number): Promise<ReciboProvisorioRegistro[] | null> {
  try {
    const params = new URLSearchParams();
    if (fondoId) params.set('fondoId', fondoId);
    if (socioId !== undefined) params.set('socioId', String(socioId));
    const qs = params.toString();
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/recibos${qs ? `?${qs}` : ''}`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiAdjuntarFacturaRecibo(
  reciboId: string,
  payload: { facturaNumero: string; facturaUrl?: string; facturaNombre?: string }
): Promise<{ data?: ReciboProvisorioRegistro; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/recibos/${encodeURIComponent(reciboId)}/factura`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        notificarAdminEmails: getRoleEmailsFromLocalStorage('admin')
      })
    }, 15000);
    const json = await res.json();
    if (!res.ok) return { error: json?.error || 'No se pudo adjuntar la factura.' };
    return { data: json };
  } catch (err: any) {
    return { error: err?.message || 'Error de conexión con AWS.' };
  }
}

export async function apiReenviarRecibo(reciboId: string): Promise<{ data?: ReciboProvisorioRegistro; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/recibos/${encodeURIComponent(reciboId)}/reenviar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        notificarAdminEmails: getRoleEmailsFromLocalStorage('admin')
      })
    }, 15000);
    const json = await res.json();
    if (!res.ok) return { error: json?.error || 'No se pudo reenviar el correo.' };
    return { data: json };
  } catch (err: any) {
    return { error: err?.message || 'Error de conexión con AWS.' };
  }
}

export async function apiAnularRecibo(reciboId: string, motivo: string): Promise<{ data?: ReciboProvisorioRegistro; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/recibos/${encodeURIComponent(reciboId)}/anular`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo })
    });
    const json = await res.json();
    if (!res.ok) return { error: json?.error || 'No se pudo anular el recibo.' };
    return { data: json };
  } catch (err: any) {
    return { error: err?.message || 'Error de conexión con AWS.' };
  }
}

// =========================================================================
// MARKETING DIGITAL MULTI-AGENTE & CRM (MODO STAND-BY / BOTÓN DE LARGADA)
// =========================================================================

export interface MarketingIntegraciones {
  webhookUrl: string;
  metaPixelId: string;
  linkedinPartnerId: string;
  whatsappCloudEnabled: boolean;
}

export interface MarketingConfig {
  activo: boolean;
  modo: 'standby' | 'activo';
  fechaActivacion: string | null;
  cacObjetivoUsd: number;
  cplObjetivoUsd: number;
  actualizadoEn: string | null;
  integraciones?: MarketingIntegraciones;
}

export interface CalendarioPiezaEditorial {
  id: string;
  campanaId: string;
  campanaNombre: string;
  fondoNombre: string;
  canal: string;
  formato: string;
  variante: 'A' | 'B';
  fechaProgramada: string;
  estado: 'borrador' | 'aprobado' | 'programado' | 'publicado';
  copy: string;
  utmUrl: string;
}

export interface MarketingAlerta {
  nivel: 'info' | 'warning' | 'success';
  titulo: string;
  detalle: string;
}

export interface BuyerPersona {
  id: string;
  nombre: string;
  perfil: string;
  nivelIntencion: string;
  dolor: string;
  objecionPrincipal: string;
  canalesIdeales: string[];
  hookGanador: string;
}

export interface CampanaMarketing {
  id: string;
  nombre: string;
  fondoId: string;
  fondoNombre: string;
  objetivo: string;
  personaId: string;
  personaNombre: string;
  canales: string[];
  presupuestoUsd: number;
  estado: 'borrador_standby' | 'lista_para_lanzar' | 'activa' | 'pausada';
  motorUsado: string;
  creadaEn: string;
  actualizadaEn: string;
  resumenGerente: string;
  hooksPorEtapa: {
    awareness: string[];
    consideracion: string[];
    decision: string[];
  };
  utms: Record<string, string>;
  copiesPorCanal: {
    linkedin: { titular: string; varianteA: string; varianteB: string; formatoRecomendado: string; kpiPrincipal: string };
    instagram: { titular: string; varianteA: string; varianteB: string; formatoRecomendado: string; kpiPrincipal: string };
    tiktok: { titular: string; varianteA: string; varianteB: string; formatoRecomendado: string; kpiPrincipal: string };
    facebook: { titular: string; varianteA: string; varianteB: string; formatoRecomendado: string; kpiPrincipal: string };
    whatsapp: { toque1Inmediato: string; toque2_24h: string; toque3_72h: string; toque4Reactivacion7d: string };
  };
  guionesVideo: Array<{
    canal: string;
    duracion: string;
    titulo: string;
    escenas: Array<{ segundo: string; visual: string; textoPantalla: string; audio: string }>;
  }>;
  compliance: {
    scoreRiesgo: number;
    nivel: 'aprobado' | 'advertencia' | 'rechazado';
    hallazgos: string[];
    alertas: string[];
  };
  unitEconomicsSugerido: {
    presupuestoMensualUsd: number;
    cacObjetivoUsd: number;
    simulacionesEstimadas: number;
    preinscripcionesEstimadas: number;
  };
}

export interface MarketingLeadScored {
  id?: string;
  nombreApellido?: string;
  email?: string;
  telefono?: string;
  proyectoId?: string;
  proyectoNombre?: string;
  montoAnticipo?: number;
  importeMensualInvertir?: number;
  utmSource?: string;
  utmCampaign?: string;
  created_at?: string;
  score: number;
  categoria: 'caliente' | 'tibio' | 'frio';
  razones: string[];
}

export interface MarketingStateResponse {
  config: MarketingConfig;
  campanas: CampanaMarketing[];
  calendario?: CalendarioPiezaEditorial[];
  alertas?: MarketingAlerta[];
  eventos: Array<{
    id: string;
    tipo: string;
    fondoId: string;
    utmSource: string;
    utmMedium: string;
    utmCampaign: string;
    fecha: string;
  }>;
  leads: MarketingLeadScored[];
  personas: BuyerPersona[];
  claimsPolicy: { prohibidos: string[]; recomendados: string[] };
}

export async function apiGetMarketingState(): Promise<MarketingStateResponse | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/state`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiToggleMarketingActivo(payload: {
  activo?: boolean;
  cacObjetivoUsd?: number;
  cplObjetivoUsd?: number;
}): Promise<MarketingConfig | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/toggle`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiGenerarCampanaMultiAgente(brief: {
  nombre?: string;
  fondoId: string;
  fondoNombre: string;
  objetivo: string;
  personaId: string;
  canales: string[];
  presupuestoUsd: number;
  cacObjetivoUsd?: number;
  baseUrl?: string;
}): Promise<{ data?: CampanaMarketing; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/campanas/generar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(brief)
    }, 20000);
    const json = await res.json();
    if (!res.ok) return { error: json?.error || 'Error al generar campaña.' };
    return { data: json };
  } catch (err: any) {
    return { error: err?.message || 'Error de conexión con AWS.' };
  }
}

export async function apiActualizarCampana(
  campanaId: string,
  updates: Partial<CampanaMarketing>
): Promise<CampanaMarketing | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/campanas/${encodeURIComponent(campanaId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiEliminarCampana(campanaId: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/campanas/${encodeURIComponent(campanaId)}`, {
      method: 'DELETE'
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function apiRegistrarEventoMarketing(evento: {
  tipo: 'visita' | 'simulador_iniciado' | 'simulador_completo' | 'preinscripcion';
  fondoId: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}): Promise<void> {
  try {
    await fetchWithTimeout(`${API_BASE_URL}/api/marketing/eventos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evento)
    }, 4000);
  } catch {
    // Silencioso para no afectar la UX pública ni en stand-by
  }
}

export async function apiGuardarIntegracionesMarketing(
  integraciones: MarketingIntegraciones
): Promise<MarketingConfig | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/integraciones`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(integraciones)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiGenerarCalendarioEditorial(
  campanaId: string
): Promise<CalendarioPiezaEditorial[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/calendario/generar/${encodeURIComponent(campanaId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiActualizarPiezaCalendario(
  itemId: string,
  updates: Partial<CalendarioPiezaEditorial>
): Promise<CalendarioPiezaEditorial | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/calendario/${encodeURIComponent(itemId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiDespacharWebhookCampana(campanaId: string): Promise<{
  dryRun?: boolean;
  blockedByStandby?: boolean;
  mensaje?: string;
  ok?: boolean;
  status?: number;
  error?: string;
} | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/marketing/campanas/${encodeURIComponent(campanaId)}/despachar-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    return await res.json();
  } catch {
    return null;
  }
}

// =========================================================================
// MANDATOS INMOBILIARIOS (ARRIENDOS Y VENTAS / CORREDORES PARTNERS)
// =========================================================================

export interface MandatoInteresado {
  id: string;
  nombre: string;
  telefono: string;
  email?: string;
  comentario?: string;
  estadoVisita: 'contactado' | 'visita_programada' | 'oferta' | 'cerrado';
  fecha: string;
}

export interface MandatoInmobiliario {
  id: string;
  fondoId: string;
  fondoNombre: string;
  socioId: number;
  socioNombre: string;
  socioUnidad: string;
  socioEmail: string;
  tipoGestion: 'uso_personal' | 'arriendo' | 'venta';
  precioObjetivoUsd: number;
  moneda: 'USD';
  superficieM2: number;
  pisoLetra: string;
  avancePct: number;
  observacionesSocio: string;
  estadoMandato: 'pendiente_aprobacion' | 'aprobado_sin_corredor' | 'asignado' | 'cancelado_uso_personal';
  estadoComercial: 'pendiente' | 'disponible' | 'reservado' | 'alquilado' | 'vendido';
  corredorId: string;
  corredorNombre: string;
  corredorEmail: string;
  corredorWhatsapp: string;
  corredorTelefono?: string;
  corredorInmobiliaria?: string;
  corredorMatricula?: string;
  comisionPct: number;
  elegidaPorPartner?: boolean;
  fechaEleccionPartner?: string;
  observacionesCorredor: string;
  interesados: MandatoInteresado[];
  creadoEn?: string;
  actualizadoEn?: string;
}

export async function apiGetMandatosInmobiliarios(params?: {
  fondoId?: string;
  socioId?: number;
  corredorEmail?: string;
  disponiblesParaPartner?: boolean;
}): Promise<MandatoInmobiliario[] | null> {
  try {
    const qs = new URLSearchParams();
    if (params?.fondoId) qs.set('fondoId', params.fondoId);
    if (params?.socioId !== undefined) qs.set('socioId', String(params.socioId));
    if (params?.corredorEmail) qs.set('corredorEmail', params.corredorEmail);
    if (params?.disponiblesParaPartner) qs.set('disponiblesParaPartner', 'true');
    const q = qs.toString();
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/mandatos-inmobiliarios${q ? `?${q}` : ''}`, {
      method: 'GET'
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiCrearMandatoInmobiliario(
  payload: Partial<MandatoInmobiliario>
): Promise<MandatoInmobiliario | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/mandatos-inmobiliarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiActualizarMandatoInmobiliario(
  mandatoId: string,
  updates: Partial<MandatoInmobiliario>
): Promise<MandatoInmobiliario | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/mandatos-inmobiliarios/${encodeURIComponent(mandatoId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiElegirUnidadPartner(
  mandatoId: string,
  partner: {
    corredorId?: string;
    corredorNombre: string;
    corredorEmail: string;
    corredorWhatsapp?: string;
    corredorTelefono?: string;
    corredorInmobiliaria?: string;
    corredorMatricula?: string;
  }
): Promise<{
  mandato: MandatoInmobiliario;
  emailNotification?: { destinatarios: string[]; enviado: boolean; estado: string; error?: string | null };
} | null> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/mandatos-inmobiliarios/${encodeURIComponent(mandatoId)}/elegir`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...partner,
          notificarAdminEmails: getRoleEmailsFromLocalStorage('admin')
        })
      }
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiRegistrarInteresadoMandato(
  mandatoId: string,
  interesado: Omit<MandatoInteresado, 'id' | 'fecha'>
): Promise<MandatoInmobiliario | null> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/mandatos-inmobiliarios/${encodeURIComponent(mandatoId)}/interesados`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(interesado)
      }
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export interface CambioCuentaNotificacion {
  usuarioEmail: string;
  usuarioNombre: string;
  usuarioRol: string;
  accion: string;
  detalle?: string;
  isGuest?: boolean;
  destinatariosExtra?: string[];
  incluirTecnicos?: boolean;
}

export function getRoleEmailsFromLocalStorage(role: 'admin' | 'tecnico' | 'inmobiliaria'): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  const emails = new Set<string>();
  try {
    const rawActive = window.localStorage.getItem('fondo_inmobil_active_auth_user');
    if (rawActive) {
      const active = JSON.parse(rawActive);
      if (active?.role === role && active?.email) {
        emails.add(String(active.email).trim().toLowerCase());
      }
    }
    const rawAccounts = window.localStorage.getItem('fondo_inmobil_user_accounts');
    if (rawAccounts) {
      const accounts = JSON.parse(rawAccounts);
      if (Array.isArray(accounts)) {
        for (const u of accounts) {
          if (u?.role === role && u?.activo !== false && u?.email) {
            emails.add(String(u.email).trim().toLowerCase());
          }
        }
      }
    }
  } catch {}
  return Array.from(emails);
}

export function getSocioEmailFromLocalStorage(socioId?: number): string {
  if (!socioId || typeof window === 'undefined' || !window.localStorage) return '';
  try {
    const rawAccounts = window.localStorage.getItem('fondo_inmobil_user_accounts');
    if (rawAccounts) {
      const accounts = JSON.parse(rawAccounts);
      if (Array.isArray(accounts)) {
        const match = accounts.find(
          (u: any) => u?.role === 'socio' && u?.activo !== false && Number(u?.socioId) === Number(socioId) && u?.email
        );
        if (match?.email) return String(match.email).trim().toLowerCase();
      }
    }
  } catch {}
  return '';
}

export async function apiGetParticipaciones(params: {
  obraId: string;
  unidadCodigo?: string;
  socioId?: string;
}): Promise<{
  items: any[];
  ocupacion: {
    porcentajeOcupado: number;
    porcentajeDisponible: number;
    estadoUnidad: 'DISPONIBLE' | 'PARCIAL' | 'COMPLETA';
    cantidadSocios: number;
  } | null;
} | null> {
  try {
    const qs = new URLSearchParams({ obraId: params.obraId });
    if (params.unidadCodigo) qs.set('unidadCodigo', params.unidadCodigo);
    if (params.socioId) qs.set('socioId', params.socioId);
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/participaciones?${qs.toString()}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiCrearParticipacion(payload: {
  obraId: string;
  unidadCodigo: string;
  socioId?: string;
  socioNombre?: string;
  socioEmail?: string;
  porcentajeParticipacion: number;
  condicionSalida: 'ADJUDICACION' | 'VENTA_FINAL' | 'RENTA_ALQUILER';
  montoComprometidoUsd: number;
  anticipoMes0Usd: number;
  cuotaPuraMensualUsd: number;
  gastosFiduciariosUsd: number;
}): Promise<{
  ok: boolean;
  error?: string;
  participacion?: any;
  ocupacion?: {
    porcentajeOcupado: number;
    porcentajeDisponible: number;
    estadoUnidad: 'DISPONIBLE' | 'PARCIAL' | 'COMPLETA';
    cantidadSocios: number;
  };
}> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/participaciones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `Error al reservar fracción (HTTP ${res.status}).` };
    }
    return data;
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Error de conexión al reservar la fracción.' };
  }
}

export async function apiSendDossierEmail(payload: {
  email: string;
  nombre?: string;
  mensaje?: string;
  dossierUrl: string;
  honeypot?: string;
}): Promise<{ ok: boolean; sentTo?: string; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/send-dossier`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `No se pudo enviar el correo (HTTP ${res.status}).`
      };
    }
    return { ok: true, sentTo: data.sentTo || payload.email };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Error de conexión al intentar enviar el dossier.'
    };
  }
}

export function apiNotificarCambioCuenta(evento: CambioCuentaNotificacion): void {
  if (evento.isGuest || !evento.usuarioEmail) return;
  try {
    const localAdmins = getRoleEmailsFromLocalStorage('admin');
    const localTecnicos = evento.incluirTecnicos ? getRoleEmailsFromLocalStorage('tecnico') : [];
    const destinatariosExtra = Array.from(
      new Set([...(evento.destinatariosExtra || []), ...localAdmins, ...localTecnicos].filter(Boolean))
    );
    fetchWithTimeout(`${API_BASE_URL}/api/notificaciones/cambio-cuenta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...evento,
        destinatariosExtra,
        fechaHora: new Date().toISOString()
      })
    }).catch(() => {});
  } catch {
    // Silencioso para no bloquear la UI
  }
}
