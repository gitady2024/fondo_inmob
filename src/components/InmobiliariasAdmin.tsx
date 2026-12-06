import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  KeyRound,
  Tag,
  RefreshCw,
  CheckCircle2,
  Clock,
  UserCheck,
  X,
  Users,
  Plus,
} from 'lucide-react';
import { getStoredFondosSync, type FondoGuardado } from '../services/fondoService';
import { getUsuariosRegistrados, STORAGE_ACTIVE_USER_KEY } from '../services/userService';
import {
  type MandatoInmobiliario,
  apiGetMandatosInmobiliarios,
  apiCrearMandatoInmobiliario,
  apiActualizarMandatoInmobiliario,
  getSocioEmailFromLocalStorage,
} from '../services/apiClient';

interface InmobiliariasAdminProps {
  currentFondo: FondoGuardado;
  onShowToast?: (msg: string) => void;
}

export const InmobiliariasAdmin: React.FC<InmobiliariasAdminProps> = ({
  currentFondo,
  onShowToast,
}) => {
  const [mandatos, setMandatos] = useState<MandatoInmobiliario[]>([]);
  const [loading, setLoading] = useState(true);
  const [soloObraActual, setSoloObraActual] = useState(false);
  const [mandatoAsignando, setMandatoAsignando] = useState<MandatoInmobiliario | null>(null);
  const [corredorEmail, setCorredorEmail] = useState('');
  const [corredorNombre, setCorredorNombre] = useState('');
  const [corredorWhatsapp, setCorredorWhatsapp] = useState('');
  const [comisionPct, setComisionPct] = useState(3);
  const [editTipoGestion, setEditTipoGestion] = useState<'arriendo' | 'venta' | 'uso_personal'>('arriendo');
  const [editEstadoComercial, setEditEstadoComercial] = useState<MandatoInmobiliario['estadoComercial']>('disponible');
  const [editPrecioObjetivoUsd, setEditPrecioObjetivoUsd] = useState(0);
  const [editObservaciones, setEditObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);

  // Modal para habilitar una unidad nueva directamente desde Admin
  const [modalHabilitarOpen, setModalHabilitarOpen] = useState(false);
  const [nuevaUnidadNum, setNuevaUnidadNum] = useState(1);
  const [nuevoTipoGestion, setNuevoTipoGestion] = useState<'arriendo' | 'venta'>('arriendo');
  const [nuevoCorredorEmail, setNuevoCorredorEmail] = useState('');

  const corredoresRegistrados = useMemo(
    () => getUsuariosRegistrados().filter((u) => u.role === 'inmobiliaria'),
    []
  );

  const getAdminEmailsLocales = useCallback((): string[] => {
    const emails = new Set<string>();
    try {
      const rawActive = localStorage.getItem(STORAGE_ACTIVE_USER_KEY);
      if (rawActive) {
        const active = JSON.parse(rawActive);
        if (active?.role === 'admin' && active?.email) {
          emails.add(String(active.email).trim().toLowerCase());
        }
      }
    } catch {}
    for (const u of getUsuariosRegistrados()) {
      if (u.role === 'admin' && u.activo !== false && u.email) {
        emails.add(String(u.email).trim().toLowerCase());
      }
    }
    return Array.from(emails);
  }, []);

  const cargarMandatos = useCallback(async () => {
    setLoading(true);
    let data = await apiGetMandatosInmobiliarios(
      soloObraActual ? { fondoId: currentFondo.id } : undefined
    );

    // Sincronizar unidades que tengan comisionPartner > 0 en gastosPorUnidad de las obras locales
    const fondosLocales = getStoredFondosSync();
    const listaBase = Array.isArray(data) ? [...data] : [];
    const faltantes: Array<Promise<MandatoInmobiliario | null>> = [];

    for (const f of fondosLocales) {
      if (soloObraActual && f.id !== currentFondo.id) continue;
      const gpu = f.gastosPorUnidad || {};
      for (const [socioIdStr, g] of Object.entries(gpu)) {
        const sId = Number(socioIdStr);
        if (!sId || !g || Number(g.comisionPartner || 0) <= 0) continue;
        const yaExiste = listaBase.some(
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
      const refreshed = await apiGetMandatosInmobiliarios(
        soloObraActual ? { fondoId: currentFondo.id } : undefined
      );
      if (refreshed) data = refreshed;
    }

    if (data) setMandatos(data);
    setLoading(false);
  }, [currentFondo.id, soloObraActual]);

  useEffect(() => {
    cargarMandatos();
  }, [cargarMandatos]);

  const activos = useMemo(
    () => mandatos.filter((m) => m.estadoMandato !== 'cancelado_uso_personal'),
    [mandatos]
  );

  const handleSeleccionarCorredorPreset = (email: string) => {
    setCorredorEmail(email);
    const found = corredoresRegistrados.find((c) => c.email.toLowerCase() === email.toLowerCase());
    if (found) {
      setCorredorNombre(found.nombre);
    } else if (!email) {
      setCorredorNombre('');
    }
  };

  const handleGuardarAsignacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mandatoAsignando) return;
    setGuardando(true);

    if (editTipoGestion === 'uso_personal') {
      const updated = await apiActualizarMandatoInmobiliario(mandatoAsignando.id, {
        tipoGestion: 'uso_personal',
        estadoMandato: 'cancelado_uso_personal',
        estadoComercial: 'pendiente',
        corredorEmail: '',
        corredorNombre: '',
        elegidaPorPartner: false,
        notificarAdminEmails: getAdminEmailsLocales(),
        notificarSocioEmail: mandatoAsignando.socioEmail || getSocioEmailFromLocalStorage(mandatoAsignando.socioId),
      } as any);
      setGuardando(false);
      if (updated) {
        setMandatos((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        onShowToast?.(`🏠 Unidad ${mandatoAsignando.socioUnidad} pasada a Uso Personal (mandato cancelado).`);
        setMandatoAsignando(null);
      }
      return;
    }

    const emailLimpio = corredorEmail.trim().toLowerCase();
    const updated = await apiActualizarMandatoInmobiliario(mandatoAsignando.id, {
      tipoGestion: editTipoGestion,
      estadoComercial: editEstadoComercial,
      precioObjetivoUsd: Number(editPrecioObjetivoUsd) || mandatoAsignando.precioObjetivoUsd,
      observacionesSocio: editObservaciones,
      corredorEmail: emailLimpio,
      corredorNombre: emailLimpio ? (corredorNombre.trim() || emailLimpio) : '',
      corredorWhatsapp: emailLimpio ? corredorWhatsapp.trim() : '',
      comisionPct: Number(comisionPct) || 3,
      estadoMandato: emailLimpio ? 'asignado' : 'pendiente_aprobacion',
      elegidaPorPartner: Boolean(emailLimpio),
      notificarAdminEmails: getAdminEmailsLocales(),
      notificarSocioEmail: mandatoAsignando.socioEmail || getSocioEmailFromLocalStorage(mandatoAsignando.socioId),
    } as any);
    setGuardando(false);
    if (!updated) {
      onShowToast?.('❌ No se pudieron guardar los cambios del mandato.');
      return;
    }
    setMandatos((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    onShowToast?.(
      emailLimpio
        ? `🏢 Unidad ${updated.socioUnidad} actualizada y asignada a ${updated.corredorNombre}.`
        : `✅ Unidad ${updated.socioUnidad} actualizada y liberada para cualquier Partner.`
    );
    setMandatoAsignando(null);
  };

  const handleHabilitarNuevaUnidad = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    const found = corredoresRegistrados.find(
      (c) => c.email.toLowerCase() === nuevoCorredorEmail.trim().toLowerCase()
    );
    const created = await apiCrearMandatoInmobiliario({
      fondoId: currentFondo.id,
      fondoNombre: currentFondo.nombre,
      socioId: nuevaUnidadNum,
      socioNombre: `Socio D${nuevaUnidadNum}`,
      socioUnidad: `Departamento ${nuevaUnidadNum}`,
      tipoGestion: nuevoTipoGestion,
      precioObjetivoUsd: Number(currentFondo.params?.costoDepto) || 75000,
      comisionPct: 3,
      corredorEmail: nuevoCorredorEmail.trim().toLowerCase(),
      corredorNombre: found?.nombre || '',
      observacionesSocio: 'Habilitada por Administración Fiduciaria.',
      notificarAdminEmails: getAdminEmailsLocales(),
      notificarSocioEmail: getSocioEmailFromLocalStorage(nuevaUnidadNum),
    } as any);
    setGuardando(false);
    if (created) {
      await cargarMandatos();
      onShowToast?.(`✅ Departamento ${nuevaUnidadNum} habilitado para Partner (${nuevoTipoGestion.toUpperCase()}).`);
      setModalHabilitarOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="text-center sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400 mb-1">
            <Building2 className="w-4 h-4" />
            <span>Comercialización Externa Autorizada</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white">
            Inmobiliarias Partners • Arriendos y Ventas
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Autorizá las solicitudes de socios y asigná cada unidad a un corredor matriculado sin exponer finanzas privadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
          <button
            type="button"
            onClick={() => setModalHabilitarOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Habilitar Unidad</span>
          </button>
          <button
            type="button"
            onClick={() => setSoloObraActual((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer ${
              soloObraActual
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {soloObraActual ? 'Solo Obra Actual' : 'Todas las Obras'}
          </button>
          <button
            type="button"
            onClick={cargarMandatos}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-slate-400">Mandatos Activos</div>
          <div className="text-2xl font-bold text-white mt-1">{activos.length}</div>
        </div>
        <div className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-amber-400">Pendientes Asignar</div>
          <div className="text-2xl font-bold text-amber-300 mt-1">
            {activos.filter((m) => m.estadoMandato === 'pendiente_aprobacion').length}
          </div>
        </div>
        <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-cyan-400">En Arriendo</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">
            {activos.filter((m) => m.tipoGestion === 'arriendo').length}
          </div>
        </div>
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4">
          <div className="text-[11px] uppercase font-semibold text-emerald-400">En Venta / Cesión</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1">
            {activos.filter((m) => m.tipoGestion === 'venta').length}
          </div>
        </div>
      </div>

      {/* Lista de Mandatos */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Cargando mandatos...</div>
        ) : activos.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No hay solicitudes de arriendo o venta registradas todavía. Los socios pueden solicitarlo desde "Avance y Mi Unidad".
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {activos.map((m) => (
              <div
                key={m.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white text-sm">{m.socioUnidad}</span>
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
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                        m.estadoMandato === 'asignado'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {m.estadoMandato === 'asignado' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {m.estadoMandato === 'asignado'
                        ? `${m.elegidaPorPartner ? 'Elegida por Partner' : 'Asignado'}: ${m.corredorNombre}`
                        : 'Pendiente de Partner'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-400">
                    Socio: <strong className="text-slate-200">{m.socioNombre}</strong> • Valor pretendido:{' '}
                    <strong className="text-emerald-300">
                      USD {Number(m.precioObjetivoUsd || 0).toLocaleString('es-AR')}
                    </strong>{' '}
                    • Comisión: <strong className="text-cyan-300">{m.comisionPct || 3}%</strong> • Interesados:{' '}
                    <strong className="text-white">{m.interesados?.length || 0}</strong> • Estado:{' '}
                    <strong className="uppercase text-sky-300">{m.estadoComercial}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMandatoAsignando(m);
                      setCorredorEmail(m.corredorEmail || '');
                      setCorredorNombre(m.corredorNombre || '');
                      setCorredorWhatsapp(m.corredorWhatsapp || '');
                      setComisionPct(m.comisionPct || 3);
                      setEditTipoGestion(m.tipoGestion === 'venta' ? 'venta' : 'arriendo');
                      setEditEstadoComercial(m.estadoComercial || 'disponible');
                      setEditPrecioObjetivoUsd(Number(m.precioObjetivoUsd) || 0);
                      setEditObservaciones(m.observacionesSocio || '');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Administrar / Cambiar</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Administrar / Cambiar Mandato y Partner */}
      {mandatoAsignando && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 overflow-y-auto">
          <div className="w-full max-w-lg max-w-[calc(100vw-1rem)] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase text-cyan-400">Control Amplio de Administración</div>
                <h3 className="text-base font-bold text-white">
                  {mandatoAsignando.socioUnidad} • {mandatoAsignando.fondoNombre}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMandatoAsignando(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarAsignacion} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Tipo de Mandato</label>
                  <select
                    value={editTipoGestion}
                    onChange={(e) => setEditTipoGestion(e.target.value as 'arriendo' | 'venta' | 'uso_personal')}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                  >
                    <option value="arriendo">Alquiler / Arriendo</option>
                    <option value="venta">Venta / Cesión</option>
                    <option value="uso_personal">Uso Personal (Cancelar mandato)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Estado Comercial</label>
                  <select
                    value={editEstadoComercial}
                    onChange={(e) => setEditEstadoComercial(e.target.value as MandatoInmobiliario['estadoComercial'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                  >
                    <option value="disponible">Disponible</option>
                    <option value="reservado">Reservado</option>
                    <option value="alquilado">Alquilado</option>
                    <option value="vendido">Vendido</option>
                    <option value="pendiente">Pendiente</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Valor Objetivo (USD)</label>
                  <input
                    type="number"
                    min={0}
                    value={editPrecioObjetivoUsd}
                    onChange={(e) => setEditPrecioObjetivoUsd(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Comisión Partner (%)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={comisionPct}
                    onChange={(e) => setComisionPct(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                  />
                </div>
              </div>

              {editTipoGestion !== 'uso_personal' && (
                <>
                  {corredoresRegistrados.length > 0 && (
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">
                        Partner Inmobiliaria Asignado (dejar vacío para liberar a cualquier Partner)
                      </label>
                      <select
                        value={corredorEmail}
                        onChange={(e) => handleSeleccionarCorredorPreset(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                      >
                        <option value="">-- Sin Partner asignado (Disponible para todos) --</option>
                        {corredoresRegistrados.map((c) => (
                          <option key={c.id} value={c.email}>
                            {c.nombre} ({c.email})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Email del Partner</label>
                      <input
                        type="email"
                        value={corredorEmail}
                        onChange={(e) => setCorredorEmail(e.target.value)}
                        placeholder="Dejar vacío para liberar unidad"
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Nombre / Inmobiliaria</label>
                      <input
                        type="text"
                        value={corredorNombre}
                        onChange={(e) => setCorredorNombre(e.target.value)}
                        placeholder="Inmobiliaria Partner"
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Observaciones / Notas</label>
                    <input
                      type="text"
                      value={editObservaciones}
                      onChange={(e) => setEditObservaciones(e.target.value)}
                      placeholder="Notas internas o para el Partner..."
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                    />
                  </div>
                </>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMandatoAsignando(null)}
                  className="px-4 py-2 rounded-xl font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-50"
                >
                  <Users className="w-4 h-4" />
                  <span>{guardando ? 'Guardando...' : 'Guardar Cambios'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Habilitar Unidad desde Admin */}
      {modalHabilitarOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 overflow-y-auto">
          <div className="w-full max-w-md max-w-[calc(100vw-1rem)] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase text-cyan-400">{currentFondo.nombre}</div>
                <h3 className="text-base font-bold text-white">Habilitar Unidad para Partner (3%)</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalHabilitarOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleHabilitarNuevaUnidad} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Unidad / Departamento</label>
                <select
                  value={nuevaUnidadNum}
                  onChange={(e) => setNuevaUnidadNum(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                >
                  {Array.from({ length: currentFondo.params?.cantidadDeptos || 10 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      Departamento {n}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Tipo de Mandato</label>
                <select
                  value={nuevoTipoGestion}
                  onChange={(e) => setNuevoTipoGestion(e.target.value as 'arriendo' | 'venta')}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                >
                  <option value="arriendo">Alquiler / Arriendo (3%)</option>
                  <option value="venta">Venta / Cesión (3%)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Partner Inmobiliaria (opcional — dejar vacío para que cualquier Partner la elija)
                </label>
                <select
                  value={nuevoCorredorEmail}
                  onChange={(e) => setNuevoCorredorEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white"
                >
                  <option value="">-- Disponible para cualquier Partner --</option>
                  {corredoresRegistrados.map((c) => (
                    <option key={c.id} value={c.email}>
                      {c.nombre} ({c.email})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalHabilitarOpen(false)}
                  className="px-4 py-2 rounded-xl font-semibold bg-slate-800 text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="px-4 py-2 rounded-xl font-bold bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-50"
                >
                  {guardando ? 'Habilitando...' : 'Habilitar Unidad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
