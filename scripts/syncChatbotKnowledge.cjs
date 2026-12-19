const fs = require('node:fs');
const path = require('node:path');

function readSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function extractMatch(content, regex, fallback = '') {
  const m = content.match(regex);
  return m && m[1] ? m[1].trim() : fallback;
}

/**
 * Agente Sincronizador de Conocimiento IA de Inverfondo.
 * Escanea el código fuente real del proyecto para extraer enlaces oficiales,
 * módulos activos y capacidades vigentes, evitando que el chatbot quede desactualizado.
 */
function generarConocimientoChatbot(rootDir = path.resolve(__dirname, '..')) {
  const preinscripcionTs = readSafe(path.join(rootDir, 'src', 'types', 'preinscripcion.ts'));
  const landingTsx = readSafe(path.join(rootDir, 'src', 'components', 'LandingPage.tsx'));
  const dossierPageTsx = readSafe(path.join(rootDir, 'src', 'components', 'DossierInversoresPage.tsx'));
  const dossierEmailModalTsx = readSafe(path.join(rootDir, 'src', 'components', 'DossierEmailModal.tsx'));
  const portalInmoTsx = readSafe(path.join(rootDir, 'src', 'components', 'PortalInmobiliaria.tsx'));
  const socioTypesTs = readSafe(path.join(rootDir, 'src', 'types', 'socio.ts'));
  const serverIndexCjs = readSafe(path.join(rootDir, 'server', 'index.cjs'));

  const googleMeetUrl = extractMatch(
    preinscripcionTs,
    /GOOGLE_CALENDAR_MEETING_URL\s*=\s*['"]([^'"]+)['"]/,
    'https://calendar.app.google/RK4A7AcDY8dNk8ht8'
  );
  const whatsappRaw = extractMatch(
    preinscripcionTs,
    /WHATSAPP_RAW_NUMBER\s*=\s*['"]([^'"]+)['"]/,
    '5492644732944'
  );
  const infolegUrl = extractMatch(
    landingTsx,
    /href="(https:\/\/servicios\.infoleg\.gob\.ar[^"]+)"/,
    'https://servicios.infoleg.gob.ar/infolegInternet/anexos/235000-239999/235975/norma.htm'
  );

  const capacidades = [
    {
      id: 'simulador',
      nombre: 'Simulador Financiero Paso a Paso',
      activo: true,
      detalle: 'Modela anticipo desde USD 10.000, cuota mensual al costo, posesión estimada y comparación contra crédito UVA.'
    },
    {
      id: 'dossier_inversores',
      nombre: 'Dossier Ejecutivo para Inversores (/dossier)',
      activo: dossierPageTsx.length > 0,
      detalle:
        'Vista interactiva de 10 secciones, descarga/impresión en PDF (Light Mode) y envío directo por WhatsApp, Email (/api/send-dossier) o enlace.'
    },
    {
      id: 'dossier_email_directo',
      nombre: 'Envío de Dossier por Email desde Servidor',
      activo: dossierEmailModalTsx.length > 0 && serverIndexCjs.includes('/api/send-dossier'),
      detalle: 'Permite enviar el Dossier HTML oficial con CTA y link a videollamada directamente desde el servidor.'
    },
    {
      id: 'partner_inmobiliarias',
      nombre: 'Portal Partner de Inmobiliarias (Mandato 3%)',
      activo: portalInmoTsx.length > 0,
      detalle: 'Los socios pueden otorgar mandato de alquiler o venta (3% de comisión) a inmobiliarias adheridas desde su Portal.'
    },
    {
      id: 'datos_fiscales_arca',
      nombre: 'Ficha Fiscal del Socio para ARCA',
      activo: socioTypesTs.includes('condicionIva') && socioTypesTs.includes('cuitCuil'),
      detalle: 'Registra condición frente al IVA, CUIT/CUIL y Razón Social en la ficha de cada socio para facturación electrónica.'
    },
    {
      id: 'recibos_y_alertas',
      nombre: 'Recibos Provisorios PDF, Facturación y Alertas Email',
      activo: serverIndexCjs.includes('/api/recibos') && serverIndexCjs.includes('/api/alertas/ejecutar'),
      detalle: 'Emite recibo provisorio automático por cada pago, envía factura oficial al adjuntarse y dispara avisos 10 días antes del vencimiento.'
    }
  ];

  return {
    version: '2.0',
    syncedAt: new Date().toISOString(),
    enlacesOficiales: {
      web: 'https://inverfondo.com',
      dossier: 'https://inverfondo.com/dossier',
      googleMeet: googleMeetUrl,
      infolegArt1666: infolegUrl,
      whatsappNumero: whatsappRaw,
      emailSoporte: 'gestion.inverfondo@gmail.com'
    },
    capacidadesActivas: capacidades.filter((c) => c.activo),
    novedadesRecientes: [
      'Encuadre comercial obligatorio: Fideicomiso Inmobiliario de Administración y Construcción al Costo (Arts. 1666 a 1707 CCyCN) con asignación directa de unidad. Prohibido usar ahorro previo, sorteo o licitación.',
      'Liquidez y flexibilidad: cesión de participación con ganancia (con o sin posesión) pactando libremente el precio; venta o alquiler anticipado post-adjudicación; renta post-posesión para bajar cuotas restantes.',
      'Confianza: Patrimonio Separado (Arts. 1685–1686 CCyCN), Fondo de Reserva de Liquidez y Asambleas presenciales o por videoconferencia.',
      'Dossier Ejecutivo para Inversores disponible en /dossier con 10 secciones, descarga en PDF y envío directo por Email y WhatsApp.',
      `Agendamiento de videollamadas de 15 minutos por Google Meet actualizado a ${googleMeetUrl}.`,
      `Enlace directo al texto oficial del Código Civil y Comercial (Art. 1666 CCCN) en InfoLEG: ${infolegUrl}.`,
      'Portal Partner para Inmobiliarias con gestión de mandatos de venta y alquiler (3% de comisión).',
      'Ficha de socios preparada con Datos Fiscales ARCA (Condición frente al IVA, CUIT/CUIL y Razón Social).'
    ]
  };
}

function writeKnowledgeFile(rootDir = path.resolve(__dirname, '..')) {
  const knowledge = generarConocimientoChatbot(rootDir);
  const outPath = path.join(rootDir, 'src', 'data', 'chatbotKnowledge.generated.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(knowledge, null, 2) + '\n', 'utf8');
  return { outPath, knowledge };
}

if (require.main === module) {
  const { outPath, knowledge } = writeKnowledgeFile();
  console.log(
    `[syncChatbotKnowledge] Base IA sincronizada en ${outPath} (${knowledge.capacidadesActivas.length} capacidades, Meet: ${knowledge.enlacesOficiales.googleMeet})`
  );
}

module.exports = {
  generarConocimientoChatbot,
  writeKnowledgeFile
};
