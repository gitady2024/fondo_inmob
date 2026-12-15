import React from 'react';
import type { FondoGuardado } from '../services/fondoService';
import type { FlujoSocioCalculado, ModalidadAnticipo } from '../types/fondo';
import { DATOS_TECNICOS_DEFAULT } from '../types/tecnico';
import { fmtMoneda, formatFecha } from '../utils/calculations';
import { calcularMetricasDossier, type PerfilDossier } from '../utils/dossierMetrics';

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
  perfil?: PerfilDossier;
  unidadesInversor?: number;
  valorMercadoUnitarioEst?: number;
  rentaMensualUnitariaEst?: number;
  /** Si true, se muestra siempre en pantalla (para vista previa dentro de DossierModal) */
  previewMode?: boolean;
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
  flujoBaseSinAnticipo,
  perfil = 'socio',
  unidadesInversor = 2,
  valorMercadoUnitarioEst,
  rentaMensualUnitariaEst,
  previewMode = false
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

  const unidades = perfil === 'inversor' ? Math.max(1, unidadesInversor) : 1;
  const metricas = calcularMetricasDossier({
    unidades,
    costoUnitario: costoDepto,
    anticipoUnitario: anticipoMes0,
    cantidadCuotas,
    superficieTotalM2: dt.superficieTotalM2 || 1000,
    cantidadDeptosProyecto: cantidadDeptos || 10,
    flujoUnitario: flujoSimulado,
    valorMercadoUnitarioEst,
    rentaMensualUnitariaEst
  });

  const mesPosesion = flujoSimulado.cuotaPosesion || Math.round(cantidadCuotas / 3);
  const fechaPosesion = formatFecha(fechaInicio, mesPosesion).fechaCorta;
  const fechaFin = formatFecha(fechaInicio, cantidadCuotas).fechaCorta;
  const porcentajeAnticipo = costoDepto > 0 ? ((anticipoMes0 / costoDepto) * 100).toFixed(1) : '0';
  const ahorroCuotaMensual = Math.max(0, flujoBaseSinAnticipo.cuotaInmInicial - flujoSimulado.cuotaInmInicial);
  const tramitesAprobados = (dt.tramites || []).filter((t) => t.estado === 'aprobado').length;
  const totalTramites = (dt.tramites || []).length;

  const filasClave = (() => {
    const flujo = flujoSimulado.flujo || [];
    if (flujo.length <= 12) return flujo;
    const indices = new Set<number>([0, 1, 2, 3, 4]);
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

  const visibilityClass = previewMode ? 'block' : 'hidden print:block';

  return (
    <div
      id={previewMode ? 'propuesta-dossier-preview' : 'propuesta-dossier-print'}
      className={`${visibilityClass} text-slate-900 bg-white font-sans space-y-4`}
    >
      {/* 1. PORTADA / ENCABEZADO EJECUTIVO */}
      <header className="border-b-2 border-slate-900 pb-3.5 flex items-start justify-between gap-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-700 mb-1">
            {perfil === 'inversor'
              ? 'Inverfondo • Offering Memorandum para Inversores de Capital'
              : 'Inverfondo • Dossier Ejecutivo para Socio Aportante'}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
            {proyectoActivo?.nombre || fondoNombre}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            {dt.direccionObra || 'Ubicación estratégica'} • Fideicomiso Inmobiliario al Costo (Ley 24.441 / Arts. 1666–1707 CCCN)
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="inline-block border border-slate-900 rounded px-2.5 py-1 text-[10px] font-extrabold uppercase text-slate-900">
            {perfil === 'inversor'
              ? `Paquete Inversor (${metricas.unidades} ${metricas.unidades === 1 ? 'Unidad' : 'Unidades'})`
              : 'Plan Adherente (1 Unidad)'}
          </div>
          <div className="text-[11px] text-slate-600 mt-1.5">
            Emisión: {new Date().toLocaleDateString('es-AR')}
          </div>
          <div className="text-[11px] text-slate-600">
            Estado: <strong className="text-emerald-700 uppercase">{proyectoActivo?.estadoPlan || 'En Marcha'}</strong>
          </div>
        </div>
      </header>

      {/* 2. RESUMEN EJECUTIVO DE RETORNO (SOLO INVERSOR) O ACCESO AL COSTO (SOCIO) */}
      {perfil === 'inversor' ? (
        <section className="border-2 border-slate-800 rounded-xl p-4 space-y-3 bg-slate-50/70 break-inside-avoid">
          <div className="flex items-center justify-between border-b border-slate-300 pb-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
              1. Resumen Ejecutivo de Inversión y Retornos Proyectados
            </h2>
            <span className="text-[11px] font-bold text-indigo-700">
              Entrada con {metricas.spreadEntradaPct}% de descuento vs. mercado terminado
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 text-xs">
            <div className="border border-slate-300 bg-white rounded-lg p-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Capital Total ({metricas.unidades} u.)</div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmtMoneda(metricas.costoTotalInversion)}</div>
              <div className="text-[10px] text-slate-500">{fmtMoneda(metricas.costoPorM2)}/m² costo</div>
            </div>
            <div className="border border-slate-300 bg-white rounded-lg p-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Valor Salida Est.</div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmtMoneda(metricas.valorMercadoTotal)}</div>
              <div className="text-[10px] text-slate-500">{fmtMoneda(metricas.mercadoPorM2)}/m² mdo.</div>
            </div>
            <div className="border border-slate-300 bg-white rounded-lg p-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Múltiplo (MOIC)</div>
              <div className="text-sm font-extrabold text-emerald-700 mt-0.5">{metricas.moic.toFixed(2)}x</div>
              <div className="text-[10px] text-emerald-700">+{fmtMoneda(metricas.plusvaliaNetaTotal)}</div>
            </div>
            <div className="border border-slate-300 bg-white rounded-lg p-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">TIR Anual Est.</div>
              <div className="text-sm font-extrabold text-indigo-700 mt-0.5">{metricas.tirAnualPct}%</div>
              <div className="text-[10px] text-slate-500">Flujo en {cantidadCuotas} meses</div>
            </div>
            <div className="border border-slate-300 bg-white rounded-lg p-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-500 font-semibold">Cash-on-Cash / Cap</div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5">{metricas.cashOnCashPct}%</div>
              <div className="text-[10px] text-slate-500">Renta {fmtMoneda(metricas.rentaMensualTotal)}/mes</div>
            </div>
          </div>

          <p className="text-xs text-slate-700 leading-relaxed">
            <strong>Tesis Institucional:</strong> El inversor ingresa al fideicomiso al costo real de construcción (<strong>0% apalancamiento bancario</strong>), capturando la plusvalía completa del desarrollo desde obra en marcha hasta posesión en el <strong>Mes #{mesPosesion}</strong>. Al finalizar, puede optar por <strong>renta pasiva multi-unidad</strong> ({metricas.capRateNetoPct}% Cap Rate neto / {metricas.cashOnCashPct}% sobre capital) o <strong>desinversión por venta/cesión</strong> (MOIC {metricas.moic.toFixed(2)}x).
          </p>
        </section>
      ) : null}

      {/* 3. LA OBRA EN MARCHA — FICHA TÉCNICA Y RESPALDO REAL */}
      <section className="border border-slate-300 rounded-xl p-4 space-y-2.5 break-inside-avoid">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
            {perfil === 'inversor' ? '2. El Activo Subyacente — Obra en Marcha' : '1. La Obra en Marcha — Respaldo Técnico y Constructivo'}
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

        <div className="grid grid-cols-4 gap-2 text-xs">
          <div className="border border-slate-200 rounded-lg p-2">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Consorcio / Escala</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {cantidadDeptos} deptos • {dt.cantidadPisos || 4} pisos
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-2">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Superficie Proyecto</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {dt.superficieTotalM2.toLocaleString('es-AR')} m² ({metricas.superficieUnitariaM2} m²/u.)
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-2">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Etapa Actual</div>
            <div className="font-bold text-slate-900 mt-0.5 truncate">
              {etapaActual ? etapaActual.nombre : 'En ejecución'}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-2">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Habilitaciones</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {totalTramites > 0 ? `${tramitesAprobados}/${totalTramites} aprobadas` : dt.numeroPermisoObra || 'En regla'}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-6 gap-y-1 pt-0.5">
          <span><strong>Dirección de Obra:</strong> {dt.directorObra || 'Equipo Técnico Certificado'}</span>
          <span><strong>Constructora:</strong> {dt.empresaConstructora || 'Administración Fiduciaria'}</span>
          {dt.numeroPermisoObra && <span><strong>Permiso de Obra:</strong> {dt.numeroPermisoObra}</span>}
        </div>
      </section>

      {/* 4. MATRIZ DE ESCENARIOS & ESTRATEGIAS DE SALIDA (INVERSOR) O TESIS SOCIO */}
      {perfil === 'inversor' ? (
        <section className="border border-slate-300 rounded-xl p-4 space-y-3 break-inside-avoid">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 border-b border-slate-200 pb-2">
            3. Estrategias de Salida y Matriz de Sensibilidad (Paquete {metricas.unidades} {metricas.unidades === 1 ? 'Unidad' : 'Unidades'})
          </h2>

          <table className="w-full text-[11px] border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                <th className="py-1.5 px-2 text-left border-r border-slate-200">Escenario de Salida</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">Valor Activo Salida</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">Ganancia Neta Est.</th>
                <th className="py-1.5 px-2 text-center border-r border-slate-200">MOIC</th>
                <th className="py-1.5 px-2 text-center border-r border-slate-200">TIR Anual</th>
                <th className="py-1.5 px-2 text-right">Renta Bruta Mensual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {metricas.escenarios.map((esc) => (
                <tr key={esc.nombre} className={esc.nombre === 'Base' ? 'bg-indigo-50/50 font-bold' : ''}>
                  <td className="py-1.5 px-2 border-r border-slate-200">
                    {esc.nombre} ({esc.nombre === 'Conservador' ? '-10% mdo.' : esc.nombre === 'Optimista' ? '+15% mdo.' : 'Proyectado'})
                  </td>
                  <td className="py-1.5 px-2 text-right border-r border-slate-200">{fmtMoneda(esc.valorSalidaTotal)}</td>
                  <td className="py-1.5 px-2 text-right border-r border-slate-200 text-emerald-700">
                    +{fmtMoneda(esc.gananciaNeta)}
                  </td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">{esc.moic.toFixed(2)}x</td>
                  <td className="py-1.5 px-2 text-center border-r border-slate-200">{esc.tirAnualPct}%</td>
                  <td className="py-1.5 px-2 text-right">{fmtMoneda(esc.rentaMensualTotal)}/mes</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid grid-cols-3 gap-2.5 text-[11px]">
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="font-bold text-slate-900">Salida A • Reventa / Cesión</div>
              <p className="text-slate-600 mt-0.5">
                Transferencia de posición contractual (Art. 1614 CCCN) durante la obra o venta escriturada tras la posesión.
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="font-bold text-slate-900">Salida B • Renta Multi-Unidad</div>
              <p className="text-slate-600 mt-0.5">
                Alquiler tradicional o temporario con gestión comercial integrada vía Red de Inmobiliarias Partner.
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="font-bold text-slate-900">Mitigación • Zero Leverage</div>
              <p className="text-slate-600 mt-0.5">
                Sin deuda bancaria ni tasas variables; patrimonio separado e inembargable (Art. 1685 CCCN).
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="border border-slate-300 rounded-xl p-4 space-y-2.5 break-inside-avoid">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 border-b border-slate-200 pb-2">
            2. Por Qué Elegir Este Fideicomiso — Ventajas para el Socio
          </h2>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="border border-slate-200 rounded-lg p-2.5 space-y-0.5">
              <div className="font-bold text-slate-900">✓ Costo Real Sin Tasa Bancaria ni UVA</div>
              <p className="text-slate-700 leading-relaxed">
                Ingresás al costo estricto de construcción sin intereses financieros ni indexación hipotecaria. Cada aporte se capitaliza en metros cuadrados reales.
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5 space-y-0.5">
              <div className="font-bold text-slate-900">✓ Blindaje Jurídico (Art. 1685 CCCN)</div>
              <p className="text-slate-700 leading-relaxed">
                El inmueble y los aportes conforman un patrimonio de afectación separado e inembargable, exclusivo para finalizar la obra y adjudicar tu unidad.
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5 space-y-0.5">
              <div className="font-bold text-slate-900">✓ Posesión Programada y Cesión Libre</div>
              <p className="text-slate-700 leading-relaxed">
                Fecha estimada de entrega de llaves en Mes #{mesPosesion}, con derecho a ceder tu posición contractual en cualquier momento.
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5 space-y-0.5">
              <div className="font-bold text-slate-900">✓ Transparencia Digital 24/7</div>
              <p className="text-slate-700 leading-relaxed">
                Portal del Socio con cuenta corriente al día, recibos y facturación oficial, y seguimiento certificado de cada etapa de obra.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 5. CRONOGRAMA DE DESEMBOLSO / PLAN DE PAGOS */}
      <section className="border border-slate-300 rounded-xl p-4 space-y-2.5 break-inside-avoid">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
            {perfil === 'inversor'
              ? `4. Flujo de Desembolsos (${metricas.unidades} ${metricas.unidades === 1 ? 'Unidad' : 'Unidades'})`
              : '3. Plan Económico y Cronograma de Aportes'}
          </h2>
          <span className="text-[11px] font-semibold text-slate-600">
            Modalidad: {modalidadAnticipo === 'reducir_cuota' ? 'Reduce cuota mensual' : 'Acorta plazo'}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2 text-xs">
          <div className="border border-slate-300 rounded-lg p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Valor Costo Total</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmtMoneda(costoDepto * metricas.unidades)}</div>
          </div>
          <div className="border border-slate-300 rounded-lg p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Anticipo (Mes 0)</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmtMoneda(metricas.anticipoTotal)}</div>
            <div className="text-[10px] text-slate-500">({porcentajeAnticipo}%)</div>
          </div>
          <div className="border border-slate-300 rounded-lg p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Cuota Mensual Est.</div>
            <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
              {fmtMoneda(metricas.cuotaMensualTotal)}
            </div>
            {perfil === 'socio' && ahorroCuotaMensual > 0 && (
              <div className="text-[10px] text-emerald-700">-{fmtMoneda(ahorroCuotaMensual)}/mes vs base</div>
            )}
          </div>
          <div className="border border-slate-300 rounded-lg p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Plazo Total</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5">{cantidadCuotas} meses</div>
            <div className="text-[10px] text-slate-500">Fin est.: {fechaFin}</div>
          </div>
          <div className="border border-slate-300 rounded-lg p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Posesión Estimada</div>
            <div className="text-sm font-extrabold text-indigo-700 mt-0.5">Mes #{mesPosesion}</div>
            <div className="text-[10px] text-slate-500">{fechaPosesion}</div>
          </div>
        </div>

        <table className="w-full text-[11px] border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
              <th className="py-1 px-2 text-center border-r border-slate-200">Período</th>
              <th className="py-1 px-2 text-center border-r border-slate-200">Fecha Est.</th>
              <th className="py-1 px-2 text-right border-r border-slate-200">Aporte Obra</th>
              <th className="py-1 px-2 text-right border-r border-slate-200">Gastos Fiduciarios</th>
              <th className="py-1 px-2 text-right border-r border-slate-200">Total Mes</th>
              <th className="py-1 px-2 text-center">Hito</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            <tr className="bg-slate-50 font-semibold">
              <td className="py-1 px-2 text-center border-r border-slate-200">Mes 0</td>
              <td className="py-1 px-2 text-center border-r border-slate-200">{formatFecha(fechaInicio, 0).fechaCorta}</td>
              <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(metricas.anticipoTotal)}</td>
              <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(0)}</td>
              <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(metricas.anticipoTotal)}</td>
              <td className="py-1 px-2 text-center">Suscripción e Integración Inicial</td>
            </tr>
            {filasClave.map((f) => {
              const esPosesion = f.mes === mesPosesion;
              return (
                <tr key={f.mes} className={esPosesion ? 'font-bold bg-indigo-50/50' : ''}>
                  <td className="py-1 px-2 text-center border-r border-slate-200">Cuota #{f.mes}</td>
                  <td className="py-1 px-2 text-center border-r border-slate-200">
                    {formatFecha(fechaInicio, f.mes).fechaCorta}
                  </td>
                  <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(f.capital * metricas.unidades)}</td>
                  <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(f.gastos * metricas.unidades)}</td>
                  <td className="py-1 px-2 text-right border-r border-slate-200">{fmtMoneda(f.abonadoMes * metricas.unidades)}</td>
                  <td className="py-1 px-2 text-center">
                    {esPosesion
                      ? 'Entrega / Posesión de Unidades'
                      : f.mes === cantidadCuotas
                      ? 'Cancelación Final'
                      : f.mes > mesPosesion
                      ? 'Cuota Post-Posesión'
                      : 'Avance de Obra'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex justify-between text-[10px] text-slate-500">
          <span>Total integrado estimado (incluye gastos fiduciarios): <strong>{fmtMoneda(metricas.costoTotalInversion)}</strong></span>
          <span><strong>Inverfondo</strong> • inverfondo.com • Sujeto a disponibilidad de unidades.</span>
        </div>
      </section>
    </div>
  );
};
