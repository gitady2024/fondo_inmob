/**
 * INVERFONDO - MOTOR DE GESTIÓN INMOBILIARIA (ARRIENDOS Y VENTAS/CESIONES)
 * Permite a los socios solicitar gestión de alquiler o venta de su unidad adjudicada,
 * al Administrador Fiduciario autorizar y asignar una Inmobiliaria/Corredor Partner,
 * y al Corredor administrar cartera, interesados y estado comercial sin ver finanzas privadas.
 */

const crypto = require('node:crypto');

function ensureInmobiliariaDB(DB) {
  if (!Array.isArray(DB.mandatosInmobiliarios)) {
    DB.mandatosInmobiliarios = [];
  }
  return DB;
}

function listarMandatos(DB, filters = {}) {
  ensureInmobiliariaDB(DB);
  let list = [...DB.mandatosInmobiliarios];
  if (filters.fondoId) {
    list = list.filter((m) => m.fondoId === filters.fondoId);
  }
  if (filters.socioId !== undefined && filters.socioId !== null && filters.socioId !== '') {
    list = list.filter((m) => Number(m.socioId) === Number(filters.socioId));
  }
  if (filters.corredorEmail) {
    const target = String(filters.corredorEmail).trim().toLowerCase();
    list = list.filter(
      (m) =>
        m.estadoMandato === 'asignado' &&
        String(m.corredorEmail || '').trim().toLowerCase() === target
    );
  }
  return list;
}

function crearOSolicitarMandato(DB, payload = {}) {
  ensureInmobiliariaDB(DB);
  const fondoId = payload.fondoId || 'default';
  const socioId = Number(payload.socioId) || 1;
  const tipoGestion = payload.tipoGestion || 'arriendo';

  const existingIdx = DB.mandatosInmobiliarios.findIndex(
    (m) => m.fondoId === fondoId && Number(m.socioId) === socioId && m.estadoMandato !== 'cancelado_uso_personal'
  );

  if (tipoGestion === 'uso_personal') {
    if (existingIdx !== -1) {
      DB.mandatosInmobiliarios[existingIdx] = {
        ...DB.mandatosInmobiliarios[existingIdx],
        tipoGestion: 'uso_personal',
        estadoMandato: 'cancelado_uso_personal',
        estadoComercial: 'pendiente',
        actualizadoEn: new Date().toISOString(),
      };
      return DB.mandatosInmobiliarios[existingIdx];
    }
    return { tipoGestion: 'uso_personal', estadoMandato: 'cancelado_uso_personal', fondoId, socioId };
  }

  const now = new Date().toISOString();
  const baseData = {
    fondoId,
    fondoNombre: payload.fondoNombre || 'Proyecto Fiduciario',
    socioId,
    socioNombre: payload.socioNombre || `Socio D${socioId}`,
    socioUnidad: payload.socioUnidad || `Departamento ${socioId}`,
    socioEmail: payload.socioEmail || '',
    tipoGestion: tipoGestion === 'venta' ? 'venta' : 'arriendo',
    precioObjetivoUsd: Number(payload.precioObjetivoUsd) || 0,
    moneda: 'USD',
    superficieM2: Number(payload.superficieM2) || 0,
    pisoLetra: payload.pisoLetra || '',
    avancePct: Number(payload.avancePct) || 0,
    observacionesSocio: String(payload.observacionesSocio || '').trim(),
    actualizadoEn: now,
  };

  if (existingIdx !== -1) {
    const prev = DB.mandatosInmobiliarios[existingIdx];
    const updated = {
      ...prev,
      ...baseData,
      estadoMandato: prev.corredorEmail ? prev.estadoMandato : 'pendiente_aprobacion',
    };
    DB.mandatosInmobiliarios[existingIdx] = updated;
    return updated;
  }

  const nuevo = {
    id: `mand-${crypto.randomBytes(4).toString('hex')}`,
    ...baseData,
    estadoMandato: payload.corredorEmail ? 'asignado' : 'pendiente_aprobacion',
    estadoComercial: payload.corredorEmail ? 'disponible' : 'pendiente',
    corredorId: payload.corredorId || '',
    corredorNombre: payload.corredorNombre || '',
    corredorEmail: payload.corredorEmail || '',
    corredorWhatsapp: payload.corredorWhatsapp || '',
    comisionPct: Number(payload.comisionPct) || (tipoGestion === 'venta' ? 3 : 5),
    observacionesCorredor: '',
    interesados: [],
    creadoEn: now,
  };

  DB.mandatosInmobiliarios.unshift(nuevo);
  return nuevo;
}

function actualizarMandato(DB, mandatoId, updates = {}) {
  ensureInmobiliariaDB(DB);
  const idx = DB.mandatosInmobiliarios.findIndex((m) => m.id === mandatoId);
  if (idx === -1) return { error: 'Mandato inmobiliario no encontrado' };

  const prev = DB.mandatosInmobiliarios[idx];
  const next = {
    ...prev,
    ...updates,
    actualizadoEn: new Date().toISOString(),
  };

  if (updates.corredorEmail && !updates.estadoMandato) {
    next.estadoMandato = 'asignado';
    if (next.estadoComercial === 'pendiente') {
      next.estadoComercial = 'disponible';
    }
  }

  DB.mandatosInmobiliarios[idx] = next;
  return next;
}

function registrarInteresadoMandato(DB, mandatoId, interesado = {}) {
  ensureInmobiliariaDB(DB);
  const idx = DB.mandatosInmobiliarios.findIndex((m) => m.id === mandatoId);
  if (idx === -1) return { error: 'Mandato inmobiliario no encontrado' };

  const item = {
    id: `int-${crypto.randomBytes(3).toString('hex')}`,
    nombre: String(interesado.nombre || 'Interesado').trim(),
    telefono: String(interesado.telefono || '').trim(),
    email: String(interesado.email || '').trim(),
    comentario: String(interesado.comentario || '').trim(),
    estadoVisita: interesado.estadoVisita || 'contactado',
    fecha: new Date().toISOString(),
  };

  if (!Array.isArray(DB.mandatosInmobiliarios[idx].interesados)) {
    DB.mandatosInmobiliarios[idx].interesados = [];
  }
  DB.mandatosInmobiliarios[idx].interesados.unshift(item);
  DB.mandatosInmobiliarios[idx].actualizadoEn = new Date().toISOString();
  return DB.mandatosInmobiliarios[idx];
}

module.exports = {
  ensureInmobiliariaDB,
  listarMandatos,
  crearOSolicitarMandato,
  actualizarMandato,
  registrarInteresadoMandato,
};
