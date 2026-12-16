import { describe, it, expect } from 'vitest';
import {
  buildDossierWhatsAppUrl,
  buildDossierMailtoUrl,
  getDossierShareUrl,
  DEFAULT_DOSSIER_URL
} from './dossierShare';

describe('dossierShare - Compartir Dossier por WhatsApp, Email y Enlace', () => {
  it('genera el enlace de WhatsApp correctamente codificado y preserva acentos', () => {
    const url = 'https://inverfondo.com/dossier';
    const waUrl = buildDossierWhatsAppUrl(url);

    expect(waUrl.startsWith('https://wa.me/?text=')).toBe(true);
    const decoded = decodeURIComponent(waUrl.replace('https://wa.me/?text=', ''));
    expect(decoded).toContain('0% interés UVA');
    expect(decoded).toContain('USD 10.000');
    expect(decoded).toContain('Podés ver los números');
    expect(decoded).toContain(url);
  });

  it('genera el enlace mailto con asunto y cuerpo oficial correctamente codificados', () => {
    const url = 'https://inverfondo.com/dossier';
    const mailto = buildDossierMailtoUrl(url);

    expect(mailto.startsWith('mailto:?subject=')).toBe(true);
    const [, query] = mailto.split('?');
    const params = new URLSearchParams(query);

    expect(params.get('subject')).toBe(
      'Dossier para Inversores — Inverfondo | Inversión Fiduciaria Inmobiliaria'
    );
    const body = params.get('body') || '';
    expect(body).toContain('Family Homes La Lucía');
    expect(body).toContain('Art. 1666 CCCN');
    expect(body).toContain(url);
    expect(body).toContain('Equipo Inverfondo');
  });

  it('retorna URL por defecto cuando window no tiene origin', () => {
    const res = getDossierShareUrl();
    expect(typeof res).toBe('string');
    expect(res.length).toBeGreaterThan(0);
    if (typeof window === 'undefined') {
      expect(res).toBe(DEFAULT_DOSSIER_URL);
    }
  });
});
