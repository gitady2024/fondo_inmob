import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { ParametrosFondoState, GastosConfigState, CesionConfigState, AdelantoConfigState, AjusteCuota } from '../types/fondo';
import { apiGetCuotasEstado, apiToggleCuotaPago, apiSubirComprobanteCuota, type CuotaEstadoPersistido } from './apiClient';

const CUOTAS_LOCAL_KEY_PREFIX = 'fondo_inmobil_cuotas_pagos_';

const getCuotasLocalMap = (fondoId: string): Record<string, CuotaEstadoPersistido> => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${CUOTAS_LOCAL_KEY_PREFIX}${fondoId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const setCuotaLocalEstado = (fondoId: string, cuotaId: string, estado: CuotaEstadoPersistido) => {
  if (typeof window === 'undefined') return;
  try {
    const map = getCuotasLocalMap(fondoId);
    const prev = map[cuotaId] || {};
    map[cuotaId] = {
      ...prev,
      ...estado,
      comprobanteUrl: estado.comprobanteUrl !== undefined ? estado.comprobanteUrl : prev.comprobanteUrl,
      comprobanteNombre: estado.comprobanteNombre !== undefined ? estado.comprobanteNombre : prev.comprobanteNombre,
      comprobanteReferencia: estado.comprobanteReferencia !== undefined ? estado.comprobanteReferencia : prev.comprobanteReferencia
    };
    localStorage.setItem(`${CUOTAS_LOCAL_KEY_PREFIX}${fondoId}`, JSON.stringify(map));
  } catch {}
};

export interface AdminCuotaRow {
  id: string;
  participacion_id: string;
  fondo_id: string;
  socio_id: string;
  socio_nombre: string;
  socio_unidad: string;
  nro_mes: number;
  monto: number;
  pagado: boolean;
  fecha_vencimiento: string;
  fecha_pago?: string | null;
  estado_calculado: 'pagado' | 'vencido' | 'pendiente';
  comprobante_url?: string | null;
  comprobante_nombre?: string | null;
  comprobante_referencia?: string | null;
  estado_revision?: 'pendiente' | 'en_revision' | 'aprobado';
}

export interface AdminFondoHealth {
  capitalRecaudado: number;
  capitalPendiente: number;
  tasaMorosidadPorcentaje: number;
  montoMorosidad: number;
  cantidadMorosos: number;
  proximasPosesiones: {
    socio_nombre: string;
    socio_unidad: string;
    mes_posesion: number;
    fecha_posesion: string;
    faltan_meses: number;
  }[];
}

const MESES_NOMBRES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export const isValidUUID = (str: string): boolean => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

export const formatFechaCuotaAdmin = (fechaInicioStr: string, nroMes: number, diaVencimiento: number = 10): string => {
  const [startYear, startMonth] = (fechaInicioStr || '2027-01').split('-').map(Number);
  const targetMonthIndex = (startMonth || 1) - 1 + (nroMes - 1);
  const anio = (startYear || 2027) + Math.floor(targetMonthIndex / 12);
  const mesIndex = targetMonthIndex % 12;
  return `${diaVencimiento} de ${MESES_NOMBRES[mesIndex]}, ${anio}`;
};

/**
 * 1. Obtener fondos pertenecientes al administrador
 */
export const fetchAdminFondos = async (adminId?: string): Promise<any[]> => {
  if (!isSupabaseConfigured()) return [];

  try {
    let query = supabase.from('fondos').select('*').order('updated_at', { ascending: false });
    if (adminId) {
      query = query.eq('admin_id', adminId);
    }
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.warn('Error en fetchAdminFondos:', err);
    return [];
  }
};

/**
 * 2. Obtener participaciones y cuotas asociadas al fondo seleccionado
 */
export const fetchFondoParticipacionesYCuotas = async (
  fondoId: string,
  fechaInicioStr: string = '2027-01'
): Promise<{ cuotas: AdminCuotaRow[]; health: AdminFondoHealth }> => {
  if (isSupabaseConfigured() && fondoId && isValidUUID(fondoId)) {
    try {
      // Consultar participaciones del fondo
      const { data: participaciones, error: pError } = await supabase
        .from('participaciones')
        .select('*')
        .eq('fondo_id', fondoId);

      if (pError) throw pError;

      if (participaciones && participaciones.length > 0) {
        const partIds = participaciones.map((p) => p.id);

        // Consultar cuotas asociadas a estas participaciones
        const { data: cuotasDB, error: cError } = await supabase
          .from('cuotas')
          .select('*')
          .in('participacion_id', partIds)
          .order('nro_mes', { ascending: true });

        if (cError) throw cError;

        if (cuotasDB && cuotasDB.length > 0) {
          const partMap = new Map(participaciones.map((p, idx) => [p.id, { p, idx: idx + 1 }]));
          const mesActualReferencia = 3; // Mes de corte para análisis de morosidad

          const mappedCuotas: AdminCuotaRow[] = cuotasDB.map((c) => {
            const pInfo = partMap.get(c.participacion_id);
            const numUnidad = pInfo ? pInfo.idx : 1;
            const esPagado = Boolean(c.pagado);
            const esVencido = !esPagado && c.nro_mes < mesActualReferencia;

            return {
              id: c.id,
              participacion_id: c.participacion_id,
              fondo_id: fondoId,
              socio_id: pInfo?.p.socio_id || 'socio-desconocido',
              socio_nombre: `Socio D${numUnidad}`,
              socio_unidad: `Depto ${numUnidad}`,
              nro_mes: Number(c.nro_mes),
              monto: Number(c.monto),
              pagado: esPagado,
              fecha_vencimiento: formatFechaCuotaAdmin(fechaInicioStr, Number(c.nro_mes)),
              fecha_pago: c.fecha_pago,
              estado_calculado: esPagado ? 'pagado' : esVencido ? 'vencido' : 'pendiente'
            };
          });

          return {
            cuotas: mappedCuotas,
            health: calcularHealthDesdeCuotas(mappedCuotas, participaciones, fechaInicioStr)
          };
        }
      }
    } catch (err) {
      console.warn('Error fetching cuotas reales de Supabase:', err);
    }
  }

  // Base de cuotas del fondo + sincronización con Base Central AWS Lightsail y respaldo local
  const base = generarCuotasSimuladasAdmin(fondoId, fechaInicioStr);
  const localMap = getCuotasLocalMap(fondoId);
  let centralMap: Record<string, CuotaEstadoPersistido> | null = null;
  try {
    centralMap = await apiGetCuotasEstado(fondoId);
    if (centralMap && typeof window !== 'undefined') {
      const mergedMap = { ...localMap, ...centralMap };
      localStorage.setItem(`${CUOTAS_LOCAL_KEY_PREFIX}${fondoId}`, JSON.stringify(mergedMap));
    }
  } catch {
    // Usar respaldo local si el servidor no responde
  }

  const overrides = centralMap ? { ...localMap, ...centralMap } : localMap;
  if (Object.keys(overrides).length > 0) {
    const mesActual = 4;
    const cuotasActualizadas = base.cuotas.map((c) => {
      const ov = overrides[c.id];
      if (!ov) return c;
      const pagado = Boolean(ov.pagado);
      const estado_calculado: 'pagado' | 'vencido' | 'pendiente' = pagado
        ? 'pagado'
        : c.nro_mes < mesActual
        ? 'vencido'
        : 'pendiente';
      return {
        ...c,
        pagado,
        fecha_pago: pagado ? (ov.fecha_pago || c.fecha_pago || new Date().toISOString()) : null,
        estado_calculado,
        comprobante_url: ov.comprobanteUrl || null,
        comprobante_nombre: ov.comprobanteNombre || null,
        comprobante_referencia: ov.comprobanteReferencia || null,
        estado_revision: ov.estadoRevision || (pagado ? 'aprobado' : 'pendiente')
      };
    });
    return {
      cuotas: cuotasActualizadas,
      health: calcularHealthDesdeCuotas(cuotasActualizadas, null, fechaInicioStr)
    };
  }

  return base;
};

/**
 * 2.1. Adjuntar comprobante de pago mensual desde el Portal del Socio (estado: en_revision)
 */
export const subirComprobanteCuotaMensual = async (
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
): Promise<{ success: boolean; error?: string }> => {
  if (!comprobante.url || !comprobante.url.trim()) {
    return { success: false, error: 'Es obligatorio adjuntar el archivo del comprobante de pago.' };
  }

  setCuotaLocalEstado(fondoId, cuotaId, {
    pagado: false,
    comprobanteUrl: comprobante.url,
    comprobanteNombre: comprobante.nombre,
    comprobanteReferencia: comprobante.referencia || '',
    estadoRevision: 'en_revision',
    updatedAt: new Date().toISOString()
  });

  try {
    await apiSubirComprobanteCuota(fondoId, cuotaId, comprobante);
  } catch {
    // Mantiene respaldo local si hay desconexión momentánea
  }

  return { success: true };
};

/**
 * 3. Actualizar estado de pago de una cuota en Base Central AWS Lightsail (y respaldo local)
 */
export const togglePagoCuotaEnSupabase = async (
  cuotaId: string,
  nuevoEstado: boolean,
  fondoId: string = 'default',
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
): Promise<{ success: boolean; error?: string }> => {
  const fechaPago = nuevoEstado ? new Date().toISOString() : null;
  setCuotaLocalEstado(fondoId, cuotaId, {
    pagado: nuevoEstado,
    fecha_pago: fechaPago,
    ...(comprobante?.url ? { comprobanteUrl: comprobante.url } : {}),
    ...(comprobante?.nombre ? { comprobanteNombre: comprobante.nombre } : {}),
    ...(comprobante?.referencia ? { comprobanteReferencia: comprobante.referencia } : {}),
    estadoRevision: nuevoEstado ? 'aprobado' : 'pendiente'
  });

  // Sincronizar con Base Central AWS Lightsail
  try {
    await apiToggleCuotaPago(fondoId, cuotaId, nuevoEstado, fechaPago, comprobante);
  } catch {
    // Mantiene respaldo local si hay desconexión momentánea
  }

  if (!isSupabaseConfigured() || !isValidUUID(cuotaId)) {
    return { success: true };
  }

  try {
    const { error } = await supabase
      .from('cuotas')
      .update({
        pagado: nuevoEstado,
        fecha_pago: fechaPago,
        updated_at: new Date().toISOString()
      })
      .eq('id', cuotaId);

    if (error) throw error;
    return { success: true };
  } catch (err: any) {
    console.warn('Nota al actualizar cuota en Supabase:', err);
    return { success: true };
  }
};

/**
 * 4. Crear y Guardar Fondo completo en Supabase (Puente Simulador -> SaaS)
 */
export const crearYGuardarFondoEnSupabase = async (
  nombre: string,
  params: ParametrosFondoState,
  gastos: GastosConfigState,
  anticipos: number[],
  adjudicacionFijada: Record<number, number>,
  cesion: CesionConfigState,
  adelanto: AdelantoConfigState,
  ajustes: AjusteCuota[],
  adminId: string
): Promise<{ success: boolean; fondoId: string; error?: string }> => {
  const fondoId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'a0000000-0000-4000-8000-000000000001';
  const now = new Date().toISOString();

  const parametrosJson = {
    params,
    gastos,
    anticipos,
    adjudicacionFijada,
    cesion,
    adelanto,
    ajustes
  };

  if (isSupabaseConfigured() && adminId && isValidUUID(adminId)) {
    try {
      // 1. INSERT en tabla 'fondos'
      const { error: fondoError } = await supabase.from('fondos').insert({
        id: fondoId,
        nombre,
        parametros_json: parametrosJson,
        admin_id: adminId,
        created_at: now,
        updated_at: now
      });

      if (fondoError) throw fondoError;

      // 2. INSERT masivo en 'participaciones'
      const participacionesPayload = Array.from({ length: params.cantidadDeptos }, (_, i) => ({
        id: typeof crypto !== 'undefined' ? crypto.randomUUID() : `part-${fondoId}-${i + 1}`,
        fondo_id: fondoId,
        socio_id: adminId, // Asignado inicialmente al administrador fiduciario hasta cesión/suscripción
        estado: 'activo',
        created_at: now,
        updated_at: now
      }));

      const { data: insertedParts, error: partError } = await supabase
        .from('participaciones')
        .insert(participacionesPayload)
        .select('id');

      if (partError) throw partError;

      const partIds = insertedParts ? insertedParts.map((p) => p.id) : participacionesPayload.map((p) => p.id);

      // 3. INSERT masivo en 'cuotas'
      const cuotasPayload: any[] = [];
      partIds.forEach((partId, deptoIdx) => {
        const anticipoMes0 = anticipos[deptoIdx] || 0;

        for (let mes = 1; mes <= params.cantidadCuotas; mes++) {
          let cuotaValor = params.valorCuotaBase;
          // Si hubo anticipo con reducción de cuota:
          if (params.modalidadAnticipo === 'reducir_cuota' && anticipoMes0 > 0) {
            const descuentoPorCuota = anticipoMes0 / params.cantidadCuotas;
            cuotaValor = Math.max(0, params.valorCuotaBase - descuentoPorCuota);
          }

          cuotasPayload.push({
            id: typeof crypto !== 'undefined' ? crypto.randomUUID() : `cuota-${partId}-${mes}`,
            participacion_id: partId,
            nro_mes: mes,
            monto: Math.round(cuotaValor),
            pagado: false,
            fecha_pago: null,
            created_at: now,
            updated_at: now
          });
        }
      });

      // Lotes de 500 para inserción masiva segura en Supabase
      const chunkSize = 400;
      for (let i = 0; i < cuotasPayload.length; i += chunkSize) {
        const chunk = cuotasPayload.slice(i, i + chunkSize);
        const { error: cuotaChunkError } = await supabase.from('cuotas').insert(chunk);
        if (cuotaChunkError) throw cuotaChunkError;
      }

      return { success: true, fondoId };
    } catch (err: any) {
      console.warn('Error al persistir fondo completo en Supabase:', err);
      return { success: false, fondoId, error: err.message || 'Error en Supabase' };
    }
  }

  return { success: true, fondoId };
};

// Generador de datos simulados para demo rápida
const generarCuotasSimuladasAdmin = (
  fondoId: string,
  fechaInicioStr: string
): { cuotas: AdminCuotaRow[]; health: AdminFondoHealth } => {
  const cuotas: AdminCuotaRow[] = [];
  const cantidadSocios = 10;
  const mesActual = 4; // Supongamos que estamos en el mes 4 del fondo
  const cuotaBase = 1354000;

  for (let s = 1; s <= cantidadSocios; s++) {
    for (let m = 1; m <= 12; m++) {
      // Simular que hasta el mes 3 casi todos pagaron, pero Socio D3 y D7 deben el mes 2 o 3
      let pagado = false;
      let fechaPago: string | null = null;

      if (m < mesActual) {
        if ((s === 3 && m === 3) || (s === 7 && m === 2) || (s === 7 && m === 3)) {
          pagado = false;
        } else {
          pagado = true;
          fechaPago = formatFechaCuotaAdmin(fechaInicioStr, m, 5);
        }
      }

      const estado: 'pagado' | 'vencido' | 'pendiente' = pagado
        ? 'pagado'
        : m < mesActual
        ? 'vencido'
        : 'pendiente';

      cuotas.push({
        id: `sim-cuota-${s}-${m}`,
        participacion_id: `part-${s}`,
        fondo_id: fondoId,
        socio_id: `socio-${s}`,
        socio_nombre: `Socio D${s}`,
        socio_unidad: `Depto ${s}`,
        nro_mes: m,
        monto: cuotaBase,
        pagado,
        fecha_vencimiento: formatFechaCuotaAdmin(fechaInicioStr, m),
        fecha_pago: fechaPago,
        estado_calculado: estado
      });
    }
  }

  const health = calcularHealthDesdeCuotas(cuotas, null, fechaInicioStr);
  return { cuotas, health };
};

const calcularHealthDesdeCuotas = (
  cuotas: AdminCuotaRow[],
  _participaciones: any[] | null,
  fechaInicioStr: string
): AdminFondoHealth => {
  let capitalRecaudado = 0;
  let capitalPendiente = 0;
  let montoMorosidad = 0;
  const morososSet = new Set<string>();

  cuotas.forEach((c) => {
    if (c.pagado) {
      capitalRecaudado += c.monto;
    } else {
      capitalPendiente += c.monto;
      if (c.estado_calculado === 'vencido') {
        montoMorosidad += c.monto;
        morososSet.add(c.socio_nombre);
      }
    }
  });

  const totalFacturadoEsperado = capitalRecaudado + montoMorosidad;
  const tasaMorosidadPorcentaje =
    totalFacturadoEsperado > 0 ? Number(((montoMorosidad / totalFacturadoEsperado) * 100).toFixed(1)) : 0;

  // Próximas posesiones (cuotas entre mes 4 y 7 por ejemplo)
  const proximasPosesiones = [
    {
      socio_nombre: 'Socio D1',
      socio_unidad: 'Depto 1 (Piso 1A)',
      mes_posesion: 10,
      fecha_posesion: formatFechaCuotaAdmin(fechaInicioStr, 10, 15),
      faltan_meses: 6
    },
    {
      socio_nombre: 'Socio D2',
      socio_unidad: 'Depto 2 (Piso 1B)',
      mes_posesion: 12,
      fecha_posesion: formatFechaCuotaAdmin(fechaInicioStr, 12, 15),
      faltan_meses: 8
    }
  ];

  return {
    capitalRecaudado,
    capitalPendiente,
    tasaMorosidadPorcentaje,
    montoMorosidad,
    cantidadMorosos: morososSet.size,
    proximasPosesiones
  };
};
