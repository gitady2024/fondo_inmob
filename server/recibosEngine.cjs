/**
 * INVERFONDO - MOTOR DE RECIBOS DE PAGO PROVISORIOS (NO OFICIALES)
 * Genera y envía automáticamente por email un recibo provisorio cuando el socio
 * o la gestión fiduciaria carga un comprobante de pago (inicial o mensual).
 */

const nodemailer = require('nodemailer');
const {
  REMITENTE_DEFAULT,
  calcularFechaVencimientoCuotaIso
} = require('./alertasEngine.cjs');

const ADMIN_EMAIL_FALLBACK = 'qdoblea@gmail.com';

function obtenerDestinatariosRecibo(DB, socioEmail, extraAdmins = []) {
  const socio = String(socioEmail || '').trim().toLowerCase();
  const extras = (Array.isArray(extraAdmins) ? extraAdmins : [])
    .map((e) => String(e || '').trim().toLowerCase())
    .filter(Boolean);
  const adminEmails = (DB && Array.isArray(DB.usuarios) ? DB.usuarios : [])
    .filter((u) => u.role === 'admin' && u.activo !== false && u.email)
    .map((u) => String(u.email).trim().toLowerCase());

  return Array.from(
    new Set([
      ...(socio ? [socio] : []),
      process.env.ADMIN_EMAIL || ADMIN_EMAIL_FALLBACK,
      ...adminEmails,
      ...extras
    ].filter(Boolean))
  );
}

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

function obtenerMesAnioDesdeIso(iso) {
  if (!iso || !/^\d{4}-\d{2}/.test(String(iso))) return '';
  const [y, m] = String(iso).split('-').map(Number);
  return `${MESES_ES[(m || 1) - 1] || 'Enero'} de ${y}`;
}

function formatearFechaHoraArgentina24h(date = new Date()) {
  const argMs = date.getTime() - 3 * 60 * 60 * 1000;
  const d = new Date(argMs);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min} hs`;
}

function buscarDatosSocio(DB, fondoId, socioNum, fallback = {}) {
  const padron = (DB.sociosPadron && DB.sociosPadron[fondoId]) || [];
  const pMatch = padron.find((p) => Number(p.numeroSocio) === Number(socioNum));
  const uMatch = (DB.usuarios || []).find(
    (u) => u.role === 'socio' && Number(u.socioId) === Number(socioNum) && u.activo !== false
  );

  const nombrePadron = (pMatch?.nombreCompleto || '').trim();
  const nombre =
    fallback.socioNombre ||
    (nombrePadron && !nombrePadron.startsWith('Inversor Adjudicado') ? nombrePadron : '') ||
    uMatch?.nombre ||
    nombrePadron ||
    `Socio D${socioNum}`;

  const email = (fallback.socioEmail || pMatch?.email || uMatch?.email || '').trim();
  const unidad = fallback.socioUnidad || pMatch?.unidadDepto || `Depto ${socioNum}`;
  const dni = pMatch?.dni || uMatch?.dni || '';

  return { nombre, email, unidad, dni };
}

function construirTextoRecibo(recibo) {
  return (
    `INVERFONDO - RECIBO DE PAGO PROVISORIO (NO OFICIAL)\n` +
    `N° de Recibo: ${recibo.numeroRecibo}\n` +
    `Fecha de Emisión: ${recibo.fechaEmisionTexto}\n` +
    `------------------------------------------------------------\n` +
    `Estimado/a socio/a ${recibo.socioNombre}.\n` +
    `Esperamos que se encuentre bien.\n\n` +
    `Dejamos constancia de la recepción del comprobante de pago registrado en su cuenta:\n` +
    `• Fondo Fiduciario / Obra: ${recibo.fondoNombre}\n` +
    `• Unidad: ${recibo.socioUnidad}\n` +
    `• Concepto: ${recibo.concepto}\n` +
    (recibo.monto ? `• Monto Informado: ${recibo.montoTexto}\n` : '') +
    `• Comprobante Adjunto: ${recibo.comprobanteNombre || 'Archivo adjunto en sistema'}\n` +
    (recibo.comprobanteReferencia ? `• Referencia / Operación: ${recibo.comprobanteReferencia}\n` : '') +
    `• Origen de Carga: ${recibo.origenCarga === 'admin' ? 'Gestión Fiduciaria' : 'Portal del Socio'}\n\n` +
    `AVISO IMPORTANTE:\n` +
    `Este comprobante reviste carácter de RECIBO DE PAGO PROVISORIO (NO OFICIAL).\n` +
    `En breve recibirá la factura oficial correspondiente y legal emitida por el Fondo Fiduciario para su guarda y resguardo ante solicitudes de presentación.\n\n` +
    `Un gusto saludarle.\n\n` +
    `Equipo de Gestión Fiduciaria.`
  );
}

function construirHtmlRecibo(recibo) {
  return `
  <div style="font-family: Arial, Helvetica, sans-serif; background:#0f172a; color:#f8fafc; padding:24px; max-width:600px; margin:0 auto; border-radius:14px; border:1px solid #334155;">
    <div style="border-bottom:1px solid #334155; padding-bottom:14px; margin-bottom:16px;">
      <div style="font-size:11px; text-transform:uppercase; letter-spacing:1.2px; color:#38bdf8; font-weight:bold;">
        Inverfondo • Gestión Fiduciaria
      </div>
      <h2 style="margin:6px 0 2px; font-size:18px; color:#ffffff;">
        Recibo de Pago Provisorio (No Oficial)
      </h2>
      <div style="font-size:12px; color:#94a3b8;">
        N° <strong>${recibo.numeroRecibo}</strong> • Emitido el ${recibo.fechaEmisionTexto}
      </div>
    </div>

    <p style="font-size:13px; color:#e2e8f0; line-height:1.5;">
      Estimado/a socio/a <strong>${recibo.socioNombre}</strong>,<br/>
      Confirmamos la recepción del comprobante de pago en su cuenta fiduciaria:
    </p>

    <table style="width:100%; border-collapse:collapse; margin:14px 0; background:#020617; border-radius:10px; overflow:hidden; font-size:12px;">
      <tr><td style="padding:8px 12px; color:#94a3b8; border-bottom:1px solid #1e293b;">Fondo / Obra</td><td style="padding:8px 12px; color:#fff; font-weight:bold; border-bottom:1px solid #1e293b;">${recibo.fondoNombre}</td></tr>
      <tr><td style="padding:8px 12px; color:#94a3b8; border-bottom:1px solid #1e293b;">Unidad</td><td style="padding:8px 12px; color:#fff; border-bottom:1px solid #1e293b;">${recibo.socioUnidad}</td></tr>
      <tr><td style="padding:8px 12px; color:#94a3b8; border-bottom:1px solid #1e293b;">Concepto</td><td style="padding:8px 12px; color:#34d399; font-weight:bold; border-bottom:1px solid #1e293b;">${recibo.concepto}</td></tr>
      ${recibo.monto ? `<tr><td style="padding:8px 12px; color:#94a3b8; border-bottom:1px solid #1e293b;">Monto Informado</td><td style="padding:8px 12px; color:#fff; font-weight:bold; border-bottom:1px solid #1e293b;">${recibo.montoTexto}</td></tr>` : ''}
      <tr><td style="padding:8px 12px; color:#94a3b8; border-bottom:1px solid #1e293b;">Comprobante</td><td style="padding:8px 12px; color:#e2e8f0; border-bottom:1px solid #1e293b;">${recibo.comprobanteNombre || 'Adjunto en sistema'}</td></tr>
      ${recibo.comprobanteReferencia ? `<tr><td style="padding:8px 12px; color:#94a3b8; border-bottom:1px solid #1e293b;">Referencia</td><td style="padding:8px 12px; color:#e2e8f0; font-family:monospace; border-bottom:1px solid #1e293b;">${recibo.comprobanteReferencia}</td></tr>` : ''}
      <tr><td style="padding:8px 12px; color:#94a3b8;">Cargado por</td><td style="padding:8px 12px; color:#cbd5e1;">${recibo.origenCarga === 'admin' ? 'Gestión Fiduciaria' : 'Portal del Socio'}</td></tr>
    </table>

    <div style="background:#451a03; border:1px solid #f59e0b; border-radius:10px; padding:12px; font-size:12px; color:#fde68a; line-height:1.5; margin-top:14px;">
      <strong>Aviso Importante (Documento No Oficial):</strong><br/>
      Este recibo provisorio deja constancia de la carga de su comprobante de pago. <strong>En breve recibirá la factura oficial correspondiente y legal emitida por el Fondo Fiduciario</strong> para su guarda y resguardo ante solicitudes de presentación.
    </div>

    <p style="font-size:12px; color:#94a3b8; margin-top:18px;">
      Un gusto saludarle.<br/>
      <strong style="color:#e2e8f0;">Equipo de Gestión Fiduciaria</strong>
    </p>
  </div>`;
}

/**
 * Emite y envía por email el recibo provisorio no oficial (evitando duplicados para el mismo comprobante).
 */
async function emitirYEnviarReciboProvisorio(DB, params, options = {}) {
  if (!DB.recibosEmitidos) DB.recibosEmitidos = [];
  if (!DB.mensajes) DB.mensajes = [];

  const {
    tipoPago = 'cuota_mensual', // 'cuota_mensual' | 'pago_inicial'
    fondoId = 'default',
    cuotaId = '',
    nroCuota = null,
    socioId = 1,
    socioNombre,
    socioEmail,
    socioUnidad,
    monto = 0,
    moneda = 'ARS',
    comprobanteNombre = '',
    comprobanteReferencia = '',
    comprobanteUrl = '',
    origenCarga = 'socio'
  } = params;

  const claveUnica = `${tipoPago}:${fondoId}:${cuotaId || socioId}:${comprobanteNombre}:${comprobanteUrl.slice(0, 64)}`;
  const existente = DB.recibosEmitidos.find((r) => r.claveUnica === claveUnica);
  if (existente) {
    return { ...existente, alreadyIssued: true };
  }

  const fondo = (DB.fondos || []).find((f) => f.id === fondoId) || (DB.fondos || [])[0] || {
    id: fondoId,
    nombre: 'Fondo Inmobiliario Inverfondo',
    params: {}
  };

  const socioInfo = buscarDatosSocio(DB, fondoId, socioId, {
    socioNombre,
    socioEmail,
    socioUnidad
  });

  let concepto = 'Pago Inicial de Suscripción Fiduciaria';
  if (tipoPago === 'cuota_mensual' && nroCuota) {
    const fechaVtoIso = calcularFechaVencimientoCuotaIso(fondo, nroCuota);
    const mesAnio = obtenerMesAnioDesdeIso(fechaVtoIso);
    concepto = `Cuota N° ${nroCuota}${mesAnio ? ` (${mesAnio})` : ''}`;
  }

  const consecutivo = String(DB.recibosEmitidos.length + 1).padStart(4, '0');
  const numeroRecibo = tipoPago === 'pago_inicial' ? `REC-INI-${consecutivo}` : `REC-CTA-${consecutivo}`;
  const fechaEmision = new Date();
  const fechaEmisionTexto = formatearFechaHoraArgentina24h(fechaEmision);
  const montoTexto =
    monto > 0
      ? moneda === 'USD'
        ? `USD $${Math.round(monto).toLocaleString('es-AR')}`
        : `$ ${Math.round(monto).toLocaleString('es-AR')}`
      : '';

  const recibo = {
    id: `recibo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    claveUnica,
    numeroRecibo,
    tipoPago,
    fondoId: fondo.id,
    fondoNombre: fondo.nombre,
    cuotaId,
    nroCuota,
    socioId: Number(socioId),
    socioNombre: socioInfo.nombre,
    socioEmail: socioInfo.email,
    socioUnidad: socioInfo.unidad,
    monto: Number(monto) || 0,
    montoTexto,
    concepto,
    comprobanteNombre,
    comprobanteReferencia,
    origenCarga,
    fechaEmision: fechaEmision.toISOString(),
    fechaEmisionTexto,
    estadoEmail: 'pendiente_smtp',
    estadoCiclo: 'provisorio', // 'provisorio' | 'facturado' | 'anulado'
    errorEmail: null,
    messageId: null
  };

  recibo.texto = construirTextoRecibo(recibo);
  recibo.html = construirHtmlRecibo(recibo);

  const user = process.env.SMTP_USER || REMITENTE_DEFAULT;
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';
  const transporter =
    options.transporter !== undefined
      ? options.transporter
      : pass
      ? nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
      : null;

  const destinatarios = obtenerDestinatariosRecibo(DB, recibo.socioEmail, params?.notificarAdminEmails);
  if (transporter && destinatarios.length > 0) {
    try {
      const info = await transporter.sendMail({
        from: `"Inverfondo - Gestión Fiduciaria" <${user}>`,
        to: destinatarios.join(', '),
        subject: `Recibo Provisorio ${recibo.numeroRecibo} - ${recibo.concepto} (${recibo.fondoNombre})`,
        text: recibo.texto,
        html: recibo.html
      });
      recibo.estadoEmail = 'enviado';
      recibo.messageId = info?.messageId || null;
    } catch (err) {
      recibo.estadoEmail = 'error';
      recibo.errorEmail = err?.message || String(err);
    }
  } else if (!recibo.socioEmail) {
    recibo.estadoEmail = 'sin_email';
  }

  DB.recibosEmitidos.unshift(recibo);

  // Dejar copia en Mensajería interna para el socio
  DB.mensajes.push({
    id: `msg-recibo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fondoId: fondo.id,
    senderId: 'sistema-recibos',
    senderRole: 'admin',
    senderNombre: 'Equipo de Gestión Fiduciaria',
    receiverRole: 'socio',
    receiverSocioId: Number(socioId),
    categoria: 'pago_cuota',
    asunto: `Recibo de Pago Provisorio ${recibo.numeroRecibo} - ${recibo.concepto}`,
    contenido: recibo.texto,
    leido: false,
    fechaCreacion: recibo.fechaEmision
  });

  return recibo;
}

function crearTransporterSiDisponible(options = {}) {
  if (options.transporter !== undefined) return options.transporter;
  const user = process.env.SMTP_USER || REMITENTE_DEFAULT;
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';
  if (!pass) return null;
  return nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
}

/**
 * Adjunta la Factura Oficial legal al recibo provisorio y la envía automáticamente por email al socio.
 */
async function adjuntarYEnviarFacturaOficial(DB, reciboId, payload, options = {}) {
  if (!DB.recibosEmitidos) DB.recibosEmitidos = [];
  if (!DB.mensajes) DB.mensajes = [];

  const idx = DB.recibosEmitidos.findIndex((r) => r.id === reciboId);
  if (idx === -1) return { error: 'Recibo no encontrado' };

  const recibo = DB.recibosEmitidos[idx];
  const { facturaNumero = '', facturaUrl = '', facturaNombre = 'Factura_Oficial.pdf' } = payload;
  if (!facturaUrl) return { error: 'Es obligatorio adjuntar el archivo de la factura oficial' };

  const ahora = new Date();
  const fechaTexto = formatearFechaHoraArgentina24h(ahora);

  recibo.estadoCiclo = 'facturado';
  recibo.facturaOficialNumero = facturaNumero.trim() || `FAC-${recibo.numeroRecibo}`;
  recibo.facturaOficialUrl = facturaUrl;
  recibo.facturaOficialNombre = facturaNombre;
  recibo.facturaOficialFecha = ahora.toISOString();
  recibo.facturaOficialFechaTexto = fechaTexto;

  const textoFactura =
    `Estimado/a socio/a ${recibo.socioNombre}.\n` +
    `Esperamos que se encuentre bien.\n\n` +
    `Adjuntamos la FACTURA OFICIAL N° ${recibo.facturaOficialNumero} emitida por el Fondo Fiduciario ${recibo.fondoNombre}, correspondiente a:\n` +
    `• Concepto: ${recibo.concepto}\n` +
    `• Unidad: ${recibo.socioUnidad}\n` +
    (recibo.montoTexto ? `• Monto: ${recibo.montoTexto}\n` : '') +
    `• Recibo Provisorio de Referencia: ${recibo.numeroRecibo}\n\n` +
    `Por favor conserve este comprobante legal para su guarda y resguardo ante solicitudes de presentación.\n\n` +
    `Un gusto saludarle.\n\n` +
    `Equipo de Gestión Fiduciaria.`;

  const transporter = crearTransporterSiDisponible(options);
  const user = process.env.SMTP_USER || REMITENTE_DEFAULT;
  let estadoFacturaEmail = recibo.socioEmail ? 'pendiente_smtp' : 'sin_email';
  let errorFacturaEmail = null;

  const destinatariosFactura = obtenerDestinatariosRecibo(DB, recibo.socioEmail, options?.notificarAdminEmails);
  if (transporter && destinatariosFactura.length > 0) {
    try {
      const info = await transporter.sendMail({
        from: `"Inverfondo - Gestión Fiduciaria" <${user}>`,
        to: destinatariosFactura.join(', '),
        subject: `Factura Oficial ${recibo.facturaOficialNumero} - ${recibo.concepto} (${recibo.fondoNombre})`,
        text: textoFactura,
        attachments: [
          {
            filename: facturaNombre,
            path: facturaUrl
          }
        ]
      });
      estadoFacturaEmail = 'enviado';
      recibo.facturaMessageId = info?.messageId || null;
    } catch (err) {
      estadoFacturaEmail = 'error';
      errorFacturaEmail = err?.message || String(err);
    }
  }

  recibo.facturaEstadoEmail = estadoFacturaEmail;
  recibo.facturaErrorEmail = errorFacturaEmail;

  DB.mensajes.push({
    id: `msg-factura-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fondoId: recibo.fondoId,
    senderId: 'sistema-recibos',
    senderRole: 'admin',
    senderNombre: 'Equipo de Gestión Fiduciaria',
    receiverRole: 'socio',
    receiverSocioId: Number(recibo.socioId),
    categoria: 'pago_cuota',
    asunto: `Factura Oficial ${recibo.facturaOficialNumero} - ${recibo.concepto}`,
    contenido: textoFactura,
    leido: false,
    fechaCreacion: ahora.toISOString()
  });

  return recibo;
}

/**
 * Reenvía por email el recibo provisorio (o la factura oficial si ya fue emitida).
 */
async function reenviarReciboPorEmail(DB, reciboId, options = {}) {
  if (!DB.recibosEmitidos) DB.recibosEmitidos = [];
  const recibo = DB.recibosEmitidos.find((r) => r.id === reciboId);
  if (!recibo) return { error: 'Recibo no encontrado' };
  if (recibo.estadoCiclo === 'anulado') return { error: 'No se puede reenviar un recibo anulado' };
  const destinatariosReenvio = obtenerDestinatariosRecibo(DB, recibo.socioEmail, options.notificarAdminEmails);
  if (destinatariosReenvio.length === 0) return { error: 'No hay destinatarios configurados' };

  const transporter = crearTransporterSiDisponible(options);
  if (!transporter) return { error: 'SMTP no configurado en el servidor' };

  const user = process.env.SMTP_USER || REMITENTE_DEFAULT;
  const esFacturado = recibo.estadoCiclo === 'facturado' && recibo.facturaOficialUrl;

  try {
    const info = await transporter.sendMail({
      from: `"Inverfondo - Gestión Fiduciaria" <${user}>`,
      to: destinatariosReenvio.join(', '),
      subject: esFacturado
        ? `Reenvío Factura Oficial ${recibo.facturaOficialNumero} - ${recibo.concepto}`
        : `Reenvío Recibo Provisorio ${recibo.numeroRecibo} - ${recibo.concepto}`,
      text: recibo.texto,
      html: recibo.html,
      ...(esFacturado
        ? {
            attachments: [
              {
                filename: recibo.facturaOficialNombre || 'Factura_Oficial.pdf',
                path: recibo.facturaOficialUrl
              }
            ]
          }
        : {})
    });
    recibo.estadoEmail = 'enviado';
    recibo.messageId = info?.messageId || recibo.messageId;
    recibo.fechaUltimoReenvio = formatearFechaHoraArgentina24h(new Date());
    return recibo;
  } catch (err) {
    recibo.estadoEmail = 'error';
    recibo.errorEmail = err?.message || String(err);
    return recibo;
  }
}

/**
 * Anula un recibo emitido dejando constancia de auditoría.
 */
function anularRecibo(DB, reciboId, motivo = 'Anulado por Gestión Fiduciaria') {
  if (!DB.recibosEmitidos) DB.recibosEmitidos = [];
  const recibo = DB.recibosEmitidos.find((r) => r.id === reciboId);
  if (!recibo) return { error: 'Recibo no encontrado' };

  recibo.estadoCiclo = 'anulado';
  recibo.motivoAnulacion = String(motivo || 'Anulado por Gestión Fiduciaria').trim();
  recibo.fechaAnulacion = formatearFechaHoraArgentina24h(new Date());
  return recibo;
}

module.exports = {
  emitirYEnviarReciboProvisorio,
  adjuntarYEnviarFacturaOficial,
  reenviarReciboPorEmail,
  anularRecibo,
  construirTextoRecibo,
  construirHtmlRecibo,
  formatearFechaHoraArgentina24h
};
