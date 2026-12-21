export type ModalidadAnticipo = 'reducir_cuota' | 'reducir_plazo';
export type FormaPagoGastos = 'final' | 'prorrateado' | 'primer_cuota';
export type MecanismoSalida = 'tercero' | 'preferencia' | 'diferido';
export type EstrategiaImpactoAdelanto = 'reducir_cuota' | 'acelerar';
export type EstadoPlanFondo = 'simulacion' | 'activo' | 'cerrado' | 'pausado';

export interface SimulacionSocioConfig {
  costoDepto: number;
  cantidadCuotas: number;
  cantidadDeptos: number;
  fechaInicio: string;
  modalidadAnticipo: ModalidadAnticipo;
  anticipoMes0: number;
  formaPagoGastos: FormaPagoGastos;
  comisionGestion: number;
  comisionEscribania: number;
  otrosGastos: number;
  cuotaPosesionObjetivo: number;
  adelantoActivo: boolean;
  adelantoMonto: number;
  adelantoCuota: number;
  adelantoEstrategia: EstrategiaImpactoAdelanto;
  cesionActiva: boolean;
  cesionCuotaSalida: number;
  cesionPrima: number;
}

export interface ParametrosFondoState {
  costoDepto: number;
  cantidadDeptos: number;
  cantidadCuotas: number;
  valorCuotaBase: number;
  fechaInicio: string; // YYYY-MM
  modalidadAnticipo: ModalidadAnticipo;
  diaVencimiento?: number; // Día del mes (1..28) de vencimiento de cada cuota (default 10)
  vencimientosPorCuota?: Record<number, string>; // Fechas exactas YYYY-MM-DD personalizadas por número de cuota
}

export interface GastosConfigState {
  formaPagoGastos: FormaPagoGastos;
  comisionGestion: number; // Porcentaje ej: 7
  comisionEscribania: number; // Porcentaje ej: 3
  comisionPartner?: number; // Porcentaje opcional 3% si elige Partner Inmobiliaria
  tipoMandatoPartner?: 'uso_personal' | 'arriendo' | 'venta'; // Destino Partner elegido por unidad
  otrosGastos: number; // Monto fijo en $
}

export interface CesionConfigState {
  activo: boolean;
  socioCedente: number; // 1-indexed
  cuotaSalida: number;
  primaCesion: number; // Porcentaje ej: 10
  mecanismoSalida: MecanismoSalida;
}

export interface AdelantoConfigState {
  activo: boolean;
  socioAdelanta: number; // 1-indexed
  monto: number;
  cuota: number;
  estrategia: EstrategiaImpactoAdelanto;
}

export interface AjusteCuota {
  id: string;
  mes: number; // Mes a partir del cual aplica el ajuste (ej: 6)
  porcentaje: number; // Porcentaje de incremento ej: 10 para 10%
  motivo?: string; // Ej: "Aumento CAC / Materiales", "Gestión Técnica"
  fechaAplicacion?: string; // Formato YYYY-MM
}

export interface FlujoMes {
  mes: number;
  capital: number;
  adelanto: number;
  gastos: number;
  abonadoMes: number;
  saldoRemanente: number;
  totalAcumulado: number;
  porcentajeAjuste?: number;
  motivoAjuste?: string;
  factorAcumuladoAjuste?: number;
}

export interface FlujoSocioCalculado {
  socioId: number;
  anticipoMes0: number;
  cuotaPosesion: number;
  cuotaInmInicial: number;
  cuotaFinInicial: number;
  pagoFinalGastos: number;
  recargoGastosPorCuota: number;
  mesesTotales: number;
  totalAbonado: number;
  flujo: FlujoMes[];
  totalAjustesPorcentaje?: number;
  cuotaInmActual?: number;
  cuotaFinActual?: number;
}

export interface LiquidacionCesion {
  capitalAportado: number;
  cuotasPagas: number;
  montoPrima: number;
  gastoCesion: number;
  netoACobrar: number;
  desembolsoEntradaAdquirente: number;
  cuotasRestantesAdquirente: number;
  deudaRestanteAdquirente: number;
  gastosAdjudicacionAdquirente: number;
  costoTotalAdquirente: number;
}

export interface FotoAvance {
  id?: string;
  url: string;
  etapa: string;
  descripcion: string;
  fecha: string;
}

export type ModalidadUnidad = 'ENTERA' | 'FRACCIONADA';
export type EstadoUnidad = 'DISPONIBLE' | 'PARCIAL' | 'COMPLETA';
export type CondicionSalidaFraccion = 'ADJUDICACION' | 'VENTA_FINAL' | 'RENTA_ALQUILER';
export type EstadoParticipacionSocio = 'ACTIVA' | 'EN_CESION' | 'CEDIDA';

export interface UnidadObra {
  id: string;
  obraId: string;
  codigo: string;
  superficiePropiaM2: number;
  modalidad: ModalidadUnidad;
  porcentajeMinimo: number;
  estado: EstadoUnidad;
}

export interface ParticipacionSocio {
  id: string;
  obraId: string;
  unidadCodigo: string;
  socioId: string;
  socioNombre?: string;
  socioEmail?: string;
  porcentajeParticipacion: number;
  condicionSalida: CondicionSalidaFraccion;
  estado: EstadoParticipacionSocio;
  montoComprometidoUsd: number;
  anticipoMes0Usd: number;
  cuotaPuraMensualUsd: number;
  gastosFiduciariosUsd: number;
  createdAt: string;
  updatedAt: string;
}

export interface PartidaNegocio {
  id: string;
  concepto: string;
  categoria: 'ingreso' | 'gasto';
  subcategoria: string;
  montoPresupuestado: number;
  montoRealEjecutado: number;
  presupuestadoUsd?: number;
  ejecutadoUsd?: number;
  montoArsReferencia?: number;
  tipoCambioRegistro?: number;
  comprobanteUrl?: string;
  fecha?: string;
  notas?: string;
}

export interface ValoresPartida {
  presupuestado: number;
  ejecutado: number;
  presupuestadoUsd?: number;
  ejecutadoUsd?: number;
  montoArsReferencia?: number;
  tipoCambioRegistro?: number;
  comprobanteUrl?: string;
}

export interface DatosNegocioProyecto {
  monedaBase?: 'USD';
  compraLote?: ValoresPartida;
  tasasMunicipales?: ValoresPartida;
  equipoTecnico?: ValoresPartida;
  gastosAdministrativos?: ValoresPartida;
  pagosEscribania?: ValoresPartida;
  costoConstruccionDirecto?: ValoresPartida;
  otrosGastos?: ValoresPartida;
  otrosIngresos?: ValoresPartida;
  partidasPersonalizadas?: PartidaNegocio[];
}

