import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { FondoGuardado } from './fondoService';
import type { UsuarioCuenta } from './userService';
import type { AdminCuotaRow, AdminFondoHealth } from './adminService';
import type { DatosPreinscripcion } from '../types/preinscripcion';

export type CategoriaMetricaInforme = 'usuarios' | 'finanzas' | 'obras';
export type FormatoMetricaInforme = 'numero' | 'moneda' | 'porcentaje';

export type MetricaInformeId =
  | 'socios_aprobados'
  | 'prospectos_con_cuenta'
  | 'usuarios_sin_cuenta'
  | 'solicitudes_pendientes'
  | 'total_usuarios'
  | 'usuarios_inactivos'
  | 'equipo_gestion'
  | 'dinero_recaudado'
  | 'capital_pendiente'
  | 'monto_mora'
  | 'tasa_morosidad'
  | 'socios_morosos'
  | 'cuotas_pagadas'
  | 'cuotas_vencidas'
  | 'obras_activas'
  | 'unidades_plan_actual'
  | 'socios_faltantes_plan'
  | 'socios_faltantes_total'
  | 'avance_obra_pct';

export interface DefinicionMetricaInforme {
  id: MetricaInformeId;
  categoria: CategoriaMetricaInforme;
  label: string;
  descripcion: string;
  formato: FormatoMetricaInforme;
}

export const METRICAS_INFORME_CATALOGO: DefinicionMetricaInforme[] = [
  // 1. Usuarios y Prospectos
  {
    id: 'socios_aprobados',
    categoria: 'usuarios',
    label: 'Socios Aprobados (con unidad)',
    descripcion: 'Inversores que completaron requisitos y tienen unidad asignada.',
    formato: 'numero'
  },
  {
    id: 'prospectos_con_cuenta',
    categoria: 'usuarios',
    label: 'Prospectos con Cuenta (sin unidad)',
    descripcion: 'Usuarios registrados que aún no fueron aprobados o no tienen unidad.',
    formato: 'numero'
  },
  {
    id: 'usuarios_sin_cuenta',
    categoria: 'usuarios',
    label: 'Interesados sin Cuenta',
    descripcion: 'Personas que dejaron preinscripción/consulta sin crear cuenta de usuario.',
    formato: 'numero'
  },
  {
    id: 'solicitudes_pendientes',
    categoria: 'usuarios',
    label: 'Solicitudes Pendientes de Aprobación',
    descripcion: 'Prospectos que enviaron documentación y esperan revisión fiduciaria.',
    formato: 'numero'
  },
  {
    id: 'total_usuarios',
    categoria: 'usuarios',
    label: 'Total de Cuentas Registradas',
    descripcion: 'Cantidad total de cuentas activas e inactivas en el sistema.',
    formato: 'numero'
  },
  {
    id: 'usuarios_inactivos',
    categoria: 'usuarios',
    label: 'Cuentas Suspendidas / Inactivas',
    descripcion: 'Cuentas deshabilitadas temporalmente por administración.',
    formato: 'numero'
  },
  {
    id: 'equipo_gestion',
    categoria: 'usuarios',
    label: 'Administradores y Equipo Técnico',
    descripcion: 'Personal fiduciario y directores de obra con acceso.',
    formato: 'numero'
  },

  // 2. Dinero y Cobranzas
  {
    id: 'dinero_recaudado',
    categoria: 'finanzas',
    label: 'Dinero Total Recaudado',
    descripcion: 'Capital acreditado en cuotas pagadas de la obra seleccionada.',
    formato: 'moneda'
  },
  {
    id: 'capital_pendiente',
    categoria: 'finanzas',
    label: 'Capital Pendiente por Cobrar',
    descripcion: 'Saldo futuro de cuotas pendientes y vencidas de la obra.',
    formato: 'moneda'
  },
  {
    id: 'monto_mora',
    categoria: 'finanzas',
    label: 'Monto en Mora (Cuotas Vencidas)',
    descripcion: 'Suma de cuotas vencidas impagas al corte actual.',
    formato: 'moneda'
  },
  {
    id: 'tasa_morosidad',
    categoria: 'finanzas',
    label: 'Tasa de Morosidad',
    descripcion: 'Porcentaje de deuda vencida respecto al devengado exigible.',
    formato: 'porcentaje'
  },
  {
    id: 'socios_morosos',
    categoria: 'finanzas',
    label: 'Socios con Cuotas en Mora',
    descripcion: 'Cantidad de unidades con al menos una cuota vencida.',
    formato: 'numero'
  },
  {
    id: 'cuotas_pagadas',
    categoria: 'finanzas',
    label: 'Cantidad de Cuotas Pagadas',
    descripcion: 'Total de cuotas marcadas como abonadas en el plan.',
    formato: 'numero'
  },
  {
    id: 'cuotas_vencidas',
    categoria: 'finanzas',
    label: 'Cantidad de Cuotas Vencidas',
    descripcion: 'Total de cuotas vencidas pendientes de regularización.',
    formato: 'numero'
  },

  // 3. Obras en Marcha y Cupos
  {
    id: 'obras_activas',
    categoria: 'obras',
    label: 'Obras en Marcha Activas',
    descripcion: 'Cantidad de proyectos inmobiliarios vigentes publicados.',
    formato: 'numero'
  },
  {
    id: 'unidades_plan_actual',
    categoria: 'obras',
    label: 'Unidades del Plan Seleccionado',
    descripcion: 'Cupo total de departamentos/unidades del proyecto activo.',
    formato: 'numero'
  },
  {
    id: 'socios_faltantes_plan',
    categoria: 'obras',
    label: 'Socios Faltantes (Obra Seleccionada)',
    descripcion: 'Unidades vacantes que faltan cubrir para completar la obra activa.',
    formato: 'numero'
  },
  {
    id: 'socios_faltantes_total',
    categoria: 'obras',
    label: 'Socios Faltantes (Todas las Obras)',
    descripcion: 'Suma total de cupos vacantes en todas las obras en marcha.',
    formato: 'numero'
  },
  {
    id: 'avance_obra_pct',
    categoria: 'obras',
    label: 'Avance Físico de Obra',
    descripcion: 'Porcentaje de ejecución técnica ponderada del proyecto activo.',
    formato: 'porcentaje'
  }
];

export interface ObraCupoDetalle {
  id: string;
  nombre: string;
  unidadesTotales: number;
  sociosAprobados: number;
  sociosFaltantes: number;
  porcentajeCompletado: number;
  avanceObraPct: number;
}

export interface ResultadoInformePersonalizado {
  valores: Record<MetricaInformeId, number>;
  obrasCupos: ObraCupoDetalle[];
  fechaGeneracion: string;
}

export const calcularAvanceObra = (fondo: FondoGuardado): number => {
  const etapas = fondo.datosTecnicos?.etapas;
  if (!etapas || etapas.length === 0) return 0;
  const totalPeso = etapas.reduce((acc, e) => acc + (Number(e.pesoPonderado) || 0), 0);
  if (totalPeso <= 0) {
    const sum = etapas.reduce((acc, e) => acc + (Number(e.porcentajeReal) || 0), 0);
    return Math.round(sum / etapas.length);
  }
  const ponderado = etapas.reduce(
    (acc, e) => acc + ((Number(e.porcentajeReal) || 0) * (Number(e.pesoPonderado) || 0)) / totalPeso,
    0
  );
  return Math.round(ponderado);
};

/**
 * Calcula cuántos socios aprobados tiene asignados una obra y cuántos faltan para completar su plan.
 */
export const calcularCuposPorObra = (
  obra: FondoGuardado,
  usuarios: UsuarioCuenta[],
  totalObrasActivas: number
): ObraCupoDetalle => {
  const unidadesTotales = Math.max(1, Number(obra.params?.cantidadDeptos) || 1);

  const sociosDeEstaObra = usuarios.filter((u) => {
    if (u.role !== 'socio' || u.estadoSocio !== 'aprobado' || !u.socioId || u.activo === false) {
      return false;
    }
    if (u.obraAsignadaId) {
      return u.obraAsignadaId === obra.id;
    }
    if (u.obraAsignadaNombre) {
      return u.obraAsignadaNombre.trim().toLowerCase() === obra.nombre.trim().toLowerCase();
    }
    // Si el socio fue aprobado en esquema base sin obraAsignadaId explícita y hay una sola obra (o es la principal), se imputa a ella
    return totalObrasActivas === 1 || obra.id === 'default' || obra.id === 'fondo-la-lucia-36';
  });

  // Contar unidades únicas cubiertas (por socioId)
  const unidadesOcupadas = new Set(sociosDeEstaObra.map((u) => u.socioId)).size;
  const sociosAprobados = Math.min(unidadesTotales, unidadesOcupadas);
  const sociosFaltantes = Math.max(0, unidadesTotales - sociosAprobados);
  const porcentajeCompletado = Math.round((sociosAprobados / unidadesTotales) * 100);

  return {
    id: obra.id,
    nombre: obra.nombre,
    unidadesTotales,
    sociosAprobados,
    sociosFaltantes,
    porcentajeCompletado,
    avanceObraPct: calcularAvanceObra(obra)
  };
};

export const calcularInformePersonalizado = (input: {
  fondosVigentes: FondoGuardado[];
  currentFondo: FondoGuardado;
  cuotasList: AdminCuotaRow[];
  healthData: AdminFondoHealth;
  usuarios: UsuarioCuenta[];
  preinscripciones: DatosPreinscripcion[];
}): ResultadoInformePersonalizado => {
  const { fondosVigentes, currentFondo, cuotasList, healthData, usuarios, preinscripciones } = input;

  const emailsRegistrados = new Set(usuarios.map((u) => u.email.trim().toLowerCase()));
  const interesadosSinCuentaEmails = new Set(
    preinscripciones
      .map((p) => (p.email || '').trim().toLowerCase())
      .filter((email) => email && !emailsRegistrados.has(email))
  );
  const preinscripcionesSinEmail = preinscripciones.filter((p) => !(p.email || '').trim()).length;

  const sociosAprobados = usuarios.filter(
    (u) => u.role === 'socio' && u.estadoSocio === 'aprobado' && Boolean(u.socioId) && u.activo !== false
  ).length;
  const prospectosConCuenta = usuarios.filter(
    (u) => u.role === 'socio' && !(u.estadoSocio === 'aprobado' && Boolean(u.socioId))
  ).length;
  const solicitudesPendientes = usuarios.filter(
    (u) => u.role === 'socio' && u.estadoSocio === 'pendiente_aprobacion'
  ).length;
  const usuariosInactivos = usuarios.filter((u) => u.activo === false).length;
  const equipoGestion = usuarios.filter((u) => u.role === 'admin' || u.role === 'tecnico').length;

  const cuotasPagadas = cuotasList.filter((c) => c.pagado).length;
  const cuotasVencidas = cuotasList.filter((c) => !c.pagado && c.estado_calculado === 'vencido').length;

  const obrasCupos = fondosVigentes.map((obra) =>
    calcularCuposPorObra(obra, usuarios, fondosVigentes.length)
  );
  const cupoObraActual =
    obrasCupos.find((o) => o.id === currentFondo.id) ||
    calcularCuposPorObra(currentFondo, usuarios, fondosVigentes.length);

  const sociosFaltantesTotal = obrasCupos.reduce((acc, o) => acc + o.sociosFaltantes, 0);

  return {
    fechaGeneracion: new Date().toISOString(),
    obrasCupos,
    valores: {
      socios_aprobados: sociosAprobados,
      prospectos_con_cuenta: prospectosConCuenta,
      usuarios_sin_cuenta: interesadosSinCuentaEmails.size + preinscripcionesSinEmail,
      solicitudes_pendientes: solicitudesPendientes,
      total_usuarios: usuarios.length,
      usuarios_inactivos: usuariosInactivos,
      equipo_gestion: equipoGestion,
      dinero_recaudado: Math.round(healthData.capitalRecaudado || 0),
      capital_pendiente: Math.round(healthData.capitalPendiente || 0),
      monto_mora: Math.round(healthData.montoMorosidad || 0),
      tasa_morosidad: Number(healthData.tasaMorosidadPorcentaje || 0),
      socios_morosos: Number(healthData.cantidadMorosos || 0),
      cuotas_pagadas: cuotasPagadas,
      cuotas_vencidas: cuotasVencidas,
      obras_activas: fondosVigentes.length,
      unidades_plan_actual: cupoObraActual.unidadesTotales,
      socios_faltantes_plan: cupoObraActual.sociosFaltantes,
      socios_faltantes_total: sociosFaltantesTotal,
      avance_obra_pct: cupoObraActual.avanceObraPct
    }
  };
};

export const formatearValorMetrica = (valor: number, formato: FormatoMetricaInforme): string => {
  if (formato === 'moneda') {
    return `$ ${Math.round(valor).toLocaleString('es-AR')}`;
  }
  if (formato === 'porcentaje') {
    return `${valor}%`;
  }
  return valor.toLocaleString('es-AR');
};

export const exportarInformePersonalizadoPDF = (
  metricasSeleccionadas: DefinicionMetricaInforme[],
  resultado: ResultadoInformePersonalizado,
  nombreObraActual: string,
  incluirTablaObras: boolean
) => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fechaStr = new Date(resultado.fechaGeneracion).toLocaleString('es-AR');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('INVERFONDO • INFORME FIDUCIARIO PERSONALIZADO', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`Obra analizada: ${nombreObraActual}`, 14, 20);
  doc.text(`Fecha de emisión: ${fechaStr}`, 14, 26);

  const filasMetricas = metricasSeleccionadas.map((m) => [
    m.label,
    m.descripcion,
    formatearValorMetrica(resultado.valores[m.id] ?? 0, m.formato)
  ]);

  autoTable(doc, {
    startY: 38,
    head: [['Indicador Seleccionado', 'Detalle', 'Valor Actual']],
    body: filasMetricas,
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 58 },
      1: { cellWidth: 84 },
      2: { halign: 'right', fontStyle: 'bold', cellWidth: 40 }
    }
  });

  if (incluirTablaObras && resultado.obrasCupos.length > 0) {
    const nextY = ((doc as any).lastAutoTable?.finalY || 120) + 10;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Estado de Cupos y Socios Faltantes por Obra en Marcha', 14, nextY);

    autoTable(doc, {
      startY: nextY + 4,
      head: [['Obra en Marcha', 'Unidades', 'Socios Aprobados', 'Faltan para Completar', 'Ocupación']],
      body: resultado.obrasCupos.map((o) => [
        o.nombre,
        String(o.unidadesTotales),
        String(o.sociosAprobados),
        String(o.sociosFaltantes),
        `${o.porcentajeCompletado}%`
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [16, 185, 129], textColor: [15, 23, 42] }
    });
  }

  doc.save(`informe_inverfondo_${new Date().toISOString().slice(0, 10)}.pdf`);
};

export const exportarInformePersonalizadoCSV = (
  metricasSeleccionadas: DefinicionMetricaInforme[],
  resultado: ResultadoInformePersonalizado,
  nombreObraActual: string,
  incluirTablaObras: boolean
) => {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines: string[] = [
    `Informe Fiduciario Personalizado - ${nombreObraActual}`,
    `Fecha de emision,${esc(new Date(resultado.fechaGeneracion).toLocaleString('es-AR'))}`,
    '',
    'Categoria,Indicador,Valor,Detalle'
  ];

  for (const m of metricasSeleccionadas) {
    lines.push(
      [
        esc(m.categoria.toUpperCase()),
        esc(m.label),
        esc(formatearValorMetrica(resultado.valores[m.id] ?? 0, m.formato)),
        esc(m.descripcion)
      ].join(',')
    );
  }

  if (incluirTablaObras && resultado.obrasCupos.length > 0) {
    lines.push('');
    lines.push('Obra en Marcha,Unidades Totales,Socios Aprobados,Faltan para Completar,Ocupacion %,Avance Obra %');
    for (const o of resultado.obrasCupos) {
      lines.push(
        [
          esc(o.nombre),
          o.unidadesTotales,
          o.sociosAprobados,
          o.sociosFaltantes,
          `${o.porcentajeCompletado}%`,
          `${o.avanceObraPct}%`
        ].join(',')
      );
    }
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `informe_inverfondo_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
