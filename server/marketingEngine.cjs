/**
 * INVERFONDO - MOTOR MULTI-AGENTE DE MARKETING & CAPTACIÓN DE PROSPECTOS
 * Arquitectura: 1 Agente Gerente (CMO + Compliance Art. 1666 CCCN) + 3 Subagentes:
 *   1) Estratega & Copywriter (Segmentos, Hooks A/B, UTMs, Copies por canal)
 *   2) Creativo & Guionista (Guiones Reels/TikTok, Carruseles, Prueba Social)
 *   3) Analista CRM & Nurturing (Lead Scoring, Embudo CAC, Secuencia WhatsApp 4 toques)
 *
 * Por defecto opera en modo STAND-BY hasta que el Administrador active el "Botón de Largada".
 */

const crypto = require('node:crypto');

const DEFAULT_MARKETING_CONFIG = {
  activo: false,
  modo: 'standby', // 'standby' | 'activo'
  fechaActivacion: null,
  cacObjetivoUsd: 350,
  cplObjetivoUsd: 18,
  actualizadoEn: null,
  integraciones: {
    webhookUrl: '',
    metaPixelId: '',
    linkedinPartnerId: '',
    whatsappCloudEnabled: false,
  },
};

const BUYER_PERSONAS = [
  {
    id: 'ahorrista_usd',
    nombre: 'Ahorrista en USD',
    perfil: '30–55 años con USD 10.000–30.000 inmovilizados',
    nivelIntencion: 'Alta',
    dolor: 'Pérdida de poder adquisitivo y desconfianza en instrumentos bancarios',
    objecionPrincipal: 'Miedo a "estafa en pozo" o demoras de entrega',
    canalesIdeales: ['linkedin', 'instagram', 'facebook', 'whatsapp'],
    hookGanador: 'Convertí tus dólares quietos en m² reales al costo, con avance certificado en portal.',
  },
  {
    id: 'joven_profesional',
    nombre: 'Joven Profesional',
    perfil: '25–38 años con ingresos estables que hoy alquila',
    nivelIntencion: 'Media-Alta (Alta urgencia)',
    dolor: 'Imposibilidad de acceder a crédito hipotecario tradicional',
    objecionPrincipal: 'Capacidad de anticipo inicial acotada',
    canalesIdeales: ['tiktok', 'instagram', 'whatsapp'],
    hookGanador: 'Dejá de pagar alquiler sin retorno: sumate al fideicomiso al costo sin interés bancario.',
  },
  {
    id: 'inversor_patrimonial',
    nombre: 'Inversor Patrimonial',
    perfil: 'Empresarios, médicos, gerentes y profesionales independientes',
    nivelIntencion: 'Alta',
    dolor: 'Falta de trazabilidad y transparencia en desarrollos tradicionales',
    objecionPrincipal: 'Exige respaldo jurídico real y auditoría de costos',
    canalesIdeales: ['linkedin', 'whatsapp'],
    hookGanador: 'Fideicomiso Art. 1666 CCCN: patrimonio separado, auditoría técnica y costo real.',
  },
  {
    id: 'compra_familiar',
    nombre: 'Compra Familiar Planificada',
    perfil: 'Parejas/familias planificando vivienda o renta a 24–36 meses',
    nivelIntencion: 'Media',
    dolor: 'Incertidumbre sobre calidad constructiva y plazos',
    objecionPrincipal: 'Necesita ver avance físico real de obra antes de decidir',
    canalesIdeales: ['facebook', 'instagram', 'whatsapp'],
    hookGanador: 'Seguí el avance certificado de tu unidad mes a mes con fotos y recibos oficiales.',
  },
  {
    id: 'lookalike_retargeting',
    nombre: 'Retargeting / Lookalike Alta Intención',
    perfil: 'Usuarios que ya usaron el Simulador o consultaron obras similares',
    nivelIntencion: 'Muy Alta',
    dolor: 'Duda final entre simular y enviar la preinscripción',
    objecionPrincipal: 'Necesita prueba social concreta y contacto humano rápido',
    canalesIdeales: ['facebook', 'instagram', 'whatsapp'],
    hookGanador: 'Tu simulación sigue disponible: mirá el avance real de obra y reservá tu entrevista.',
  },
];

const CLAIMS_POLICY = {
  prohibidos: [
    'rentabilidad garantizada',
    'retorno asegurado',
    'ganancia fija',
    'sin riesgo',
    'riesgo cero',
    'entrega garantizada',
    'duplicá tu dinero',
    'duplica tu dinero',
    '100% seguro',
  ],
  recomendados: [
    'Fideicomiso inmobiliario al costo (Art. 1666 CCCN)',
    'Patrimonio fiduciario separado y auditado',
    'Seguimiento mensual de avance físico de obra',
    'Simulación orientativa sin interés bancario',
    'Recibos provisorios y facturación legal del fideicomiso',
  ],
};

function ensureMarketingDB(DB) {
  if (!DB.marketingConfig) {
    DB.marketingConfig = { ...DEFAULT_MARKETING_CONFIG, integraciones: { ...DEFAULT_MARKETING_CONFIG.integraciones } };
  }
  if (!DB.marketingConfig.integraciones) {
    DB.marketingConfig.integraciones = { ...DEFAULT_MARKETING_CONFIG.integraciones };
  }
  if (!Array.isArray(DB.campanasMarketing)) {
    DB.campanasMarketing = [];
  }
  if (!Array.isArray(DB.marketingEventos)) {
    DB.marketingEventos = [];
  }
  if (!Array.isArray(DB.calendarioMarketing)) {
    DB.calendarioMarketing = [];
  }
  return DB;
}

function evaluarComplianceArt1666(texto) {
  const lower = String(texto || '').toLowerCase();
  const hallazgos = CLAIMS_POLICY.prohibidos.filter((phrase) => lower.includes(phrase));
  const tieneMencionLegal =
    lower.includes('1666') || lower.includes('fideicomiso') || lower.includes('al costo');

  let scoreRiesgo = hallazgos.length * 35;
  if (!tieneMencionLegal) scoreRiesgo += 15;
  scoreRiesgo = Math.min(100, scoreRiesgo);

  const nivel = hallazgos.length > 0 ? 'rechazado' : scoreRiesgo > 20 ? 'advertencia' : 'aprobado';
  const alertas = [];
  if (hallazgos.length > 0) {
    alertas.push(`Claims prohibidos detectados: ${hallazgos.join(', ')}`);
  }
  if (!tieneMencionLegal) {
    alertas.push('Se recomienda incluir referencia explícita a Fideicomiso al Costo / Art. 1666 CCCN.');
  }

  return {
    scoreRiesgo,
    nivel,
    hallazgos,
    alertas,
  };
}

function buildUtmLink(baseUrl, { fondoId, source, medium, campaignSlug, content }) {
  const cleanBase = (baseUrl || 'https://inverfondo.com').replace(/\/$/, '');
  const params = new URLSearchParams({
    fondo: fondoId || 'default',
    utm_source: source,
    utm_medium: medium || 'paid_social',
    utm_campaign: campaignSlug,
    ...(content ? { utm_content: content } : {}),
  });
  return `${cleanBase}/?${params.toString()}`;
}

function buildDeterministicPack(brief, persona) {
  const obra = brief.fondoNombre || 'Obra Fiduciaria Inverfondo';
  const slug = (brief.nombre || `camp-${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);

  const linkBase = brief.baseUrl || 'https://inverfondo.com';
  const utms = {
    linkedin: buildUtmLink(linkBase, { fondoId: brief.fondoId, source: 'linkedin', medium: 'paid_social', campaignSlug: slug, content: persona.id }),
    instagram: buildUtmLink(linkBase, { fondoId: brief.fondoId, source: 'instagram', medium: 'paid_social', campaignSlug: slug, content: persona.id }),
    tiktok: buildUtmLink(linkBase, { fondoId: brief.fondoId, source: 'tiktok', medium: 'short_video', campaignSlug: slug, content: persona.id }),
    facebook: buildUtmLink(linkBase, { fondoId: brief.fondoId, source: 'facebook', medium: 'retargeting', campaignSlug: slug, content: persona.id }),
    whatsapp: buildUtmLink(linkBase, { fondoId: brief.fondoId, source: 'whatsapp', medium: 'direct_nurturing', campaignSlug: slug, content: persona.id }),
  };

  const hooksPorEtapa = {
    awareness: [
      `¿Tenés ahorros en USD quietos? Conocé cómo funciona el fideicomiso al costo en ${obra}.`,
      `Mito vs. Realidad: por qué un fideicomiso Art. 1666 CCCN no es lo mismo que un pozo tradicional.`,
    ],
    consideracion: [
      `Mirá el avance físico certificado de ${obra} y simulá tus cuotas en 30 segundos.`,
      `Objeción resuelta: "${persona.objecionPrincipal}" → transparencia documental en tu portal.`,
    ],
    decision: [
      `Simulación lista para ${obra}: agendá una recorrida de obra o reunión de 15 min por WhatsApp.`,
      `Cupos de adhesión vigentes en ${obra} (Fideicomiso al costo, sin interés bancario).`,
    ],
  };

  const copiesPorCanal = {
    linkedin: {
      titular: `${obra} • Fideicomiso Inmobiliario al Costo (Art. 1666 CCCN)`,
      varianteA: `Para quienes buscan resguardar capital en ladrillos con trazabilidad: ${obra} opera bajo Fideicomiso al Costo (Art. 1666 CCCN), con patrimonio separado, seguimiento de obra y simulador financiero abierto.\n\nSimulá tu plan en 30 segundos: ${utms.linkedin}`,
      varianteB: `¿Evaluando alternativas reales frente a la inflación en USD? Analizá el flujo de cuotas al costo de ${obra} sin interés bancario y revisá la documentación fiduciaria online.\n\nAccedé al simulador: ${utms.linkedin}`,
      formatoRecomendado: 'Document Ad (Carrusel PDF 5 slides) + Conversation Ad al Simulador',
      kpiPrincipal: 'Costo por Simulación Iniciada',
    },
    instagram: {
      titular: `Tu unidad al costo en ${obra}`,
      varianteA: `Dejá de mirar precios imposibles. En ${obra} entrás al costo bajo fideicomiso Art. 1666 CCCN y seguís el avance real de tu departamento desde el celular.\n\nProbá el simulador en el link: ${utms.instagram}`,
      varianteB: `Render vs. Obra Real en ${obra}. Así avanzamos mes a mes con control técnico certificado. ¿Querés ver cuánto te quedaría la cuota? Simulalo acá: ${utms.instagram}`,
      formatoRecomendado: '4 Reels/semana (avance + objeciones) + Stories diarias con encuesta',
      kpiPrincipal: 'Tasa Simulación -> Preinscripción',
    },
    tiktok: {
      titular: `POV: Descubrís cómo entrar a ${obra} al costo`,
      varianteA: `¿Sabías que podés participar en ${obra} pagando al costo real de construcción y sin banco? Te muestro el simulador en 20 segundos 👇 ${utms.tiktok}`,
      varianteB: `3 miedos típicos antes de entrar a un fideicomiso (y cómo los auditamos en ${obra}). Link al simulador en bio: ${utms.tiktok}`,
      formatoRecomendado: 'POV vertical 30s con texto grande en los primeros 2 segundos',
      kpiPrincipal: 'Retención 3s + Clics al Simulador',
    },
    facebook: {
      titular: `Plan al Costo en ${obra} • Simulador Online`,
      varianteA: `¿Simulaste tu plan en ${obra} y te quedaron dudas sobre el anticipo o las cuotas? Revisá las fotos actuales de obra y completá tu preinscripción sin compromiso: ${utms.facebook}`,
      varianteB: `Oportunidad para ${persona.nombre}: ${obra} bajo Fideicomiso Art. 1666 CCCN. Calculá tu cuota mensual ahora: ${utms.facebook}`,
      formatoRecomendado: 'Retargeting a visitantes del Simulador + Lookalike de preinscritos',
      kpiPrincipal: 'Costo por Preinscripción',
    },
    whatsapp: {
      toque1Inmediato: `Hola {{nombre}}, gracias por consultar sobre *${obra}* (Fideicomiso al Costo Art. 1666 CCCN). Te dejo el acceso directo a tu simulador personalizado: ${utms.whatsapp} ¿Querés que revisemos juntos el anticipo y las cuotas?`,
      toque2_24h: `Hola {{nombre}}, te comparto una actualización real del avance de obra de *${obra}*. Cada aporte queda respaldado con recibo provisorio inmediato y factura oficial del fideicomiso. ¿Pudiste ver el flujo de cuotas?`,
      toque3_72h: `Hola {{nombre}}, si querés despejar dudas sobre "${persona.objecionPrincipal}", podemos hacer una llamada breve de 15 min o coordinar una recorrida de obra en *${obra}*. ¿Qué día te queda más cómodo?`,
      toque4Reactivacion7d: `Hola {{nombre}}, seguimos avanzando con *${obra}*. Si todavía estás evaluando opciones para tus ahorros, te reservo un lugar en la próxima presentación de avance técnico. Avisame si te envío el acceso.`,
    },
  };

  const guionesVideo = [
    {
      canal: 'TikTok / IG Reels',
      duracion: '35 seg',
      titulo: `Desarmando objeción: ${persona.objecionPrincipal}`,
      escenas: [
        { segundo: '0-2s', visual: 'Plano obra real + texto gigante', textoPantalla: '¿Miedo a entrar al pozo?', audio: 'Si te frena el miedo a que la obra no avance, mirá esto.' },
        { segundo: '3-15s', visual: 'Captura del Portal Socio + fotos avance', textoPantalla: 'Fideicomiso Art. 1666 CCCN', audio: `En ${obra} cada cuota va al costo real de construcción y ves el avance certificado en tu portal.` },
        { segundo: '16-28s', visual: 'Pantalla del Simulador en móvil', textoPantalla: 'Simulá en 30 seg', audio: 'Entrás al simulador, elegís tu anticipo y ves exactamente cada cuota.' },
        { segundo: '29-35s', visual: 'CTA final con flecha al link', textoPantalla: 'Link en bio / Comentá CUOTAS', audio: 'Hacé tu simulación gratis ahora.' },
      ],
    },
  ];

  const allText = JSON.stringify({ hooksPorEtapa, copiesPorCanal, guionesVideo });
  const compliance = evaluarComplianceArt1666(allText);

  return {
    resumenGerente: `Campaña estructurada para ${obra} orientada al segmento "${persona.nombre}" (Intención ${persona.nivelIntencion}). Foco en derribar "${persona.objecionPrincipal}" mediante transparencia Art. 1666 CCCN y derivación directa al Simulador.`,
    hooksPorEtapa,
    utms,
    copiesPorCanal,
    guionesVideo,
    compliance,
    unitEconomicsSugerido: {
      presupuestoMensualUsd: Number(brief.presupuestoUsd) || 600,
      cacObjetivoUsd: Number(brief.cacObjetivoUsd) || 350,
      simulacionesEstimadas: Math.round(((Number(brief.presupuestoUsd) || 600) / 4.5)),
      preinscripcionesEstimadas: Math.round(((Number(brief.presupuestoUsd) || 600) / 28)),
    },
  };
}

async function tryGeminiRefinement(brief, persona, basePack) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
  if (!apiKey || typeof fetch !== 'function') {
    return null;
  }
  try {
    const prompt = `Sos el Agente Gerente (CMO) de Inverfondo (Fideicomiso Inmobiliario al Costo, Art. 1666 CCCN en Argentina).
Generá un resumen ejecutivo breve (máx 3 oraciones) y 2 hooks adicionales de alto impacto para:
- Obra: ${brief.fondoNombre}
- Objetivo: ${brief.objetivo}
- Segmento: ${persona.nombre} (${persona.perfil})
- Objeción principal: ${persona.objecionPrincipal}
REGLA LEGAL ESTRICTA: Nunca prometas rentabilidad garantizada, entrega garantizada ni riesgo cero.
Respondé SOLO JSON válido: {"resumenGerente":"...","hooksExtra":["...","..."]}`;

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    if (parsed.resumenGerente) basePack.resumenGerente = parsed.resumenGerente;
    if (Array.isArray(parsed.hooksExtra) && parsed.hooksExtra.length > 0) {
      basePack.hooksPorEtapa.awareness.push(...parsed.hooksExtra.slice(0, 2));
    }
    basePack.compliance = evaluarComplianceArt1666(JSON.stringify(basePack));
    return true;
  } catch {
    return null;
  }
}

async function generarCampanaMultiAgente(DB, brief = {}, options = {}) {
  ensureMarketingDB(DB);
  const persona =
    BUYER_PERSONAS.find((p) => p.id === brief.personaId) || BUYER_PERSONAS[0];
  const pack = buildDeterministicPack(brief, persona);

  let motorUsado = 'multiagente_deterministico';
  if (!options.skipRemoteAi) {
    const refined = await tryGeminiRefinement(brief, persona, pack);
    if (refined) motorUsado = 'multiagente_gemini_hibrido';
  }

  const now = new Date().toISOString();
  const campana = {
    id: `mkt-${crypto.randomBytes(4).toString('hex')}`,
    nombre: brief.nombre || `Campaña ${brief.fondoNombre || 'Obra'} (${persona.nombre})`,
    fondoId: brief.fondoId || 'default',
    fondoNombre: brief.fondoNombre || 'Obra Fiduciaria',
    objetivo: brief.objetivo || 'Captar prospectos calificados hacia el Simulador',
    personaId: persona.id,
    personaNombre: persona.nombre,
    canales: Array.isArray(brief.canales) && brief.canales.length > 0
      ? brief.canales
      : ['linkedin', 'instagram', 'tiktok', 'facebook', 'whatsapp'],
    presupuestoUsd: Number(brief.presupuestoUsd) || 600,
    estado: DB.marketingConfig.activo ? 'lista_para_lanzar' : 'borrador_standby',
    motorUsado,
    creadaEn: now,
    actualizadaEn: now,
    ...pack,
  };

  DB.campanasMarketing.unshift(campana);
  return campana;
}

function calcularLeadScoring(preinscripcion, eventos = []) {
  let score = 20;
  const razones = [];

  if (preinscripcion.telefono && String(preinscripcion.telefono).trim().length >= 8) {
    score += 15;
    razones.push('WhatsApp verificable');
  }
  if (preinscripcion.email && String(preinscripcion.email).includes('@')) {
    score += 10;
  }
  const anticipo = Number(preinscripcion.montoAnticipo || preinscripcion.anticipo || 0);
  if (anticipo >= 10000) {
    score += 30;
    razones.push('Anticipo >= USD 10.000');
  } else if (anticipo > 0) {
    score += 15;
    razones.push('Anticipo parcial declarado');
  }
  if (preinscripcion.garantia && String(preinscripcion.garantia).trim().length > 3) {
    score += 15;
    razones.push('Garantía declarada');
  }
  if (preinscripcion.utmSource) {
    score += 5;
    razones.push(`Origen ${preinscripcion.utmSource}`);
  }
  if (eventos.some((e) => e.tipo === 'simulador_completo')) {
    score += 10;
    razones.push('Completó simulación');
  }

  score = Math.min(100, score);
  const categoria = score >= 70 ? 'caliente' : score >= 45 ? 'tibio' : 'frio';
  return { score, categoria, razones };
}

function generarGrillaEditorialSemanal(DB, campanaId) {
  ensureMarketingDB(DB);
  const campana = DB.campanasMarketing.find((c) => c.id === campanaId);
  if (!campana) return { error: 'Campaña no encontrada' };

  const plan = [
    { diaOffset: 0, canal: 'linkedin', formato: 'Carrusel PDF (Art. 1666 CCCN)', variante: 'A', copy: campana.copiesPorCanal?.linkedin?.varianteA },
    { diaOffset: 1, canal: 'instagram', formato: 'Reel Avance Real vs Render', variante: 'A', copy: campana.copiesPorCanal?.instagram?.varianteA },
    { diaOffset: 2, canal: 'tiktok', formato: 'POV Vertical 30s (Hook 2s)', variante: 'A', copy: campana.copiesPorCanal?.tiktok?.varianteA },
    { diaOffset: 3, canal: 'facebook', formato: 'Retargeting Simulador', variante: 'B', copy: campana.copiesPorCanal?.facebook?.varianteB },
    { diaOffset: 4, canal: 'linkedin', formato: 'Conversation Ad al Simulador', variante: 'B', copy: campana.copiesPorCanal?.linkedin?.varianteB },
    { diaOffset: 5, canal: 'instagram', formato: 'Stories Encuesta + Caja Preguntas', variante: 'B', copy: campana.copiesPorCanal?.instagram?.varianteB },
    { diaOffset: 6, canal: 'tiktok', formato: 'Mito vs Realidad Pozo/Fideicomiso', variante: 'B', copy: campana.copiesPorCanal?.tiktok?.varianteB },
  ];

  const hoy = Date.now();
  const nuevasPiezas = plan.map((item) => {
    const fechaProg = new Date(hoy + item.diaOffset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return {
      id: `cal-${crypto.randomBytes(4).toString('hex')}`,
      campanaId: campana.id,
      campanaNombre: campana.nombre,
      fondoNombre: campana.fondoNombre,
      canal: item.canal,
      formato: item.formato,
      variante: item.variante,
      fechaProgramada: fechaProg,
      estado: 'borrador', // 'borrador' | 'aprobado' | 'programado' | 'publicado'
      copy: item.copy || '',
      utmUrl: campana.utms?.[item.canal] || '',
    };
  });

  DB.calendarioMarketing = [...nuevasPiezas, ...DB.calendarioMarketing.filter((p) => p.campanaId !== campana.id)];
  return nuevasPiezas;
}

function evaluarAlertasYProtocoloAB(DB) {
  ensureMarketingDB(DB);
  const eventos = DB.marketingEventos || [];
  const leads = (DB.preinscripciones || []).map((p) => ({ ...p, ...calcularLeadScoring(p, eventos) }));
  const alertas = [];

  if (!DB.marketingConfig.activo) {
    alertas.push({
      nivel: 'info',
      titulo: 'Modo Stand-by activo',
      detalle: 'Las alertas en vivo y webhooks externos permanecen pausados hasta presionar el Botón de Largada.',
    });
  }

  const sims = eventos.filter((e) => e.tipo === 'simulador_iniciado' || e.tipo === 'simulador_completo').length;
  if (sims >= 10 && leads.length === 0) {
    alertas.push({
      nivel: 'warning',
      titulo: 'Caída de conversión Simulador → Preinscripción',
      detalle: `Se detectaron ${sims} simulaciones sin preinscripciones. Revisar CTA del Simulador y retargeting.`,
    });
  }

  const calientes = leads.filter((l) => l.categoria === 'caliente').length;
  if (calientes > 0) {
    alertas.push({
      nivel: 'success',
      titulo: `${calientes} prospecto(s) caliente(s) listos para WhatsApp`,
      detalle: 'Priorizar contacto en los próximos 15 minutos con Toque 1.',
    });
  }

  return alertas;
}

async function despacharWebhookCampana(DB, campanaId, options = {}) {
  ensureMarketingDB(DB);
  const campana = DB.campanasMarketing.find((c) => c.id === campanaId);
  if (!campana) return { error: 'Campaña no encontrada' };

  const payload = {
    evento: 'inverfondo.campana.dispatch',
    timestamp: new Date().toISOString(),
    campanaId: campana.id,
    nombre: campana.nombre,
    fondoId: campana.fondoId,
    fondoNombre: campana.fondoNombre,
    canales: campana.canales,
    utms: campana.utms,
    copiesPorCanal: campana.copiesPorCanal,
  };

  if (!DB.marketingConfig.activo) {
    return {
      dryRun: true,
      blockedByStandby: true,
      mensaje: 'Simulación en Stand-by: el webhook no se envió porque el Botón de Largada aún está desactivado.',
      payloadPreview: payload,
    };
  }

  const webhookUrl = DB.marketingConfig.integraciones?.webhookUrl;
  if (!webhookUrl) {
    return { error: 'No hay Webhook URL configurado en Integraciones (Fase 3).' };
  }

  const fetchImpl = options.fetchImpl || fetch;
  const resp = await fetchImpl(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return {
    dryRun: false,
    ok: resp.ok,
    status: resp.status,
  };
}

module.exports = {
  DEFAULT_MARKETING_CONFIG,
  BUYER_PERSONAS,
  CLAIMS_POLICY,
  ensureMarketingDB,
  evaluarComplianceArt1666,
  generarCampanaMultiAgente,
  calcularLeadScoring,
  generarGrillaEditorialSemanal,
  evaluarAlertasYProtocoloAB,
  despacharWebhookCampana,
  buildUtmLink,
};
