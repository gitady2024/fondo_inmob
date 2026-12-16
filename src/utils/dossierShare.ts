export const DEFAULT_DOSSIER_URL = 'https://inverfondo.com/dossier';

/**
 * Devuelve la URL pública dinámica del Dossier para Inversores.
 */
export function getDossierShareUrl(): string {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return DEFAULT_DOSSIER_URL;
  }
  if (window.location.protocol === 'file:') {
    return `${DEFAULT_DOSSIER_URL}`;
  }
  return `${window.location.origin}/dossier`;
}

/**
 * Construye el enlace wa.me pre-cargado y codificado para compartir por WhatsApp.
 */
export function buildDossierWhatsAppUrl(dossierUrl: string = getDossierShareUrl()): string {
  const texto = `Hola! Te comparto el Dossier para Inversores de Inverfondo (Fideicomiso Inmobiliario al Costo Real, 0% interés UVA y entrada desde USD 10.000). Podés ver los números, el marco legal y el avance de obra acá: ${dossierUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

/**
 * Construye el enlace mailto: pre-cargado y codificado para compartir por Email.
 */
export function buildDossierMailtoUrl(dossierUrl: string = getDossierShareUrl()): string {
  const subject = 'Dossier para Inversores — Inverfondo | Inversión Fiduciaria Inmobiliaria';
  const body = `Hola,

Te comparto el Dossier Ejecutivo para Inversores de Inverfondo, con el detalle de nuestro modelo de Fideicomiso al Costo Real (Art. 1666 CCCN), comparativa frente al crédito UVA, condiciones de operatoria y el avance de nuestra obra activa Family Homes La Lucía.

Podés leerlo online o descargarlo en PDF desde este enlace:
${dossierUrl}

Quedo a disposición para coordinar una videollamada de 15 minutos y revisar los números en detalle.

Saludos,
Equipo Inverfondo`;

  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Copia la URL del Dossier al portapapeles usando Clipboard API con fallback seguro.
 */
export async function copyDossierUrl(dossierUrl: string = getDossierShareUrl()): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(dossierUrl);
      return true;
    } catch {
      // Continuar al fallback
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = dossierUrl;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}
