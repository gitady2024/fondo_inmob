import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  ensureMarketingDB,
  evaluarComplianceArt1666,
  generarCampanaMultiAgente,
  calcularLeadScoring,
} = require('./marketingEngine.cjs');

describe('marketingEngine - Centro Multi-Agente en Stand-by', () => {
  it('inicia en modo stand-by por defecto', () => {
    const DB: any = {};
    ensureMarketingDB(DB);
    expect(DB.marketingConfig.activo).toBe(false);
    expect(DB.marketingConfig.modo).toBe('standby');
    expect(Array.isArray(DB.campanasMarketing)).toBe(true);
  });

  it('detecta claims prohibidos y valida cumplimiento Art. 1666 CCCN', () => {
    const malo = evaluarComplianceArt1666('Invertí hoy con rentabilidad garantizada y riesgo cero.');
    expect(malo.nivel).toBe('rechazado');
    expect(malo.hallazgos.length).toBeGreaterThanOrEqual(2);

    const bueno = evaluarComplianceArt1666(
      'Fideicomiso inmobiliario al costo (Art. 1666 CCCN) con avance certificado en portal.'
    );
    expect(bueno.nivel).toBe('aprobado');
    expect(bueno.scoreRiesgo).toBe(0);
  });

  it('orquesta Agente Gerente + 3 Subagentes generando UTMs, copies, guion y secuencia WhatsApp en stand-by', async () => {
    const DB: any = {};
    const campana = await generarCampanaMultiAgente(
      DB,
      {
        nombre: 'Campaña La Lucía USD',
        fondoId: 'f1',
        fondoNombre: 'Family Homes La Lucía',
        personaId: 'ahorrista_usd',
        presupuestoUsd: 800,
        canales: ['linkedin', 'instagram', 'tiktok', 'facebook', 'whatsapp'],
      },
      { skipRemoteAi: true }
    );

    expect(campana.estado).toBe('borrador_standby');
    expect(campana.compliance.nivel).toBe('aprobado');
    expect(campana.utms.linkedin).toContain('utm_source=linkedin');
    expect(campana.copiesPorCanal.whatsapp.toque4Reactivacion7d).toContain('Family Homes La Lucía');
    expect(campana.guionesVideo[0].escenas.length).toBe(4);
    expect(DB.campanasMarketing.length).toBe(1);
  });

  it('calcula Lead Scoring diferenciando prospectos calientes de fríos', () => {
    const caliente = calcularLeadScoring(
      {
        telefono: '+5491155556666',
        email: 'inversor@example.com',
        montoAnticipo: 12000,
        garantia: 'Propiedad en CABA',
        utmSource: 'linkedin',
      },
      [{ tipo: 'simulador_completo' }]
    );
    expect(caliente.categoria).toBe('caliente');
    expect(caliente.score).toBeGreaterThanOrEqual(70);

    const frio = calcularLeadScoring({ nombreApellido: 'Visitante' }, []);
    expect(frio.categoria).toBe('frio');
  });
});
