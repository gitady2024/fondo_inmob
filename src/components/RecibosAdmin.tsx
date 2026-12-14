import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Download,
  FileCheck2,
  Send,
  Ban,
  Search,
  RefreshCw,
  UploadCloud,
  Eye,
  X,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileSpreadsheet,
} from 'lucide-react';
import jsPDF from 'jspdf';
import type { FondoGuardado } from '../services/fondoService';
import {
  type ReciboProvisorioRegistro,
  apiGetRecibos,
  apiAdjuntarFacturaRecibo,
  apiReenviarRecibo,
  apiAnularRecibo,
} from '../services/apiClient';

interface RecibosAdminProps {
  currentFondo: FondoGuardado;
  onShowToast?: (title: string, message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

type FiltroEstado = 'todos' | 'provisorio' | 'facturado' | 'anulado';
type FiltroTipo = 'todos' | 'cuota_mensual' | 'pago_inicial';

export function descargarPdfReciboProvisorio(recibo: ReciboProvisorioRegistro) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header bar
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('INVERFONDO - RECIBO DE PAGO PROVISORIO', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text('DOCUMENTO NO OFICIAL • CONSTANCIA DE RECEPCIÓN DE COMPROBANTE', 40, 58);

  // Recibo badge
  doc.setTextColor(56, 189, 248);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(recibo.numeroRecibo, pageWidth - 40, 42, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`Emitido: ${recibo.fechaEmisionTexto}`, pageWidth - 40, 58, { align: 'right' });

  let y = 122;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Detalle de la Operación', 40, y);
  y += 18;

  const rows: [string, string][] = [
    ['Proyecto / Fideicomiso', recibo.fondoNombre || '-'],
    ['Socio / Inversor', recibo.socioNombre || '-'],
    ['Unidad Funcional', recibo.socioUnidad || '-'],
    ['Email registrado', recibo.socioEmail || 'Sin email'],
    ['Concepto', recibo.concepto || '-'],
    ['Monto Informado', recibo.montoTexto || '-'],
    ['Comprobante Adjunto', recibo.comprobanteNombre || '-'],
    ['Origen de Carga', recibo.origenCarga === 'socio' ? 'Portal del Socio' : 'Gestión Fiduciaria (Admin)'],
    ['Estado del Ciclo', (recibo.estadoCiclo || 'provisorio').toUpperCase()],
  ];

  if (recibo.facturaOficialNumero) {
    rows.push(['Factura Oficial Vinculada', `${recibo.facturaOficialNumero} (${recibo.facturaOficialFechaTexto || ''})`]);
  }
  if (recibo.estadoCiclo === 'anulado' && recibo.motivoAnulacion) {
    rows.push(['Motivo de Anulación', recibo.motivoAnulacion]);
  }

  doc.setFontSize(10);
  rows.forEach(([label, value], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(40, y - 13, pageWidth - 80, 22, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(label, 48, y + 1);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(value).slice(0, 68), 215, y + 1);
    y += 24;
  });

  y += 16;
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(40, y, pageWidth - 80, 74, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(146, 64, 14);
  doc.text('AVISO IMPORTANTE SOBRE FACTURACIÓN OFICIAL', 54, y + 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(120, 53, 15);
  const aviso =
    'Este recibo de pago es PROVISORIO Y NO OFICIAL. En breve recibirá por esta misma vía la factura oficial correspondiente y legal emitida por el fondo fiduciario para su guarda y resguardo ante solicitudes de presentación.';
  const lines = doc.splitTextToSize(aviso, pageWidth - 108);
  doc.text(lines, 54, y + 36);

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generado por Inverfondo • Gestión Fiduciaria • Ref: ${recibo.id}`,
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 32,
    { align: 'center' }
  );

  doc.save(`${recibo.numeroRecibo}.pdf`);
}

export const RecibosAdmin: React.FC<RecibosAdminProps> = ({ currentFondo, onShowToast }) => {
  const [recibos, setRecibos] = useState<ReciboProvisorioRegistro[]>([]);
  const [loading, setLoading] = useState(true);
  const [soloProyectoActual, setSoloProyectoActual] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('todos');
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('todos');

  // Modales
  const [reciboParaFactura, setReciboParaFactura] = useState<ReciboProvisorioRegistro | null>(null);
  const [facturaNumero, setFacturaNumero] = useState('');
  const [facturaUrl, setFacturaUrl] = useState('');
  const [facturaNombre, setFacturaNombre] = useState('');
  const [subiendoFactura, setSubiendoFactura] = useState(false);

  const [reciboVisorFactura, setReciboVisorFactura] = useState<ReciboProvisorioRegistro | null>(null);
  const [reciboParaAnular, setReciboParaAnular] = useState<ReciboProvisorioRegistro | null>(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  const cargarRecibos = useCallback(async () => {
    setLoading(true);
    const data = await apiGetRecibos(soloProyectoActual ? currentFondo.id : undefined);
    if (data) {
      setRecibos(data);
    }
    setLoading(false);
  }, [currentFondo.id, soloProyectoActual]);

  useEffect(() => {
    cargarRecibos();
  }, [cargarRecibos]);

  const kpis = useMemo(() => {
    const total = recibos.length;
    const provisorios = recibos.filter((r) => (r.estadoCiclo || 'provisorio') === 'provisorio').length;
    const facturados = recibos.filter((r) => r.estadoCiclo === 'facturado').length;
    const montoRespaldado = recibos
      .filter((r) => r.estadoCiclo !== 'anulado')
      .reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
    return { total, provisorios, facturados, montoRespaldado };
  }, [recibos]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return recibos.filter((r) => {
      const ciclo = r.estadoCiclo || 'provisorio';
      if (filtroEstado !== 'todos' && ciclo !== filtroEstado) return false;
      if (filtroTipo !== 'todos' && r.tipoPago !== filtroTipo) return false;
      if (!q) return true;
      return (
        (r.numeroRecibo || '').toLowerCase().includes(q) ||
        (r.socioNombre || '').toLowerCase().includes(q) ||
        (r.socioUnidad || '').toLowerCase().includes(q) ||
        (r.socioEmail || '').toLowerCase().includes(q) ||
        (r.facturaOficialNumero || '').toLowerCase().includes(q) ||
        (r.concepto || '').toLowerCase().includes(q)
      );
    });
  }, [recibos, busqueda, filtroEstado, filtroTipo]);

  const handleArchivoFacturaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onShowToast?.('Archivo demasiado grande', 'La factura oficial no puede superar los 5 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFacturaUrl(String(reader.result || ''));
      setFacturaNombre(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleGuardarFactura = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reciboParaFactura) return;
    if (!facturaNumero.trim()) {
      onShowToast?.('Número requerido', 'Ingresá el número de factura oficial (ej: FC-A-0001-00000123).', 'warning');
      return;
    }
    setSubiendoFactura(true);
    const res = await apiAdjuntarFacturaRecibo(reciboParaFactura.id, {
      facturaNumero: facturaNumero.trim(),
      facturaUrl: facturaUrl || undefined,
      facturaNombre: facturaNombre || undefined,
    });
    setSubiendoFactura(false);
    if (res.error || !res.data) {
      onShowToast?.('Error al facturar', res.error || 'No se pudo adjuntar la factura oficial.', 'error');
      return;
    }
    setRecibos((prev) => prev.map((r) => (r.id === res.data!.id ? res.data! : r)));
    onShowToast?.(
      'Factura Oficial Adjuntada',
      `Se vinculó ${res.data.facturaOficialNumero} al recibo ${res.data.numeroRecibo} y se notificó al socio.`,
      'success'
    );
    setReciboParaFactura(null);
    setFacturaNumero('');
    setFacturaUrl('');
    setFacturaNombre('');
  };

  const handleReenviar = async (recibo: ReciboProvisorioRegistro) => {
    setProcesandoId(recibo.id);
    const res = await apiReenviarRecibo(recibo.id);
    setProcesandoId(null);
    if (res.error || !res.data) {
      onShowToast?.('No se pudo reenviar', res.error || 'Error al reenviar el correo.', 'error');
      return;
    }
    setRecibos((prev) => prev.map((r) => (r.id === res.data!.id ? res.data! : r)));
    onShowToast?.(
      'Correo Reenviado',
      `Se reenvió ${recibo.estadoCiclo === 'facturado' ? 'la Factura Oficial' : 'el Recibo Provisorio'} a ${recibo.socioEmail}.`,
      'success'
    );
  };

  const handleConfirmarAnulacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reciboParaAnular) return;
    setProcesandoId(reciboParaAnular.id);
    const res = await apiAnularRecibo(
      reciboParaAnular.id,
      motivoAnulacion.trim() || 'Anulado por Gestión Fiduciaria'
    );
    setProcesandoId(null);
    if (res.error || !res.data) {
      onShowToast?.('Error al anular', res.error || 'No se pudo anular el recibo.', 'error');
      return;
    }
    setRecibos((prev) => prev.map((r) => (r.id === res.data!.id ? res.data! : r)));
    onShowToast?.('Recibo Anulado', `El recibo ${reciboParaAnular.numeroRecibo} quedó marcado como anulado.`, 'info');
    setReciboParaAnular(null);
    setMotivoAnulacion('');
  };

  const exportarCsvContable = () => {
    if (filtrados.length === 0) {
      onShowToast?.('Sin registros', 'No hay recibos para exportar con los filtros actuales.', 'warning');
      return;
    }
    const headers = [
      'Nro Recibo',
      'Fecha Emisión',
      'Proyecto',
      'Socio',
      'Unidad',
      'Email',
      'Tipo Pago',
      'Concepto',
      'Monto USD',
      'Origen',
      'Estado Ciclo',
      'Nro Factura Oficial',
      'Fecha Factura',
      'Estado Email',
      'Motivo Anulación',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtrados.map((r) =>
      [
        r.numeroRecibo,
        r.fechaEmisionTexto,
        r.fondoNombre,
        r.socioNombre,
        r.socioUnidad,
        r.socioEmail,
        r.tipoPago === 'pago_inicial' ? 'Pago Inicial' : 'Cuota Mensual',
        r.concepto,
        r.monto,
        r.origenCarga === 'socio' ? 'Portal Socio' : 'Admin',
        r.estadoCiclo || 'provisorio',
        r.facturaOficialNumero || '',
        r.facturaOficialFechaTexto || '',
        r.estadoEmail,
        r.motivoAnulacion || '',
      ]
        .map(esc)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Libro_Recibos_Facturas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast?.('Libro Exportado', `Se exportaron ${filtrados.length} registros a CSV contable.`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Header del módulo */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="text-center sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400 mb-1">
            <FileText className="w-4 h-4" />
            <span>Gestión Integral de Comprobantes</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white">Recibos Provisorios y Facturas Oficiales</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Emitidos automáticamente al cargar comprobantes; vinculá la factura legal del fideicomiso en 1 clic.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
          <button
            type="button"
            onClick={() => setSoloProyectoActual((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              soloProyectoActual
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {soloProyectoActual ? 'Solo Proyecto Actual' : 'Todos los Proyectos'}
          </button>

          <button
            type="button"
            onClick={cargarRecibos}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={exportarCsvContable}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Exportar Libro CSV</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total Emitidos</div>
          <div className="text-2xl font-bold text-white mt-1">{kpis.total}</div>
          <div className="text-xs text-slate-500 mt-0.5">Recibos registrados</div>
        </div>
        <div className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">Pendientes de Factura</div>
          <div className="text-2xl font-bold text-amber-300 mt-1">{kpis.provisorios}</div>
          <div className="text-xs text-amber-500/80 mt-0.5">En estado provisorio</div>
        </div>
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">Facturados Oficialmente</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1">{kpis.facturados}</div>
          <div className="text-xs text-emerald-500/80 mt-0.5">Con factura legal adjunta</div>
        </div>
        <div className="bg-slate-900/90 border border-sky-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">Monto Respaldado</div>
          <div className="text-2xl font-bold text-sky-300 mt-1 whitespace-nowrap">
            ${kpis.montoRespaldado.toLocaleString('es-AR')}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Excluye recibos anulados</div>
        </div>
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por N° recibo, factura, socio, unidad o email..."
            className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['todos', 'provisorio', 'facturado', 'anulado'] as FiltroEstado[]).map((est) => (
            <button
              key={est}
              type="button"
              onClick={() => setFiltroEstado(est)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                filtroEstado === est
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
              }`}
            >
              {est === 'todos' ? 'Todos' : est === 'provisorio' ? 'Provisorios' : est === 'facturado' ? 'Facturados' : 'Anulados'}
            </button>
          ))}

          <select
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value as FiltroTipo)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-200 border border-slate-800 focus:outline-none focus:border-sky-500"
          >
            <option value="todos">Todos los tipos</option>
            <option value="cuota_mensual">Cuota Mensual</option>
            <option value="pago_inicial">Pago Inicial</option>
          </select>
        </div>
      </div>

      {/* Tabla principal responsive */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-400 text-sm">Cargando recibos emitidos desde AWS...</div>
        ) : filtrados.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">
            No se encontraron recibos para los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-2.5 xl:px-3 text-center whitespace-nowrap">Recibo / Fecha</th>
                  <th className="py-3 px-2.5 xl:px-3 text-left whitespace-nowrap">Socio / Unidad</th>
                  <th className="py-3 px-2.5 xl:px-3 text-left whitespace-nowrap">Concepto / Monto</th>
                  <th className="py-3 px-2.5 xl:px-3 text-center whitespace-nowrap">Estado Ciclo</th>
                  <th className="py-3 px-2.5 xl:px-3 text-center whitespace-nowrap">Email</th>
                  <th className="py-3 px-2.5 xl:px-3 text-center whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {filtrados.map((r) => {
                  const ciclo = r.estadoCiclo || 'provisorio';
                  return (
                    <tr key={r.id} className="hover:bg-slate-800/35 transition-colors">
                      <td className="py-3 px-2.5 xl:px-3 align-top text-center">
                        <div className="font-mono font-bold text-sky-300 whitespace-nowrap">{r.numeroRecibo}</div>
                        <div className="text-xs text-slate-400 whitespace-nowrap mt-0.5">{r.fechaEmisionTexto}</div>
                        {!soloProyectoActual && (
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[140px] mx-auto">{r.fondoNombre}</div>
                        )}
                      </td>

                      <td className="py-3 px-2.5 xl:px-3 align-top">
                        <div className="font-semibold text-white truncate max-w-[175px]" title={r.socioNombre}>{r.socioNombre}</div>
                        <div className="text-xs text-slate-400 truncate max-w-[185px]" title={`${r.socioUnidad} • ${r.socioEmail || 'Sin email'}`}>
                          {r.socioUnidad} • {r.socioEmail || 'Sin email'}
                        </div>
                      </td>

                      <td className="py-3 px-2.5 xl:px-3 align-top">
                        <div className="text-slate-200 font-medium truncate max-w-[185px]" title={r.concepto}>{r.concepto}</div>
                        <div className="text-xs font-bold text-emerald-300 whitespace-nowrap mt-0.5">
                          {r.montoTexto}
                          <span className="ml-2 text-[10px] font-normal text-slate-400">
                            ({r.origenCarga === 'socio' ? 'Socio' : 'Admin'})
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-2.5 xl:px-3 align-top text-center whitespace-nowrap">
                        {ciclo === 'facturado' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Facturado
                            </span>
                            {r.facturaOficialNumero && (
                              <div className="text-[11px] font-mono text-emerald-400 mt-1 whitespace-nowrap">
                                {r.facturaOficialNumero}
                              </div>
                            )}
                          </div>
                        ) : ciclo === 'anulado' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 whitespace-nowrap">
                              <Ban className="w-3.5 h-3.5" />
                              Anulado
                            </span>
                            {r.motivoAnulacion && (
                              <div className="text-[11px] text-rose-400/90 mt-1 max-w-[180px] truncate" title={r.motivoAnulacion}>
                                {r.motivoAnulacion}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5" />
                            Provisorio
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-2.5 xl:px-3 align-top text-center whitespace-nowrap">
                        {r.estadoEmail === 'enviado' ? (
                          <span className="inline-flex items-center justify-center gap-1 text-xs text-emerald-400 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Enviado
                          </span>
                        ) : r.estadoEmail === 'sin_email' ? (
                          <span className="text-xs text-slate-500 whitespace-nowrap">Sin email</span>
                        ) : (
                          <span className="inline-flex items-center justify-center gap-1 text-xs text-amber-400 whitespace-nowrap">
                            <AlertTriangle className="w-3.5 h-3.5" /> {r.estadoEmail}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-2.5 xl:px-3 align-top text-center">
                        <div className="inline-flex items-center justify-center gap-1 flex-nowrap">
                          <button
                            type="button"
                            onClick={() => descargarPdfReciboProvisorio(r)}
                            title="Descargar Recibo Provisorio PDF"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 whitespace-nowrap cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>

                          {ciclo !== 'anulado' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReciboParaFactura(r);
                                setFacturaNumero(r.facturaOficialNumero || '');
                                setFacturaUrl(r.facturaOficialUrl || '');
                                setFacturaNombre(r.facturaOficialNombre || '');
                              }}
                              title="Adjuntar y enviar Factura Oficial"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 whitespace-nowrap cursor-pointer"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span>{ciclo === 'facturado' ? 'Editar' : 'Facturar'}</span>
                            </button>
                          )}

                          {r.facturaOficialUrl && (
                            <button
                              type="button"
                              onClick={() => setReciboVisorFactura(r)}
                              title="Ver Factura Oficial"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/40 whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Ver</span>
                            </button>
                          )}

                          {ciclo !== 'anulado' && r.socioEmail && (
                            <button
                              type="button"
                              disabled={procesandoId === r.id}
                              onClick={() => handleReenviar(r)}
                              title="Reenviar por email al socio"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 border border-indigo-500/40 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Reenviar</span>
                            </button>
                          )}

                          {ciclo !== 'anulado' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReciboParaAnular(r);
                                setMotivoAnulacion('');
                              }}
                              title="Anular recibo"
                              className="inline-flex items-center justify-center p-1.5 rounded-lg text-[11px] font-semibold bg-rose-600/15 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 whitespace-nowrap cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Adjuntar Factura Oficial */}
      {reciboParaFactura && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 overflow-y-auto">
          <div className="w-full max-w-lg max-w-[calc(100vw-1rem)] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Vincular Factura Legal del Fideicomiso
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {reciboParaFactura.numeroRecibo} — {reciboParaFactura.socioNombre}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReciboParaFactura(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarFactura} className="p-5 space-y-4">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 space-y-1">
                <div>
                  <span className="text-slate-500">Concepto:</span> {reciboParaFactura.concepto}
                </div>
                <div>
                  <span className="text-slate-500">Monto:</span>{' '}
                  <strong className="text-emerald-300">{reciboParaFactura.montoTexto}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Email destino:</span> {reciboParaFactura.socioEmail || 'Sin email'}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Número de Factura Oficial (AFIP / Legal) *
                </label>
                <input
                  type="text"
                  required
                  value={facturaNumero}
                  onChange={(e) => setFacturaNumero(e.target.value)}
                  placeholder="Ej: FC-A-0001-00000148"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Archivo de Factura (PDF o Imagen, máx. 5 MB)
                </label>
                <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-700 hover:border-emerald-500/60 rounded-xl p-4 cursor-pointer bg-slate-950/60 transition-colors text-center">
                  <UploadCloud className="w-6 h-6 text-emerald-400" />
                  <span className="text-xs text-slate-300">
                    {facturaNombre ? `Seleccionado: ${facturaNombre}` : 'Tocá para seleccionar PDF o imagen de la factura'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={handleArchivoFacturaChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReciboParaFactura(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={subiendoFactura}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>{subiendoFactura ? 'Enviando...' : 'Guardar y Enviar al Socio'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Visor de Factura Oficial */}
      {reciboVisorFactura && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 overflow-y-auto">
          <div className="w-full max-w-3xl max-w-[calc(100vw-1rem)] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-sky-400">Factura Oficial Adjunta</div>
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {reciboVisorFactura.facturaOficialNumero} • {reciboVisorFactura.socioNombre}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReciboVisorFactura(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              {reciboVisorFactura.facturaOficialUrl?.startsWith('data:application/pdf') ? (
                <iframe
                  src={reciboVisorFactura.facturaOficialUrl}
                  title="Factura Oficial PDF"
                  className="w-full h-[60vh] rounded-xl border border-slate-800 bg-white"
                />
              ) : (
                <img
                  src={reciboVisorFactura.facturaOficialUrl}
                  alt="Factura Oficial"
                  className="max-h-[60vh] mx-auto rounded-xl border border-slate-800 object-contain"
                />
              )}
              <div className="flex justify-end gap-2">
                <a
                  href={reciboVisorFactura.facturaOficialUrl}
                  download={reciboVisorFactura.facturaOficialNombre || `${reciboVisorFactura.facturaOficialNumero || 'factura'}.pdf`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Factura</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Anular Recibo */}
      {reciboParaAnular && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-20 pb-6 px-2 sm:px-4 overflow-y-auto">
          <div className="w-full max-w-md max-w-[calc(100vw-1rem)] bg-slate-900 border border-rose-500/40 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-rose-300">Anular Recibo {reciboParaAnular.numeroRecibo}</h3>
              <button
                type="button"
                onClick={() => setReciboParaAnular(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmarAnulacion} className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-300">
                Esta acción marcará el recibo provisorio como <strong>ANULADO</strong> en el registro contable del fideicomiso.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Motivo de anulación</label>
                <input
                  type="text"
                  value={motivoAnulacion}
                  onChange={(e) => setMotivoAnulacion(e.target.value)}
                  placeholder="Ej: Comprobante duplicado o rechazado por banco"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReciboParaAnular(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={procesandoId === reciboParaAnular.id}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                >
                  Confirmar Anulación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
