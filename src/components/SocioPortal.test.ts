import { describe, it, expect } from 'vitest';
import { formatMonedaARS, formatFechaLegible } from './SocioPortal';
import { obtenerPresentacionPortal } from './PortalSocio';

describe('SocioPortal: Formateadores de Moneda y Fechas (Estilo Fintech ARS)', () => {
  it('formatea montos monetarios en moneda local ARS sin decimales superfluos', () => {
    const formatted = formatMonedaARS(1354000);
    // Debe incluir el símbolo de pesos o ARS y los separadores de miles
    expect(formatted).toContain('1.354.000');
  });

  it('formatea montos nulos o cero correctamente', () => {
    const formatted = formatMonedaARS(0);
    expect(formatted).toContain('0');
  });

  it('formatea fechas legibles en formato largo con día, mes en español y año', () => {
    // Mes 1 partiendo de 2027-01 -> 10 de Enero, 2027
    const fechaMes1 = formatFechaLegible('2027-01', 1, 10);
    expect(fechaMes1).toBe('10 de Enero, 2027');

    // Mes 11 partiendo de 2026-01 -> 10 de Noviembre, 2026
    const fechaMes11 = formatFechaLegible('2026-01', 11, 10);
    expect(fechaMes11).toBe('10 de Noviembre, 2026');

    // Mes 14 partiendo de 2027-01 -> Mes 2 (Febrero) de 2028
    const fechaMes14 = formatFechaLegible('2027-01', 14, 10);
    expect(fechaMes14).toBe('10 de Febrero, 2028');
  });

  it('muestra "Bienvenido, <Nombre>" para cuentas activas y "Hola, Inversor Invitado" para visitantes', () => {
    const cuentaActiva = obtenerPresentacionPortal(
      { id: 'u1', role: 'admin', nombre: 'Adolfo Quiroga', email: 'adolfo@agefriendseal.com', isGuest: false },
      false,
      1,
      { esNombreReal: true, nombreVisible: 'Adolfo Quiroga' }
    );
    expect(cuentaActiva.titulo).toBe('Bienvenido, Adolfo Quiroga');
    expect(cuentaActiva.badgeTexto).not.toContain('Invitado');
    expect(cuentaActiva.kpiEstadoBadge).toBe('Cuenta Activa');

    const socioRegistradoSinAdmision = obtenerPresentacionPortal(
      { id: 'u2', role: 'socio', nombre: 'Juan Socio', email: 'vaenmoto@gmail.com', isGuest: false },
      false,
      1,
      { esNombreReal: true, nombreVisible: 'Juan Socio' }
    );
    expect(socioRegistradoSinAdmision.titulo).toBe('Bienvenido, Juan Socio');
    expect(socioRegistradoSinAdmision.badgeTexto).toBe('🔵 Cuenta Activa • Simulador');
    expect(socioRegistradoSinAdmision.kpiEstadoBadge).toBe('Cuenta Activa');

    const invitado = obtenerPresentacionPortal(
      { id: 'guest', role: 'socio', nombre: 'Inversor Invitado', email: '', isGuest: true },
      false,
      1,
      { esNombreReal: true, nombreVisible: 'Inversor Invitado' }
    );
    expect(invitado.titulo).toBe('Hola, Inversor Invitado');
    expect(invitado.badgeTexto).toContain('Modo Invitado / Prospecto');
    expect(invitado.kpiEstadoBadge).toBe('Modo Invitado');
  });
});
