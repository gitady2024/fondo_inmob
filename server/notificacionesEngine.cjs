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

const dossierRateLimitMap = new Map();
const DOSSIER_RATE_WINDOW_MS = 15 * 60 * 1000;
const DOSSIER_RATE_MAX = 10;

function checkDossierRateLimit(clientKey = 'global') {
  const key = String(clientKey || 'global');
  const now = Date.now();
  const entry = dossierRateLimitMap.get(key);
  if (!entry || now - entry.windowStart > DOSSIER_RATE_WINDOW_MS) {
    dossierRateLimitMap.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: DOSSIER_RATE_MAX - 1 };
  }
  if (entry.count >= DOSSIER_RATE_MAX) {
    return { allowed: false, remaining: 0 };
  }
  entry.count += 1;
  return { allowed: true, remaining: DOSSIER_RATE_MAX - entry.count };
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function construirHtmlDossierEmail({ saludo, notaPersonal, dossierUrl }) {
  const meetUrl = 'https://calendar.app.google/aacxfmLJk73KnyB39';
  const notaHtml = notaPersonal
    ? `<tr><td style="padding:0 28px 18px;"><div style="background-color:#fef3c7;border-left:4px solid #f59e0b;padding:12px 14px;border-radius:6px;color:#1e293b;font-size:14px;line-height:1.5;"><strong>Mensaje personal:</strong><br/>${escapeHtml(notaPersonal).replace(/\n/g, '<br/>')}</div></td></tr>`
    : '';

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#0f172a;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0f172a;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#020617;padding:24px 28px;border-bottom:3px solid #10b981;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#10b981;margin-bottom:4px;">Dossier Ejecutivo para Inversores</div>
              <div style="font-size:20px;font-weight:800;color:#ffffff;">Inverfondo <span style="font-weight:400;color:#94a3b8;">| Inversión Fiduciaria Inmobiliaria</span></div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 14px;font-size:15px;line-height:1.6;color:#1e293b;">
              <p style="margin:0 0 12px;font-weight:700;color:#0f172a;">${escapeHtml(saludo)}</p>
              <p style="margin:0;">Te compartimos el <strong>Dossier Ejecutivo para Inversores de Inverfondo</strong> con el análisis financiero, el marco jurídico y los números reales de nuestra obra activa.</p>
            </td>
          </tr>
          ${notaHtml}
          <tr>
            <td style="padding:0 28px 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;">
                <tr>
                  <td style="padding:16px 18px;font-size:13px;line-height:1.6;color:#334155;">
                    <div style="font-weight:800;color:#0f172a;font-size:13px;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">Resumen Ejecutivo</div>
                    <div>• <strong>Fideicomiso al Costo Real (Art. 1666 CCCN):</strong> Patrimonio separado e inembargable.</div>
                    <div>• <strong>0% Interés Bancario / Sin UVA:</strong> Cada aporte se capitaliza en metros cuadrados reales.</div>
                    <div>• <strong>Ingreso Flexible:</strong> Anticipos desde <strong>USD 10.000</strong> y cesión contractual (Art. 1614 CCCN).</div>
                    <div>• <strong>Proyecto Activo — Family Homes La Lucía:</strong> <strong>30% de avance certificado</strong> en obra.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:4px 28px 20px;">
              <a href="${escapeHtml(dossierUrl)}" target="_blank" style="display:inline-block;background-color:#10b981;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:14px 26px;border-radius:10px;">Ver Dossier Online / Descargar PDF</a>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:0 28px 24px;font-size:13px;color:#475569;">
              ¿Querés revisar los números en detalle? <a href="${meetUrl}" target="_blank" style="color:#4f46e5;font-weight:700;text-decoration:underline;">Agendá una videollamada de 15 minutos por Google Meet</a>.
            </td>
          </tr>
          <tr>
            <td style="background-color:#f1f5f9;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:11px;line-height:1.5;color:#64748b;">
              <strong>Inverfondo • Inversión Fiduciaria Inmobiliaria</strong><br/>
              Documento informativo y de simulación técnica-financiera bajo Arts. 1666 a 1707 del CCCN. Sujeto a disponibilidad de unidades y suscripción contractual formal.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Envía el Dossier Ejecutivo para Inversores directamente por correo electrónico al destinatario indicado.
 */
async function enviarDossierPorEmail(payload = {}, customSendMail = null, DB = null, clientIp = 'global') {
  if (payload.honeypot && String(payload.honeypot).trim().length > 0) {
    return { ok: true, spamFiltered: true };
  }

  const rate = checkDossierRateLimit(clientIp);
  if (!rate.allowed) {
    return {
      ok: false,
      statusCode: 429,
      error: 'Alcanzaste el límite temporal de envíos. Intentá nuevamente en unos minutos.'
    };
  }

  const emailDestino = String(payload.email || '').trim().toLowerCase();
  if (!emailDestino || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDestino)) {
    return { ok: false, statusCode: 400, error: 'Ingresá un correo electrónico válido.' };
  }

  const dossierUrl = String(payload.dossierUrl || 'https://inverfondo.com/dossier').trim();
  const nombreDestinatario = String(payload.nombre || '').trim();
  const notaPersonal = String(payload.mensaje || payload.nota || '').trim();

  const subject = 'Dossier para Inversores — Inverfondo | Inversión Fiduciaria Inmobiliaria';
  const saludo = nombreDestinatario ? `Hola ${nombreDestinatario},` : 'Hola,';
  const text = [
    saludo,
    '',
    ...(notaPersonal ? [`Mensaje personal: ${notaPersonal}`, ''] : []),
    'Te comparto el Dossier Ejecutivo para Inversores de Inverfondo, con el detalle de nuestro modelo de Fideicomiso al Costo Real (Art. 1666 CCCN), 0% interés UVA, ingreso desde USD 10.000 y avance certificado del 30% en Family Homes La Lucía.',
    '',
    'Podés leerlo online o descargarlo en PDF desde este enlace:',
    dossierUrl,
    '',
    'Agendá una videollamada de 15 minutos por Google Meet: https://calendar.app.google/aacxfmLJk73KnyB39',
    '',
    'Saludos,',
    'Equipo Inverfondo'
  ].join('\n');

  const html = construirHtmlDossierEmail({ saludo, notaPersonal, dossierUrl });

  const smtpUser = process.env.EMAIL_FROM || process.env.SMTP_USER || REMITENTE_NOTIF_DEFAULT;
  const smtpPass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';
  const bccComercial = String(process.env.EMAIL_BCC_COMERCIAL || process.env.ADMIN_EMAIL || '').trim();

  const mailOptions = {
    from: `"Inverfondo • Dossier Inversores" <${smtpUser}>`,
    to: emailDestino,
    ...(bccComercial && bccComercial.toLowerCase() !== emailDestino ? { bcc: bccComercial } : {}),
    subject,
    text,
    html
  };

  if (typeof customSendMail === 'function') {
    await customSendMail(mailOptions);
  } else {
    if (!smtpPass) {
      return {
        ok: false,
        statusCode: 503,
        error: 'El servidor no tiene configurada la clave SMTP para envío automático de emails.'
      };
    }
    try {
      const nodemailer = require('nodemailer');
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: process.env.SMTP_USER || REMITENTE_NOTIF_DEFAULT, pass: smtpPass }
      });
      await transporter.sendMail(mailOptions);
    } catch (err) {
      return {
        ok: false,
        statusCode: 500,
        error: err?.message || 'Error al enviar correo desde el servidor.'
      };
    }
  }

  if (DB && typeof DB === 'object') {
    if (!Array.isArray(DB.dossierEnvios)) DB.dossierEnvios = [];
    DB.dossierEnvios.unshift({
      id: `dos-${crypto.randomBytes(4).toString('hex')}`,
      email: emailDestino,
      nombre: nombreDestinatario || null,
      dossierUrl,
      fechaHora: new Date().toISOString()
    });
    if (DB.dossierEnvios.length > 500) {
      DB.dossierEnvios = DB.dossierEnvios.slice(0, 500);
    }
  }

  return { ok: true, sentTo: emailDestino };
}

module.exports = {
  ensureHistorialNotificacionesDB,
  obtenerDestinatariosCambioCuenta,
  construirEmailCambioCuenta,
  notificarCambioCuenta,
  enviarDossierPorEmail,
  checkDossierRateLimit,
  construirHtmlDossierEmail
};
