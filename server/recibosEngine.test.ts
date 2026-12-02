import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { emitirYEnviarReciboProvisorio } = require('./recibosEngine.cjs');

describe('recibosEngine - Recibo Provisorio No Oficial por Email', () => {
  it('genera y envía por email el recibo provisorio cuando el socio sube comprobante mensual', async () => {
    const sentMails: any[] = [];
    const mockTransporter = {
      sendMail: async (mail: any) => {
        sentMails.push(mail);
        return { messageId: '<recibo-1@inverfondo>' };
      }
    };

    const DB: any = {
      fondos: [
        {
          id: 'f1',
          nombre: 'Family Homes La Lucia (36 meses)',
          params: { fechaInicio: '2027-01', cantidadCuotas: 36, diaVencimiento: 10 }
        }
      ],
      sociosPadron: {
        f1: [
          {
            numeroSocio: 7,
            unidadDepto: 'Depto 7',
            nombreCompleto: 'Franco Tiza',
            email: 'systemika@gmail.com'
          }
        ]
      },
      usuarios: [],
      recibosEmitidos: [],
      mensajes: []
    };

    const recibo = await emitirYEnviarReciboProvisorio(
      DB,
      {
        tipoPago: 'cuota_mensual',
        fondoId: 'f1',
        cuotaId: 'sim-cuota-7-2',
        nroCuota: 2,
        socioId: 7,
        monto: 1354000,
        comprobanteNombre: 'transferencia_febrero.pdf',
        comprobanteReferencia: 'TR-9988',
        comprobanteUrl: 'data:application/pdf;base64,abc',
        origenCarga: 'socio'
      },
      { transporter: mockTransporter }
    );

    expect(recibo.estadoEmail).toBe('enviado');
    expect(recibo.numeroRecibo).toBe('REC-CTA-0001');
    expect(sentMails.length).toBe(1);
    expect(sentMails[0].to).toBe('systemika@gmail.com');
    expect(sentMails[0].text).toContain('RECIBO DE PAGO PROVISORIO (NO OFICIAL)');
    expect(sentMails[0].text).toContain('Cuota N° 2 (Febrero de 2027)');
    expect(sentMails[0].text).toContain('En breve recibirá la factura oficial correspondiente y legal emitida por el Fondo Fiduciario');
    expect(DB.mensajes.length).toBe(1);
  });

  it('genera y envía por email el recibo provisorio cuando la gestión fiduciaria carga comprobante de pago inicial', async () => {
    const sentMails: any[] = [];
    const mockTransporter = {
      sendMail: async (mail: any) => {
        sentMails.push(mail);
        return { messageId: '<recibo-2@inverfondo>' };
      }
    };

    const DB: any = {
      fondos: [{ id: 'f1', nombre: 'Family Homes La Lucia (36 meses)', params: {} }],
      sociosPadron: {},
      usuarios: [],
      recibosEmitidos: [],
      mensajes: []
    };

    const recibo = await emitirYEnviarReciboProvisorio(
      DB,
      {
        tipoPago: 'pago_inicial',
        fondoId: 'f1',
        socioId: 3,
        socioNombre: 'Mariel Lopez',
        socioEmail: 'kioscoparada1@gmail.com',
        socioUnidad: 'Depto 3',
        monto: 7500,
        moneda: 'USD',
        comprobanteNombre: 'anticipo_d3.jpg',
        comprobanteUrl: 'data:image/jpeg;base64,xyz',
        origenCarga: 'admin'
      },
      { transporter: mockTransporter }
    );

    expect(recibo.estadoEmail).toBe('enviado');
    expect(recibo.numeroRecibo).toBe('REC-INI-0001');
    expect(sentMails[0].to).toBe('kioscoparada1@gmail.com');
    expect(sentMails[0].text).toContain('Gestión Fiduciaria');
    expect(sentMails[0].text).toContain('factura oficial correspondiente y legal emitida por el Fondo Fiduciario');
  });
});
