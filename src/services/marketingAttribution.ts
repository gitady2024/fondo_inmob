import { apiRegistrarEventoMarketing } from './apiClient';

export interface UtmAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
}

const UTM_STORAGE_KEY = 'inverfondo_utm_attribution_v1';

export function captureUtmFromCurrentUrl(): UtmAttribution {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source') || undefined;
    const utmMedium = params.get('utm_medium') || undefined;
    const utmCampaign = params.get('utm_campaign') || undefined;
    const utmContent = params.get('utm_content') || undefined;

    if (utmSource || utmMedium || utmCampaign || utmContent) {
      const payload: UtmAttribution = { utmSource, utmMedium, utmCampaign, utmContent };
      window.sessionStorage?.setItem(UTM_STORAGE_KEY, JSON.stringify(payload));
      return payload;
    }
  } catch {
    // Ignorar errores de storage
  }
  return getStoredUtmParams();
}

export function getStoredUtmParams(): UtmAttribution {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage?.getItem(UTM_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UtmAttribution) : {};
  } catch {
    return {};
  }
}

export function trackMarketingFunnelEvent(
  tipo: 'visita' | 'simulador_iniciado' | 'simulador_completo' | 'preinscripcion',
  fondoId: string
): void {
  const utm = captureUtmFromCurrentUrl();
  apiRegistrarEventoMarketing({
    tipo,
    fondoId: fondoId || 'default',
    utmSource: utm.utmSource || 'directo',
    utmMedium: utm.utmMedium || '',
    utmCampaign: utm.utmCampaign || '',
  }).catch(() => {});
}
