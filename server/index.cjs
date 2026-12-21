/**
 * INVERFONDO - SERVIDOR CENTRAL Y MOTOR DE BASE DE DATOS
 * Diseñado para AWS Lightsail (Node.js sin dependencias nativas complejas)
 * Provee API REST para Autenticación, Usuarios, Fondos/Obras, Cobranzas, Mensajería y Preinscripciones.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  REMITENTE_DEFAULT,
  evaluarYEnviarAlertas,
  construirTextoCuotaVencida,
  construirTextoPrevio10Dias
} = require('./alertasEngine.cjs');
const {
  emitirYEnviarReciboProvisorio,
  adjuntarYEnviarFacturaOficial,
  reenviarReciboPorEmail,
  anularRecibo
} = require('./recibosEngine.cjs');
const {
  BUYER_PERSONAS,
  CLAIMS_POLICY,
  ensureMarketingDB,
  evaluarComplianceArt1666,
  generarCampanaMultiAgente,
  calcularLeadScoring,
  generarGrillaEditorialSemanal,
  evaluarAlertasYProtocoloAB,
  despacharWebhookCampana
} = require('./marketingEngine.cjs');
const {
  sincronizarMandatosDesdeFondos,
  listarMandatos,
  crearOSolicitarMandato,
  actualizarMandato,
  elegirUnidadPorPartner,
  registrarInteresadoMandato
} = require('./inmobiliariaEngine.cjs');
const { notificarCambioCuenta, enviarDossierPorEmail } = require('./notificacionesEngine.cjs');
const { generarConocimientoChatbot, writeKnowledgeFile } = require('../scripts/syncChatbotKnowledge.cjs');
const {
  calcularOcupacionUnidad,
  listarParticipaciones,
  crearParticipacion
} = require('./participacionesEngine.cjs');

// Cargar variables de entorno desde .env o .env.local si existen (para SMTP_USER / SMTP_PASS)
for (const envName of ['.env', '.env.local']) {
  const envPath = path.join(__dirname, '..', envName);
  if (fs.existsSync(envPath)) {
    try {
      const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const k = trimmed.slice(0, eqIdx).trim();
          const v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
          if (!process.env[k]) process.env[k] = v;
        }
      }
    } catch {}
  }
}

// Configuración general
const PORT = process.env.PORT || 3001;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'inverfondo_db.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

// Clave secreta para tokens de sesión
const JWT_SECRET = process.env.JWT_SECRET || 'inverfondo-fiduciario-secret-key-2026';

// Asegurar directorios de persistencia
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// =========================================================================
// DATOS INICIALES (SEED DATA)
// =========================================================================
const INITIAL_DATABASE = {
  version: '1.0.0',
  updatedAt: new Date().toISOString(),
  usuarios: [
    {
      id: 'user-admin-base',
      email: 'admin@fondoinmobil.com',
      passwordHash: hashPassword('admin'),
      nombre: 'Administrador Fiduciario',
      role: 'admin',
      activo: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'user-tecnico-base',
      email: 'tecnico@fondoinmobil.com',
      passwordHash: hashPassword('obra'),
      nombre: 'Director Técnico de Obra',
      role: 'tecnico',
      especialidad: 'Dirección de Obra, Planos y Gestoría Pública',
      activo: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'user-socio1-base',
      email: 'socio1@fondoinmobil.com',
      passwordHash: hashPassword('socio'),
      nombre: 'Socio Inversor D1',
      role: 'socio',
      socioId: 1,
      activo: true,
      estadoSocio: 'aprobado',
      dni: '32.145.890',
      domicilio: 'Av. Libertador 1240, CABA',
      garantiaTipo: 'Recibo de Sueldo y Fianza Personal',
      garantiaDetalle: 'Ingresos certificados en relación de dependencia',
      pagoInicialMonto: 10000,
      pagoInicialAcreditado: true,
      obraAsignadaNombre: 'Family Homes La Lucia (36 meses)',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
  ],
  fondos: [
    {
      id: 'fondo-la-lucia-36',
      nombre: 'Family Homes La Lucia (36 meses)',
      descripcion: 'Plan fiduciario activo con suscripciones completas y avance de cuotas en marcha.',
      estadoPlan: 'activo',
      params: {
        costoDepto: 75000,
        cantidadDeptos: 10,
        cantidadCuotas: 36,
        valorCuotaBase: 2083,
        fechaInicio: '2027-01',
        modalidadAnticipo: 'reducir_cuota'
      },
      gastos: {
        formaPagoGastos: 'final',
        comisionGestion: 7,
        comisionEscribania: 3,
        otrosGastos: 500
      },
      anticipos: [7500, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      adjudicacionFijada: { 1: 12, 2: 15, 3: 18, 4: 21, 5: 24, 6: 27, 7: 30, 8: 33, 9: 36 },
      cesion: {
        activo: false,
        socioCedente: 3,
        cuotaSalida: 15,
        primaCesion: 10,
        mecanismoSalida: 'tercero'
      },
      adelanto: {
        activo: true,
        socioAdelanta: 1,
        monto: 10000,
        cuota: 10,
        estrategia: 'reducir_cuota'
      },
      ajustes: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z'
    }
  ],
  mensajes: [],
  preinscripciones: [],
  cuotasPagos: {},
  alertasEnviadas: [],
  sociosPadron: {},
  recibosEmitidos: []
};

// =========================================================================
// UTILIDADES CRIPTOGRÁFICAS Y PERSISTENCIA ATÓMICA
// =========================================================================

function hashPassword(password) {
  const salt = 'inverfondo-salt-fixed';
  return crypto.pbkdf2Sync(password, salt, 1000, 32, 'sha256').toString('hex');
}

function verifyPassword(password, hash) {
  return hashPassword(password) === hash;
}

function generateToken(user) {
  const payload = {
    id: user.id,
    email: user.email,
    role: user.role,
    socioId: user.socioId,
    timestamp: Date.now()
  };
  const str = JSON.stringify(payload);
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(str).digest('hex');
  return Buffer.from(str).toString('base64url') + '.' + signature;
}

function verifyToken(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [b64, signature] = parts;
  try {
    const str = Buffer.from(b64, 'base64url').toString('utf8');
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(str).digest('hex');
    if (signature !== expectedSig) return null;
    return JSON.parse(str);
  } catch {
    return null;
  }
}

// Cargar Base de Datos
function loadDatabase() {
  if (!fs.existsSync(DB_FILE)) {
    saveDatabaseAtomic(INITIAL_DATABASE);
    return JSON.parse(JSON.stringify(INITIAL_DATABASE));
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const data = JSON.parse(raw);
    return data;
  } catch (err) {
    console.error('Error al leer base de datos, restaurando semilla:', err);
    saveDatabaseAtomic(INITIAL_DATABASE);
    return JSON.parse(JSON.stringify(INITIAL_DATABASE));
  }
}

// Guardado Atómico (previene cualquier corrupción por cortes de luz o reinicios)
function saveDatabaseAtomic(data) {
  data.updatedAt = new Date().toISOString();
  const tmpFile = DB_FILE + '.tmp';
  const jsonStr = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmpFile, jsonStr, 'utf8');
  fs.renameSync(tmpFile, DB_FILE);

  // Auto-backup diario
  try {
    const dateKey = new Date().toISOString().slice(0, 10);
    const backupFile = path.join(BACKUP_DIR, `inverfondo_db_${dateKey}.json`);
    if (!fs.existsSync(backupFile)) {
      fs.writeFileSync(backupFile, jsonStr, 'utf8');
    }
  } catch (err) {
    // Ignorar error de backup secundario
  }
}

// Base de datos en memoria sincronizada
let DB = loadDatabase();

// =========================================================================
// MIDDLEWARE Y EN RUTAMIENTO HTTP
// =========================================================================

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) { // Límite de 10MB
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req) {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return verifyToken(token);
  }
  return null;
}

// Servidor HTTP Principal
const server = http.createServer(async (req, res) => {
  // Manejo de CORS pre-flight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method;

  try {
    // -----------------------------------------------------------------------
    // HEALTH CHECK
    // -----------------------------------------------------------------------
    if (pathname === '/api/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'Inverfondo Central Database Server',
        version: DB.version,
        serverTime: new Date().toISOString(),
        stats: {
          usuarios: DB.usuarios.length,
          fondos: DB.fondos.length,
          mensajes: DB.mensajes.length,
          preinscripciones: DB.preinscripciones.length
        }
      });
    }

    // -----------------------------------------------------------------------
    // AUTENTICACIÓN
    // -----------------------------------------------------------------------
    if (pathname === '/api/auth/login' && method === 'POST') {
      const { email, password } = await parseJsonBody(req);
      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email y contraseña requeridos' });
      }

      const user = DB.usuarios.find(u => u.email.toLowerCase() === email.toLowerCase());
      if (!user) {
        return sendJson(res, 401, { error: 'Usuario no encontrado' });
      }

      if (!verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Contraseña incorrecta' });
      }

      if (user.activo === false) {
        return sendJson(res, 403, { error: 'Cuenta inactiva o deshabilitada' });
      }

      const token = generateToken(user);
      const safeUser = { ...user };
      delete safeUser.passwordHash;

      return sendJson(res, 200, {
        token,
        user: safeUser
      });
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const data = await parseJsonBody(req);
      const { email, password, nombre } = data;

      if (!email || !password || !nombre) {
        return sendJson(res, 400, { error: 'Nombre, email y contraseña requeridos' });
      }

      const existing = DB.usuarios.find(u => u.email.toLowerCase() === email.toLowerCase());
      if (existing) {
        return sendJson(res, 409, { error: 'Ya existe una cuenta registrada con este correo electrónico.' });
      }

      // Regla de Negocio: Todo nuevo registro se crea en modo invitado / prospecto (Sin unidad asignada)
      const newUser = {
        id: `user-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        email: email.trim().toLowerCase(),
        passwordHash: hashPassword(password),
        nombre: nombre.trim(),
        role: 'socio',
        isGuest: false,
        estadoSocio: 'prospecto',
        socioId: undefined,
        activo: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      DB.usuarios.push(newUser);
      saveDatabaseAtomic(DB);

      const token = generateToken(newUser);
      const safeUser = { ...newUser };
      delete safeUser.passwordHash;

      return sendJson(res, 201, {
        token,
        user: safeUser,
        message: 'Cuenta creada con éxito en modo prospecto'
      });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const tokenUser = getAuthUser(req);
      if (!tokenUser) {
        return sendJson(res, 401, { error: 'No autorizado o token vencido' });
      }
      const user = DB.usuarios.find(u => u.id === tokenUser.id);
      if (!user) {
        return sendJson(res, 404, { error: 'Usuario no encontrado' });
      }
      const safeUser = { ...user };
      delete safeUser.passwordHash;
      return sendJson(res, 200, safeUser);
    }

    // -----------------------------------------------------------------------
    // USUARIOS (ADMINISTRACIÓN)
    // -----------------------------------------------------------------------
    if (pathname === '/api/users' && method === 'GET') {
      const safeUsers = DB.usuarios.map(u => {
        const copy = { ...u };
        delete copy.passwordHash;
        return copy;
      });
      return sendJson(res, 200, safeUsers);
    }

    if (pathname.startsWith('/api/users/') && method === 'PUT') {
      const userId = pathname.replace('/api/users/', '');
      const updates = await parseJsonBody(req);
      const index = DB.usuarios.findIndex(u => u.id === userId);
      if (index === -1) {
        return sendJson(res, 404, { error: 'Usuario no encontrado' });
      }

      if (updates.password) {
        updates.passwordHash = hashPassword(updates.password);
        delete updates.password;
      }

      DB.usuarios[index] = {
        ...DB.usuarios[index],
        ...updates,
        updatedAt: new Date().toISOString()
      };

      let reciboEmitido = null;
      if (updates.pagoInicialComprobanteUrl) {
        const u = DB.usuarios[index];
        reciboEmitido = await emitirYEnviarReciboProvisorio(DB, {
          tipoPago: 'pago_inicial',
          fondoId: u.obraAsignadaId || (DB.fondos && DB.fondos[0]?.id) || 'default',
          socioId: u.socioId || 1,
          socioNombre: u.nombre,
          socioEmail: u.email,
          monto: Number(u.pagoInicialMonto) || 10000,
          moneda: 'USD',
          comprobanteNombre: u.pagoInicialComprobanteNombre || 'comprobante_pago_inicial',
          comprobanteReferencia: u.pagoInicialComprobanteRef || '',
          comprobanteUrl: updates.pagoInicialComprobanteUrl,
          origenCarga: 'socio'
        });
      }

      saveDatabaseAtomic(DB);

      const safeUser = { ...DB.usuarios[index], ...(reciboEmitido ? { reciboEmitido } : {}) };
      delete safeUser.passwordHash;
      return sendJson(res, 200, safeUser);
    }

    if (pathname.startsWith('/api/users/') && method === 'DELETE') {
      const userId = pathname.replace('/api/users/', '');
      const prevLen = DB.usuarios.length;
      DB.usuarios = DB.usuarios.filter(u => u.id !== userId);
      if (DB.usuarios.length === prevLen) {
        return sendJson(res, 404, { error: 'Usuario no encontrado' });
      }
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, { success: true, message: 'Usuario eliminado' });
    }

    // -----------------------------------------------------------------------
    // FONDOS / OBRAS
    // -----------------------------------------------------------------------
    if (pathname === '/api/fondos' && method === 'GET') {
      return sendJson(res, 200, DB.fondos);
    }

    if (pathname === '/api/fondos' && method === 'POST') {
      const nuevoFondo = await parseJsonBody(req);
      if (!nuevoFondo.id) {
        nuevoFondo.id = `fondo-${Date.now()}`;
      }
      nuevoFondo.createdAt = new Date().toISOString();
      nuevoFondo.updatedAt = new Date().toISOString();

      // Si ya existe reemplaza, sino agrega
      const idx = DB.fondos.findIndex(f => f.id === nuevoFondo.id);
      if (idx !== -1) {
        DB.fondos[idx] = nuevoFondo;
      } else {
        DB.fondos.push(nuevoFondo);
      }
      saveDatabaseAtomic(DB);
      return sendJson(res, 201, nuevoFondo);
    }

    if (pathname.startsWith('/api/fondos/') && method === 'PUT') {
      const fondoId = pathname.replace('/api/fondos/', '');
      const updates = await parseJsonBody(req);
      const idx = DB.fondos.findIndex(f => f.id === fondoId);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'Fondo no encontrado' });
      }

      DB.fondos[idx] = {
        ...DB.fondos[idx],
        ...updates,
        updatedAt: new Date().toISOString()
      };
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, DB.fondos[idx]);
    }

    if (pathname.startsWith('/api/fondos/') && method === 'DELETE') {
      const fondoId = pathname.replace('/api/fondos/', '');
      const prevLen = DB.fondos.length;
      DB.fondos = DB.fondos.filter(f => f.id !== fondoId);
      if (DB.fondos.length === prevLen) {
        return sendJson(res, 404, { error: 'Fondo no encontrado' });
      }
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, { success: true, message: 'Fondo eliminado' });
    }

    // -----------------------------------------------------------------------
    // MENSAJES Y NOTIFICACIONES
    // -----------------------------------------------------------------------
    if (pathname === '/api/mensajes' && method === 'GET') {
      const fondoId = url.searchParams.get('fondoId');
      let list = DB.mensajes || [];
      if (fondoId) {
        list = list.filter(m => m.fondoId === fondoId);
      }
      return sendJson(res, 200, list);
    }

    if (pathname === '/api/mensajes' && method === 'POST') {
      const msg = await parseJsonBody(req);
      if (!msg.id) {
        msg.id = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      }
      msg.timestamp = msg.timestamp || new Date().toISOString();
      if (!DB.mensajes) DB.mensajes = [];
      DB.mensajes.push(msg);
      saveDatabaseAtomic(DB);
      return sendJson(res, 201, msg);
    }

    // -----------------------------------------------------------------------
    // PREINSCRIPCIONES
    // -----------------------------------------------------------------------
    if (pathname === '/api/preinscripciones' && method === 'GET') {
      return sendJson(res, 200, DB.preinscripciones || []);
    }

    if (pathname === '/api/preinscripciones' && method === 'POST') {
      const pre = await parseJsonBody(req);
      if (!pre.id) {
        pre.id = `pre-${Date.now()}`;
      }
      pre.createdAt = pre.createdAt || new Date().toISOString();
      if (!DB.preinscripciones) DB.preinscripciones = [];
      DB.preinscripciones.push(pre);
      saveDatabaseAtomic(DB);
      return sendJson(res, 201, pre);
    }

    // -----------------------------------------------------------------------
    // COBRANZAS Y PAGOS DE CUOTAS
    // -----------------------------------------------------------------------
    if (pathname === '/api/cuotas' && method === 'GET') {
      const fondoId = url.searchParams.get('fondoId') || 'default';
      const mapa = (DB.cuotasPagos && DB.cuotasPagos[fondoId]) || {};
      return sendJson(res, 200, mapa);
    }

    if (pathname.startsWith('/api/cuotas/') && method === 'PUT') {
      const cuotaId = decodeURIComponent(pathname.replace('/api/cuotas/', ''));
      const body = await parseJsonBody(req);
      const {
        fondoId = 'default',
        pagado,
        fecha_pago,
        comprobanteUrl,
        comprobanteNombre,
        comprobanteReferencia,
        estadoRevision,
        monto,
        origenCarga
      } = body;
      if (!DB.cuotasPagos) DB.cuotasPagos = {};
      if (!DB.cuotasPagos[fondoId]) DB.cuotasPagos[fondoId] = {};

      const prev = DB.cuotasPagos[fondoId][cuotaId] || {};
      const nextPagado = pagado !== undefined ? Boolean(pagado) : Boolean(prev.pagado);

      DB.cuotasPagos[fondoId][cuotaId] = {
        ...prev,
        pagado: nextPagado,
        fecha_pago: nextPagado ? (fecha_pago || prev.fecha_pago || new Date().toISOString()) : null,
        comprobanteUrl: comprobanteUrl !== undefined ? comprobanteUrl : prev.comprobanteUrl,
        comprobanteNombre: comprobanteNombre !== undefined ? comprobanteNombre : prev.comprobanteNombre,
        comprobanteReferencia: comprobanteReferencia !== undefined ? comprobanteReferencia : prev.comprobanteReferencia,
        estadoRevision: estadoRevision || (nextPagado ? 'aprobado' : prev.estadoRevision || 'pendiente'),
        updatedAt: new Date().toISOString()
      };

      // Si se cargó un comprobante de pago (por el socio o por la gestión fiduciaria), emitir y enviar recibo provisorio automático
      let reciboEmitido = null;
      if (comprobanteUrl) {
        const match = cuotaId.match(/sim-cuota-(\d+)-(\d+)/);
        const socioNum = Number(body.socioId || (match ? match[1] : 1));
        const nroCuotaNum = Number(body.nroCuota || (match ? match[2] : 1));
        reciboEmitido = await emitirYEnviarReciboProvisorio(DB, {
          tipoPago: 'cuota_mensual',
          fondoId,
          cuotaId,
          nroCuota: nroCuotaNum,
          socioId: socioNum,
          socioNombre: body.socioNombre,
          socioEmail: body.socioEmail,
          monto: Number(monto) || 1354000,
          moneda: 'ARS',
          comprobanteNombre: comprobanteNombre || 'comprobante_cuota',
          comprobanteReferencia: comprobanteReferencia || '',
          comprobanteUrl,
          origenCarga: origenCarga || (nextPagado ? 'admin' : 'socio')
        });
      }

      saveDatabaseAtomic(DB);
      return sendJson(res, 200, { cuotaId, ...DB.cuotasPagos[fondoId][cuotaId], reciboEmitido });
    }

    // -----------------------------------------------------------------------
    // PADRÓN FIDUCIARIO DE SOCIOS POR OBRA
    // -----------------------------------------------------------------------
    if (pathname === '/api/socios-padron' && method === 'GET') {
      const fondoId = url.searchParams.get('fondoId') || 'default';
      return sendJson(res, 200, (DB.sociosPadron && DB.sociosPadron[fondoId]) || []);
    }

    if (pathname === '/api/socios-padron' && method === 'POST') {
      const socio = await parseJsonBody(req);
      const fondoId = socio.fondoId || 'default';
      if (!DB.sociosPadron) DB.sociosPadron = {};
      if (!DB.sociosPadron[fondoId]) DB.sociosPadron[fondoId] = [];
      const list = DB.sociosPadron[fondoId];
      const idx = list.findIndex((s) => s.id === socio.id || Number(s.numeroSocio) === Number(socio.numeroSocio));
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...socio };
      } else {
        list.push(socio);
      }

      let reciboEmitido = null;
      if (socio.comprobantePagoUrl) {
        reciboEmitido = await emitirYEnviarReciboProvisorio(DB, {
          tipoPago: 'pago_inicial',
          fondoId,
          socioId: Number(socio.numeroSocio) || 1,
          socioNombre: socio.nombreCompleto,
          socioEmail: socio.email,
          socioUnidad: socio.unidadDepto,
          monto: Number(socio.montoPagoInicial) || 0,
          moneda: 'USD',
          comprobanteNombre: socio.comprobantePagoNombre || 'comprobante_pago_inicial',
          comprobanteUrl: socio.comprobantePagoUrl,
          origenCarga: 'admin'
        });
      }

      saveDatabaseAtomic(DB);
      return sendJson(res, 200, { ...socio, ...(reciboEmitido ? { reciboEmitido } : {}) });
    }

    // -----------------------------------------------------------------------
    // RECIBOS DE PAGO PROVISORIOS (NO OFICIALES)
    // -----------------------------------------------------------------------
    if (pathname === '/api/recibos' && method === 'GET') {
      const fondoId = url.searchParams.get('fondoId');
      const socioId = url.searchParams.get('socioId');
      let list = DB.recibosEmitidos || [];
      if (fondoId) list = list.filter((r) => r.fondoId === fondoId);
      if (socioId) list = list.filter((r) => Number(r.socioId) === Number(socioId));
      return sendJson(res, 200, list);
    }

    if (pathname.startsWith('/api/recibos/') && pathname.endsWith('/factura') && method === 'PUT') {
      const reciboId = decodeURIComponent(pathname.replace('/api/recibos/', '').replace('/factura', ''));
      const body = await parseJsonBody(req);
      const result = await adjuntarYEnviarFacturaOficial(DB, reciboId, body);
      if (result.error) {
        return sendJson(res, result.error.includes('no encontrado') ? 404 : 400, { error: result.error });
      }
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, result);
    }

    if (pathname.startsWith('/api/recibos/') && pathname.endsWith('/reenviar') && method === 'POST') {
      const reciboId = decodeURIComponent(pathname.replace('/api/recibos/', '').replace('/reenviar', ''));
      const result = await reenviarReciboPorEmail(DB, reciboId);
      if (result.error) {
        return sendJson(res, result.error.includes('no encontrado') ? 404 : 400, { error: result.error });
      }
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, result);
    }

    if (pathname.startsWith('/api/recibos/') && pathname.endsWith('/anular') && method === 'PUT') {
      const reciboId = decodeURIComponent(pathname.replace('/api/recibos/', '').replace('/anular', ''));
      const body = await parseJsonBody(req);
      const result = anularRecibo(DB, reciboId, body.motivo);
      if (result.error) {
        return sendJson(res, result.error.includes('no encontrado') ? 404 : 400, { error: result.error });
      }
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/socios-padron/sync' && method === 'PUT') {
      const { fondoId = 'default', socios = [] } = await parseJsonBody(req);
      if (!DB.sociosPadron) DB.sociosPadron = {};
      DB.sociosPadron[fondoId] = Array.isArray(socios) ? socios : [];
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, { success: true, count: DB.sociosPadron[fondoId].length });
    }

    // -----------------------------------------------------------------------
    // MARKETING DIGITAL MULTI-AGENTE & CRM (MODO STAND-BY / BOTÓN DE LARGADA)
    // -----------------------------------------------------------------------
    if (pathname === '/api/marketing/state' && method === 'GET') {
      ensureMarketingDB(DB);
      const eventos = DB.marketingEventos || [];
      const leads = (DB.preinscripciones || []).map((p) => {
        const scoring = calcularLeadScoring(p, eventos);
        return { ...p, ...scoring };
      });
      return sendJson(res, 200, {
        config: DB.marketingConfig,
        campanas: DB.campanasMarketing,
        calendario: DB.calendarioMarketing || [],
        alertas: evaluarAlertasYProtocoloAB(DB),
        eventos,
        leads,
        personas: BUYER_PERSONAS,
        claimsPolicy: CLAIMS_POLICY
      });
    }

    if (pathname === '/api/marketing/toggle' && method === 'PUT') {
      ensureMarketingDB(DB);
      const body = await parseJsonBody(req);
      const activar = typeof body.activo === 'boolean' ? body.activo : !DB.marketingConfig.activo;
      DB.marketingConfig.activo = activar;
      DB.marketingConfig.modo = activar ? 'activo' : 'standby';
      if (activar && !DB.marketingConfig.fechaActivacion) {
        DB.marketingConfig.fechaActivacion = new Date().toISOString();
      }
      if (body.cacObjetivoUsd !== undefined) {
        DB.marketingConfig.cacObjetivoUsd = Number(body.cacObjetivoUsd) || 350;
      }
      if (body.cplObjetivoUsd !== undefined) {
        DB.marketingConfig.cplObjetivoUsd = Number(body.cplObjetivoUsd) || 18;
      }
      DB.marketingConfig.actualizadoEn = new Date().toISOString();
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, DB.marketingConfig);
    }

    if (pathname === '/api/marketing/campanas/generar' && method === 'POST') {
      ensureMarketingDB(DB);
      const brief = await parseJsonBody(req);
      const campana = await generarCampanaMultiAgente(DB, brief);
      saveDatabaseAtomic(DB);
      return sendJson(res, 201, campana);
    }

    if (pathname.startsWith('/api/marketing/campanas/') && method === 'PUT') {
      ensureMarketingDB(DB);
      const campanaId = decodeURIComponent(pathname.replace('/api/marketing/campanas/', ''));
      const body = await parseJsonBody(req);
      const idx = DB.campanasMarketing.findIndex((c) => c.id === campanaId);
      if (idx === -1) return sendJson(res, 404, { error: 'Campaña no encontrada' });
      const updated = {
        ...DB.campanasMarketing[idx],
        ...body,
        actualizadaEn: new Date().toISOString()
      };
      if (body.copiesPorCanal || body.hooksPorEtapa) {
        updated.compliance = evaluarComplianceArt1666(JSON.stringify({
          hooksPorEtapa: updated.hooksPorEtapa,
          copiesPorCanal: updated.copiesPorCanal,
          guionesVideo: updated.guionesVideo
        }));
      }
      DB.campanasMarketing[idx] = updated;
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, updated);
    }

    if (pathname.startsWith('/api/marketing/campanas/') && method === 'DELETE') {
      ensureMarketingDB(DB);
      const campanaId = decodeURIComponent(pathname.replace('/api/marketing/campanas/', ''));
      DB.campanasMarketing = DB.campanasMarketing.filter((c) => c.id !== campanaId);
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, { success: true });
    }

    if (pathname === '/api/marketing/eventos' && method === 'POST') {
      ensureMarketingDB(DB);
      if (!DB.marketingConfig.activo) {
        return sendJson(res, 200, { ignored: true, reason: 'standby' });
      }
      const body = await parseJsonBody(req);
      const evento = {
        id: `ev-${crypto.randomBytes(4).toString('hex')}`,
        tipo: body.tipo || 'visita',
        fondoId: body.fondoId || 'default',
        utmSource: body.utmSource || 'directo',
        utmMedium: body.utmMedium || '',
        utmCampaign: body.utmCampaign || '',
        fecha: new Date().toISOString()
      };
      DB.marketingEventos.unshift(evento);
      if (DB.marketingEventos.length > 1000) DB.marketingEventos = DB.marketingEventos.slice(0, 1000);
      saveDatabaseAtomic(DB);
      return sendJson(res, 201, evento);
    }

    if (pathname === '/api/marketing/integraciones' && method === 'PUT') {
      ensureMarketingDB(DB);
      const body = await parseJsonBody(req);
      DB.marketingConfig.integraciones = {
        ...DB.marketingConfig.integraciones,
        webhookUrl: String(body.webhookUrl || '').trim(),
        metaPixelId: String(body.metaPixelId || '').trim(),
        linkedinPartnerId: String(body.linkedinPartnerId || '').trim(),
        whatsappCloudEnabled: Boolean(body.whatsappCloudEnabled),
      };
      DB.marketingConfig.actualizadoEn = new Date().toISOString();
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, DB.marketingConfig);
    }

    if (pathname.startsWith('/api/marketing/calendario/generar/') && method === 'POST') {
      ensureMarketingDB(DB);
      const campanaId = decodeURIComponent(pathname.replace('/api/marketing/calendario/generar/', ''));
      const result = generarGrillaEditorialSemanal(DB, campanaId);
      if (result.error) return sendJson(res, 404, result);
      saveDatabaseAtomic(DB);
      return sendJson(res, 201, result);
    }

    if (pathname.startsWith('/api/marketing/calendario/') && method === 'PUT') {
      ensureMarketingDB(DB);
      const itemId = decodeURIComponent(pathname.replace('/api/marketing/calendario/', ''));
      const body = await parseJsonBody(req);
      const idx = DB.calendarioMarketing.findIndex((p) => p.id === itemId);
      if (idx === -1) return sendJson(res, 404, { error: 'Pieza editorial no encontrada' });
      DB.calendarioMarketing[idx] = { ...DB.calendarioMarketing[idx], ...body };
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, DB.calendarioMarketing[idx]);
    }

    if (pathname.startsWith('/api/marketing/campanas/') && pathname.endsWith('/despachar-webhook') && method === 'POST') {
      ensureMarketingDB(DB);
      const campanaId = decodeURIComponent(
        pathname.replace('/api/marketing/campanas/', '').replace('/despachar-webhook', '')
      );
      const result = await despacharWebhookCampana(DB, campanaId);
      if (result.error) return sendJson(res, 400, result);
      return sendJson(res, 200, result);
    }

    // -----------------------------------------------------------------------
    // MANDATOS INMOBILIARIOS (ARRIENDOS Y VENTAS / CORREDORES PARTNERS)
    // -----------------------------------------------------------------------
    if (pathname === '/api/mandatos-inmobiliarios' && method === 'GET') {
      const fondoId = url.searchParams.get('fondoId') || undefined;
      const socioId = url.searchParams.get('socioId') || undefined;
      const corredorEmail = url.searchParams.get('corredorEmail') || undefined;
      const disponiblesParaPartner = url.searchParams.get('disponiblesParaPartner') === 'true';
      const prevLen = Array.isArray(DB.mandatosInmobiliarios) ? DB.mandatosInmobiliarios.length : 0;
      const list = listarMandatos(DB, { fondoId, socioId, corredorEmail, disponiblesParaPartner });
      if ((DB.mandatosInmobiliarios?.length || 0) !== prevLen) {
        saveDatabaseAtomic(DB);
      }
      return sendJson(res, 200, list);
    }

    if (pathname === '/api/mandatos-inmobiliarios' && method === 'POST') {
      const body = await parseJsonBody(req);
      const result = crearOSolicitarMandato(DB, body);
      saveDatabaseAtomic(DB);
      if (result && result.id && result.estadoMandato !== 'cancelado_uso_personal' && body.corredorEmail) {
        const extraAdmins = Array.isArray(body.notificarAdminEmails) ? body.notificarAdminEmails : [];
        Promise.resolve()
          .then(async () => {
            await notificarCambioCuenta(DB, {
              usuarioEmail: body.corredorEmail,
              usuarioNombre: result.corredorNombre || body.corredorEmail,
              usuarioRol: 'inmobiliaria',
              destinatariosExtra: [result.corredorEmail, result.socioEmail, body.notificarSocioEmail, ...extraAdmins].filter(Boolean),
              accion: `Asignación de unidad ${result.socioUnidad} (${String(result.tipoGestion || 'arriendo').toUpperCase()})`,
              detalle: `Proyecto: ${result.fondoNombre} | Unidad: ${result.socioUnidad} | Tipo: ${String(result.tipoGestion || 'arriendo').toUpperCase()} | Comisión Partner: ${result.comisionPct || 3}% | Partner: ${result.corredorNombre || result.corredorEmail}`
            });
            saveDatabaseAtomic(DB);
          })
          .catch(() => {});
      }
      return sendJson(res, 201, result);
    }

    if (pathname.startsWith('/api/mandatos-inmobiliarios/') && pathname.endsWith('/elegir') && method === 'POST') {
      const mandatoId = decodeURIComponent(
        pathname.replace('/api/mandatos-inmobiliarios/', '').replace('/elegir', '')
      );
      const body = await parseJsonBody(req);
      const result = elegirUnidadPorPartner(DB, mandatoId, body);
      if (result.error) return sendJson(res, 404, result);
      saveDatabaseAtomic(DB);

      // Disparar automáticamente email a Admin y al Socio con todos los datos del Partner
      const adminEmails = Array.from(
        new Set(
          [
            process.env.ADMIN_EMAIL || 'qdoblea@gmail.com',
            ...(DB.usuarios || [])
              .filter((u) => u.role === 'admin' && u.email)
              .map((u) => String(u.email).trim().toLowerCase())
          ].filter(Boolean)
        )
      );
      const socioUser = (DB.usuarios || []).find(
        (u) => u.role === 'socio' && Number(u.socioId) === Number(result.socioId)
      );
      const socioEmail = String(result.socioEmail || socioUser?.email || '').trim().toLowerCase();
      const partnerEmail = String(result.corredorEmail || '').trim().toLowerCase();
      const extraAdmins = Array.isArray(body.notificarAdminEmails)
        ? body.notificarAdminEmails.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)
        : [];
      const destinatarios = Array.from(
        new Set([
          ...adminEmails,
          ...extraAdmins,
          ...(partnerEmail ? [partnerEmail] : []),
          ...(socioEmail ? [socioEmail] : [])
        ])
      );

      const smtpUser = process.env.SMTP_USER || REMITENTE_DEFAULT;
      const smtpPass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';
      const tipoLabel = result.tipoGestion === 'venta' ? 'VENTA' : 'ALQUILER';
      const asunto = `Inverfondo • Partner Inmobiliario eligió unidad ${result.socioUnidad} (${tipoLabel})`;
      const cuerpoTexto = [
        `El Partner Inmobiliario ha elegido la unidad para ofrecerla bajo mandato de ${tipoLabel}.`,
        ``,
        `Detalle de la Unidad:`,
        `- Proyecto: ${result.fondoNombre}`,
        `- Unidad: ${result.socioUnidad} (Socio: ${result.socioNombre})`,
        `- Tipo de mandato: ${tipoLabel}`,
        `- Comisión Partner Fiduciaria: ${result.comisionPct || 3}% del valor total de la unidad`,
        ``,
        `Datos completos del Partner Inmobiliaria (para contacto directo e inmediato):`,
        `- Partner / Inmobiliaria: ${result.corredorInmobiliaria || result.corredorNombre}`,
        `- Corredor responsable: ${result.corredorNombre}`,
        `- Email: ${result.corredorEmail || 'No informado'}`,
        `- Teléfono / WhatsApp: ${result.corredorTelefono || result.corredorWhatsapp || 'No informado'}`,
        `- Matrícula: ${result.corredorMatricula || 'No informada'}`,
        ``,
        `Nota: La Inmobiliaria negociará por separado los detalles comerciales directamente con el socio.`
      ].join('\n');

      let emailNotification = {
        destinatarios,
        enviado: false,
        estado: smtpPass ? 'pendiente' : 'pendiente_smtp',
        error: null
      };

      if (smtpPass && destinatarios.length > 0) {
        try {
          const nodemailer = require('nodemailer');
          const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: { user: smtpUser, pass: smtpPass }
          });
          await transporter.sendMail({
            from: `"Inverfondo • Red Partners" <${smtpUser}>`,
            to: destinatarios.join(', '),
            subject: asunto,
            text: cuerpoTexto
          });
          emailNotification.enviado = true;
          emailNotification.estado = 'enviado';
        } catch (err) {
          emailNotification.estado = 'error';
          emailNotification.error = err?.message || String(err);
        }
      }

      return sendJson(res, 200, { mandato: result, emailNotification });
    }

    if (pathname.startsWith('/api/mandatos-inmobiliarios/') && pathname.endsWith('/interesados') && method === 'POST') {
      const mandatoId = decodeURIComponent(
        pathname.replace('/api/mandatos-inmobiliarios/', '').replace('/interesados', '')
      );
      const body = await parseJsonBody(req);
      const result = registrarInteresadoMandato(DB, mandatoId, body);
      if (result.error) return sendJson(res, 404, result);
      saveDatabaseAtomic(DB);
      return sendJson(res, 201, result);
    }

    if (pathname.startsWith('/api/mandatos-inmobiliarios/') && method === 'PUT') {
      const mandatoId = decodeURIComponent(pathname.replace('/api/mandatos-inmobiliarios/', ''));
      const body = await parseJsonBody(req);
      const prev = (DB.mandatosInmobiliarios || []).find((m) => m.id === mandatoId);
      const result = actualizarMandato(DB, mandatoId, body);
      if (result.error) return sendJson(res, 404, result);
      saveDatabaseAtomic(DB);

      // Disparar automáticamente email a la Inmobiliaria (corredorEmail), al Admin y al Socio si corresponde
      const partnerEmail = String(result.corredorEmail || prev?.corredorEmail || '').trim().toLowerCase();
      const extraAdmins = Array.isArray(body.notificarAdminEmails) ? body.notificarAdminEmails : [];
      Promise.resolve()
        .then(async () => {
          await notificarCambioCuenta(DB, {
            usuarioEmail: partnerEmail || result.socioEmail || process.env.ADMIN_EMAIL || 'qdoblea@gmail.com',
            usuarioNombre: result.corredorNombre || 'Administración Fiduciaria',
            usuarioRol: partnerEmail ? 'inmobiliaria' : 'admin',
            destinatariosExtra: [partnerEmail, result.socioEmail, body.notificarSocioEmail, ...extraAdmins].filter(Boolean),
            accion: partnerEmail
              ? `Asignación / cambio en unidad ${result.socioUnidad} (${String(result.tipoGestion || 'arriendo').toUpperCase()})`
              : `Actualización de mandato en unidad ${result.socioUnidad}`,
            detalle: [
              `Proyecto: ${result.fondoNombre}`,
              `Unidad: ${result.socioUnidad} (Socio: ${result.socioNombre})`,
              `Tipo de mandato: ${String(result.tipoGestion || 'arriendo').toUpperCase()}`,
              `Estado comercial: ${String(result.estadoComercial || 'disponible').toUpperCase()}`,
              `Valor objetivo: USD ${Number(result.precioObjetivoUsd || 0).toLocaleString('es-AR')}`,
              `Comisión Partner: ${result.comisionPct || 3}%`,
              `Partner asignado: ${result.corredorNombre ? `${result.corredorNombre} (${partnerEmail || 'sin email'})` : 'Sin Partner (disponible)'}`
            ].join(' | ')
          });
          saveDatabaseAtomic(DB);
        })
        .catch(() => {});

      return sendJson(res, 200, result);
    }

    // -----------------------------------------------------------------------
    // NOTIFICACIONES AUTOMÁTICAS POR CAMBIO EN CUENTA (USUARIO + ADMIN)
    // -----------------------------------------------------------------------
    if (pathname === '/api/notificaciones/cambio-cuenta' && method === 'POST') {
      const body = await parseJsonBody(req);
      // Despacho en segundo plano para mantener guardado instantáneo
      Promise.resolve()
        .then(async () => {
          await notificarCambioCuenta(DB, body);
          saveDatabaseAtomic(DB);
        })
        .catch(() => {});
      return sendJson(res, 202, { ok: true, queued: true });
    }

    if (pathname === '/api/notificaciones/historial' && method === 'GET') {
      return sendJson(res, 200, DB.historialNotificaciones || []);
    }

    // -----------------------------------------------------------------------
    // PARTICIPACIONES FRACCIONADAS ("INVERTÍ EN m²")
    // -----------------------------------------------------------------------
    if (pathname === '/api/participaciones' && method === 'GET') {
      const obraId = url.searchParams.get('obraId') || undefined;
      const unidadCodigo = url.searchParams.get('unidadCodigo') || undefined;
      const socioId = url.searchParams.get('socioId') || undefined;
      const items = listarParticipaciones(DB, { obraId, unidadCodigo, socioId });
      const ocupacion =
        obraId && unidadCodigo ? calcularOcupacionUnidad(DB, obraId, unidadCodigo) : null;
      return sendJson(res, 200, { items, ocupacion });
    }

    if (pathname === '/api/participaciones' && method === 'POST') {
      const body = await parseJsonBody(req);
      const resultado = crearParticipacion(DB, body);
      if (resultado.ok) {
        saveDatabaseAtomic(DB);
      }
      return sendJson(res, resultado.statusCode || (resultado.ok ? 201 : 400), resultado);
    }

    // -----------------------------------------------------------------------
    // AGENTE SINCRONIZADOR DE CONOCIMIENTO DEL CHATBOT IA
    // -----------------------------------------------------------------------
    if (pathname === '/api/chatbot/knowledge' && method === 'GET') {
      const base = generarConocimientoChatbot(path.resolve(__dirname, '..'));
      const obrasVivas = (Array.isArray(DB.fondos) ? DB.fondos : [])
        .filter((f) => f && f.estadoPlan !== 'simulacion')
        .map((f) => ({
          id: f.id,
          nombre: f.nombre,
          estadoPlan: f.estadoPlan || 'activo',
          costoDepto: f.params?.costoDepto || 75000,
          cantidadCuotas: f.params?.cantidadCuotas || 36,
          cantidadDeptos: f.params?.cantidadDeptos || 10,
          direccion: f.datosTecnicos?.direccionObra || ''
        }));
      return sendJson(res, 200, {
        ...base,
        obrasVivas,
        notasComerciales: Array.isArray(DB.chatbotNotas) ? DB.chatbotNotas : []
      });
    }

    if (pathname === '/api/chatbot/sync' && method === 'POST') {
      const body = await parseJsonBody(req);
      if (Array.isArray(body?.notasComerciales)) {
        DB.chatbotNotas = body.notasComerciales.map((n) => String(n || '').trim()).filter(Boolean);
        saveDatabaseAtomic(DB);
      }
      const { knowledge } = writeKnowledgeFile(path.resolve(__dirname, '..'));
      return sendJson(res, 200, {
        ok: true,
        syncedAt: knowledge.syncedAt,
        capacidades: knowledge.capacidadesActivas.length,
        googleMeet: knowledge.enlacesOficiales.googleMeet
      });
    }

    if ((pathname === '/api/send-dossier' || pathname === '/api/dossier/enviar-email') && method === 'POST') {
      const body = await parseJsonBody(req);
      const clientIp =
        String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'global')
          .split(',')[0]
          .trim() || 'global';
      const resultado = await enviarDossierPorEmail(body, null, DB, clientIp);
      if (resultado.ok && !resultado.spamFiltered) {
        saveDatabaseAtomic(DB);
      }
      return sendJson(res, resultado.statusCode || (resultado.ok ? 200 : 400), resultado);
    }

    // -----------------------------------------------------------------------
    // ALERTAS AUTOMÁTICAS Y RECORDATORIOS POR EMAIL (gestion.inverfondo@gmail.com)
    // -----------------------------------------------------------------------
    if (pathname === '/api/alertas' && method === 'GET') {
      const smtpConfigurado = Boolean(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD);
      return sendJson(res, 200, {
        remitente: process.env.SMTP_USER || REMITENTE_DEFAULT,
        smtpConfigurado,
        alertas: DB.alertasEnviadas || []
      });
    }

    if (pathname === '/api/alertas/ejecutar' && method === 'POST') {
      const body = await parseJsonBody(req);
      const resultado = await evaluarYEnviarAlertas(DB, {
        hoyIso: body?.hoyIso
      });
      if (resultado.generadas > 0) {
        saveDatabaseAtomic(DB);
      }
      return sendJson(res, 200, resultado);
    }

    if (pathname === '/api/alertas/enviar-manual' && method === 'POST') {
      const { fondoId, fondoNombre, socioId, socioNombre, socioEmail, nroCuota, fechaVencimiento, tipo = 'cuota_vencida', forzarReenvio = false } =
        await parseJsonBody(req);

      if (!DB.alertasEnviadas) DB.alertasEnviadas = [];

      // Protección anti-duplicados: si ya se envió un email exitoso en las últimas 24 hs para esta cuota y socio, evitar reenvío accidental
      if (!forzarReenvio) {
        const hace24h = Date.now() - 24 * 60 * 60 * 1000;
        const reciente = DB.alertasEnviadas.find(
          (a) =>
            a.estadoEmail === 'enviado' &&
            a.fondoId === (fondoId || 'default') &&
            Number(a.socioId) === Number(socioId) &&
            Number(a.nroCuota) === Number(nroCuota || 1) &&
            new Date(a.fechaEnvio).getTime() >= hace24h
        );
        if (reciente) {
          return sendJson(res, 200, { ...reciente, alreadySent: true });
        }
      }

      const texto =
        tipo === 'previo_10_dias'
          ? construirTextoPrevio10Dias(socioNombre || 'Socio', fondoNombre || 'Inverfondo', fechaVencimiento || '', nroCuota)
          : construirTextoCuotaVencida(socioNombre || 'Socio', fondoNombre || 'Inverfondo', nroCuota, fechaVencimiento || '');
      const asunto =
        tipo === 'previo_10_dias'
          ? `Recordatorio de Vencimiento Cuota #${nroCuota || 1} - ${fondoNombre || 'Inverfondo'}`
          : `AVISO DE CUOTA VENCIDA #${nroCuota || 1} - ${fondoNombre || 'Inverfondo'}`;

      const nodemailer = require('nodemailer');
      const user = process.env.SMTP_USER || REMITENTE_DEFAULT;
      const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';
      let estadoEmail = 'pendiente_smtp';
      let errorEmail = null;
      let messageId = null;
      if (pass && socioEmail) {
        try {
          const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
          const info = await transporter.sendMail({
            from: `"Inverfondo - Gestión Fiduciaria" <${user}>`,
            to: socioEmail,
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
        id: `alerta-manual-${Date.now()}`,
        tipo,
        fondoId: fondoId || 'default',
        fondoNombre: fondoNombre || 'Inverfondo',
        socioId,
        socioNombre: socioNombre || 'Socio',
        socioEmail: socioEmail || '',
        nroCuota: Number(nroCuota) || 1,
        fechaVencimiento: fechaVencimiento || '',
        asunto,
        texto,
        estadoEmail,
        errorEmail,
        messageId,
        fechaEnvio: new Date().toISOString()
      };
      DB.alertasEnviadas.unshift(registro);
      saveDatabaseAtomic(DB);
      return sendJson(res, 200, registro);
    }

    // -----------------------------------------------------------------------
    // BACKUP DESCARGABLE (ADMIN)
    // -----------------------------------------------------------------------
    if (pathname === '/api/backup' && method === 'GET') {
      return sendJson(res, 200, DB);
    }

    // 404 Not Found
    return sendJson(res, 404, { error: 'Ruta no encontrada', path: pathname });
  } catch (err) {
    console.error('Error interno del servidor:', err);
    return sendJson(res, 500, { error: 'Error interno del servidor', message: err.message });
  }
});

// Iniciar servidor y programador automático de alertas (cada 30 min, cubriendo 00:00 hs)
server.listen(PORT, '0.0.0.0', () => {
  console.log(`====================================================`);
  console.log(`🚀 INVERFONDO - SERVIDOR CENTRAL ACTIVO EN PUERTO ${PORT}`);
  console.log(`📁 Base de datos local: ${DB_FILE}`);
  console.log(`🌐 Health check: http://localhost:${PORT}/api/health`);
  console.log(`====================================================`);

  const correrAlertasProgramadas = async () => {
    try {
      const res = await evaluarYEnviarAlertas(DB);
      if (res.generadas > 0) {
        saveDatabaseAtomic(DB);
        console.log(`📧 Alertas automáticas generadas (${res.hoyIso}): ${res.generadas} (Enviadas por email: ${res.enviadasEmail})`);
      }
    } catch (err) {
      console.error('Error en programador de alertas:', err);
    }
  };

  // Disparo puntual exacto a las 00:00:05 hs (hora Argentina UTC-3) cada día
  const programarMedianocheArgentina = () => {
    const ahora = new Date();
    const argMs = ahora.getTime() - 3 * 60 * 60 * 1000;
    const argDate = new Date(argMs);
    const sigMedianocheArgUtcMs =
      Date.UTC(argDate.getUTCFullYear(), argDate.getUTCMonth(), argDate.getUTCDate() + 1, 0, 0, 5) +
      3 * 60 * 60 * 1000;
    const delayMs = Math.max(5000, sigMedianocheArgUtcMs - ahora.getTime());

    setTimeout(async () => {
      await correrAlertasProgramadas();
      programarMedianocheArgentina();
    }, delayMs);
  };

  setTimeout(correrAlertasProgramadas, 5000);
  programarMedianocheArgentina();
  setInterval(correrAlertasProgramadas, 15 * 60 * 1000);
});
