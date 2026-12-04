import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  listarMandatos,
  crearOSolicitarMandato,
  actualizarMandato,
  registrarInteresadoMandato,
} = require('./inmobiliariaEngine.cjs');

describe('inmobiliariaEngine - Mandatos de Arriendo y Venta', () => {
  it('permite solicitar arriendo, asignar corredor con aislamiento estricto y registrar interesados', () => {
    const DB: any = {};

    // 1. Socio solicita arriendo
    const solicitud = crearOSolicitarMandato(DB, {
      fondoId: 'f1',
      fondoNombre: 'Family Homes La Lucía',
      socioId: 7,
      socioNombre: 'Franco Tiza',
      socioUnidad: 'Departamento 7',
      tipoGestion: 'arriendo',
      precioObjetivoUsd: 900,
      superficieM2: 68,
    });

    expect(solicitud.estadoMandato).toBe('pendiente_aprobacion');
    expect(solicitud.tipoGestion).toBe('arriendo');

    // Corredor aún NO debe verlo antes de ser asignado
    expect(listarMandatos(DB, { corredorEmail: 'partner@inmo.com' }).length).toBe(0);

    // 2. Admin asigna a la Inmobiliaria Partner
    const asignado = actualizarMandato(DB, solicitud.id, {
      corredorEmail: 'partner@inmo.com',
      corredorNombre: 'Inmobiliaria Norte',
      comisionPct: 5,
    });
    expect(asignado.estadoMandato).toBe('asignado');
    expect(asignado.estadoComercial).toBe('disponible');

    // Aislamiento: solo lo ve partner@inmo.com, no otra inmobiliaria
    expect(listarMandatos(DB, { corredorEmail: 'partner@inmo.com' }).length).toBe(1);
    expect(listarMandatos(DB, { corredorEmail: 'otra@inmo.com' }).length).toBe(0);

    // 3. Corredor registra interesado y cambia estado a reservado
    const conInteresado = registrarInteresadoMandato(DB, solicitud.id, {
      nombre: 'Laura Gómez',
      telefono: '+5491144445555',
      comentario: 'Visita viernes 15hs',
    });
    expect(conInteresado.interesados.length).toBe(1);

    const reservado = actualizarMandato(DB, solicitud.id, { estadoComercial: 'reservado' });
    expect(reservado.estadoComercial).toBe('reservado');

    // 4. Socio vuelve a uso personal -> cancela el mandato
    const cancelado = crearOSolicitarMandato(DB, {
      fondoId: 'f1',
      socioId: 7,
      tipoGestion: 'uso_personal',
    });
    expect(cancelado.estadoMandato).toBe('cancelado_uso_personal');
    expect(listarMandatos(DB, { corredorEmail: 'partner@inmo.com' }).length).toBe(0);
  });
});
