import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  listarMandatos,
  crearOSolicitarMandato,
  actualizarMandato,
  elegirUnidadPorPartner,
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

  it('aplica comisión fija del 3% y permite al Partner elegir la unidad para ofrecerla', () => {
    const DB: any = {};
    const mArriendo = crearOSolicitarMandato(DB, {
      fondoId: 'f1',
      fondoNombre: 'Family Homes La Lucía',
      socioId: 3,
      socioNombre: 'Socio Tres',
      socioUnidad: 'Departamento 3',
      socioEmail: 'socio3@test.com',
      tipoGestion: 'arriendo',
      precioObjetivoUsd: 75000,
    });
    expect(mArriendo.comisionPct).toBe(3);

    // Disponible para que cualquier Partner la elija
    const disponibles = listarMandatos(DB, { disponiblesParaPartner: true });
    expect(disponibles.length).toBe(1);
    expect(disponibles[0].id).toBe(mArriendo.id);

    // Partner elige la unidad
    const elegida = elegirUnidadPorPartner(DB, mArriendo.id, {
      corredorNombre: 'Inmobiliaria San Juan',
      corredorEmail: 'partner@sanjuan.com',
      corredorWhatsapp: '+5492641234567',
      corredorMatricula: 'CPI 999',
    });

    expect(elegida.estadoMandato).toBe('asignado');
    expect(elegida.elegidaPorPartner).toBe(true);
    expect(elegida.comisionPct).toBe(3);
    expect(elegida.corredorEmail).toBe('partner@sanjuan.com');
    expect(elegida.corredorMatricula).toBe('CPI 999');

    // Ya no figura en disponiblesParaPartner
    expect(listarMandatos(DB, { disponiblesParaPartner: true }).length).toBe(0);
    // Sí figura en la cartera del Partner que la eligió
    expect(listarMandatos(DB, { corredorEmail: 'partner@sanjuan.com' }).length).toBe(1);
  });

  it('sincroniza automáticamente unidades con comisionPartner > 0 desde gastosPorUnidad de las obras', () => {
    const DB: any = {
      fondos: [
        {
          id: 'obra-1',
          nombre: 'Family Homes La Lucía',
          estadoPlan: 'activo',
          params: { costoDepto: 75000 },
          gastosPorUnidad: {
            2: { comisionPartner: 3, formaPagoGastos: 'final' },
            5: { comisionPartner: 0, formaPagoGastos: 'final' }
          }
        }
      ],
      usuarios: [
        { role: 'socio', socioId: 2, nombre: 'Socio Dos', email: 'socio2@test.com' }
      ]
    };

    const disponibles = listarMandatos(DB, { disponiblesParaPartner: true });
    expect(disponibles.length).toBe(1);
    expect(disponibles[0].socioId).toBe(2);
    expect(disponibles[0].comisionPct).toBe(3);
    expect(disponibles[0].socioUnidad).toBe('Departamento 2');
  });
});
