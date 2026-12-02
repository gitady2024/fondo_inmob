import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  calcularFechaVencimientoCuotaIso,
  evaluarYEnviarAlertas,
  construirTextoPrevio10Dias,
  construirTextoCuotaVencida
} = require('./alertasEngine.cjs');

describe('alertasEngine - Alertas 10 días antes y Cuotas Vencidas', () => {
  it('calcula fechas de vencimiento por día mensual y por cuota personalizada', () => {
    const fondo = {
      id: 'f1',
      nombre: 'Family Homes La Lucia',
      params: {
        fechaInicio: '2027-01',
        cantidadCuotas: 12,
        diaVencimiento: 15,
        vencimientosPorCuota: { 2: '2027-02-20' }
      }
    };
    expect(calcularFechaVencimientoCuotaIso(fondo, 1)).toBe('2027-01-15');
    expect(calcularFechaVencimientoCuotaIso(fondo, 2)).toBe('2027-02-20');
  });

  it('dispara alerta 10 días antes del vencimiento con el texto exacto y no duplica', async () => {
    const sentMails: any[] = [];
    const mockTransporter = {
      sendMail: async (mail: any) => {
        sentMails.push(mail);
      }
    };

    const DB: any = {
      fondos: [
        {
          id: 'f1',
          nombre: 'Family Homes La Lucia',
          estadoPlan: 'activo',
          params: { fechaInicio: '2027-01', cantidadCuotas: 2, diaVencimiento: 10 }
        }
      ],
      usuarios: [
        {
          id: 'u1',
          role: 'socio',
          estadoSocio: 'aprobado',
          socioId: 1,
          nombre: 'Juan Pérez',
          email: 'juan@test.com',
          obraAsignadaId: 'f1',
          activo: true
        }
      ],
      cuotasPagos: {},
      alertasEnviadas: [],
      mensajes: []
    };

    // 10 días antes de 2027-01-10 es 2026-12-31
    const res1 = await evaluarYEnviarAlertas(DB, { hoyIso: '2026-12-31', transporter: mockTransporter });
    expect(res1.generadas).toBe(1);
    expect(res1.enviadasEmail).toBe(1);
    expect(sentMails[0].to).toBe('juan@test.com');
    expect(sentMails[0].text).toContain('Estimado socio Juan Pérez.');
    expect(sentMails[0].text).toContain('cuota N° 1 (Enero de 2027)');
    expect(sentMails[0].text).toContain('Family Homes La Lucia vence el día 10/01/2027.');
    expect(sentMails[0].text).toContain('Equipo de Gestion Fiduciaria.');

    // Segunda ejecución el mismo día: no debe duplicar
    const res2 = await evaluarYEnviarAlertas(DB, { hoyIso: '2026-12-31', transporter: mockTransporter });
    expect(res2.generadas).toBe(0);
  });

  it('dispara alerta de cuota vencida desde las 00:00 del día siguiente si no hay pago ni comprobante', async () => {
    const sentMails: any[] = [];
    const mockTransporter = {
      sendMail: async (mail: any) => {
        sentMails.push(mail);
      }
    };

    const DB: any = {
      fondos: [
        {
          id: 'f1',
          nombre: 'Family Homes La Lucia',
          estadoPlan: 'activo',
          params: { fechaInicio: '2027-01', cantidadCuotas: 1, diaVencimiento: 10 }
        }
      ],
      usuarios: [
        {
          id: 'u1',
          role: 'socio',
          estadoSocio: 'aprobado',
          socioId: 1,
          nombre: 'María Gómez',
          email: 'maria@test.com',
          obraAsignadaId: 'f1',
          activo: true
        },
        {
          id: 'u2',
          role: 'socio',
          estadoSocio: 'aprobado',
          socioId: 2,
          nombre: 'Carlos López',
          email: 'carlos@test.com',
          obraAsignadaId: 'f1',
          activo: true
        }
      ],
      cuotasPagos: {
        f1: {
          // Socio 2 ya subió comprobante (en_revision) -> NO debe recibir alerta de mora
          'sim-cuota-2-1': {
            pagado: false,
            comprobanteUrl: 'data:application/pdf;base64,abc',
            estadoRevision: 'en_revision'
          }
        }
      },
      alertasEnviadas: [],
      mensajes: []
    };

    // Día siguiente al vencimiento (2027-01-11)
    const res = await evaluarYEnviarAlertas(DB, { hoyIso: '2027-01-11', transporter: mockTransporter });
    expect(res.generadas).toBe(1);
    expect(sentMails.length).toBe(1);
    expect(sentMails[0].to).toBe('maria@test.com');
    expect(sentMails[0].text).toContain('cuota N° 1 (Enero de 2027)');
    expect(sentMails[0].text).toBe(construirTextoCuotaVencida('María Gómez', 'Family Homes La Lucia', 1, '2027-01-10'));
    expect(construirTextoPrevio10Dias('María Gómez', 'Family Homes La Lucia', '2027-01-10', 1)).toContain('10/01/2027');
  });
});
