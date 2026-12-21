/**
 * INVERFONDO - MOTOR BACKEND DE PARTICIPACIONES FRACCIONADAS (m²)
 * Mantiene la integridad transaccional de participaciones_socios en la
 * Base Central AWS Lightsail (impidiendo superar 100% por unidad).
 */

const crypto = require('node:crypto');

const ESTADOS_ACTIVOS = new Set(['ACTIVA', 'EN_CESION']);
const CONDICIONES_SALIDA_VALIDAS = new Set(['ADJUDICACION', 'VENTA_FINAL', 'RENTA_ALQUILER']);
const ESTADOS_VALIDOS = new Set(['ACTIVA', 'EN_CESION', 'CEDIDA']);

function ensureParticipacionesDB(DB) {
  if (!Array.isArray(DB.participacionesSocios)) {
    DB.participacionesSocios = [];
  }
  return DB.participacionesSocios;
}

function calcularOcupacionUnidad(DB, obraId, unidadCodigo, excludeId = null) {
  const list = ensureParticipacionesDB(DB);
  const ocupadas = list.filter(
    (p) =>
      p.obraId === obraId &&
      p.unidadCodigo === unidadCodigo &&
      ESTADOS_ACTIVOS.has(p.estado) &&
      (!excludeId || p.id !== excludeId)
  );
  const porcentajeOcupado = Number(
    ocupadas.reduce((acc, p) => acc + (Number(p.porcentajeParticipacion) || 0), 0).toFixed(2)
  );
  const porcentajeDisponible = Math.max(0, Number((100 - porcentajeOcupado).toFixed(2)));
  const estadoUnidad =
    porcentajeOcupado >= 100 ? 'COMPLETA' : porcentajeOcupado > 0 ? 'PARCIAL' : 'DISPONIBLE';
  return {
    porcentajeOcupado,
    porcentajeDisponible,
    estadoUnidad,
    cantidadSocios: ocupadas.length
  };
}

function listarParticipaciones(DB, filtros = {}) {
  const list = ensureParticipacionesDB(DB);
  return list.filter((p) => {
    if (filtros.obraId && p.obraId !== filtros.obraId) return false;
    if (filtros.unidadCodigo && p.unidadCodigo !== filtros.unidadCodigo) return false;
    if (filtros.socioId && p.socioId !== filtros.socioId) return false;
    return true;
  });
}

function crearParticipacion(DB, payload = {}) {
  const list = ensureParticipacionesDB(DB);
  const obraId = String(payload.obraId || '').trim();
  const unidadCodigo = String(payload.unidadCodigo || '').trim();
  const socioId = String(payload.socioId || payload.socioEmail || 'lead-pendiente').trim();
  const porcentaje = Number(payload.porcentajeParticipacion);
  const condicionSalida = String(payload.condicionSalida || 'VENTA_FINAL').toUpperCase();
  const estado = String(payload.estado || 'ACTIVA').toUpperCase();

  if (!obraId || !unidadCodigo) {
    return { ok: false, statusCode: 400, error: 'obraId y unidadCodigo son obligatorios.' };
  }
  if (!Number.isFinite(porcentaje) || porcentaje <= 0 || porcentaje > 100) {
    return { ok: false, statusCode: 400, error: 'El porcentaje debe ser mayor a 0 y menor o igual a 100.' };
  }
  if (!CONDICIONES_SALIDA_VALIDAS.has(condicionSalida)) {
    return { ok: false, statusCode: 400, error: 'condicionSalida inválida.' };
  }
  if (!ESTADOS_VALIDOS.has(estado)) {
    return { ok: false, statusCode: 400, error: 'estado de participación inválido.' };
  }

  if (ESTADOS_ACTIVOS.has(estado)) {
    const ocupacion = calcularOcupacionUnidad(DB, obraId, unidadCodigo);
    if (ocupacion.porcentajeOcupado + porcentaje > 100 + 1e-6) {
      return {
        ok: false,
        statusCode: 409,
        error: `La suma de participaciones activas/en cesión (${(ocupacion.porcentajeOcupado + porcentaje).toFixed(2)}%) supera el 100% disponible en la unidad ${unidadCodigo}. Disponible: ${ocupacion.porcentajeDisponible}%.`
      };
    }
  }

  const now = new Date().toISOString();
  const registro = {
    id: `part-${crypto.randomBytes(4).toString('hex')}`,
    obraId,
    unidadCodigo,
    socioId,
    socioNombre: String(payload.socioNombre || '').trim(),
    socioEmail: String(payload.socioEmail || '').trim().toLowerCase(),
    porcentajeParticipacion: Number(porcentaje.toFixed(2)),
    condicionSalida,
    estado,
    montoComprometidoUsd: Number(payload.montoComprometidoUsd || 0),
    anticipoMes0Usd: Number(payload.anticipoMes0Usd || 0),
    cuotaPuraMensualUsd: Number(payload.cuotaPuraMensualUsd || 0),
    gastosFiduciariosUsd: Number(payload.gastosFiduciariosUsd || 0),
    createdAt: now,
    updatedAt: now
  };

  list.unshift(registro);
  const ocupacionActualizada = calcularOcupacionUnidad(DB, obraId, unidadCodigo);

  return {
    ok: true,
    statusCode: 201,
    participacion: registro,
    ocupacion: ocupacionActualizada
  };
}

module.exports = {
  ensureParticipacionesDB,
  calcularOcupacionUnidad,
  listarParticipaciones,
  crearParticipacion
};
