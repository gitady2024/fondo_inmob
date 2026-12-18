import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { construirSystemPrompt, responderConMotorLocal } from './geminiService';

const require = createRequire(import.meta.url);
const { generarConocimientoChatbot } = require('../../scripts/syncChatbotKnowledge.cjs');

describe('Agente Sincronizador de Conocimiento IA (Chatbot)', () => {
  it('extrae enlaces oficiales y capacidades vigentes desde el código fuente real', () => {
    const kb = generarConocimientoChatbot();
    expect(kb.enlacesOficiales.googleMeet).toBe('https://calendar.app.google/RK4A7AcDY8dNk8ht8');
    expect(kb.enlacesOficiales.dossier).toBe('https://inverfondo.com/dossier');
    expect(kb.enlacesOficiales.infolegArt1666).toContain('servicios.infoleg.gob.ar');

    const ids = kb.capacidadesActivas.map((c: any) => c.id);
    expect(ids).toContain('dossier_inversores');
    expect(ids).toContain('dossier_email_directo');
    expect(ids).toContain('partner_inmobiliarias');
    expect(ids).toContain('datos_fiscales_arca');
  });

  it('inyecta el conocimiento sincronizado en el System Prompt y responde en fallback sobre Dossier y Meet', () => {
    const prompt = construirSystemPrompt([]);
    expect(prompt).toContain('https://inverfondo.com/dossier');
    expect(prompt).toContain('https://calendar.app.google/RK4A7AcDY8dNk8ht8');
    expect(prompt).toContain('Portal Partner de Inmobiliarias');

    const respDossier = responderConMotorLocal('¿Dónde puedo descargar el dossier en PDF?', []);
    expect(respDossier.text).toContain('/dossier');
    expect(respDossier.text).toContain('Family Homes La Lucía');

    const respMeet = responderConMotorLocal('¿Cómo puedo agendar una videollamada?', []);
    expect(respMeet.text).toContain('https://calendar.app.google/RK4A7AcDY8dNk8ht8');
  });
});
