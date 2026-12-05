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

function sincronizarMandatosDesdeFondos(DB) {
  ensureInmobiliariaDB(DB);
  if (!Array.isArray(DB.fondos)) return DB.mandatosInmobiliarios;

  const now = new Date().toISOString();
  for (const fondo of DB.fondos) {
    if (!fondo || fondo.estadoPlan === 'simulacion') continue;
    const gastosPorUnidad = fondo.gastosPorUnidad;
    if (!gastosPorUnidad || typeof gastosPorUnidad !== 'object') continue;

    for (const [socioIdKey, g] of Object.entries(gastosPorUnidad)) {
      const socioId = Number(socioIdKey);
      if (!socioId || !g || Number(g.comisionPartner || 0) <= 0) continue;

      const yaExiste = DB.mandatosInmobiliarios.some(
        (m) =>
          m.fondoId === fondo.id &&
          Number(m.socioId) === socioId &&
          m.estadoMandato !== 'cancelado_uso_personal'
      );
      if (yaExiste) continue;

      const socioUser = Array.isArray(DB.usuarios)
        ? DB.usuarios.find((u) => u.role === 'socio' && Number(u.socioId) === socioId)
        : null;

      DB.mandatosInmobiliarios.unshift({
        id: `mand-${crypto.randomBytes(4).toString('hex')}`,
        fondoId: fondo.id,
        fondoNombre: fondo.nombre || 'Proyecto Fiduciario',
        socioId,
        socioNombre: socioUser?.nombre || `Socio D${socioId}`,
        socioUnidad: `Departamento ${socioId}`,
        socioEmail: socioUser?.email || '',
        tipoGestion: g.tipoMandatoPartner === 'venta' ? 'venta' : 'arriendo',
        precioObjetivoUsd: Number(fondo.params?.costoDepto) || 75000,
        moneda: 'USD',
        superficieM2: Number(fondo.datosTecnicos?.superficieTotalM2) || 0,
        pisoLetra: `Unidad D${socioId}`,
        avancePct: 30,
        observacionesSocio: 'Habilitada con participación de Partner Inmobiliaria (3%).',
        estadoMandato: 'pendiente_aprobacion',
        estadoComercial: 'disponible',
        corredorId: '',
        corredorNombre: '',
        corredorEmail: '',
        corredorWhatsapp: '',
        corredorTelefono: '',
        corredorInmobiliaria: '',
        corredorMatricula: '',
        comisionPct: Number(g.comisionPartner) || 3,
        elegidaPorPartner: false,
        observacionesCorredor: '',
        interesados: [],
        creadoEn: now,
        actualizadoEn: now,
      });
    }
  }
  return DB.mandatosInmobiliarios;
}

function listarMandatos(DB, filters = {}) {
  sincronizarMandatosDesdeFondos(DB);
  let list = [...DB.mandatosInmobiliarios];
  if (filters.fondoId) {
    list = list.filter((m) => m.fondoId === filters.fondoId);
  }
  if (filters.socioId !== undefined && filters.socioId !== null && filters.socioId !== '') {
    list = list.filter((m) => Number(m.socioId) === Number(filters.socioId));
  }
  if (filters.disponiblesParaPartner) {
    list = list.filter(
      (m) =>
        m.estadoMandato !== 'cancelado_uso_personal' &&
        (!m.corredorEmail || m.estadoMandato === 'pendiente_aprobacion' || m.estadoMandato === 'aprobado_sin_corredor')
    );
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
    corredorTelefono: payload.corredorTelefono || payload.corredorWhatsapp || '',
    corredorInmobiliaria: payload.corredorInmobiliaria || '',
    corredorMatricula: payload.corredorMatricula || '',
    comisionPct: Number(payload.comisionPct) || 3,
    elegidaPorPartner: Boolean(payload.corredorEmail),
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
  } else if (updates.corredorEmail === '' && !updates.estadoMandato) {
    // Admin liberó la unidad para que quede disponible para cualquier Partner
    next.estadoMandato = 'pendiente_aprobacion';
    next.elegidaPorPartner = false;
  }

  DB.mandatosInmobiliarios[idx] = next;
  return next;
}

function elegirUnidadPorPartner(DB, mandatoId, partnerInfo = {}) {
  ensureInmobiliariaDB(DB);
  const idx = DB.mandatosInmobiliarios.findIndex((m) => m.id === mandatoId);
  if (idx === -1) return { error: 'Mandato inmobiliario no encontrado' };

  const prev = DB.mandatosInmobiliarios[idx];
  if (prev.estadoMandato === 'cancelado_uso_personal') {
    return { error: 'El socio canceló el mandato para uso personal' };
  }

  const now = new Date().toISOString();
  const next = {
    ...prev,
    estadoMandato: 'asignado',
    estadoComercial: prev.estadoComercial === 'pendiente' || !prev.estadoComercial ? 'disponible' : prev.estadoComercial,
    elegidaPorPartner: true,
    fechaEleccionPartner: now,
    comisionPct: 3,
    corredorId: partnerInfo.corredorId || prev.corredorId || '',
    corredorNombre: String(partnerInfo.corredorNombre || partnerInfo.nombre || 'Partner Inmobiliaria').trim(),
    corredorEmail: String(partnerInfo.corredorEmail || partnerInfo.email || '').trim().toLowerCase(),
    corredorWhatsapp: String(partnerInfo.corredorWhatsapp || partnerInfo.telefono || '').trim(),
    corredorTelefono: String(partnerInfo.corredorTelefono || partnerInfo.telefono || partnerInfo.corredorWhatsapp || '').trim(),
    corredorInmobiliaria: String(partnerInfo.corredorInmobiliaria || partnerInfo.inmobiliaria || partnerInfo.corredorNombre || partnerInfo.nombre || '').trim(),
    corredorMatricula: String(partnerInfo.corredorMatricula || partnerInfo.matricula || '').trim(),
    actualizadoEn: now,
  };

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
  sincronizarMandatosDesdeFondos,
  listarMandatos,
  crearOSolicitarMandato,
  actualizarMandato,
  elegirUnidadPorPartner,
  registrarInteresadoMandato,
};
