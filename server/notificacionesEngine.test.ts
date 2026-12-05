import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  obtenerDestinatariosCambioCuenta,
  construirEmailCambioCuenta,
  notificarCambioCuenta
} = require('./notificacionesEngine.cjs');

describe('notificacionesEngine - Notificación simultánea Usuario + Admin', () => {
  it('incluye la casilla del usuario y la del Admin sin duplicados', () => {
    const DB: any = {
      usuarios: [
        { role: 'admin', email: 'admin1@inverfondo.com', activo: true },
        { role: 'admin', email: 'inactivo@inverfondo.com', activo: false },
        { role: 'socio', email: 'socio1@test.com', activo: true }
      ]
    };

    const res = obtenerDestinatariosCambioCuenta(DB, 'Socio1@Test.com');
    expect(res.actorEmail).toBe('socio1@test.com');
    expect(res.destinatarios).toContain('socio1@test.com');
    expect(res.destinatarios).toContain('admin1@inverfondo.com');
    expect(res.destinatarios).not.toContain('inactivo@inverfondo.com');

    // Si el Admin mismo hace el cambio, no se duplica su email
    const resAdmin = obtenerDestinatariosCambioCuenta(DB, 'admin1@inverfondo.com');
    const countAdmin = resAdmin.destinatarios.filter((e: string) => e === 'admin1@inverfondo.com').length;
    expect(countAdmin).toBe(1);
  });

  it('omite cuentas invitadas (isGuest) y despacha email simultáneo para cuentas activas', async () => {
    const DB: any = {
      usuarios: [{ role: 'admin', email: 'admin@inverfondo.com', activo: true }]
    };

    const sendMock = vi.fn().mockResolvedValue({ messageId: 'ok-1' });

    const skipped = await notificarCambioCuenta(
      DB,
      { isGuest: true, usuarioEmail: 'guest@test.com', accion: 'Simulación' },
      sendMock
    );
    expect(skipped.skipped).toBe(true);
    expect(sendMock).not.toHaveBeenCalled();

    const sent = await notificarCambioCuenta(
      DB,
      {
        usuarioEmail: 'partner@inmo.com',
        usuarioNombre: 'Inmobiliaria San Juan',
        usuarioRol: 'inmobiliaria',
        accion: 'Cambio de estado comercial',
        detalle: 'Unidad D2 marcada como RESERVADO'
      },
      sendMock
    );

    expect(sent.estadoEmail).toBe('enviado');
    expect(sendMock).toHaveBeenCalledTimes(1);
    const mailArgs = sendMock.mock.calls[0][0];
    expect(mailArgs.to).toContain('partner@inmo.com');
    expect(mailArgs.to).toContain('admin@inverfondo.com');
    expect(mailArgs.subject).toContain('INMOBILIARIA: Inmobiliaria San Juan');
    expect(mailArgs.text).toContain('Unidad D2 marcada como RESERVADO');
  });

  it('construye asunto y cuerpo descriptivos', () => {
    const { subject, text } = construirEmailCambioCuenta({
      usuarioEmail: 'juan@socio.com',
      usuarioNombre: 'Juan Socio',
      usuarioRol: 'socio',
      accion: 'Actualización de mandato',
      detalle: 'Mandato de Alquiler (3%)'
    });
    expect(subject).toContain('SOCIO: Juan Socio');
    expect(text).toContain('juan@socio.com');
    expect(text).toContain('Mandato de Alquiler (3%)');
  });

  it('incluye destinatariosExtra (ej. Inmobiliaria + Socio + Admin) en asignaciones de mandato', async () => {
    const DB: any = {
      usuarios: [{ role: 'admin', email: 'admin@inverfondo.com', activo: true }]
    };
    const sendMock = vi.fn().mockResolvedValue({ messageId: 'ok-2' });

    const res = await notificarCambioCuenta(
      DB,
      {
        usuarioEmail: 'emprendigital2017@gmail.com',
        usuarioNombre: 'Inmobiliaria San Juan',
        usuarioRol: 'inmobiliaria',
        destinatariosExtra: ['emprendigital2017@gmail.com', 'socio7@test.com'],
        accion: 'Asignación de unidad Departamento 7',
        detalle: 'Tipo: VENTA | Comisión Partner: 3%'
      },
      sendMock
    );

    expect(res.estadoEmail).toBe('enviado');
    const mailArgs = sendMock.mock.calls[0][0];
    expect(mailArgs.to).toContain('emprendigital2017@gmail.com');
    expect(mailArgs.to).toContain('socio7@test.com');
    expect(mailArgs.to).toContain('admin@inverfondo.com');
  });
});
