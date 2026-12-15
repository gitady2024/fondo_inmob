import React from 'react';
import type { FondoGuardado } from '../services/fondoService';
import type { FlujoSocioCalculado, ModalidadAnticipo } from '../types/fondo';
import { DATOS_TECNICOS_DEFAULT } from '../types/tecnico';
import { fmtMoneda, formatFecha } from '../utils/calculations';

interface PropuestaInversionPrintProps {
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
}

export const PropuestaInversionPrint: React.FC<PropuestaInversionPrintProps> = ({
  fondoNombre,
  proyectoActivo,
  costoDepto,
  cantidadCuotas,
  cantidadDeptos,
  fechaInicio,
  anticipoMes0,
  modalidadAnticipo,
  flujoSimulado,
  flujoBaseSinAnticipo
}) => {
  const dt = proyectoActivo?.datosTecnicos || DATOS_TECNICOS_DEFAULT;
  const etapas = dt.etapas || [];
  const avancePromedio =
    etapas.length > 0
      ? Math.round(etapas.reduce((acc, e) => acc + (e.porcentajeAvance || 0), 0) / etapas.length)
      : 0;
  const etapaActual =
    etapas.find((e) => e.estado === 'en_curso') ||
    etapas.find((e) => (e.porcentajeAvance || 0) < 100) ||
    etapas[0];

  const mesPosesion = flujoSimulado.cuotaPosesion || Math.round(cantidadCuotas / 3);
  const fechaPosesion = formatFecha(fechaInicio, mesPosesion).fechaCorta;
  const fechaFin = formatFecha(fechaInicio, cantidadCuotas).fechaCorta;
  const porcentajeAnticipo = costoDepto > 0 ? ((anticipoMes0 / costoDepto) * 100).toFixed(1) : '0';
  const ahorroCuotaMensual = Math.max(0, flujoBaseSinAnticipo.cuotaInmInicial - flujoSimulado.cuotaInmInicial);
  const tramitesAprobados = (dt.tramites || []).filter((t) => t.estado === 'aprobado').length;
  const totalTramites = (dt.tramites || []).length;

  // Selección representativa del cronograma para lectura ejecutiva en A4
  const filasClave = (() => {
    const flujo = flujoSimulado.flujo || [];
    if (flujo.length <= 14) return flujo;
    const indices = new Set<number>([0, 1, 2, 3, 4, 5]);
    const idxPosesion = Math.max(0, mesPosesion - 1);
    if (idxPosesion < flujo.length) {
      if (idxPosesion - 1 >= 0) indices.add(idxPosesion - 1);
      indices.add(idxPosesion);
      if (idxPosesion + 1 < flujo.length) indices.add(idxPosesion + 1);
    }
    indices.add(Math.max(0, flujo.length - 2));
    indices.add(flujo.length - 1);
    return Array.from(indices)
      .sort((a, b) => a - b)
      .map((i) => flujo[i]);
  })();

  return (
    <div id="propuesta-dossier-print" className="hidden print:block text-slate-900 bg-white font-sans space-y-5">
      {/* 1. PORTADA / ENCABEZADO EJECUTIVO */}
      <header className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-700 mb-1">
            Inverfondo • Dossier Ejecutivo de Inversión Fiduciaria
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 leading-tight">
            {proyectoActivo?.nombre || fondoNombre}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            {dt.direccionObra || 'Ubicación estratégica'} • Fideicomiso Inmobiliario al Costo (Ley 24.441 / Arts. 1666–1707 CCCN)
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="inline-block border border-slate-800 rounded px-2.5 py-1 text-[10px] font-bold uppercase text-slate-900">
            Propuesta Personalizada
          </div>
          <div className="text-[11px] text-slate-600 mt-1.5">
            Emisión: {new Date().toLocaleDateString('es-AR')}
          </div>
          <div className="text-[11px] text-slate-600">
            Estado: <strong className="text-emerald-700 uppercase">{proyectoActivo?.estadoPlan || 'En Marcha'}</strong>
          </div>
        </div>
      </header>

      {/* 2. LA OBRA EN MARCHA — FICHA TÉCNICA Y RESPALDO REAL */}
      <section className="border border-slate-300 rounded-xl p-4 space-y-3 break-inside-avoid">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
            1. La Obra en Marcha — Respaldo Técnico y Constructivo
          </h2>
          <span className="text-xs font-bold text-emerald-700">
            Avance Físico Global: {avancePromedio}%
          </span>
        </div>

        <p className="text-xs text-slate-700 leading-relaxed">
          {proyectoActivo?.descripcion ||
            dt.memoriaDescriptiva ||
            'Desarrollo inmobiliario bajo esquema de fideicomiso al costo, con administración fiduciaria transparente, cronograma certificado y entrega programada de unidades.'}
        </p>

        <div className="grid grid-cols-4 gap-2.5 text-xs">
          <div className="border border-slate-200 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Unidades / Niveles</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {cantidadDeptos} deptos • {dt.cantidadPisos || 4} pisos
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Superficie Total</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {dt.superficieTotalM2.toLocaleString('es-AR')} m² ({dt.superficieCubiertaM2.toLocaleString('es-AR')} cub.)
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Etapa Constructiva</div>
            <div className="font-bold text-slate-900 mt-0.5 truncate">
              {etapaActual ? etapaActual.nombre : 'En ejecución'}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Habilitaciones</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {totalTramites > 0 ? `${tramitesAprobados}/${totalTramites} aprobadas` : dt.numeroPermisoObra || 'En regla'}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-6 gap-y-1 pt-1">
          <span><strong>Dirección de Obra:</strong> {dt.directorObra || 'Equipo Técnico Certificado'}</span>
          <span><strong>Constructora:</strong> {dt.empresaConstructora || 'Administración Fiduciaria'}</span>
          {dt.numeroPermisoObra && <span><strong>Permiso de Obra:</strong> {dt.numeroPermisoObra}</span>}
        </div>
      </section>

      {/* 3. TESIS DE INVERSIÓN Y ARGUMENTARIO COMERCIAL */}
      <section className="border border-slate-300 rounded-xl p-4 space-y-3 break-inside-avoid">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 border-b border-slate-200 pb-2">
          2. Por Qué Invertir en Este Fideicomiso — Tesis de Valor
        </h2>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="border border-slate-200 rounded-lg p-3 space-y-1">
            <div className="font-bold text-slate-900">✓ Costo Real Sin Tasa Bancaria ni UVA</div>
            <p className="text-slate-700 leading-relaxed">
              Ingresás al costo estricto de construcción sin intereses financieros ni indexación hipotecaria. Cada cuota se capitaliza directamente en metros cuadrados reales.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 space-y-1">
            <div className="font-bold text-slate-900">✓ Blindaje Jurídico (Art. 1685 CCCN)</div>
            <p className="text-slate-700 leading-relaxed">
              El inmueble y los aportes conforman un patrimonio de afectación separado e inembargable, exclusivo para finalizar la obra y adjudicar tu unidad.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 space-y-1">
            <div className="font-bold text-slate-900">✓ Plusvalía de Obra y Salida Flexible</div>
            <p className="text-slate-700 leading-relaxed">
              Capturás la revalorización desde obra en marcha hasta la entrega de llaves. Apto para vivienda propia, renta tradicional/temporaria o cesión contractual.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 space-y-1">
            <div className="font-bold text-slate-900">✓ Transparencia y Control Digital 24/7</div>
            <p className="text-slate-700 leading-relaxed">
              Acceso permanente al Portal del Socio con cuenta corriente, recibos y facturas oficiales, seguimiento de obra documentado y fecha cierta de posesión.
            </p>
          </div>
        </div>
      </section>

      {/* 4. PROPUESTA ECONÓMICA PERSONALIZADA */}
      <section className="border border-slate-300 rounded-xl p-4 space-y-3 break-inside-avoid">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
            3. Propuesta Económica Simulada para el Inversor
          </h2>
          <span className="text-[11px] font-semibold text-slate-600">
            Modalidad Anticipo: {modalidadAnticipo === 'reducir_cuota' ? 'Reduce cuota mensual' : 'Acorta plazo'}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2 text-xs">
          <div className="border border-slate-300 rounded-lg p-2.5 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Valor Unidad (Costo)</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmtMoneda(costoDepto)}</div>
          </div>
          <div className="border border-slate-300 rounded-lg p-2.5 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Anticipo Inicial (Mes 0)</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmtMoneda(anticipoMes0)}</div>
            <div className="text-[10px] text-slate-500">({porcentajeAnticipo}% del total)</div>
          </div>
          <div className="border border-slate-300 rounded-lg p-2.5 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Cuota Mensual Est.</div>
            <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
              {fmtMoneda(flujoSimulado.cuotaInmInicial)}
            </div>
            {ahorroCuotaMensual > 0 && (
              <div className="text-[10px] text-emerald-700">-{fmtMoneda(ahorroCuotaMensual)}/mes vs base</div>
            )}
          </div>
          <div className="border border-slate-300 rounded-lg p-2.5 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Plazo Total</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{cantidadCuotas} meses</div>
            <div className="text-[10px] text-slate-500">Fin est.: {fechaFin}</div>
          </div>
          <div className="border border-slate-300 rounded-lg p-2.5 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Posesión Estimada</div>
            <div className="text-sm font-extrabold text-indigo-700 mt-0.5">Mes #{mesPosesion}</div>
            <div className="text-[10px] text-slate-500">{fechaPosesion}</div>
          </div>
        </div>

        {/* Tabla resumen de hitos de pago */}
        <div className="pt-1">
          <div className="text-[11px] font-bold uppercase text-slate-700 mb-1.5">
            Cronograma Proyectado de Aportes (Hitos Principales)
          </div>
          <table className="w-full text-[11px] border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                <th className="py-1.5 px-2 text-center border-r border-slate-200">Período</th>
                <th className="py-1.5 px-2 text-center border-r border-slate-200">Fecha Est.</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">Aporte Obra</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">Gastos Fiduciarios</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">Total Mes</th>
                <th className="py-1.5 px-2 text-center">Hito</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr className="bg-slate-50 font-semibold">
                <td className="py-1 px-2 text-center border-r border-slate-200">Mes 0</td>
                <td className="py-1 px-2 text-center border-r border-slate-200">{formatFecha(fechaInicio, 0).fechaCorta}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(anticipoMes0)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(0)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(anticipoMes0)}</td>
                <td className="py-1 px-2 text-center">Suscripción e Integración Inicial</td>
              </tr>
              {filasClave.map((f) => {
                const esPosesion = f.nroMes === mesPosesion;
                return (
                  <tr key={f.nroMes} className={esPosesion ? 'font-bold bg-indigo-50/50' : ''}>
                    <td className="py-1 px-2 text-center border-r border-slate-200">Cuota #{f.nroMes}</td>
                    <td className="py-1 px-2 text-center border-r border-slate-200">
                      {formatFecha(fechaInicio, f.nroMes).fechaCorta}
                    </td>
                    <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(f.cuotaInm)}</td>
                    <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(f.gastosMes)}</td>
                    <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(f.totalMes)}</td>
                    <td className="py-1 px-2 text-center">
                      {esPosesion
                        ? 'Entrega / Posesión de Unidad'
                        : f.nroMes === cantidadCuotas
                        ? 'Cancelación Final'
                        : f.esPostPosesion
                        ? 'Cuota Post-Posesión'
                        : 'Avance de Obra'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex justify-between text-[10px] text-slate-500 mt-1.5">
            <span>Total integrado estimado (incluye gastos fiduciarios): <strong>{fmtMoneda(flujoSimulado.totalAbonado)}</strong></span>
            <span>Valores expresados según parámetros vigentes de la simulación.</span>
          </div>
        </div>
      </section>

      {/* 5. PRÓXIMOS PASOS Y CIERRE COMERCIAL */}
      <section className="border border-slate-300 rounded-xl p-4 space-y-2.5 break-inside-avoid">
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 border-b border-slate-200 pb-2">
          4. Próximos Pasos para Asegurar tu Unidad
        </h2>
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="border border-slate-200 rounded-lg p-2.5">
            <div className="font-bold text-slate-900">Paso 1 • Preinscripción y Reserva</div>
            <p className="text-slate-600 mt-0.5">
              Registrás tus datos en la plataforma y bloqueás la unidad disponible dentro del fideicomiso.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-2.5">
            <div className="font-bold text-slate-900">Paso 2 • Contrato e Integración</div>
            <p className="text-slate-600 mt-0.5">
              Suscripción del contrato de adhesión fiduciaria e integración del anticipo inicial con recibo oficial.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-2.5">
            <div className="font-bold text-slate-900">Paso 3 • Obra y Posesión</div>
            <p className="text-slate-600 mt-0.5">
              Seguimiento transparente de obra desde tu Portal del Socio hasta la entrega de llaves en el Mes #{mesPosesion}.
            </p>
          </div>
        </div>
        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
          <span><strong>Inverfondo</strong> • Administración Fiduciaria Inmobiliaria • inverfondo.com</span>
          <span>Documento informativo sujeto a disponibilidad de unidades y suscripción contractual.</span>
        </div>
      </section>
    </div>
  );
};
