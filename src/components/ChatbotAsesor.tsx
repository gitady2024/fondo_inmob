import React, { useState, useEffect, useRef } from 'react';
import type { FondoGuardado } from '../services/fondoService';
import {
  type ChatMessage,
  consultarAsesorGeminiStream,
  getGeminiApiKey,
  setGeminiApiKey,
  syncChatbotKnowledgeFromServer
} from '../services/geminiService';
import { API_BASE_URL } from '../services/apiClient';
import { WHATSAPP_RAW_NUMBER } from '../types/preinscripcion';
import {
  X,
  Send,
  Sparkles,
  Bot,
  RotateCcw,
  Key,
  Check,
  ArrowRight,
  Zap,
  Trash2,
  ExternalLink
} from 'lucide-react';

interface ChatbotAsesorProps {
  proyectosActivos: FondoGuardado[];
  currentFondo?: FondoGuardado;
  onNavigate?: (route: 'landing' | 'app' | 'obras') => void;
  onOpenSimulador?: () => void;
}

const PREGUNTAS_RAPIDAS = [
  '¿Cómo funciona el fideicomiso al costo?',
  '¿Puedo ceder mi participación o alquilar?',
  '¿Dónde veo o descargo el Dossier para Inversores?',
  '¿Cómo agendar una videollamada?',
  '¿Por qué es mejor que un crédito UVA?',
  '¿Qué proyectos tienen disponibles hoy?'
];

export const ChatbotAsesor: React.FC<ChatbotAsesorProps> = ({
  proyectosActivos,
  currentFondo,
  onNavigate,
  onOpenSimulador
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [showConfigApiKey, setShowConfigApiKey] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasCustomKey, setHasCustomKey] = useState(false);
  const [hasUnreadNotification, setHasUnreadNotification] = useState(true);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'msg-welcome',
      sender: 'assistant',
      text: '¡Hola! Soy tu **Asesor Virtual Fiduciario** en **Inverfondo**.\n\nPuedo responder tus dudas sobre nuestros **Fideicomisos Inmobiliarios de Administración y Construcción al Costo (Arts. 1666–1707 CCyCN)**, cesión de participación, venta o alquiler, y simulación de cuotas. ¿En qué te puedo ayudar hoy?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      actions: [
        { label: '💡 ¿Cómo funciona?', action: 'simular' },
        { label: '🏗️ Ver proyectos activos', action: 'obras' },
        {
          label: '💬 Consultar por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera recibir asesoramiento comercial sobre sus fideicomisos inmobiliarios al costo.'
        }
      ]
    }
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const currentKey = getGeminiApiKey();
    setHasCustomKey(Boolean(currentKey));
    setApiKeyInput(currentKey);
  }, [showConfigApiKey]);

  useEffect(() => {
    if (isOpen) {
      syncChatbotKnowledgeFromServer(API_BASE_URL).catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setHasUnreadNotification(false);
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, messages, isTyping, streamingText]);

  const handleSendMessage = async (textToSend?: string) => {
    const messageContent = (textToSend || inputText).trim();
    if (!messageContent || isTyping) return;

    const userMsg: ChatMessage = {
      id: `msg-user-${Date.now()}`,
      sender: 'user',
      text: messageContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsTyping(true);
    setStreamingText('');

    try {
      const respuesta = await consultarAsesorGeminiStream({
        historial: [...messages, userMsg],
        nuevoMensaje: messageContent,
        proyectosActivos,
        currentFondo,
        onChunk: (parcial) => {
          setStreamingText(parcial);
        }
      });

      setStreamingText(null);
      setMessages((prev) => [...prev, respuesta]);
    } catch {
      setStreamingText(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-err-${Date.now()}`,
          sender: 'assistant',
          text: 'Disculpas, hubo una interrupción momentánea de conexión. Podés consultar de forma directa con nuestro equipo comercial por WhatsApp.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actions: [{ label: '💬 Consultar por WhatsApp', action: 'whatsapp' }]
        }
      ]);
    } finally {
      setIsTyping(false);
      setStreamingText(null);
    }
  };

  const handleActionClick = (action: string, payload?: string) => {
    if (action === 'simular') {
      if (onOpenSimulador) {
        onOpenSimulador();
      } else if (onNavigate) {
        onNavigate('app');
      }
      setIsOpen(false);
    } else if (action === 'obras') {
      if (onNavigate) {
        onNavigate('obras');
      }
      setIsOpen(false);
    } else if (action === 'whatsapp') {
      const defaultMsg =
        'Hola, estuve consultando con el Asesor IA de Inverfondo y me gustaría recibir asesoramiento personalizado sobre Family Homes La Lucía.';
      const finalMsg = encodeURIComponent(payload || defaultMsg);
      window.open(`https://wa.me/${WHATSAPP_RAW_NUMBER}?text=${finalMsg}`, '_blank');
    }
  };

  const handleSaveApiKey = () => {
    setGeminiApiKey(apiKeyInput);
    const keyValida = Boolean(apiKeyInput.trim());
    setHasCustomKey(keyValida);
    setShowConfigApiKey(false);

    // Mensaje confirmatorio en el chat
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-sys-${Date.now()}`,
        sender: 'assistant',
        text: keyValida
          ? '✨ **Google Gemini AI activado con éxito.** A partir de ahora contás con razonamiento de Inteligencia Artificial completo y streaming ultrarrápido.'
          : 'ℹ️ Se eliminó la clave API personalizada. El asesor vuelve a operar en **Modo Local Inteligente**.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  const handleClearApiKey = () => {
    setApiKeyInput('');
    setGeminiApiKey('');
    setHasCustomKey(false);
    setShowConfigApiKey(false);
  };

  const handleResetChat = () => {
    setStreamingText(null);
    setMessages([
      {
        id: `msg-${Date.now()}`,
        sender: 'assistant',
        text: '¡Conversación reiniciada! ¿Qué consulta tenés sobre los planes fiduciarios al costo de **Inverfondo** o el proyecto **Family Homes La Lucía**?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: [
          { label: '💡 ¿Cómo funciona?', action: 'simular' },
          { label: '🏗️ Ver proyectos activos', action: 'obras' },
          {
            label: '💬 Hablar por WhatsApp',
            action: 'whatsapp',
            payload: 'Hola Inverfondo, quisiera recibir información sobre el plan fiduciario de Family Homes La Lucía.'
          }
        ]
      }
    ]);
  };

  return (
    <aside aria-label="Asistente Virtual" className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 font-sans print:hidden">
      {/* ==================================================================== */}
      {/* 1. BOTÓN FLOTANTE COMPACTO (ESTADO CERRADO)                          */}
      {/* ==================================================================== */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Abrir Asesor IA de Inverfondo"
          title="¿Dudas sobre el plan? Consultá al Asesor IA"
          className="group h-12 w-12 sm:h-11 sm:w-auto sm:pl-2 sm:pr-3.5 rounded-full bg-slate-950/90 hover:bg-slate-900 border border-slate-700/80 hover:border-emerald-500/60 text-white shadow-lg shadow-black/50 hover:shadow-emerald-500/15 hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer backdrop-blur-xl flex items-center justify-center sm:gap-2"
        >
          {/* Avatar compacto con punto de estado */}
          <span className="relative shrink-0 flex items-center justify-center">
            <span className="w-8 h-8 sm:w-7 sm:h-7 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-sm">
              <Bot className="w-4 h-4 stroke-[2.2]" />
            </span>
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-slate-950 ${
                hasUnreadNotification ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500'
              }`}
            />
          </span>

          {/* Etiqueta breve solo en tablet/desktop */}
          <span className="hidden sm:inline text-xs font-bold tracking-tight text-slate-100 group-hover:text-white whitespace-nowrap">
            Asesor IA
          </span>
        </button>
      )}

      {/* ==================================================================== */}
      {/* 2. VENTANA DE CHAT (ESTADO ABIERTO)                                  */}
      {/* ==================================================================== */}
      {isOpen && (
        <div className="w-[calc(100vw-1.5rem)] sm:w-[420px] h-[570px] max-h-[calc(100dvh-5rem)] bg-slate-950/95 backdrop-blur-2xl border border-slate-800 rounded-3xl shadow-2xl shadow-black/80 flex flex-col overflow-hidden animate-fade-in transition-all">
          {/* CABECERA INSTITUCIONAL */}
          <header className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-sm">
                  <Bot className="w-4 h-4 stroke-[2.2]" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 border-2 border-slate-900 rounded-full" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-extrabold text-white tracking-tight leading-none">
                    Asesor IA
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded-full leading-none">
                    24/7
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${hasCustomKey ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  {hasCustomKey ? 'Gemini AI • En línea' : 'Asistente Fiduciario'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* Botón Configurar API Key */}
              <button
                type="button"
                onClick={() => setShowConfigApiKey((prev) => !prev)}
                className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                  hasCustomKey
                    ? 'text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
                title={hasCustomKey ? 'API Key de Gemini Configurada' : 'Configurar Google Gemini API Key'}
              >
                <Key className="w-4 h-4" />
              </button>

              {/* Botón Reiniciar conversación */}
              <button
                type="button"
                onClick={handleResetChat}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg text-xs transition cursor-pointer"
                title="Reiniciar chat"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Botón Cerrar */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg text-xs transition cursor-pointer ml-1"
                title="Minimizar asesor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* PANEL DE CONFIGURACIÓN API KEY */}
          {showConfigApiKey && (
            <div className="bg-slate-900 p-3.5 border-b border-slate-800 text-xs text-slate-300 space-y-2.5 animate-fade-in shrink-0">
              <div className="flex items-center justify-between font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-400" /> Google Gemini API Key
                </span>
                {hasCustomKey ? (
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                    <Zap className="w-2.5 h-2.5" /> Conectado
                  </span>
                ) : (
                  <span className="text-[10px] text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded-full font-bold">
                    Opcional
                  </span>
                )}
              </div>

              <p className="text-[11px] text-slate-400 leading-snug">
                Con tu clave gratuita de Google Gemini 1.5 Flash el asesor razona libremente en tiempo real. Podés obtenerla en{' '}
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-amber-400 hover:underline inline-flex items-center gap-0.5"
                >
                  aistudio.google.com <ExternalLink className="w-2.5 h-2.5" />
                </a>.
              </p>

              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="Pegar AIzaSy..."
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500 font-mono"
                />
                <button
                  type="button"
                  onClick={handleSaveApiKey}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer transition shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </button>
                {hasCustomKey && (
                  <button
                    type="button"
                    onClick={handleClearApiKey}
                    className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-xl text-xs transition cursor-pointer"
                    title="Eliminar clave"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* CUERPO DEL CHAT (MENSAJES) */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 space-y-1.5 leading-relaxed shadow-sm ${
                    msg.sender === 'user'
                      ? 'bg-amber-500 text-slate-950 font-medium rounded-tr-sm'
                      : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-sm'
                  }`}
                >
                  <div className="whitespace-pre-wrap">
                    {msg.text.split('\n\n').map((paragraph, pIdx) => (
                      <p key={pIdx} className={pIdx > 0 ? 'mt-2' : ''}>
                        {paragraph.split('**').map((part, i) =>
                          i % 2 === 1 ? (
                            <strong key={i} className={msg.sender === 'user' ? 'font-black' : 'font-bold text-white'}>
                              {part}
                            </strong>
                          ) : (
                            part
                          )
                        )}
                      </p>
                    ))}
                  </div>

                  {/* Acciones sugeridas dentro del mensaje */}
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="pt-2 flex flex-wrap gap-1.5 border-t border-slate-800/80 mt-2">
                      {msg.actions.map((act, actIdx) => (
                        <button
                          key={actIdx}
                          type="button"
                          onClick={() => handleActionClick(act.action, act.payload)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer active:scale-95"
                        >
                          <span>{act.label}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <span className="text-[10px] text-slate-500 px-1 mt-1">
                  {msg.timestamp}
                </span>
              </div>
            ))}

            {/* Mensaje en tiempo real mientras hace streaming */}
            {streamingText !== null && (
              <div className="flex flex-col items-start animate-fade-in">
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 space-y-1.5 leading-relaxed shadow-sm bg-slate-900 border border-indigo-500/30 text-slate-200">
                  {streamingText.trim().length === 0 ? (
                    <div className="flex items-center gap-2 text-indigo-300 py-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                      <span className="text-[11px]">Calculando respuesta...</span>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">
                      {streamingText.split('\n\n').map((paragraph, pIdx) => (
                        <p key={pIdx} className={pIdx > 0 ? 'mt-2' : ''}>
                          {paragraph.split('**').map((part, i) =>
                            i % 2 === 1 ? (
                              <strong key={i} className="font-bold text-white">
                                {part}
                              </strong>
                            ) : (
                              part
                            )
                          )}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-[10px] text-indigo-400/80 px-1 mt-1 flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 animate-pulse text-amber-400" />
                  Escribiendo en vivo...
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* CHIPS DE PREGUNTAS FRECUENTES RÁPIDAS (1-CLIC) */}
          <div className="px-3 py-1.5 border-t border-slate-800/80 bg-slate-900/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {PREGUNTAS_RAPIDAS.map((pregunta, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(pregunta)}
                disabled={isTyping}
                className="whitespace-nowrap px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[10px] font-medium border border-slate-700/60 transition cursor-pointer shrink-0 disabled:opacity-50"
              >
                {pregunta}
              </button>
            ))}
          </div>

          {/* CAJA DE TEXTO / FOOTER */}
          <footer className="p-3 bg-slate-900/90 border-t border-slate-800 flex items-center gap-2 shrink-0">
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder="Escribí tu consulta o tu presupuesto..."
              className="flex-1 bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
              disabled={isTyping}
            />

            <button
              type="button"
              onClick={() => handleSendMessage()}
              disabled={!inputText.trim() || isTyping}
              className="w-9 h-9 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 flex items-center justify-center transition cursor-pointer shadow-md shadow-amber-500/20 active:scale-95 shrink-0"
              title="Enviar mensaje"
            >
              <Send className="w-4 h-4 stroke-[2.5]" />
            </button>
          </footer>
        </div>
      )}
    </aside>
  );
};
