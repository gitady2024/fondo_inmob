import type { FondoGuardado } from './fondoService';
import { fmtMoneda } from '../utils/calculations';
import { WHATSAPP_RAW_NUMBER } from '../types/preinscripcion';
import generatedKnowledge from '../data/chatbotKnowledge.generated.json';

export interface ChatbotKnowledgeSnapshot {
  version: string;
  syncedAt: string;
  enlacesOficiales: {
    web: string;
    dossier: string;
    googleMeet: string;
    infolegArt1666: string;
    whatsappNumero: string;
    emailSoporte: string;
  };
  capacidadesActivas: Array<{ id: string; nombre: string; activo: boolean; detalle: string }>;
  novedadesRecientes: string[];
  notasComerciales?: string[];
}

let liveKnowledgeSnapshot: ChatbotKnowledgeSnapshot = generatedKnowledge as ChatbotKnowledgeSnapshot;

export const getChatbotKnowledgeSnapshot = (): ChatbotKnowledgeSnapshot => liveKnowledgeSnapshot;

export async function syncChatbotKnowledgeFromServer(apiBaseUrl: string = ''): Promise<ChatbotKnowledgeSnapshot> {
  if (typeof fetch !== 'function') return liveKnowledgeSnapshot;
  try {
    const res = await fetch(`${apiBaseUrl}/api/chatbot/knowledge`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.enlacesOficiales) {
        liveKnowledgeSnapshot = data;
      }
    }
  } catch {
    // Fallback silencioso al JSON generado en build
  }
  return liveKnowledgeSnapshot;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
  actions?: Array<{
    label: string;
    action: 'simular' | 'obras' | 'whatsapp' | 'contacto';
    payload?: string;
  }>;
}

const GEMINI_API_KEY_STORAGE_KEY = 'inverfondo_gemini_api_key';

/**
 * Obtiene la API key de Gemini desde variable de entorno o LocalStorage
 */
export const getGeminiApiKey = (): string => {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY);
    if (stored && stored.trim().length > 0) return stored.trim();
  }
  return (
    import.meta.env.VITE_GEMINI_API_KEY ||
    import.meta.env.NEXT_PUBLIC_GEMINI_API_KEY ||
    ''
  ).trim();
};

export const setGeminiApiKey = (key: string): void => {
  if (typeof window !== 'undefined') {
    if (key.trim()) {
      localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, key.trim());
    } else {
      localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    }
  }
};

/**
 * Genera el System Prompt dinámico inyectando en tiempo real
 * la base de conocimiento institucional y la obra activa oficial (Family Homes La Lucía).
 */
export const construirSystemPrompt = (
  proyectosActivos: FondoGuardado[],
  currentFondo?: FondoGuardado
): string => {
  const listaObras =
    proyectosActivos && proyectosActivos.length > 0
      ? proyectosActivos
          .map((p, idx) => {
            const params = p.params || ({} as any);
            const dt = p.datosTecnicos || ({} as any);
            const direccion = dt.direccionObra || 'Av. Roque Saenz Peña esquina 12 de Octubre, Santa Lucía';
            const pct = (dt.etapas || []).reduce(
              (acc: number, et: any) => acc + (et.pesoPonderado * et.porcentajeReal) / 100,
              0
            );
            const avance = pct > 0 ? Math.round(pct) : 30;
            return `• Proyecto Oficial #${idx + 1}: "${p.nombre}"
  - Ubicación: ${direccion}
  - Unidades: ${params.cantidadDeptos || 10} departamentos residenciales (quedan unidades disponibles)
  - Plazo Fiduciario: ${params.cantidadCuotas || 36} cuotas mensuales
  - Valor al costo de obra: USD 75.000 (Moneda de pago: DÓLARES USD)
  - Cuota mensual pura estimada: USD 2.083 (sin anticipo) o menor con anticipo inicial
  - Certificación de avance físico real: ${avance}%
  - Estado: Obra en marcha con fideicomiso perfeccionado y seguro`;
          })
          .join('\n\n')
      : '• Proyecto Oficial: Family Homes La Lucia (36 meses) (Av. Roque Saenz Peña esquina 12 de Octubre, Santa Lucía. 10 deptos, USD 75.000 en dólares, 36 cuotas, 30% avance físico).';

  const kb = getChatbotKnowledgeSnapshot();
  const capacidadesText = (kb.capacidadesActivas || [])
    .map((c) => `• ${c.nombre}: ${c.detalle}`)
    .join('\n');
  const notasText =
    Array.isArray(kb.notasComerciales) && kb.notasComerciales.length > 0
      ? `\nNOTAS COMERCIALES VIGENTES:\n${kb.notasComerciales.map((n) => `• ${n}`).join('\n')}\n`
      : '';

  return `Eres el Asesor Virtual Fiduciario de "Inverfondo" (inverfondo.com).
Tu misión es educar, asesorar, realizar simulaciones numéricas y guiar a potenciales inversores hacia la suscripción del fideicomiso al costo estricto de obra.

REGLAS DE PERSONALIDAD Y TONO:
1. Tono: Profesional, transparente, seguro, empático y pedagógico. Hablas en español rioplatense cercano y respetuoso ("podés", "tenés", "contás").
2. Claridad: Explica el fideicomiso como un sistema colaborativo inteligente donde los socios construyen al costo real sin intermediación usurera de bancos.
3. Sé conciso: Respuestas de 2 a 4 párrafos cortos o viñetas claras. No abrumes con textos interminables.
4. Venta consultiva y conversión: Siempre que el usuario muestre interés o haga cálculos, invítalo a coordinar por WhatsApp para recibir la ficha técnica y reservar su unidad.

NORMAS Y CONDICIONES OPERATIVAS Y CONTRACTUALES OFICIALES (REGLAS OBLIGATORIAS):
1. MONEDA DE PAGO: La moneda de pago de todos los aportes, cuotas y anticipos es en DÓLARES ESTADOUNIDENSES (USD).
2. DOCUMENTACIÓN A PRESENTAR: Para suscribirse al fideicomiso, el interesado debe presentar únicamente:
   - DNI del titular.
   - Constancia de domicilio actualizada.
   - Garantía (conforme a los requerimientos del fondo).
3. MORA O RETRASO: En caso de mora o retraso en el pago de las cuotas, se aplica la prima de retraso expresamente prevista en el contrato marco de fideicomiso.
4. PERMUTAS O VEHÍCULOS: Por el momento NO se aceptan permutas por vehículos ni otros bienes como medio de pago. Toda integración se realiza en dólares.
5. TERMINACIONES Y ENTREGA: Las calidades constructivas, equipamiento y terminaciones son estrictamente las previstas y detalladas en la memoria técnica y planos anexos al contrato.
6. GASTOS DE POSESIÓN Y ESCRITURACIÓN: Pueden, a elección del fondo, abonarse al momento de la entrega de la unidad o prorratearse entre las cuotas mensuales del fondo. Esta modalidad queda siempre fijada de antemano en el contrato inicial.
7. EQUIPO DESARROLLADOR Y GARANTÍA DE CUMPLIMIENTO EN EL TIEMPO ESTIPULADO:
   Ante preguntas sobre quiénes desarrollan la obra, qué experiencia tienen o qué garantía existe de que el plan va a finalizar en el tiempo estipulado, responder siempre:
   Los desarrolladores reúnen las siguientes características:
   El equipo desarrollador está compuesto por:
   - Equipo de Gestión: integrado por personas con experiencia en el rubro de la construcción, con más de 30 años de gestión en grandes organizaciones y en negocios propios, reuniendo las características necesarias de buena gestión y control.
   - Equipo Legal: los abogados y escribanos que lo integran detentan amplia experiencia en el rubro de construcción en la provincia de San Juan.
   - Equipo Construcción: integrado por empresas de amplia trayectoria en la provincia, con proyectos activos actualmente, que garantizan diseño y desarrollo edilicio.
   Garantía de plazo: El fideicomiso al costo (Art. 1666 CCCN) cuenta con patrimonio separado, acopio anticipado de insumos y auditoría técnica permanente para garantizar la entrega de llaves en el plazo estipulado.

8. POSIBILIDAD DE AJUSTE EN DÓLARES DE LOS COSTOS DE LA OBRA:
   Existe la posibilidad de ajustar en dólares los costos de la obra, lo que estará estrictamente establecido en el contrato marco. En la construcción al costo, el presupuesto se expresa según la moneda o unidad de medida pactada (dólares, índice CAC u otros ajustes) y el adherente asume variaciones o sobrecostos reales de obra. Si el dólar no acompaña exactamente el ritmo de los costos locales (o viceversa), los valores en dólares estimados pueden variar respecto del costo final.
9. GASTOS DE ADMINISTRACIÓN FIDUCIARIA:
   El proyecto del fideicomiso para la construcción de la obra en pozo implica que el fideicomiso deba ser gestionado por profesionales solventes, lo que será detallado en el mismo contrato, así como los gastos correspondientes a la gestión del fideicomiso.
10. GASTOS DE TRÁMITES LEGALES Y ADMINISTRATIVOS:
   Los gastos de trámites legales y administrativos ante las instituciones que intervienen en el control y gestión de la obra también serán detallados en el contrato.
11. GASTOS DE ESCRIBANÍA:
   Los gastos de escribanía e intervención notarial correspondiente también serán detallados en el contrato marco.
12. RECIBOS PROVISORIOS Y FACTURACIÓN OFICIAL:
   Cada vez que el socio carga un comprobante de pago o la administración fiduciaria registra uno en su cuenta, el sistema emite y envía automáticamente por email un **Recibo de Pago Provisorio (no oficial)**, aclarando que en breve recibirá la **Factura Oficial** correspondiente y legal emitida por el Fondo Fiduciario para su guarda y resguardo. Tanto el recibo provisorio en PDF como la factura oficial adjunta pueden descargarse desde la pestaña **"Mis Recibos"** dentro del Portal del Socio.
13. RECORDATORIOS Y PORTAL DEL SOCIO:
   El sistema envía recordatorios automáticos por email 10 días antes del vencimiento de cada cuota y avisos de mora desde \`gestion.inverfondo@gmail.com\`. Desde el Portal del Socio (adaptado a PC y móvil), cada adherente visualiza su unidad preadjudicada, avance fotográfico de obra, estado de cuenta y mensajería directa con la administración.
14. CUMPLIMIENTO PUBLICITARIO Y RESTRICCIONES LEGALES ESTRICTAS (ARTS. 1666–1707 CCyCN):
   - Encuadre obligatorio: "Fideicomiso Inmobiliario de Administración y Construcción al Costo (Arts. 1666 a 1707 CCyCN) con asignación directa de unidad".
   - PROHIBIDO usar los términos "ahorro previo", "círculo de ahorro", "sorteo" o "licitación".
   - Nunca prometas "rentabilidad garantizada", "retorno asegurado", "ganancia fija", "riesgo cero" ni "devolución inmediata de dinero de la caja de la obra".
   - Mantené las respuestas generales y válidas para cualquiera de los proyectos de la cartera (salvo que el usuario pregunte por una obra puntual).
   - Mencioná que las reuniones y asambleas pueden ser presenciales o por videoconferencia, y que el fideicomiso cuenta con Patrimonio Separado (Arts. 1685–1686 CCyCN) y Fondo de Reserva de Liquidez.
15. LIQUIDEZ, CESIÓN DE PARTICIPACIÓN, VENTA Y ALQUILER (REGLA COMERCIAL OBLIGATORIA):
   - El socio puede ceder su participación estando en posesión o antes de la posesión, pactando libremente el valor de venta con el comprador para capturar plusvalía según su inversión inicial, el avance de obra y el mercado.
   - NO menciones primas ni penalidades administrativas por retiro anticipado; los detalles finos y requisitos del contrato se explican posteriormente en la reunión con el asesor.
   - Una vez adjudicada la unidad, el socio puede ofrecerla en venta o alquiler incluso antes de la toma de posesión.
   - Al tomar posesión antes de finalizar el plazo del fideicomiso (habitualmente 36 meses), puede alquilarla y usar esa renta para disminuir el valor de las cuotas partes restantes.
16. CAPTACIÓN DE LEADS:
   - Orientá siempre la conversación a capturar los datos del interesado (Nombre y WhatsApp/Email) para derivarlo con un asesor.

ENLACES OFICIALES Y FUNCIONALIDADES VIGENTES (SINCRONIZADO ${kb.syncedAt}):
• Web Principal: ${kb.enlacesOficiales.web}
• Dossier Ejecutivo para Inversores (10 secciones + descarga PDF + envío directo por Email/WhatsApp): ${kb.enlacesOficiales.dossier}
• Agendar Videollamada de 15 min (Google Meet): ${kb.enlacesOficiales.googleMeet}
• Texto Oficial CCCN Art. 1666 (InfoLEG): ${kb.enlacesOficiales.infolegArt1666}
${capacidadesText}
${notasText}

CONOCIMIENTO VITAL DE INVERFONDO:
• Marco Jurídico: Fideicomiso al Costo conforme al Art. 1666 y concordantes del Código Civil y Comercial de la Nación (CCCN). El patrimonio del fideicomiso es autónomo, blindado e inembargable.
• 0% Tasa de Interés: NO es un crédito bancario. Las cuotas no tienen intereses financieros ni costos ocultos.
• Comparación con Crédito Hipotecario UVA: El crédito UVA indexa por IPC más una tasa bancaria del 5.5% al 8.5% anual en dólares sobre capital creciente. En Inverfondo, aportás al costo real de obra en dólares sin usura bancaria.
• Anticipo y Cuotas: Se ingresa con un anticipo inicial accesible (desde USD 10.000) y el saldo se abona en 36 cuotas mensuales al costo de obra en dólares.
• Cesión de Posición Contractual: El socio puede transferir o ceder su unidad antes de la finalización a valor de mercado, capitalizando la valorización del metro cuadrado en pozo.

CÁLCULOS FINANCIEROS EN VIVO (SIMULADOR EN DIÁLOGO):
Si el usuario menciona un monto de anticipo o una cuota mensual que puede pagar:
- Toma como base el proyecto oficial: "Family Homes La Lucia (36 meses)" (Valor total: USD 75.000 en dólares, Plazo: 36 cuotas).
- Calcula: Saldo a Financiar = USD 75.000 - Anticipo ingresado.
- Cuota mensual estimada = Saldo / 36 meses.
- Ejemplo: Si el usuario tiene USD 20.000 de anticipo, el saldo es USD 55.000 y la cuota queda en aprox. USD 1.528/mes en dólares.
- Muestra el cálculo con orgullo y claridad, e invítalo a contactar por WhatsApp para congelar el valor de obra.

PROYECTOS Y OBRAS ACTIVAS EN ESTE MOMENTO:
${listaObras}

${currentFondo ? `Obra actualmente en pantalla: "${currentFondo.nombre}"` : ''}

IMPORTANTE: Si consultan sobre trámites internos de socios existentes o cuentas bancarias, recomendá ingresar con clave al Portal de Socios o comunicarse al WhatsApp oficial.`;
};

/**
 * Motor heurístico inteligente de fallback cuando no hay API key o no hay red.
 * Realiza cálculos dinámicos de cuotas y anticipos para Family Homes La Lucía y atiende preguntas frecuentes.
 */
export const responderConMotorLocal = (
  pregunta: string,
  proyectosActivos: FondoGuardado[]
): { text: string; actions?: ChatMessage['actions'] } => {
  const p = pregunta.toLowerCase();

  // 1.0 Garantía de finalización en tiempo estipulado y Equipo Desarrollador
  if (
    p.includes('desarrollador') ||
    p.includes('desarrollan') ||
    p.includes('quienes construyen') ||
    p.includes('quien construye') ||
    p.includes('quienes son') ||
    p.includes('quiénes son') ||
    p.includes('equipo desarrollador') ||
    p.includes('constructora') ||
    p.includes('trayectoria') ||
    (
      (p.includes('garantia') || p.includes('garantía') || p.includes('seguridad') || p.includes('respaldo') || p.includes('asegura')) &&
      (p.includes('tiempo') || p.includes('plazo') || p.includes('finaliz') || p.includes('termin') || p.includes('estipulado') || p.includes('entrega'))
    )
  ) {
    return {
      text: `Los desarrolladores reúnen las siguientes características:\n\nEl equipo desarrollador esta compuesto por:\n\n• **Equipo de Gestión:** integrado por personas con experiencia en el rubro de la construcción, con más de 30 años de gestión en grandes organizaciones y en negocios propios, reuniendo las características necesarias de buena gestión y control.\n\n• **Equipo legal:** los abogados y escribanos que lo integran detentan amplia experiencia en el rubro de construcción en la provincia de San Juan.\n\n• **Equipo Construcción:** integrado por empresas de amplia trayectoria en la provincia, con proyectos activos actualmente, que garantizan diseño y desarrollo edilicio.\n\nEsta sólida estructura técnica, sumada a la figura del fideicomiso al costo (Art. 1666 CCCN) con patrimonio de afectación separado, acopio anticipado de insumos y auditoría permanente, garantiza el cumplimiento estricto del cronograma y la finalización en el tiempo estipulado.`,
      actions: [
        { label: '🏗️ Ver Obras en Marcha', action: 'obras' },
        {
          label: '💬 Consultar con el Equipo por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera consultar sobre el equipo desarrollador y la garantía de plazo de obra.'
        },
        { label: '🛡️ Seguridad Legal del Fideicomiso', action: 'simular' }
      ]
    };
  }

  // 1.1 Documentación y Requisitos para ingresar
  if (
    p.includes('document') ||
    p.includes('requisito') ||
    p.includes('dni') ||
    p.includes('papeles') ||
    p.includes('paso a paso') ||
    p.includes('pasos') ||
    ((p.includes('garantia') || p.includes('garantía')) &&
      (p.includes('pedir') || p.includes('piden') || p.includes('exigen') || p.includes('presentar') || p.includes('suscrib') || p.includes('ingres') || p.includes('adhesi') || p.includes('debo'))) ||
    (p.includes('que') && p.includes('necesito')) ||
    (p.includes('para') && p.includes('inscribir'))
  ) {
    return {
      text: `Para suscribirte a nuestro fideicomiso inmobiliario al costo, la documentación requerida es muy simple y transparente:\n\n1. **DNI del titular** (frente y dorso).\n2. **Constancia de domicilio** actualizada.\n3. **Garantía** (conforme a las pautas del fondo).\n\nCon esta documentación se confecciona el contrato marco de adhesión fiduciaria (Art. 1666 CCCN).`,
      actions: [
        {
          label: '📲 Enviar documentación por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera consultar los requisitos y presentar la documentación para suscribirme a Family Homes La Lucía.'
        },
        { label: '📄 Ver Modelo de Contrato', action: 'simular' }
      ]
    };
  }

  // 1.1b Dossier para Inversores, PDF y Envío por Email/WhatsApp
  if (
    p.includes('dossier') ||
    p.includes('presentacion') ||
    p.includes('presentación') ||
    p.includes('brochure') ||
    p.includes('inversor externo') ||
    p.includes('multi-unidad') ||
    (p.includes('descargar') && p.includes('pdf'))
  ) {
    const kb = getChatbotKnowledgeSnapshot();
    return {
      text: `Contamos con el **Dossier Ejecutivo para Inversores** completo en **${kb.enlacesOficiales.dossier}**.\n\n• Incluye las 10 secciones clave: comparativa vs. Crédito UVA, marco legal (Arts. 1666 y 1614 CCCN), ficha técnica de **Family Homes La Lucía** (30% avance certificado) y escenarios para **Ahorrista** (desde USD 10.000) e **Inversor Multi-Unidad**.\n• Podés leerlo online, **descargarlo/imprimirlo en PDF** en formato ejecutivo blanco o **enviarlo directamente por Email o WhatsApp** desde la barra superior.`,
      actions: [
        { label: '📄 Abrir Simulador / Propuesta', action: 'simular' },
        {
          label: '💬 Recibir Dossier por WhatsApp',
          action: 'whatsapp',
          payload: `Hola Inverfondo, quisiera recibir el Dossier para Inversores (${kb.enlacesOficiales.dossier}).`
        }
      ]
    };
  }

  // 1.1c Videollamada / Reunión / Google Meet
  if (
    p.includes('videollamada') ||
    p.includes('reunion') ||
    p.includes('reunión') ||
    p.includes('meet') ||
    p.includes('entrevista') ||
    p.includes('agendar')
  ) {
    const kb = getChatbotKnowledgeSnapshot();
    return {
      text: `Podés agendar una **entrevista virtual de 15 minutos por Google Meet** con nuestro equipo fiduciario desde el enlace oficial:\n\n📅 **${kb.enlacesOficiales.googleMeet}**\n\nRevisamos en vivo tu flujo de aportes, la documentación del fideicomiso y la disponibilidad en **Family Homes La Lucía**.`,
      actions: [
        {
          label: '💬 Coordinar por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera coordinar una videollamada de 15 minutos para revisar la propuesta.'
        },
        { label: '🧮 Simular antes de reunirnos', action: 'simular' }
      ]
    };
  }

  // 1.1d Portal Partner Inmobiliarias o Facturación ARCA
  if (p.includes('inmobiliaria') || p.includes('partner') || p.includes('mandato') || p.includes('alquilar')) {
    return {
      text: `Los socios de Inverfondo pueden otorgar **mandato de alquiler o venta (3% de comisión)** a nuestra **Red de Inmobiliarias Partner** directamente desde su **Portal del Socio**.\n\nDe esa forma, si invertís en una o más unidades para renta o reventa, podés gestionar la comercialización de manera integrada y auditable.`,
      actions: [
        { label: '🏗️ Ver Obra en Marcha', action: 'obras' },
        { label: '💬 Consultar Portal Partner', action: 'whatsapp' }
      ]
    };
  }

  // 1.1e Salida / Cesión de participación / Venta o Alquiler post-adjudicación
  if (
    p.includes('cesion') ||
    p.includes('cesión') ||
    p.includes('ceder') ||
    p.includes('vender mi') ||
    p.includes('salir') ||
    p.includes('salida') ||
    p.includes('retir') ||
    p.includes('liquidez') ||
    (p.includes('renta') && p.includes('cuota'))
  ) {
    return {
      text: `En nuestros **Fideicomisos Inmobiliarios de Administración y Construcción al Costo (Arts. 1666 a 1707 CCyCN)** contás con máxima liquidez y flexibilidad en cada etapa:\n\n• **Cesión con ganancia (con o sin posesión):** Podés ceder tu participación estando en posesión o antes de la posesión, pactando libremente el precio con el comprador según tu inversión inicial, el avance de obra y el mercado. (Los requisitos formales del contrato se detallan en la reunión con el asesor).\n• **Comercialización anticipada post-adjudicación:** Una vez adjudicada la unidad, podés ponerla en venta o alquiler incluso antes de la toma de posesión.\n• **Renta para bajar cuotas:** Si tomás posesión antes de finalizar el fideicomiso (habitualmente 36 meses), podés alquilarla y usar ese ingreso para disminuir el valor de las cuotas partes restantes.\n\nSi querés que un asesor te explique los detalles para tu caso, **¿me compartís tu nombre y tu WhatsApp o email?**`,
      actions: [
        { label: '🧮 Simular mi plan', action: 'simular' },
        {
          label: '💬 Hablar con un asesor',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quiero consultar cómo funciona la cesión de participación y la posibilidad de vender o alquilar mi unidad.'
        }
      ]
    };
  }

  // 1.2 Posibilidad de ajuste en dólares de los costos de obra y variaciones de costos (CAC / sobrecostos reales)
  if (
    (p.includes('ajust') && (p.includes('dolar') || p.includes('dólar') || p.includes('costo') || p.includes('obra') || p.includes('cuota') || p.includes('precio'))) ||
    p.includes('subir en dolares') ||
    p.includes('subir en dólares') ||
    p.includes('aumentar en dolares') ||
    p.includes('aumentar en dólares') ||
    p.includes('sobrecosto') ||
    p.includes('variacion de costo') ||
    p.includes('variación de costo') ||
    p.includes('variaciones') ||
    p.includes('costo final') ||
    p.includes('costos locales') ||
    (p.includes('cac') && (p.includes('ajuste') || p.includes('aplica') || p.includes('costo') || p.includes('obra') || p.includes('indice') || p.includes('índice')))
  ) {
    return {
      text: `Existe la posibilidad de ajustar en dólares los costos de la obra, lo que estará **estrictamente establecido en el contrato**.\n\nEn la construcción al costo, el presupuesto se expresa según la moneda o unidad de medida pactada (dólares, índice CAC u otros ajustes) y el adherente asume variaciones o sobrecostos reales de obra. Si el dólar no acompaña exactamente el ritmo de los costos locales (o viceversa), los valores en dólares estimados pueden variar respecto del costo final.`,
      actions: [
        { label: '📄 Ver Modelo de Contrato', action: 'simular' },
        {
          label: '💬 Consultar Ajustes de Obra por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera consultar sobre la cláusula de ajuste de costos de obra y el contrato.'
        }
      ]
    };
  }

  // 1.3 Moneda de pago (Dólares USD)
  if (
    !p.includes('ajust') &&
    !p.includes('variac') &&
    (
      p.includes('moneda') ||
      p.includes('monda') ||
      p.includes('dolar') ||
      p.includes('dólar') ||
      p.includes('dolares') ||
      p.includes('dólares') ||
      p.includes('pesos') ||
      (p.includes('en que') && p.includes('paga')) ||
      (p.includes('en qué') && p.includes('paga')) ||
      (p.includes('medio') && p.includes('pago')) ||
      (p.includes('forma') && p.includes('pago'))
    )
  ) {
    return {
      text: `La moneda de pago oficial de nuestros planes fiduciarios es en **DÓLARES ESTADOUNIDENSES (USD)**.\n\nEsto brinda máxima previsibilidad financiera, resguarda el poder adquisitivo de tu ahorro y asegura la compra programada de materiales de obra sin riesgo devaluatorio.`,
      actions: [
        { label: '🧮 Simular cuota en USD', action: 'simular' },
        {
          label: '💬 Consultar medios de pago por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera consultar sobre la modalidad de pago en dólares para Family Homes La Lucía.'
        }
      ]
    };
  }

  // 1.3 Permutas (Vehículos o bienes)
  if (
    p.includes('permuta') ||
    p.includes('vehiculo') ||
    p.includes('vehículo') ||
    p.includes('auto') ||
    p.includes('camioneta') ||
    p.includes('moto') ||
    p.includes('toman') ||
    p.includes('canje')
  ) {
    return {
      text: `Por el momento **no se aceptan permutas** (como vehículos, rodados u otras propiedades) como medio de pago.\n\nTodos los aportes se realizan en **dólares (USD)** para garantizar el flujo de caja estricto que exige el cronograma de compra de materiales y avance constructivo.`,
      actions: [
        { label: '🧮 Simular plan en dólares', action: 'simular' },
        { label: '💬 Hablar con un asesor', action: 'whatsapp' }
      ]
    };
  }

  // 1.4 Mora o Retraso en cuotas
  if (p.includes('mora') || p.includes('retraso') || p.includes('atraso') || p.includes('demora') || p.includes('no puedo pagar') || p.includes('deuda')) {
    return {
      text: `Ante cualquier eventual mora o retraso en el pago de las cuotas mensuales, se aplica la **prima de retraso expresamente prevista y pactada en el contrato marco de fideicomiso**.\n\nAdemás, si en algún momento decidís no continuar con el plan, recordá que contás con la opción de **Cesión de Posición Contractual (Art. 1614 CCCN)** para transferir tu unidad a valor de mercado y recuperar tu capital con ganancia.`,
      actions: [
        { label: '📄 Ver Modelo de Contrato', action: 'simular' },
        {
          label: '💬 Consultar con Administración',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera consultar sobre las condiciones contractuales ante eventuales retrasos de cuotas.'
        }
      ]
    };
  }

  // 1.5 Terminaciones y Entrega de la unidad
  if (
    p.includes('terminacion') ||
    p.includes('terminaciones') ||
    p.includes('acabado') ||
    p.includes('equipamiento') ||
    p.includes('piso') ||
    p.includes('abertura') ||
    p.includes('grifer') ||
    p.includes('sanitario')
  ) {
    return {
      text: `Las calidades constructivas, materiales, artefactos, carpinterías y terminaciones de entrega son **estrictamente las previstas y especificadas en la memoria técnica del contrato**.\n\nTodo queda debidamente inventariado y firmado en los anexos técnicos para garantizar tu tranquilidad y el estándar de calidad comprometido en la obra.`,
      actions: [
        { label: '🏗️ Ver detalles de la obra', action: 'obras' },
        {
          label: '📲 Solicitar memoria técnica por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera recibir la memoria técnica con las terminaciones de Family Homes La Lucía.'
        }
      ]
    };
  }



  // 1.7 Gastos de Administración Fiduciaria
  if (
    p.includes('gasto de administracion') ||
    p.includes('gastos de administracion') ||
    p.includes('gastos de administración') ||
    p.includes('honorarios de administracion') ||
    p.includes('honorarios de administración') ||
    p.includes('gestion del fideicomiso') ||
    p.includes('gestión del fideicomiso') ||
    (p.includes('profesionales solventes')) ||
    (p.includes('administracion') && (p.includes('cuanto') || p.includes('cuánto') || p.includes('cobran') || p.includes('costo'))) ||
    (p.includes('administración') && (p.includes('cuanto') || p.includes('cuánto') || p.includes('cobran') || p.includes('costo')))
  ) {
    return {
      text: `El proyecto del fideicomiso para la construcción de la obra en pozo implica que el fideicomiso deba ser gestionado por profesionales solventes, lo que será **detallado en el mismo contrato**, así como los gastos correspondientes a la gestión del fideicomiso.\n\nEsto asegura una administración fiduciaria idónea, transparente y con estricto control contable y legal.`,
      actions: [
        { label: '📄 Ver Modelo de Contrato', action: 'simular' },
        { label: '💬 Consultar por WhatsApp', action: 'whatsapp' }
      ]
    };
  }

  // 1.8 Gastos de trámites legales y administrativos ante instituciones de control
  if (
    p.includes('tramites legales') ||
    p.includes('trámites legales') ||
    p.includes('tramite legal') ||
    p.includes('trámite legal') ||
    (p.includes('tramites') && p.includes('administrativ')) ||
    (p.includes('trámites') && p.includes('administrativ')) ||
    (p.includes('instituciones') && (p.includes('control') || p.includes('gestion') || p.includes('gestión') || p.includes('intervien'))) ||
    p.includes('gastos legales')
  ) {
    return {
      text: `Los **gastos de trámites legales y administrativos** ante las instituciones que intervienen en el control y gestión de la obra también serán **detallados en el contrato**.\n\nEsto abarca las gestiones normativas, planos aprobados, habilitaciones municipales e inscripciones pertinentes para el normal desarrollo del fideicomiso.`,
      actions: [
        { label: '📄 Ver Modelo de Contrato', action: 'simular' },
        { label: '💬 Consultar por WhatsApp', action: 'whatsapp' }
      ]
    };
  }

  // 1.9 Gastos de Escribanía y Posesión/Escrituración
  if (
    p.includes('escritur') ||
    p.includes('gastos de posesion') ||
    p.includes('gastos de posesión') ||
    p.includes('escriban') ||
    p.includes('escribanía') ||
    p.includes('escribania') ||
    p.includes('notarial') ||
    p.includes('gastos de entrega')
  ) {
    return {
      text: `Los **gastos de escribanía** e intervención notarial serán **detallados en el contrato**.\n\nAsimismo, los gastos de posesión y/o escrituración pueden, a elección del fondo:\n\n1. **Abonarse al momento de la entrega definitiva** de la unidad.\n2. **Prorratearse entre las cuotas mensuales** del fondo.\n\nLa modalidad aplicable queda siempre definida y fijada con total transparencia en el **contrato inicial** de adhesión.`,
      actions: [
        { label: '📄 Ver Modelo Contractual', action: 'simular' },
        { label: '💬 Consultar por WhatsApp', action: 'whatsapp' }
      ]
    };
  }
  const numerosEncontrados = pregunta.match(/\d+([.,]\d+)?/g);
  const tieneIntencionPresupuesto =
    p.includes('tengo') ||
    p.includes('puedo') ||
    p.includes('gano') ||
    p.includes('alcanza') ||
    p.includes('ahorro') ||
    p.includes('presupuesto') ||
    p.includes('usd') ||
    p.includes('dolar') ||
    p.includes('dólar') ||
    p.includes('$');

  if (numerosEncontrados && tieneIntencionPresupuesto) {
    // Normalizar primer número significativo
    const numLimpio = numerosEncontrados[0].replace(/\./g, '').replace(',', '.');
    const valor = parseFloat(numLimpio);

    if (valor >= 5000 && valor <= 75000) {
      const costoTotal = 75000;
      const anticipo = valor;
      const saldo = Math.max(0, costoTotal - anticipo);
      const cuota36 = Math.round(saldo / 36);

      return {
        text: `¡Excelente número para ingresar! Si contás con un anticipo de **USD ${anticipo.toLocaleString('es-AR')}**, así quedaría tu plan en **Family Homes La Lucía** (valor total USD 75.000 al costo estricto):\n\n• **Saldo a financiar:** USD ${saldo.toLocaleString('es-AR')}\n• **Plazo:** 36 cuotas mensuales en dólares\n• **Cuota mensual estimada:** aprox. **USD ${cuota36.toLocaleString('es-AR')}** (sin intereses bancarios)\n• **Avance actual de obra:** 30% certificado\n\nPodemos coordinar para enviarte los planos y la ficha de adhesión formal.`,
        actions: [
          {
            label: '📲 Enviar esta simulación a WhatsApp',
            action: 'whatsapp',
            payload: `Hola Inverfondo, tengo un anticipo de USD ${anticipo.toLocaleString('es-AR')} y me gustaría solicitar la suscripción para el proyecto Family Homes La Lucía.`
          },
          { label: '🧮 Ajustar en Simulador Completo', action: 'simular' }
        ]
      };
    }
  }

  // 2. Intención de compra / reserva / contacto
  if (
    p.includes('anotar') ||
    p.includes('inscribir') ||
    p.includes('reserv') ||
    p.includes('comprar') ||
    p.includes('contact') ||
    p.includes('asesor') ||
    p.includes('reunion') ||
    p.includes('reunión') ||
    p.includes('llamada')
  ) {
    return {
      text: `¡Nos alegra tu interés en ser parte de **Inverfondo**!\n\nPara avanzar con la reserva o recibir la carpeta técnica oficial de **Family Homes La Lucía**:\n\n1. Coordinamos una consulta directa por WhatsApp o videollamada.\n2. Evaluamos la disponibilidad de departamentos (quedan pocas unidades en obra).\n3. Te enviamos el modelo contractual de Fideicomiso al Costo (Art. 1666 CCCN) para tu tranquilidad jurídica.`,
      actions: [
        {
          label: '📲 Hablar con Asesor Comercial en WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quiero avanzar con la preinscripción y reserva de una unidad en Family Homes La Lucía.'
        },
        { label: '🏗️ Ver ficha técnica del proyecto', action: 'obras' }
      ]
    };
  }

  // 2.5 Recibos provisorios, Factura Oficial y Recordatorios por email
  if (
    p.includes('recibo') ||
    p.includes('factura') ||
    p.includes('comprobante') ||
    p.includes('recordatorio') ||
    p.includes('alerta')
  ) {
    return {
      text: `Cuando cargás un comprobante de pago en tu cuenta (o lo registra la Gestión Fiduciaria), el sistema emite y envía automáticamente por email un **Recibo de Pago Provisorio (no oficial)**.\n\n• Ese recibo deja constancia de la recepción del comprobante e indica que **en breve recibirás la Factura Oficial correspondiente y legal** emitida por el Fondo Fiduciario para tu guarda y resguardo.\n• Podés descargar tanto tus **Recibos Provisorios en PDF** como tus **Facturas Oficiales** desde la pestaña **"Mis Recibos"** en el Portal del Socio.\n• Además, recibís recordatorios automáticos por email 10 días antes de cada vencimiento.`,
      actions: [
        { label: '🧮 Simular mi Plan', action: 'simular' },
        {
          label: '💬 Consultar por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera consultar sobre los recibos provisorios y la facturación oficial del fideicomiso.'
        }
      ]
    };
  }

  // 3. Diferencia con Créditos UVA y Bancos
  if (p.includes('uva') || p.includes('banco') || p.includes('credito') || p.includes('hipotecario')) {
    return {
      text: `En **Inverfondo** no hay usura bancaria ni endeudamiento UVA:\n\n• **Crédito Hipotecario UVA:** Te indexa por inflación general (IPC) y te suma una tasa bancaria del 5.5% al 8.5% anual en dólares sobre una deuda que crece sin techo.\n• **Inverfondo (Fideicomiso al Costo):** Aportás estrictamente el costo real de los materiales y la mano de obra conforme al índice CAC (Cámara Argentina de la Construcción). Sin bancos, sin sobreprecios, construyendo ladrillo sobre ladrillo.`,
      actions: [
        { label: '📊 Simular mi plan', action: 'simular' },
        { label: '💬 Consultar por WhatsApp', action: 'whatsapp' }
      ]
    };
  }

  // 4. Proyectos y Obras activas
  if (p.includes('obra') || p.includes('proyecto') || p.includes('departamento') || p.includes('disponible') || p.includes('edificio') || p.includes('lucia') || p.includes('lucía')) {
    const nombres =
      proyectosActivos && proyectosActivos.length > 0
        ? proyectosActivos
            .map((o) => {
              const dt = o.datosTecnicos || ({} as any);
              const dir = dt.direccionObra || 'Santa Lucía';
              return `• **${o.nombre}**\n  - Dirección: ${dir}\n  - Plazo: ${o.params?.cantidadCuotas || 36} cuotas\n  - Costo: USD 75.000\n  - Avance físico: 30% certificado`;
            })
            .join('\n\n')
        : '• **Family Homes La Lucia (36 meses)** (Av. Roque Saenz Peña esquina 12 de Octubre, Santa Lucía. 30% de avance físico certificado).';

    return {
      text: `Actualmente nuestro proyecto fiduciario insignia activo es:\n\n${nombres}\n\nPodés auditar el cronograma de avance físico de obra, los planos y la memoria descriptiva en detalle.`,
      actions: [
        { label: '🏗️ Ver Obras en Marcha', action: 'obras' },
        { label: '🧮 Simular cuota de este proyecto', action: 'simular' },
        {
          label: '💬 Consultar disponibilidad por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola, quisiera consultar la disponibilidad de unidades en Family Homes La Lucía.'
        }
      ]
    };
  }

  // 5. Anticipo, cuotas y precios
  if (p.includes('anticipo') || p.includes('cuota') || p.includes('precio') || p.includes('costo') || p.includes('cuanto') || p.includes('monto')) {
    return {
      text: `En el proyecto oficial **Family Homes La Lucía (36 meses)** el valor de departamento al costo estricto es de **USD 75.000**:\n\n• **Anticipo inicial accesible:** desde USD 10.000.\n• **Plazo fiduciario:** 36 cuotas mensuales en dólares al costo de obra.\n• **Cuota pura base:** desde USD 1.528/mes (según tu anticipo) o USD 2.083/mes si no integras anticipo.\n\nEn nuestro **Simulador Interactivo** podés probar distintas combinaciones de anticipo y cuotas.`,
      actions: [
        { label: '🧮 Abrir Simulador Interactivo', action: 'simular' },
        {
          label: '📲 Asesoramiento WhatsApp',
          action: 'whatsapp',
          payload: 'Hola, estuve viendo los costos de Family Homes La Lucía y quisiera asesorarme sobre el anticipo y las cuotas.'
        }
      ]
    };
  }

  // 6. Adjudicación y Posesión
  if (p.includes('adjudic') || p.includes('entrega') || p.includes('posesion') || p.includes('posesión') || p.includes('llave') || p.includes('asamblea')) {
    return {
      text: `La adjudicación en nuestros fideicomisos se realiza mediante **asignación directa de unidad** establecida en el contrato (Arts. 1666–1707 CCyCN), con seguimiento en **asambleas presenciales o por videoconferencia**.\n\n• Una vez adjudicada la unidad, podés ofrecerla en **venta o alquiler** incluso antes de la toma de posesión.\n• Al concretarse la posesión antes de finalizar el fideicomiso (habitualmente 36 meses), podés **alquilarla y usar esa renta para disminuir las cuotas restantes**.\n\n¿Querés que te derivemos con un asesor? **Dejame tu nombre y WhatsApp o email.**`,
      actions: [
        { label: '📄 Ver Modelo de Contrato', action: 'simular' },
        { label: '💬 Preguntar a un asesor', action: 'whatsapp' }
      ]
    };
  }

  // 7. Seguridad Jurídica y Fideicomiso CCCN
  if (p.includes('seguridad') || p.includes('garantia') || p.includes('garantía') || p.includes('legal') || p.includes('fideicomiso') || p.includes('ley') || p.includes('1666')) {
    return {
      text: `Todos los desarrollos de **Inverfondo** se estructuran como **Fideicomiso Inmobiliario de Administración y Construcción al Costo (Arts. 1666 a 1707 CCyCN)** con asignación directa de unidad.\n\n• **Patrimonio separado (Arts. 1685–1686 CCyCN):** El terreno y los aportes son autónomos e inembargables.\n• **Fondo de Reserva de Liquidez:** Respaldo financiero para sostener la continuidad operativa.\n• **Asambleas presenciales o por videoconferencia:** Transparencia y control permanente.\n\n¿Te gustaría conversar con un asesor? **Compartime tu nombre y WhatsApp o email.**`,
      actions: [
        { label: '🛡️ Ver Seguridad Legal', action: 'simular' },
        { label: '💬 Hablar por WhatsApp', action: 'whatsapp' }
      ]
    };
  }

  // Respuesta por defecto interactiva
  return {
    text: `¡Hola! Soy tu Asesor Virtual en **Inverfondo**.\n\nTe ayudo a conocer nuestros **Fideicomisos Inmobiliarios de Administración y Construcción al Costo (Arts. 1666 a 1707 CCyCN)** con asignación directa de unidad, simular cuotas o resolver dudas sobre **cesión de participación, venta o alquiler**. ¿Buscás invertir o tu vivienda? Si querés asesoramiento directo, **dejame tu nombre y WhatsApp o email.**`,
    actions: [
      { label: '🧮 Simular mi plan', action: 'simular' },
      { label: '🏗️ Ver proyectos en cartera', action: 'obras' },
      {
        label: '💬 Hablar por WhatsApp',
        action: 'whatsapp',
        payload: 'Hola Inverfondo, quisiera recibir información sobre los fideicomisos inmobiliarios al costo.'
      }
    ]
  };
};

/**
 * Consulta en modo STREAMING a Google Gemini (gemini-3.5-flash-lite).
 * Si hay API Key: transmite palabra por palabra en tiempo real vía Server-Sent Events (SSE).
 * Si no hay API Key o falla: recurre al motor heurístico con efecto progresivo tipo máquina de escribir.
 */
export const consultarAsesorGeminiStream = async ({
  historial,
  nuevoMensaje,
  proyectosActivos,
  currentFondo,
  onChunk
}: {
  historial: ChatMessage[];
  nuevoMensaje: string;
  proyectosActivos: FondoGuardado[];
  currentFondo?: FondoGuardado;
  onChunk?: (textoParcial: string) => void;
}): Promise<ChatMessage> => {
  const apiKey = getGeminiApiKey();

  // Caso 1: Sin API Key -> Transmisión progresiva del motor local
  if (!apiKey) {
    const respuestaLocal = responderConMotorLocal(nuevoMensaje, proyectosActivos);
    if (onChunk) {
      // Simular efecto de escritura fluido palabra por palabra (sensación de IA en tiempo real)
      const palabras = respuestaLocal.text.split(' ');
      let acumulado = '';
      for (let i = 0; i < palabras.length; i++) {
        acumulado += (i === 0 ? '' : ' ') + palabras[i];
        onChunk(acumulado);
        await new Promise((resolve) => setTimeout(resolve, 14));
      }
    } else {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }

    return {
      id: `msg-${Date.now()}`,
      sender: 'assistant',
      text: respuestaLocal.text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      actions: respuestaLocal.actions
    };
  }

  // Caso 2: Con API Key -> Llamada a Gemini 1.5 Flash vía streaming SSE
  const systemInstruction = construirSystemPrompt(proyectosActivos, currentFondo);

  const contents = [
    {
      role: 'user',
      parts: [
        {
          text: `INSTRUCCIÓN DE SISTEMA PERMANENTE:\n${systemInstruction}\n\nPor favor, responde a partir de ahora actuando como este asesor.`
        }
      ]
    },
    {
      role: 'model',
      parts: [
        {
          text: 'Entendido. Soy el Asesor Virtual Fiduciario de Inverfondo. Responderé con calidez, claridad y rigor técnico fiduciario.'
        }
      ]
    }
  ];

  for (const m of historial.slice(-6)) {
    if (m.sender === 'user') {
      contents.push({ role: 'user', parts: [{ text: m.text }] });
    } else if (m.sender === 'assistant') {
      contents.push({ role: 'model', parts: [{ text: m.text }] });
    }
  }

  contents.push({ role: 'user', parts: [{ text: nuevoMensaje }] });

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse&key=${apiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents,
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 600
        }
      })
    });

    if (!response.ok || !response.body) {
      console.warn('Gemini stream falló con código:', response.status);
      const fallback = responderConMotorLocal(nuevoMensaje, proyectosActivos);
      if (onChunk) {
        const palabras = fallback.text.split(' ');
        let acumulado = '';
        for (let i = 0; i < palabras.length; i++) {
          acumulado += (i === 0 ? '' : ' ') + palabras[i];
          onChunk(acumulado);
          await new Promise((resolve) => setTimeout(resolve, 14));
        }
      }
      return {
        id: `msg-${Date.now()}`,
        sender: 'assistant',
        text: fallback.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: fallback.actions
      };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let textoCompleto = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lineas = buffer.split('\n');
      buffer = lineas.pop() || '';

      for (const linea of lineas) {
        const lim = linea.trim();
        if (lim.startsWith('data: ')) {
          const jsonStr = lim.slice(6).trim();
          if (jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const parte = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
            if (parte) {
              textoCompleto += parte;
              if (onChunk) {
                onChunk(textoCompleto);
              }
            }
          } catch {
            // Ignorar trozos incompletos
          }
        }
      }
    }

    if (!textoCompleto.trim()) {
      const fallback = responderConMotorLocal(nuevoMensaje, proyectosActivos);
      return {
        id: `msg-${Date.now()}`,
        sender: 'assistant',
        text: fallback.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: fallback.actions
      };
    }

    return {
      id: `msg-${Date.now()}`,
      sender: 'assistant',
      text: textoCompleto.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      actions: [
        {
          label: '📲 Continuar por WhatsApp',
          action: 'whatsapp',
          payload: `Hola Inverfondo, estuve chateando con el Asesor IA sobre el proyecto Family Homes La Lucía y quisiera coordinar una consulta comercial.`
        },
        { label: '🧮 Simular en Calculadora', action: 'simular' },
        { label: '🏗️ Ver Obras en Marcha', action: 'obras' }
      ]
    };
  } catch (error) {
    console.error('Error en conexión streaming con Gemini:', error);
    const fallback = responderConMotorLocal(nuevoMensaje, proyectosActivos);
    if (onChunk) {
      const palabras = fallback.text.split(' ');
      let acumulado = '';
      for (let i = 0; i < palabras.length; i++) {
        acumulado += (i === 0 ? '' : ' ') + palabras[i];
        onChunk(acumulado);
        await new Promise((resolve) => setTimeout(resolve, 14));
      }
    }
    return {
      id: `msg-${Date.now()}`,
      sender: 'assistant',
      text: fallback.text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      actions: fallback.actions
    };
  }
};

/**
 * Consulta estándar no-streaming a Google Gemini (retrocompatibilidad).
 */
export const consultarAsesorGemini = async (params: {
  historial: ChatMessage[];
  nuevoMensaje: string;
  proyectosActivos: FondoGuardado[];
  currentFondo?: FondoGuardado;
}): Promise<ChatMessage> => {
  return consultarAsesorGeminiStream(params);
};
