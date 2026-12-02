/**
 * INVERFONDO - MOTOR DE ALERTAS DE VENCIMIENTO Y MORA POR EMAIL Y SISTEMA
 * Remitente oficial: gestion.inverfondo@gmail.com
 */

const nodemailer = require('nodemailer');

const REMITENTE_DEFAULT = 'gestion.inverfondo@gmail.com';

/**
 * Obtiene la fecha calendario actual (YYYY-MM-DD) en zona horaria Argentina (UTC-3)
 */
function obtenerHoyArgentinaIso(now = new Date()) {
  const argMs = now.getTime() - 3 * 60 * 60 * 1000;
  const d = new Date(argMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Calcula la fecha de vencimiento ISO (YYYY-MM-DD) de una cuota específica de una obra.
 */
function calcularFechaVencimientoCuotaIso(fondo, nroCuota) {
  const params = (fondo && fondo.params) || {};
  const customMap = params.vencimientosPorCuota || {};
  if (customMap[nroCuota] || customMap[String(nroCuota)]) {
    return String(customMap[nroCuota] || customMap[String(nroCuota)]).slice(0, 10);
  }

  const fechaInicio = String(params.fechaInicio || '2027-01').slice(0, 7);
  const [startYear, startMonth] = fechaInicio.split('-').map(Number);
  const totalMonths = (startMonth || 1) - 1 + (nroCuota - 1);
  const year = (startYear || 2027) + Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  const dia = Math.max(1, Math.min(28, Number(params.diaVencimiento) || 10));

  return `${year}-${String(month).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function formatearFechaDDMMYYYY(isoDate) {
  const [y, m, d] = String(isoDate).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function diferenciaDiasIso(fechaFuturaIso, fechaBaseIso) {
  const a = Date.parse(`${fechaFuturaIso}T00:00:00Z`);
  const b = Date.parse(`${fechaBaseIso}T00:00:00Z`);
  return Math.round((a - b) / (24 * 60 * 60 * 1000));
}

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

function obtenerMesAnioTexto(fechaVto) {
  const str = String(fechaVto || '').trim();
  // Formato ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}/.test(str)) {
    const [y, m] = str.split('-').map(Number);
    const mesNombre = MESES_ES[(m || 1) - 1] || 'Enero';
    return `${mesNombre} de ${y}`;
  }
  // Formato legible "10 de Marzo, 2027"
  const match = str.match(/de\s+([A-Za-záéíóúÁÉÍÓÚ]+),?\s+(\d{4})/i);
  if (match) {
    return `${match[1]} de ${match[2]}`;
  }
  return str;
}

function construirTextoPrevio10Dias(nombreSocio, nombreObra, fechaVtoIso, nroCuota) {
  const fechaFormateada = formatearFechaDDMMYYYY(fechaVtoIso);
  const mesAnio = obtenerMesAnioTexto(fechaVtoIso);
  const detalleCuota = nroCuota ? `cuota N° ${nroCuota} (${mesAnio})` : 'próxima cuota';
  return (
    `Estimado socio ${nombreSocio}.\n` +
    `Esperamos que se encuentre bien.\n` +
    `Le recordamos que la ${detalleCuota} del Fondo de Inversion Inmobiliario ${nombreObra} vence el día ${fechaFormateada}.\n\n` +
    `Un gusto saludarle.\n\n` +
    `Equipo de Gestion Fiduciaria.`
  );
}

function construirTextoCuotaVencida(nombreSocio, nombreObra, nroCuota, fechaVto) {
  const mesAnio = obtenerMesAnioTexto(fechaVto);
  const detalleCuota = nroCuota
    ? `cuota N° ${nroCuota}${mesAnio ? ` (${mesAnio})` : ''}`
    : 'cuota';
  return (
    `Estimado socio ${nombreSocio}.\n` +
    `Esperamos que se encuentre bien.\n` +
    `Le recordamos que el pago de la ${detalleCuota} del Fondo de Inversion Inmobiliario ${nombreObra} se encuentra vencido.\n` +
    `Por favor efectúe el pago y suba el comprobante a su cuenta en el sistema, para poder verificarlo.\n` +
    `Evite recargos por mora y la consecuente afectación establecida en el contrato.\n\n` +
    `Un gusto saludarle.\n\n` +
    `Equipo de Gestion Fiduciaria.`
  );
}

function crearTransporterSmtp() {
  const user = process.env.SMTP_USER || REMITENTE_DEFAULT;
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';
  if (!pass) return null;

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass }
  });
}

/**
 * Evalúa todas las obras activas y socios aprobados, generando alertas:
 * 1) 10 días antes del vencimiento (0 <= diasHastaVto <= 10, priorizando día 10)
 * 2) Cuota vencida (desde las 00:00 hs del día siguiente al vencimiento: hoyIso > fechaVtoIso)
 *    si no está pagada ni tiene comprobante subido al sistema.
 */
async function evaluarYEnviarAlertas(DB, options = {}) {
  const hoyIso = options.hoyIso || obtenerHoyArgentinaIso(options.now || new Date());
  const transporter = options.transporter !== undefined ? options.transporter : crearTransporterSmtp();
  const remitente = process.env.SMTP_USER || REMITENTE_DEFAULT;

  if (!DB.alertasEnviadas) DB.alertasEnviadas = [];
  if (!DB.mensajes) DB.mensajes = [];

  const yaEnviada = (tipo, fondoId, socioId, nroCuota) =>
    DB.alertasEnviadas.some(
      (a) =>
        a.tipo === tipo &&
        a.fondoId === fondoId &&
        Number(a.socioId) === Number(socioId) &&
        Number(a.nroCuota) === Number(nroCuota)
    );

  const nuevasAlertas = [];
  const fondos = (DB.fondos || []).filter((f) => f.estadoPlan !== 'simulacion');
  const sociosAprobados = (DB.usuarios || []).filter(
    (u) => u.role === 'socio' && u.estadoSocio === 'aprobado' && u.socioId && u.activo !== false
  );

  for (const fondo of fondos) {
    const totalCuotas = Number(fondo.params?.cantidadCuotas) || 36;
    const pagosMap = (DB.cuotasPagos && DB.cuotasPagos[fondo.id]) || {};

    const sociosPadronObra = (DB.sociosPadron && DB.sociosPadron[fondo.id]) || [];
    const sociosPorNumero = new Map();

    // 1) Socios aprobados desde cuentas de usuario
    for (const u of sociosAprobados) {
      const pertenece = u.obraAsignadaId
        ? u.obraAsignadaId === fondo.id
        : u.obraAsignadaNombre
        ? u.obraAsignadaNombre.trim().toLowerCase() === String(fondo.nombre || '').trim().toLowerCase()
        : fondos.length === 1 || fondo.id === 'default' || fondo.id === 'fondo-la-lucia-36';
      if (pertenece && u.socioId) {
        sociosPorNumero.set(Number(u.socioId), {
          socioId: Number(u.socioId),
          nombre: u.nombre,
          email: u.email
        });
      }
    }

    // 2) Enriquecer / incluir socios cargados en Gestión de Socios (Padrón Fiduciario) con email
    for (const p of sociosPadronObra) {
      const num = Number(p.numeroSocio);
      if (!num) continue;
      const prev = sociosPorNumero.get(num);
      const emailPadron = (p.email || '').trim();
      const nombrePadron = (p.nombreCompleto || '').trim();
      if (emailPadron || prev) {
        sociosPorNumero.set(num, {
          socioId: num,
          nombre: nombrePadron && !nombrePadron.startsWith('Inversor Adjudicado') ? nombrePadron : (prev?.nombre || nombrePadron || `Socio D${num}`),
          email: emailPadron || prev?.email || ''
        });
      }
    }

    const sociosDeEstaObra = Array.from(sociosPorNumero.values()).filter((s) => Boolean(s.email));

    for (const socio of sociosDeEstaObra) {
      for (let nroCuota = 1; nroCuota <= totalCuotas; nroCuota++) {
        const cuotaId = `sim-cuota-${socio.socioId}-${nroCuota}`;
        const estadoPago = pagosMap[cuotaId] || {};

        // Si ya está pagada o ya subió comprobante al sistema, no corresponde alerta
        const tienePagoOSubido =
          Boolean(estadoPago.pagado) ||
          Boolean(estadoPago.comprobanteUrl) ||
          estadoPago.estadoRevision === 'en_revision';

        if (tienePagoOSubido) continue;

        const fechaVtoIso = calcularFechaVencimientoCuotaIso(fondo, nroCuota);
        const diasHastaVto = diferenciaDiasIso(fechaVtoIso, hoyIso);

        // 1. Alerta 10 días antes del vencimiento (ventana <= 10 días y >= 0, sin duplicar)
        if (diasHastaVto >= 0 && diasHastaVto <= 10 && !yaEnviada('previo_10_dias', fondo.id, socio.socioId, nroCuota)) {
          const texto = construirTextoPrevio10Dias(socio.nombre, fondo.nombre, fechaVtoIso, nroCuota);
          const asunto = `Recordatorio de Vencimiento Cuota #${nroCuota} - ${fondo.nombre}`;
          const alerta = await despacharAlerta(
            {
              tipo: 'previo_10_dias',
              fondo,
              socio,
              nroCuota,
              fechaVtoIso,
              asunto,
              texto,
              remitente
            },
            transporter,
            DB
          );
          nuevasAlertas.push(alerta);
        }

        // 2. Alerta de cuota vencida (desde las 00:00 hs del día siguiente al vencimiento: diasHastaVto < 0)
        if (diasHastaVto < 0 && !yaEnviada('cuota_vencida', fondo.id, socio.socioId, nroCuota)) {
          const texto = construirTextoCuotaVencida(socio.nombre, fondo.nombre, nroCuota, fechaVtoIso);
          const asunto = `AVISO DE CUOTA VENCIDA #${nroCuota} - ${fondo.nombre}`;
          const alerta = await despacharAlerta(
            {
              tipo: 'cuota_vencida',
              fondo,
              socio,
              nroCuota,
              fechaVtoIso,
              asunto,
              texto,
              remitente
            },
            transporter,
            DB
          );
          nuevasAlertas.push(alerta);
        }
      }
    }
  }

  return {
    hoyIso,
    generadas: nuevasAlertas.length,
    enviadasEmail: nuevasAlertas.filter((a) => a.estadoEmail === 'enviado').length,
    pendientesSmtp: nuevasAlertas.filter((a) => a.estadoEmail === 'pendiente_smtp').length,
    alertas: nuevasAlertas
  };
}

async function despacharAlerta(ctx, transporter, DB) {
  const { tipo, fondo, socio, nroCuota, fechaVtoIso, asunto, texto, remitente } = ctx;
  let estadoEmail = 'pendiente_smtp';
  let errorEmail = null;
  let messageId = null;

  if (transporter && socio.email) {
    try {
      const info = await transporter.sendMail({
        from: `"Inverfondo - Gestión Fiduciaria" <${remitente}>`,
        to: socio.email,
        subject: asunto,
        text: texto
      });
      estadoEmail = 'enviado';
      messageId = info?.messageId || null;
    } catch (err) {
      estadoEmail = 'error';
      errorEmail = err?.message || String(err);
    }
  }

  const registro = {
    id: `alerta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tipo,
    fondoId: fondo.id,
    fondoNombre: fondo.nombre,
    socioId: socio.socioId,
    socioNombre: socio.nombre,
    socioEmail: socio.email,
    nroCuota,
    fechaVencimiento: fechaVtoIso,
    asunto,
    texto,
    estadoEmail,
    errorEmail,
    messageId,
    fechaEnvio: new Date().toISOString()
  };

  DB.alertasEnviadas.unshift(registro);

  // También dejar aviso interno en Mensajería para el socio
  DB.mensajes.push({
    id: `msg-alerta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fondoId: fondo.id,
    senderId: 'sistema-alertas',
    senderRole: 'admin',
    senderNombre: 'Equipo de Gestión Fiduciaria',
    receiverRole: 'socio',
    receiverSocioId: socio.socioId,
    categoria: 'pago_cuota',
    asunto,
    contenido: texto,
    leido: false,
    fechaCreacion: new Date().toISOString()
  });

  return registro;
}

module.exports = {
  REMITENTE_DEFAULT,
  obtenerHoyArgentinaIso,
  calcularFechaVencimientoCuotaIso,
  formatearFechaDDMMYYYY,
  diferenciaDiasIso,
  construirTextoPrevio10Dias,
  construirTextoCuotaVencida,
  evaluarYEnviarAlertas
};
