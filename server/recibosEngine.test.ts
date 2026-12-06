import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  emitirYEnviarReciboProvisorio,
  adjuntarYEnviarFacturaOficial,
  reenviarReciboPorEmail,
  anularRecibo
} = require('./recibosEngine.cjs');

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
    expect(sentMails[0].to).toContain('systemika@gmail.com');
    expect(sentMails[0].to).toContain('qdoblea@gmail.com');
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
    expect(sentMails[0].to).toContain('kioscoparada1@gmail.com');
    expect(sentMails[0].to).toContain('qdoblea@gmail.com');
    expect(sentMails[0].text).toContain('Gestión Fiduciaria');
    expect(sentMails[0].text).toContain('factura oficial correspondiente y legal emitida por el Fondo Fiduciario');
  });

  it('adjunta factura oficial, reenvía por email y permite anular recibos', async () => {
    const sentMails: any[] = [];
    const mockTransporter = {
      sendMail: async (mail: any) => {
        sentMails.push(mail);
        return { messageId: `<mail-${sentMails.length}@inverfondo>` };
      }
    };

    const DB: any = {
      fondos: [{ id: 'f1', nombre: 'Family Homes La Lucia', params: {} }],
      sociosPadron: {},
      usuarios: [],
      recibosEmitidos: [],
      mensajes: []
    };

    const recibo = await emitirYEnviarReciboProvisorio(
      DB,
      {
        tipoPago: 'cuota_mensual',
        fondoId: 'f1',
        nroCuota: 1,
        socioId: 5,
        socioNombre: 'Carlos Perez',
        socioEmail: 'carlos@example.com',
        socioUnidad: 'Depto 5',
        monto: 1354000,
        comprobanteNombre: 'comp_c1.pdf',
        origenCarga: 'socio'
      },
      { transporter: mockTransporter }
    );

    expect(recibo.estadoCiclo).toBe('provisorio');

    // Adjuntar factura oficial
    const facturado = await adjuntarYEnviarFacturaOficial(
      DB,
      recibo.id,
      {
        facturaNumero: 'FC-A-0001-00000199',
        facturaUrl: 'data:application/pdf;base64,ZmFrZWRhdGE=',
        facturaNombre: 'FC-A-0001-00000199.pdf'
      },
      { transporter: mockTransporter }
    );

    expect(facturado.estadoCiclo).toBe('facturado');
    expect(facturado.facturaOficialNumero).toBe('FC-A-0001-00000199');
    expect(facturado.facturaEstadoEmail).toBe('enviado');
    expect(sentMails.length).toBe(2);
    expect(sentMails[1].subject).toContain('Factura Oficial');
    expect(sentMails[1].attachments?.length).toBe(1);

    // Reenviar factura oficial por email
    const reenviado = await reenviarReciboPorEmail(DB, recibo.id, { transporter: mockTransporter });
    expect(reenviado.fechaUltimoReenvio).toBeTruthy();
    expect(sentMails.length).toBe(3);

    // Anular recibo
    const anulado = anularRecibo(DB, recibo.id, 'Comprobante duplicado');
    expect(anulado.estadoCiclo).toBe('anulado');
    expect(anulado.motivoAnulacion).toBe('Comprobante duplicado');

    // No debe permitir reenviar un recibo anulado
    const reenvioAnulado = await reenviarReciboPorEmail(DB, recibo.id, { transporter: mockTransporter });
    expect(reenvioAnulado.error).toContain('anulado');
  });
});
