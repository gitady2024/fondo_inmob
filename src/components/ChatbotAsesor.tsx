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
  'Tengo USD 20.000, ¿cuánto pago de cuota?',
  '¿Dónde veo o descargo el Dossier para Inversores?',
  '¿Cómo agendar una videollamada?',
  '¿Por qué es mejor que un crédito UVA?',
  '¿Qué obras tienen disponibles hoy?'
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
      text: '¡Hola! Soy tu **Asesor Virtual Fiduciario** en **Inverfondo**.\n\nPuedo responder cualquier duda sobre cómo funciona el sistema al costo, calcular tus cuotas al instante para **Family Homes La Lucía** (USD 75.000 en 36 meses), o comparar nuestro plan con créditos UVA. ¿En qué te puedo ayudar hoy?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      actions: [
        { label: '💡 ¿Cómo funciona?', action: 'simular' },
        { label: '🏗️ Ver proyecto activo', action: 'obras' },
        {
          label: '💬 Consultar por WhatsApp',
          action: 'whatsapp',
          payload: 'Hola Inverfondo, quisiera recibir asesoramiento comercial sobre el proyecto Family Homes La Lucía.'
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
      {/* 1. BOTÓN FLOTANTE (ESTADO CERRADO)                                   */}
      {/* ==================================================================== */}
      {!isOpen && (
        <div className="relative group">
          {/* Badge o notificación flotante superior sutil (solo desktop) */}
          {hasUnreadNotification && (
            <div className="hidden sm:flex absolute -top-10 right-2 bg-slate-900/95 text-amber-300 text-[11px] font-bold px-3 py-1.5 rounded-full border border-amber-500/40 shadow-xl whitespace-nowrap animate-bounce items-center gap-1.5 pointer-events-none backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>¿Dudas del plan? Hablá con nuestra IA</span>
            </div>
          )}

          {/* BOTÓN TECNOLÓGICO: Ícono Circular en Móviles / Cápsula Completa en Desktop */}
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="group w-14 h-14 sm:w-auto sm:h-auto p-0 sm:px-4 sm:py-3 rounded-full bg-slate-950/95 hover:bg-slate-900 border-2 border-indigo-500/70 hover:border-indigo-400 text-white shadow-2xl shadow-indigo-500/30 hover:shadow-indigo-500/50 hover:scale-[1.03] active:scale-95 transition-all cursor-pointer backdrop-blur-xl relative overflow-hidden ring-4 ring-indigo-500/10 flex items-center justify-center sm:gap-3"
            title="Abrir Asesor Virtual de Inverfondo con Inteligencia Artificial"
          >
            {/* Resplandor ambiental de fondo */}
            <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/15 via-purple-500/10 to-amber-500/15 opacity-80 group-hover:opacity-100 transition-opacity" />

            {/* Avatar / Ícono de Robot con Halo Tecnológico */}
            <div className="relative shrink-0 flex items-center justify-center">
              <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/40 border border-indigo-400/50 group-hover:rotate-6 transition-transform duration-300">
                <Bot className="w-6 h-6 text-white stroke-[2.2]" />
              </div>
              {/* Punto verde pulsante de estado "En línea" */}
              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-400 border-2 border-slate-950 rounded-full animate-pulse shadow-sm" />
            </div>

            {/* Texto y Leyenda destacada (Visible en pantallas medianas y desktop) */}
            <div className="hidden sm:flex flex-col text-left pr-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-black text-white tracking-tight leading-none group-hover:text-indigo-200 transition-colors">
                  Asesor Virtual IA
                </span>
                <span className="text-[9px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 px-1.5 py-0.5 rounded-full shadow-sm flex items-center gap-0.5 leading-none shrink-0">
                  <Sparkles className="w-2.5 h-2.5" /> 24/7
                </span>
              </div>
              <span className="text-[10px] sm:text-[11px] font-medium text-slate-300 group-hover:text-white transition-colors mt-1 leading-tight flex items-center gap-1">
                <span>¿Dudas sobre el plan? Chateá acá</span>
                <ArrowRight className="w-3 h-3 text-amber-400 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </button>
        </div>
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
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-600 border border-indigo-400/40 flex items-center justify-center text-white shadow-md shadow-indigo-600/30">
                  <Bot className="w-5 h-5 stroke-[2.2]" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-400 border-2 border-slate-900 rounded-full animate-pulse" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-extrabold text-white tracking-tight leading-none">
                    Asesor Fiduciario IA
                  </span>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 px-1.5 py-0.5 rounded-full shadow-sm flex items-center gap-0.5 leading-none">
                    <Sparkles className="w-2.5 h-2.5" /> 24/7
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${hasCustomKey ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  {hasCustomKey ? 'Gemini AI • Streaming' : 'Modo Heurístico Activo'}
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
