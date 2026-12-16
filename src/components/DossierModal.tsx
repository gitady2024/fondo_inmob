import React, { useState, useEffect } from 'react';
import { X, Printer, Building2, UserCheck, TrendingUp } from 'lucide-react';
import type { FondoGuardado } from '../services/fondoService';
import type { FlujoSocioCalculado, ModalidadAnticipo } from '../types/fondo';
import type { PerfilDossier } from '../utils/dossierMetrics';
import { PropuestaInversionPrint } from './PropuestaInversionPrint';
import { DossierShareButtons } from './DossierShareButtons';

interface DossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  fondoNombre: string;
  proyectoActivo?: FondoGuardado | null;
  costoDepto: number;
  cantidadCuotas: number;
  cantidadDeptos: number;
  fechaInicio: string;
  anticipoMes0: number;
  modalidadAnticipo: ModalidadAnticipo;
  flujoSimulado: FlujoSocioCalculado;
  flujoBaseSinAnticipo: FlujoSocioCalculado;
  initialPerfil?: PerfilDossier;
}

export const DossierModal: React.FC<DossierModalProps> = ({
  isOpen,
  onClose,
  fondoNombre,
  proyectoActivo,
  costoDepto,
  cantidadCuotas,
  cantidadDeptos,
  fechaInicio,
  anticipoMes0,
  modalidadAnticipo,
  flujoSimulado,
  flujoBaseSinAnticipo,
  initialPerfil = 'inversor'
}) => {
  const [perfil, setPerfil] = useState<PerfilDossier>(initialPerfil);
  const [unidadesInversor, setUnidadesInversor] = useState<number>(2);
  const [valorMercadoUnitarioEst, setValorMercadoUnitarioEst] = useState<number>(() =>
    Math.round((costoDepto || 75000) * 1.35)
  );
  const [rentaMensualUnitariaEst, setRentaMensualUnitariaEst] = useState<number>(() =>
    Math.round((costoDepto || 75000) * 1.35 * 0.0055)
  );

  useEffect(() => {
    const mercado = Math.round((costoDepto || 75000) * 1.35);
    setValorMercadoUnitarioEst(mercado);
    setRentaMensualUnitariaEst(Math.round(mercado * 0.0055));
  }, [costoDepto, proyectoActivo?.id]);

  if (!isOpen) return null;

  const sharedProps = {
    fondoNombre,
    proyectoActivo,
    costoDepto,
    cantidadCuotas,
    cantidadDeptos,
    fechaInicio,
    anticipoMes0,
    modalidadAnticipo,
    flujoSimulado,
    flujoBaseSinAnticipo,
    perfil,
    unidadesInversor,
    valorMercadoUnitarioEst,
    rentaMensualUnitariaEst
  };

  return (
    <>
      {/* Versión exclusiva para impresión / PDF (sin scrollbars ni marco de modal) */}
      <PropuestaInversionPrint {...sharedProps} previewMode={false} />

      {/* Modal interactivo en pantalla (oculto al imprimir) */}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 print:hidden">
        <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
          {/* Header del Modal */}
          <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
                <span>Generador de Dossier Ejecutivo</span>
              </h3>
              <p className="text-xs text-slate-400">
                Elegí el perfil del destinatario y personalizá los parámetros antes de imprimir o guardar en PDF.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              <DossierShareButtons variant="inline" />
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 cursor-pointer transition"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir / Guardar PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Barra de Configuración del Perfil */}
          <div className="px-5 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800 gap-1">
              <button
                type="button"
                onClick={() => setPerfil('inversor')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  perfil === 'inversor'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Inversor Externo (Multi-Unidad)</span>
              </button>
              <button
                type="button"
                onClick={() => setPerfil('socio')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  perfil === 'socio'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Socio Aportante (1 Unidad)</span>
              </button>
            </div>

            {perfil === 'inversor' && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 text-slate-300">
                  <span>Unidades:</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, cantidadDeptos)}
                    value={unidadesInversor}
                    onChange={(e) => setUnidadesInversor(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-center outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-300">
                  <span>Valor Salida Est. / u.:</span>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={valorMercadoUnitarioEst}
                    onChange={(e) => setValorMercadoUnitarioEst(Math.max(1000, Number(e.target.value) || 0))}
                    className="w-24 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-right outline-none focus:border-indigo-500"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-300">
                  <span>Renta Mensual / u.:</span>
                  <input
                    type="number"
                    min={50}
                    step={25}
                    value={rentaMensualUnitariaEst}
                    onChange={(e) => setRentaMensualUnitariaEst(Math.max(50, Number(e.target.value) || 0))}
                    className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-right outline-none focus:border-indigo-500"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Vista Previa A4 en Pantalla */}
          <div className="flex-1 overflow-y-auto bg-slate-800/70 p-4 sm:p-6">
            <div className="bg-white rounded-xl shadow-2xl p-6 sm:p-8 max-w-4xl mx-auto">
              <PropuestaInversionPrint {...sharedProps} previewMode={true} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
