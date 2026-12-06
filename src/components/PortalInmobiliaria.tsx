import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  KeyRound,
  Tag,
  Users,
  Download,
  RefreshCw,
  LogOut,
  Plus,
  X,
  MessageCircle,
  MapPin,
  CheckCircle2,
  Mail,
  Sparkles,
} from 'lucide-react';
import jsPDF from 'jspdf';
import type { UserProfile } from '../types/auth';
import {
  type MandatoInmobiliario,
  apiGetMandatosInmobiliarios,
  apiCrearMandatoInmobiliario,
  apiActualizarMandatoInmobiliario,
  apiElegirUnidadPartner,
  apiRegistrarInteresadoMandato,
  apiNotificarCambioCuenta,
  getSocioEmailFromLocalStorage,
} from '../services/apiClient';
import { getStoredFondosSync } from '../services/fondoService';

interface PortalInmobiliariaProps {
  user: UserProfile;
  onSignOut?: () => void;
  onShowToast?: (msg: string) => void;
}

function descargarFichaComercialPDF(m: MandatoInmobiliario) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, w, 90, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('FICHA COMERCIAL DE UNIDAD', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(56, 189, 248);
  doc.text(`${m.fondoNombre} • Gestión Autorizada por Fideicomiso`, 40, 58);

  let y = 125;
  const rows: [string, string][] = [
    ['Operación', m.tipoGestion === 'arriendo' ? 'ALQUILER / ARRIENDO' : 'VENTA / CESIÓN FIDUCIARIA'],
    ['Unidad Funcional', m.socioUnidad],
    ['Ubicación en Edificio', m.pisoLetra || 'A confirmar'],
    ['Superficie Total', m.superficieM2 ? `${m.superficieM2} m²` : 'Según plano aprobado'],
    ['Avance de Obra', `${m.avancePct || 30}% Certificado`],
    ['Valor de Referencia', `USD ${Number(m.precioObjetivoUsd || 0).toLocaleString('es-AR')}`],
    ['Estado Actual', (m.estadoComercial || 'disponible').toUpperCase()],
    ['Inmobiliaria Autorizada', m.corredorNombre || m.corredorEmail],
  ];

  doc.setFontSize(10.5);
  rows.forEach(([k, v], i) => {
    if (i % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(40, y - 14, w - 80, 24, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(k, 48, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(v), 220, y);
    y += 26;
  });

  if (m.observacionesSocio) {
    y += 12;
    doc.setFont('helvetica', 'bold');
    doc.text('Características y Detalles:', 40, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(m.observacionesSocio, w - 80);
    doc.text(lines, 40, y);
  }

  doc.save(`Ficha_${m.socioUnidad.replace(/\s+/g, '_')}_${m.tipoGestion}.pdf`);
}

export const PortalInmobiliaria: React.FC<PortalInmobiliariaProps> = ({
  user,
  onSignOut,
  onShowToast,
}) => {
  const [mandatos, setMandatos] = useState<MandatoInmobiliario[]>([]);
  const [disponibles, setDisponibles] = useState<MandatoInmobiliario[]>([]);
  const [vistaPartner, setVistaPartner] = useState<'cartera' | 'disponibles'>('disponibles');
  const [loading, setLoading] = useState(true);
  const [eligiendoId, setEligiendoId] = useState<string | null>(null);
  const [partnerWhatsapp, setPartnerWhatsapp] = useState('+54 9 264 555 0000');
  const [partnerMatricula, setPartnerMatricula] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'arriendo' | 'venta'>('todos');
  const [mandatoInteresados, setMandatoInteresados] = useState<MandatoInmobiliario | null>(null);
  const [intNombre, setIntNombre] = useState('');
  const [intTelefono, setIntTelefono] = useState('');
  const [intComentario, setIntComentario] = useState('');
  const [guardandoInt, setGuardandoInt] = useState(false);

  const cargarCartera = useCallback(async () => {
    setLoading(true);
    let [dataCartera, dataDisponibles] = await Promise.all([
      apiGetMandatosInmobiliarios(user.email ? { corredorEmail: user.email } : undefined),
      apiGetMandatosInmobiliarios({ disponiblesParaPartner: true }),
    ]);

    // Sincronizar unidades que tengan comisionPartner > 0 en gastosPorUnidad
    const fondosLocales = getStoredFondosSync();
    const existentes = [...(dataCartera || []), ...(dataDisponibles || [])];
    const faltantes: Array<Promise<MandatoInmobiliario | null>> = [];
    for (const f of fondosLocales) {
      const gpu = f.gastosPorUnidad || {};
      for (const [socioIdStr, g] of Object.entries(gpu)) {
        const sId = Number(socioIdStr);
        if (!sId || !g || Number(g.comisionPartner || 0) <= 0) continue;
        const yaExiste = existentes.some(
          (m) => m.fondoId === f.id && Number(m.socioId) === sId && m.estadoMandato !== 'cancelado_uso_personal'
        );
        if (!yaExiste) {
          faltantes.push(
            apiCrearMandatoInmobiliario({
              fondoId: f.id,
              fondoNombre: f.nombre,
              socioId: sId,
              socioNombre: `Socio D${sId}`,
              socioUnidad: `Departamento ${sId}`,
              tipoGestion: g.tipoMandatoPartner === 'venta' ? 'venta' : 'arriendo',
              precioObjetivoUsd: Number(f.params?.costoDepto) || 75000,
              comisionPct: Number(g.comisionPartner) || 3,
              observacionesSocio: 'Habilitada con participación Partner Inmobiliaria (3%).',
            })
          );
        }
      }
    }
    if (faltantes.length > 0) {
      await Promise.all(faltantes);
      [dataCartera, dataDisponibles] = await Promise.all([
        apiGetMandatosInmobiliarios(user.email ? { corredorEmail: user.email } : undefined),
        apiGetMandatosInmobiliarios({ disponiblesParaPartner: true }),
      ]);
    }

    if (dataCartera) setMandatos(dataCartera);
    if (dataDisponibles) setDisponibles(dataDisponibles);
    setLoading(false);
  }, [user.email]);

  useEffect(() => {
    cargarCartera();
  }, [cargarCartera]);

  const handleElegirUnidad = async (m: MandatoInmobiliario) => {
    setEligiendoId(m.id);
    const res = await apiElegirUnidadPartner(m.id, {
      corredorId: user.id,
      corredorNombre: user.nombre,
      corredorEmail: user.email,
      corredorWhatsapp: partnerWhatsapp.trim(),
      corredorTelefono: partnerWhatsapp.trim(),
      corredorInmobiliaria: user.nombre,
      corredorMatricula: partnerMatricula.trim(),
    });
    setEligiendoId(null);
    if (res?.mandato) {
      setDisponibles((prev) => prev.filter((x) => x.id !== m.id));
      setMandatos((prev) => [res.mandato, ...prev.filter((x) => x.id !== res.mandato.id)]);
      setVistaPartner('cartera');
      const emailMsg = res.emailNotification?.enviado
        ? 'Email automático enviado a Admin y al Socio con tus datos.'
        : 'Notificación registrada para Admin y Socio con tus datos de contacto.';
      onShowToast?.(`✅ Unidad ${m.socioUnidad} elegida para ofrecer. ${emailMsg}`);
    } else {
      onShowToast?.('⚠️ No se pudo elegir la unidad en este momento.');
    }
  };

  const filtrados = useMemo(() => {
    return mandatos.filter((m) => filtroTipo === 'todos' || m.tipoGestion === filtroTipo);
  }, [mandatos, filtroTipo]);

  const kpis = useMemo(() => {
    const total = mandatos.length;
    const arriendo = mandatos.filter((m) => m.tipoGestion === 'arriendo').length;
    const venta = mandatos.filter((m) => m.tipoGestion === 'venta').length;
    const interesados = mandatos.reduce((acc, m) => acc + (m.interesados?.length || 0), 0);
    return { total, arriendo, venta, interesados };
  }, [mandatos]);

  const handleAgregarInteresado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mandatoInteresados || !intNombre.trim()) return;
    setGuardandoInt(true);
    const updated = await apiRegistrarInteresadoMandato(mandatoInteresados.id, {
      nombre: intNombre.trim(),
      telefono: intTelefono.trim(),
      comentario: intComentario.trim(),
      estadoVisita: 'contactado',
    });
    setGuardandoInt(false);
    if (updated) {
      setMandatos((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setMandatoInteresados(updated);
      setIntNombre('');
      setIntTelefono('');
      setIntComentario('');
      apiNotificarCambioCuenta({
        usuarioEmail: user.email,
        usuarioNombre: user.nombre,
        usuarioRol: user.role,
        isGuest: user.isGuest,
        destinatariosExtra: [updated.socioEmail || getSocioEmailFromLocalStorage(updated.socioId)].filter(Boolean),
        accion: 'Registro de interesado en unidad',
        detalle: `Unidad: ${updated.socioUnidad} (${updated.fondoNombre}) | Interesado: ${intNombre.trim()} (${intTelefono.trim() || 'Sin tel.'})`
      });
      onShowToast?.('✅ Interesado registrado en la unidad.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabecera */}
      <div className="bg-slate-900/90 border border-cyan-500/30 rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3.5 text-center sm:text-left flex-col sm:flex-row">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
              <span>Portal Inmobiliaria Partner</span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 whitespace-nowrap">
                Arriendos & Ventas
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white mt-0.5">
              Bienvenido, {user.nombre}
            </h2>
            <p className="text-xs text-slate-400">
              {user.email} • Cartera exclusiva de unidades autorizadas por el Fideicomiso
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
          <button
            type="button"
            onClick={cargarCartera}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Salir de la cuenta</span>
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-slate-400">Unidades en Cartera</div>
          <div className="text-2xl font-bold text-white mt-1">{kpis.total}</div>
        </div>
        <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-cyan-400">En Arriendo</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">{kpis.arriendo}</div>
        </div>
        <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-indigo-400">En Venta / Cesión</div>
          <div className="text-2xl font-bold text-indigo-300 mt-1">{kpis.venta}</div>
        </div>
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-emerald-400">Interesados Activos</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1">{kpis.interesados}</div>
        </div>
      </div>

      {/* Datos de Contacto del Partner (se envían por email al elegir unidad) */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
            Teléfono / WhatsApp de Contacto Directo
          </label>
          <input
            type="text"
            value={partnerWhatsapp}
            onChange={(e) => setPartnerWhatsapp(e.target.value)}
            placeholder="+54 9 264 ..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-cyan-500"
          />
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
            Matrícula Profesional / Registro (Opcional)
          </label>
          <input
            type="text"
            value={partnerMatricula}
            onChange={(e) => setPartnerMatricula(e.target.value)}
            placeholder="Ej: Mat. CPI N° 142"
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Selector de Vista: Disponibles para Elegir vs Mi Cartera Activa */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setVistaPartner('disponibles')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              vistaPartner === 'disponibles'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Unidades Disponibles ({disponibles.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setVistaPartner('cartera')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              vistaPartner === 'cartera'
                ? 'bg-cyan-600 text-white border-cyan-500'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Mi Cartera Elegida ({mandatos.length})</span>
          </button>
        </div>

        {vistaPartner === 'cartera' && (
          <div className="flex flex-wrap items-center gap-2">
            {(['todos', 'arriendo', 'venta'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFiltroTipo(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer ${
                  filtroTipo === t
                    ? 'bg-cyan-600 text-white border-cyan-500'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {t === 'todos' ? 'Todas' : t === 'arriendo' ? 'Arriendos' : 'Ventas'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tarjetas de Unidades */}
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-400">Cargando unidades y mandatos...</div>
      ) : vistaPartner === 'disponibles' ? (
        disponibles.length === 0 ? (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
            <Sparkles className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-300">No hay unidades pendientes por elegir en este momento</p>
            <p className="text-xs text-slate-500">
              Cuando un socio elija mandato de Alquiler o Venta en su unidad, aparecerá aquí para que puedas tomarla.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {disponibles.map((m) => (
              <div
                key={m.id}
                className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-black text-white">{m.socioUnidad}</span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase whitespace-nowrap bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                        {m.tipoGestion === 'arriendo' ? 'Mandato Alquiler' : 'Mandato Venta'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {m.fondoNombre} • Socio: <strong className="text-slate-200">{m.socioNombre}</strong>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-emerald-300 whitespace-nowrap">
                      USD {Number(m.precioObjetivoUsd || 0).toLocaleString('es-AR')}
                    </div>
                    <div className="text-[11px] text-cyan-300 font-bold whitespace-nowrap">
                      Comisión: 3%
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  Al presionar <strong className="text-white">Elegir Unidad para Ofrecer</strong>, se marcará en el proyecto, en el panel del socio y del administrador, y se disparará un email automático con todos tus datos de contacto.
                </div>

                <button
                  type="button"
                  disabled={eligiendoId === m.id}
                  onClick={() => handleElegirUnidad(m)}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{eligiendoId === m.id ? 'Registrando y enviando emails...' : 'Elegir Unidad para Ofrecer'}</span>
                </button>
              </div>
            ))}
          </div>
        )
      ) : filtrados.length === 0 ? (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <Building2 className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-300">No tenés unidades elegidas todavía</p>
          <p className="text-xs text-slate-500">
            Ingresá en la pestaña &ldquo;Unidades Disponibles&rdquo; para elegir una unidad con mandato de Alquiler o Venta.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtrados.map((m) => (
            <div
              key={m.id}
              className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-black text-white">{m.socioUnidad}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase whitespace-nowrap ${
                        m.tipoGestion === 'arriendo'
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                          : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                      }`}
                    >
                      {m.tipoGestion === 'arriendo' ? <KeyRound className="w-3 h-3" /> : <Tag className="w-3 h-3" />}
                      {m.tipoGestion === 'arriendo' ? 'Arriendo' : 'Venta / Cesión'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {m.fondoNombre} • {m.pisoLetra || 'Unidad adjudicada'}
                    </span>
                  </div>
                  <div className="text-[11px] text-cyan-300/90 mt-1 flex flex-wrap items-center gap-1.5">
                    <Mail className="w-3 h-3 shrink-0" />
                    <span>
                      Socio: <strong className="text-white">{m.socioNombre}</strong>
                      {m.socioEmail ? ` (${m.socioEmail})` : ''} • Negociar detalles por separado
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm sm:text-base font-black text-emerald-300 whitespace-nowrap">
                    USD {Number(m.precioObjetivoUsd || 0).toLocaleString('es-AR')}
                  </div>
                  <div className="text-[11px] text-slate-500 whitespace-nowrap">
                    Comisión: {m.comisionPct || 3}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase">Superficie</span>
                  <strong className="text-white">{m.superficieM2 || '-'} m²</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase">Avance Obra</span>
                  <strong className="text-amber-300">{m.avancePct || 30}%</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase">Interesados</span>
                  <strong className="text-cyan-300">{m.interesados?.length || 0}</strong>
                </div>
              </div>

              {m.observacionesSocio && (
                <p className="text-xs text-slate-300 bg-slate-950/60 border border-slate-800/80 rounded-xl p-2.5">
                  {m.observacionesSocio}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <select
                  value={m.estadoComercial}
                  onChange={async (e) => {
                    const updated = await apiActualizarMandatoInmobiliario(m.id, {
                      estadoComercial: e.target.value as MandatoInmobiliario['estadoComercial'],
                    });
                    if (updated) {
                      setMandatos((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                      apiNotificarCambioCuenta({
                        usuarioEmail: user.email,
                        usuarioNombre: user.nombre,
                        usuarioRol: user.role,
                        isGuest: user.isGuest,
                        destinatariosExtra: [updated.socioEmail || getSocioEmailFromLocalStorage(updated.socioId)].filter(Boolean),
                        accion: 'Actualización de estado comercial de unidad',
                        detalle: `Unidad: ${updated.socioUnidad} (${updated.fondoNombre}) | Nuevo estado: ${updated.estadoComercial.toUpperCase()}`
                      });
                      onShowToast?.(`Estado actualizado a ${updated.estadoComercial.toUpperCase()}.`);
                    }
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-950 text-slate-200 border border-slate-700"
                >
                  <option value="disponible">🟢 Disponible</option>
                  <option value="reservado">🟡 Reservado / En Negociación</option>
                  <option value="alquilado">🔵 Alquilado</option>
                  <option value="vendido">🟣 Vendido / Cedido</option>
                </select>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMandatoInteresados(m)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 cursor-pointer whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Interesados ({m.interesados?.length || 0})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => descargarFichaComercialPDF(m)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Ficha PDF</span>
                  </button>
                  <a
                    href={`https://wa.me/5492646272555?text=${encodeURIComponent(
                      `Hola Administración Inverfondo, soy ${user.nombre} (Inmobiliaria Partner) consultando por ${m.socioUnidad} de ${m.fondoNombre}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Admin</span>
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Interesados / Visitas */}
      {mandatoInteresados && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 overflow-y-auto">
          <div className="w-full max-w-lg max-w-[calc(100vw-1rem)] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase text-indigo-400">Seguimiento Comercial</div>
                <h3 className="text-base font-bold text-white">
                  Interesados • {mandatoInteresados.socioUnidad}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMandatoInteresados(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <form onSubmit={handleAgregarInteresado} className="space-y-3 bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs">
                <div className="font-bold text-slate-200">Registrar Nuevo Interesado / Visita</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={intNombre}
                    onChange={(e) => setIntNombre(e.target.value)}
                    placeholder="Nombre del interesado *"
                    className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white"
                  />
                  <input
                    type="text"
                    value={intTelefono}
                    onChange={(e) => setIntTelefono(e.target.value)}
                    placeholder="Teléfono / WhatsApp"
                    className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={intComentario}
                    onChange={(e) => setIntComentario(e.target.value)}
                    placeholder="Observaciones o fecha de visita..."
                    className="flex-1 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white"
                  />
                  <button
                    type="submit"
                    disabled={guardandoInt}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-500 text-white whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {(mandatoInteresados.interesados || []).length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4">Sin interesados registrados todavía.</p>
                ) : (
                  (mandatoInteresados.interesados || []).map((it) => (
                    <div key={it.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs">
                      <div className="flex justify-between font-bold text-white">
                        <span>{it.nombre}</span>
                        <span className="text-cyan-300">{it.telefono || '-'}</span>
                      </div>
                      {it.comentario && <p className="text-slate-400 mt-1">{it.comentario}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
