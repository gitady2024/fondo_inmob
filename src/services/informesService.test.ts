import { describe, it, expect } from 'vitest';
import { calcularInformePersonalizado, formatearValorMetrica } from './informesService';
import { PLANTILLAS_PREDEFINIDAS, type FondoGuardado } from './fondoService';
import type { UsuarioCuenta } from './userService';
import type { AdminCuotaRow, AdminFondoHealth } from './adminService';
import type { DatosPreinscripcion } from '../types/preinscripcion';

describe('informesService - Informes Fiduciarios a Elección', () => {
  const baseFondo: FondoGuardado = {
    id: 'obra-1',
    updated_at: '2026-11-29T00:00:00.000Z',
    ...PLANTILLAS_PREDEFINIDAS[0],
    params: { ...PLANTILLAS_PREDEFINIDAS[0].params, cantidadDeptos: 10 }
  };

  const segundaObra: FondoGuardado = {
    id: 'obra-2',
    updated_at: '2026-11-29T00:00:00.000Z',
    ...PLANTILLAS_PREDEFINIDAS[0],
    nombre: 'Torre Norte (24 meses)',
    params: { ...PLANTILLAS_PREDEFINIDAS[0].params, cantidadDeptos: 6 }
  };

  const usuarios: UsuarioCuenta[] = [
    { id: 'u1', email: 'admin@fondoinmobil.com', nombre: 'Admin', role: 'admin', activo: true },
    { id: 'u2', email: 'socio1@test.com', nombre: 'Socio 1', role: 'socio', socioId: 1, estadoSocio: 'aprobado', obraAsignadaId: 'obra-1', activo: true },
    { id: 'u3', email: 'socio2@test.com', nombre: 'Socio 2', role: 'socio', socioId: 2, estadoSocio: 'aprobado', obraAsignadaId: 'obra-1', activo: true },
    { id: 'u4', email: 'socio3@test.com', nombre: 'Socio 3', role: 'socio', socioId: 1, estadoSocio: 'aprobado', obraAsignadaId: 'obra-2', activo: true },
    { id: 'u5', email: 'prospecto@test.com', nombre: 'Prospecto', role: 'socio', estadoSocio: 'prospecto', activo: true },
    { id: 'u6', email: 'pendiente@test.com', nombre: 'Pendiente', role: 'socio', estadoSocio: 'pendiente_aprobacion', activo: true },
    { id: 'u7', email: 'inactivo@test.com', nombre: 'Inactivo', role: 'socio', estadoSocio: 'prospecto', activo: false }
  ];

  const preinscripciones: DatosPreinscripcion[] = [
    {
      id: 'pre-1',
      nombreApellido: 'Lead Sin Cuenta',
      dni: '30111222',
      telefono: '11223344',
      email: 'sincuenta@test.com',
      importeMensualInvertir: 1500,
      moneda: 'USD',
      proyectoNombre: baseFondo.nombre,
      proyectoId: baseFondo.id,
      fechaSolicitud: '2026-11-29T00:00:00.000Z'
    },
    {
      id: 'pre-2',
      nombreApellido: 'Prospecto Ya Registrado',
      dni: '30999888',
      telefono: '11223355',
      email: 'prospecto@test.com', // Ya tiene cuenta en usuarios -> no debe contarse como "sin cuenta"
      importeMensualInvertir: 1500,
      moneda: 'USD',
      proyectoNombre: baseFondo.nombre,
      proyectoId: baseFondo.id,
      fechaSolicitud: '2026-11-29T00:00:00.000Z'
    }
  ];

  const cuotasList: AdminCuotaRow[] = [
    {
      id: 'c1', participacion_id: 'p1', fondo_id: 'obra-1', socio_id: 's1',
      socio_nombre: 'Socio D1', socio_unidad: 'Depto 1', nro_mes: 1, monto: 1000000,
      pagado: true, fecha_vencimiento: '10 de Enero, 2027', estado_calculado: 'pagado'
    },
    {
      id: 'c2', participacion_id: 'p2', fondo_id: 'obra-1', socio_id: 's2',
      socio_nombre: 'Socio D2', socio_unidad: 'Depto 2', nro_mes: 2, monto: 1000000,
      pagado: false, fecha_vencimiento: '10 de Febrero, 2027', estado_calculado: 'vencido'
    }
  ];

  const healthData: AdminFondoHealth = {
    capitalRecaudado: 1000000,
    capitalPendiente: 1000000,
    tasaMorosidadPorcentaje: 50,
    montoMorosidad: 1000000,
    cantidadMorosos: 1,
    proximasPosesiones: []
  };

  it('calcula correctamente socios, prospectos, interesados sin cuenta, dinero y socios faltantes por obra', () => {
    const res = calcularInformePersonalizado({
      fondosVigentes: [baseFondo, segundaObra],
      currentFondo: baseFondo,
      cuotasList,
      healthData,
      usuarios,
      preinscripciones
    });

    expect(res.valores.socios_aprobados).toBe(3);
    expect(res.valores.prospectos_con_cuenta).toBe(3);
    expect(res.valores.solicitudes_pendientes).toBe(1);
    expect(res.valores.usuarios_sin_cuenta).toBe(1); // Solo sincuenta@test.com
    expect(res.valores.usuarios_inactivos).toBe(1);
    expect(res.valores.dinero_recaudado).toBe(1000000);
    expect(res.valores.monto_mora).toBe(1000000);
    expect(res.valores.cuotas_pagadas).toBe(1);
    expect(res.valores.cuotas_vencidas).toBe(1);

    // Obra 1: 10 unidades, 2 socios aprobados -> faltan 8
    expect(res.valores.unidades_plan_actual).toBe(10);
    expect(res.valores.socios_faltantes_plan).toBe(8);

    // Obra 2: 6 unidades, 1 socio aprobado -> faltan 5. Total faltantes = 8 + 5 = 13
    expect(res.valores.obras_activas).toBe(2);
    expect(res.valores.socios_faltantes_total).toBe(13);
    expect(res.obrasCupos[1].sociosFaltantes).toBe(5);
  });

  it('formatea valores monetarios, porcentajes y números correctamente', () => {
    expect(formatearValorMetrica(1500000, 'moneda')).toContain('1.500.000');
    expect(formatearValorMetrica(12.5, 'porcentaje')).toBe('12.5%');
    expect(formatearValorMetrica(8, 'numero')).toBe('8');
  });
});
