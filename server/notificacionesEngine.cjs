/**
 * INVERFONDO - MOTOR CENTRALIZADO DE NOTIFICACIONES DE AUDITORÍA POR CAMBIO EN CUENTA
 * Dispara automáticamente un email a la casilla de la cuenta que realizó el cambio
 * y simultáneamente a la(s) casilla(s) del usuario Administrador.
 */

const crypto = require('node:crypto');

const REMITENTE_NOTIF_DEFAULT = 'gestion.inverfondo@gmail.com';
const ADMIN_EMAIL_FALLBACK = 'qdoblea@gmail.com';

function ensureHistorialNotificacionesDB(DB) {
  if (!Array.isArray(DB.historialNotificaciones)) {
    DB.historialNotificaciones = [];
  }
  return DB;
}

function obtenerDestinatariosCambioCuenta(DB, usuarioEmail, destinatariosExtra = []) {
  const actorEmail = String(usuarioEmail || '').trim().toLowerCase();
  const extras = (Array.isArray(destinatariosExtra) ? destinatariosExtra : [])
    .map((e) => String(e || '').trim().toLowerCase())
    .filter(Boolean);
  const adminEmails = Array.from(
    new Set(
      [
        process.env.ADMIN_EMAIL || ADMIN_EMAIL_FALLBACK,
        ...((DB && Array.isArray(DB.usuarios) ? DB.usuarios : [])
          .filter((u) => u.role === 'admin' && u.activo !== false && u.email)
          .map((u) => String(u.email).trim().toLowerCase()))
      ].filter(Boolean)
    )
  );

  const destinatarios = Array.from(
    new Set([...(actorEmail ? [actorEmail] : []), ...extras, ...adminEmails])
  );

  return {
    actorEmail,
    adminEmails,
    destinatarios
  };
}

function construirEmailCambioCuenta(evento = {}) {
  const rolLabel = String(evento.usuarioRol || 'usuario').toUpperCase();
  const nombre = String(evento.usuarioNombre || evento.usuarioEmail || 'Usuario').trim();
  const email = String(evento.usuarioEmail || 'No informado').trim().toLowerCase();
  const accion = String(evento.accion || 'Actualización en cuenta').trim();
  const detalle = String(evento.detalle || 'Sin detalle adicional').trim();
  const fechaIso = evento.fechaHora || new Date().toISOString();

  const subject = `Inverfondo • Cambio en cuenta (${rolLabel}: ${nombre}) - ${accion}`;
  const text = [
    `Notificación automática de actividad en cuenta activa de Inverfondo.`,
    ``,
    `Usuario que realizó el cambio:`,
    `- Nombre: ${nombre}`,
    `- Email: ${email}`,
    `- Rol / Categoría: ${rolLabel}`,
    ``,
    `Acción realizada:`,
    `- ${accion}`,
    ``,
    `Detalle del cambio:`,
    `${detalle}`,
    ``,
    `Fecha y hora (UTC): ${fechaIso}`,
    `Este correo fue enviado automáticamente a tu casilla y en simultáneo al Administrador Fiduciario.`
  ].join('\n');

  return { subject, text };
}

async function notificarCambioCuenta(DB, evento = {}, customSendMail) {
  ensureHistorialNotificacionesDB(DB);

  if (evento.isGuest) {
    return { skipped: true, reason: 'guest_account' };
  }

  const { actorEmail, adminEmails, destinatarios } = obtenerDestinatariosCambioCuenta(
    DB,
    evento.usuarioEmail,
    evento.destinatariosExtra
  );

  if (destinatarios.length === 0) {
    return { skipped: true, reason: 'no_recipients' };
  }

  const { subject, text } = construirEmailCambioCuenta(evento);
  const smtpUser = process.env.SMTP_USER || REMITENTE_NOTIF_DEFAULT;
  const smtpPass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';

  const registro = {
    id: `notif-${crypto.randomBytes(4).toString('hex')}`,
    usuarioEmail: actorEmail,
    usuarioNombre: String(evento.usuarioNombre || '').trim(),
    usuarioRol: String(evento.usuarioRol || 'usuario').trim(),
    accion: String(evento.accion || 'Actualización en cuenta').trim(),
    detalle: String(evento.detalle || '').trim(),
    destinatarios,
    adminEmails,
    estadoEmail: smtpPass || customSendMail ? 'pendiente' : 'pendiente_smtp',
    errorEmail: null,
    fecha: new Date().toISOString()
  };

  if (typeof customSendMail === 'function') {
    try {
      await customSendMail({
        from: `"Inverfondo • Notificaciones" <${smtpUser}>`,
        to: destinatarios.join(', '),
        subject,
        text
      });
      registro.estadoEmail = 'enviado';
    } catch (err) {
      registro.estadoEmail = 'error';
      registro.errorEmail = err?.message || String(err);
    }
  } else if (smtpPass) {
    try {
      const nodemailer = require('nodemailer');
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: smtpUser, pass: smtpPass }
      });
      await transporter.sendMail({
        from: `"Inverfondo • Notificaciones" <${smtpUser}>`,
        to: destinatarios.join(', '),
        subject,
        text
      });
      registro.estadoEmail = 'enviado';
    } catch (err) {
      registro.estadoEmail = 'error';
      registro.errorEmail = err?.message || String(err);
    }
  }

  DB.historialNotificaciones.unshift(registro);
  if (DB.historialNotificaciones.length > 200) {
    DB.historialNotificaciones = DB.historialNotificaciones.slice(0, 200);
  }

  return registro;
}

module.exports = {
  ensureHistorialNotificacionesDB,
  obtenerDestinatariosCambioCuenta,
  construirEmailCambioCuenta,
  notificarCambioCuenta
};
