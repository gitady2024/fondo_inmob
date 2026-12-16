import React, { useState, useRef, useEffect } from 'react';
import { Share2, Mail, Link2, Check, ChevronDown, MessageCircle } from 'lucide-react';
import {
  buildDossierWhatsAppUrl,
  copyDossierUrl,
  getDossierShareUrl
} from '../utils/dossierShare';
import { DossierEmailModal } from './DossierEmailModal';

interface DossierShareButtonsProps {
  variant?: 'inline' | 'dropdown';
  buttonLabel?: string;
}

/**
 * Icono compacto de WhatsApp (SVG liviano) para identificación inmediata.
 */
const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2.05 22l5.3-1.39a9.86 9.86 0 0 0 4.69 1.19h.01c5.46 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.13-2.9-7A9.84 9.84 0 0 0 12.04 2Zm5.75 14.08c-.24.68-1.42 1.3-1.97 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.91-1.26-4.81-4.19-4.96-4.39-.14-.19-1.18-1.57-1.18-3s.75-2.12 1.01-2.41c.27-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.83 2.02.9 2.17.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.59.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.69-.17 1.37Z" />
  </svg>
);

export const DossierShareButtons: React.FC<DossierShareButtonsProps> = ({
  variant = 'inline',
  buttonLabel = 'Compartir Dossier'
}) => {
  const [copiado, setCopiado] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const dossierUrl = getDossierShareUrl();
  const waUrl = buildDossierWhatsAppUrl(dossierUrl);

  const handleCopy = async () => {
    const ok = await copyDossierUrl(dossierUrl);
    if (ok) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    }
  };

  if (variant === 'dropdown') {
    return (
      <div className="relative inline-block no-print print:hidden" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 hover:border-amber-500/40 text-xs sm:text-sm font-semibold text-amber-300 hover:text-amber-200 transition cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 text-amber-400" />
          <span>{copiado ? '¡Enlace copiado!' : buttonLabel}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
        </button>

        {menuOpen && (
          <div className="absolute right-0 sm:left-0 mt-2 w-60 rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl p-1.5 z-50 text-left">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/15 flex items-center gap-2.5 transition"
            >
              <WhatsAppIcon className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Enviar por WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setEmailModalOpen(true);
              }}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-200 hover:text-white hover:bg-indigo-500/15 flex items-center gap-2.5 transition cursor-pointer"
            >
              <Mail className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Enviar por Email</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await handleCopy();
                setTimeout(() => setMenuOpen(false), 700);
              }}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-200 hover:text-white hover:bg-slate-800 flex items-center gap-2.5 transition cursor-pointer"
            >
              {copiado ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-300">¡Enlace copiado!</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Copiar enlace</span>
                </>
              )}
            </button>
          </div>
        )}
        <DossierEmailModal
          isOpen={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          dossierUrl={dossierUrl}
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 no-print print:hidden">
      {/* Enviar por WhatsApp */}
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Enviar Dossier por WhatsApp"
        aria-label="Enviar por WhatsApp"
        className="px-2.5 sm:px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 hover:text-emerald-200 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap"
      >
        <WhatsAppIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span className="hidden md:inline">Enviar por WhatsApp</span>
      </a>

      {/* Enviar por Email */}
      <button
        type="button"
        onClick={() => setEmailModalOpen(true)}
        title="Enviar Dossier por Email"
        aria-label="Enviar por Email"
        className="px-2.5 sm:px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
      >
        <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
        <span className="hidden md:inline">Enviar por Email</span>
      </button>

      {/* Copiar Link */}
      <button
        type="button"
        onClick={handleCopy}
        title="Copiar enlace del Dossier"
        aria-label="Copiar link"
        className={`px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
          copiado
            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
            : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-amber-300 hover:text-amber-200'
        }`}
      >
        {copiado ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="hidden sm:inline">¡Copiado!</span>
          </>
        ) : (
          <>
            <Link2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden md:inline">Copiar link</span>
          </>
        )}
      </button>

      {/* Mensaje accesible en móvil cuando se copia */}
      {copiado && (
        <span className="sm:hidden text-[11px] font-bold text-emerald-400 flex items-center gap-1">
          <MessageCircle className="w-3 h-3 hidden" />
          ¡Copiado!
        </span>
      )}

      <DossierEmailModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        dossierUrl={dossierUrl}
      />
    </div>
  );
};
