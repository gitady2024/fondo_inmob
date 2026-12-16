import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Mail, Send, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { apiSendDossierEmail } from '../services/apiClient';
import { getDossierShareUrl } from '../utils/dossierShare';

interface DossierEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  dossierUrl?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DossierEmailModal: React.FC<DossierEmailModalProps> = ({
  isOpen,
  onClose,
  dossierUrl
}) => {
  const [email, setEmail] = useState('');
  const [nombre, setNombre] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [enviadoA, setEnviadoA] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setEnviadoA(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const targetUrl = dossierUrl || getDossierShareUrl();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const emailLimpio = email.trim().toLowerCase();
    if (!emailLimpio || !EMAIL_REGEX.test(emailLimpio)) {
      setErrorMsg('Ingresá un correo electrónico válido.');
      return;
    }

    setEnviando(true);
    const res = await apiSendDossierEmail({
      email: emailLimpio,
      nombre: nombre.trim() || undefined,
      mensaje: mensaje.trim() || undefined,
      dossierUrl: targetUrl,
      honeypot: honeypot.trim() || undefined
    });
    setEnviando(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'No se pudo enviar el dossier. Intentá nuevamente.');
      return;
    }

    setEnviadoA(res.sentTo || emailLimpio);
  };

  const handleResetAndClose = () => {
    setEmail('');
    setNombre('');
    setMensaje('');
    setHoneypot('');
    setErrorMsg(null);
    setEnviadoA(null);
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto no-print print:hidden"
      onClick={handleResetAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-email-modal-title"
    >
      <div
        className="bg-slate-950 border border-slate-800 rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 id="dossier-email-modal-title" className="text-sm sm:text-base font-extrabold text-white">
                Enviar Dossier por Email
              </h3>
              <p className="text-[11px] text-slate-400">
                Envío directo desde el servidor de Inverfondo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Cerrar modal"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contenido */}
        <div className="p-5">
          {enviadoA ? (
            <div className="text-center space-y-4 py-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold text-white">
                  ¡Dossier enviado con éxito!
                </h4>
                <p className="text-xs text-slate-300">
                  ¡Dossier enviado con éxito a <strong className="text-emerald-300">{enviadoA}</strong>!
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer transition"
              >
                Listo
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              {/* Campo honeypot anti-spam oculto */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                className="hidden"
              />

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Email del destinatario <span className="text-amber-400">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="inversor@empresa.com"
                  className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Nombre del destinatario <span className="text-slate-500 font-normal">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej: Carlos Martínez"
                  className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Mensaje adicional <span className="text-slate-500 font-normal">(opcional)</span>
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={mensaje}
                  onChange={(e) => setMensaje(e.target.value)}
                  placeholder="Nota personal antes del resumen ejecutivo..."
                  className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white placeholder-slate-500 outline-none transition resize-none"
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 cursor-pointer transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={enviando}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-2 shadow-lg shadow-emerald-600/20 cursor-pointer transition"
                >
                  {enviando ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Enviar Dossier</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
