-- ============================================================================
-- MIGRACIÓN: PARTICIPACIÓN FRACCIONADA ("INVERTÍ EN m²") + SINCRONIZACIÓN P&L
-- Fecha: 2026-12-21
-- Rama: feat/crowdfunding-m2-pnl-sync
-- Compatible con PostgreSQL 15+ (idempotente)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ----------------------------------------------------------------------------
-- 1. OBRAS / FONDOS: Unificación de moneda base en USD y parámetros de m²
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.obras (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nombre VARCHAR(200) NOT NULL,
    superficie_total_m2 NUMERIC(12,2) NOT NULL DEFAULT 1000.00 CHECK (superficie_total_m2 > 0),
    plazo_cuotas INTEGER NOT NULL DEFAULT 36 CHECK (plazo_cuotas > 0),
    anticipo_porcentaje NUMERIC(5,2) NOT NULL DEFAULT 20.00 CHECK (anticipo_porcentaje >= 0 AND anticipo_porcentaje <= 100),
    gastos_fiduciarios_unidad_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (gastos_fiduciarios_unidad_usd >= 0),
    moneda_base VARCHAR(3) NOT NULL DEFAULT 'USD' CHECK (moneda_base = 'USD'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Si la tabla obras ya existía, aseguramos las columnas requeridas
ALTER TABLE public.obras
    ADD COLUMN IF NOT EXISTS superficie_total_m2 NUMERIC(12,2) NOT NULL DEFAULT 1000.00,
    ADD COLUMN IF NOT EXISTS plazo_cuotas INTEGER NOT NULL DEFAULT 36,
    ADD COLUMN IF NOT EXISTS anticipo_porcentaje NUMERIC(5,2) NOT NULL DEFAULT 20.00,
    ADD COLUMN IF NOT EXISTS gastos_fiduciarios_unidad_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS moneda_base VARCHAR(3) NOT NULL DEFAULT 'USD';

-- Compatibilidad con esquema legado public.fondos (si existe en el entorno)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'fondos'
    ) THEN
        ALTER TABLE public.fondos
            ADD COLUMN IF NOT EXISTS superficie_total_m2 NUMERIC(12,2) NOT NULL DEFAULT 1000.00,
            ADD COLUMN IF NOT EXISTS plazo_cuotas INTEGER NOT NULL DEFAULT 36,
            ADD COLUMN IF NOT EXISTS anticipo_porcentaje NUMERIC(5,2) NOT NULL DEFAULT 20.00,
            ADD COLUMN IF NOT EXISTS gastos_fiduciarios_unidad_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
            ADD COLUMN IF NOT EXISTS moneda_base VARCHAR(3) NOT NULL DEFAULT 'USD';
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_obras_moneda_base_usd'
    ) THEN
        ALTER TABLE public.obras
            ADD CONSTRAINT chk_obras_moneda_base_usd CHECK (moneda_base = 'USD');
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. GASTOS / RUBROS DEL P&L: Campos de moneda unificada USD + ARS informativo
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gastos_pnl (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    obra_id UUID NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
    rubro VARCHAR(150) NOT NULL,
    presupuestado_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (presupuestado_usd >= 0),
    ejecutado_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00 CHECK (ejecutado_usd >= 0),
    monto_ars_referencia NUMERIC(18,2), -- Solo informativo
    tipo_cambio_registro NUMERIC(12,4), -- TC aplicado al registrar el rubro
    comprobante_url TEXT,
    notas TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Si la tabla gastos_pnl ya existía, aseguramos las columnas requeridas
ALTER TABLE public.gastos_pnl
    ADD COLUMN IF NOT EXISTS presupuestado_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS ejecutado_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS monto_ars_referencia NUMERIC(18,2),
    ADD COLUMN IF NOT EXISTS tipo_cambio_registro NUMERIC(12,4),
    ADD COLUMN IF NOT EXISTS comprobante_url TEXT;

CREATE INDEX IF NOT EXISTS idx_gastos_pnl_obra_id ON public.gastos_pnl(obra_id);

-- ----------------------------------------------------------------------------
-- 3. UNIDADES: Superficie propia y soporte de modalidad fraccionada
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.unidades (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    obra_id UUID NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
    codigo VARCHAR(40) NOT NULL, -- Ej: 'D1', 'UF-04'
    superficie_propia_m2 NUMERIC(10,2) NOT NULL DEFAULT 60.00 CHECK (superficie_propia_m2 > 0),
    modalidad VARCHAR(20) NOT NULL DEFAULT 'ENTERA'
        CHECK (modalidad IN ('ENTERA', 'FRACCIONADA')),
    porcentaje_minimo NUMERIC(5,2) NOT NULL DEFAULT 10.00
        CHECK (porcentaje_minimo > 0 AND porcentaje_minimo <= 100),
    estado VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
        CHECK (estado IN ('DISPONIBLE', 'PARCIAL', 'COMPLETA')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(obra_id, codigo)
);

-- Si la tabla unidades ya existía, aseguramos las columnas requeridas
ALTER TABLE public.unidades
    ADD COLUMN IF NOT EXISTS superficie_propia_m2 NUMERIC(10,2) NOT NULL DEFAULT 60.00,
    ADD COLUMN IF NOT EXISTS modalidad VARCHAR(20) NOT NULL DEFAULT 'ENTERA',
    ADD COLUMN IF NOT EXISTS porcentaje_minimo NUMERIC(5,2) NOT NULL DEFAULT 10.00,
    ADD COLUMN IF NOT EXISTS estado VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_unidades_modalidad'
    ) THEN
        ALTER TABLE public.unidades
            ADD CONSTRAINT chk_unidades_modalidad CHECK (modalidad IN ('ENTERA', 'FRACCIONADA'));
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_unidades_estado'
    ) THEN
        ALTER TABLE public.unidades
            ADD CONSTRAINT chk_unidades_estado CHECK (estado IN ('DISPONIBLE', 'PARCIAL', 'COMPLETA'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_unidades_obra_id ON public.unidades(obra_id);

-- ----------------------------------------------------------------------------
-- 4. NUEVA TABLA: participaciones_socios (relación N-a-1 socio ↔ unidad)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.participaciones_socios (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    obra_id UUID NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
    unidad_id UUID NOT NULL REFERENCES public.unidades(id) ON DELETE CASCADE,
    socio_id VARCHAR(120) NOT NULL, -- Referencia al ID de socio o usuario
    socio_nombre VARCHAR(150),
    socio_email VARCHAR(150),
    porcentaje_participacion NUMERIC(5,2) NOT NULL
        CHECK (porcentaje_participacion > 0 AND porcentaje_participacion <= 100),
    condicion_salida VARCHAR(30) NOT NULL DEFAULT 'VENTA_FINAL'
        CHECK (condicion_salida IN ('ADJUDICACION', 'VENTA_FINAL', 'RENTA_ALQUILER')),
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA'
        CHECK (estado IN ('ACTIVA', 'EN_CESION', 'CEDIDA')),
    monto_comprometido_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    anticipo_mes0_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    cuota_pura_mensual_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    gastos_fiduciarios_usd NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_participaciones_socios_unidad_id ON public.participaciones_socios(unidad_id);
CREATE INDEX IF NOT EXISTS idx_participaciones_socios_obra_id ON public.participaciones_socios(obra_id);
CREATE INDEX IF NOT EXISTS idx_participaciones_socios_socio_id ON public.participaciones_socios(socio_id);

-- ----------------------------------------------------------------------------
-- 5. TRIGGER: Impedir que la suma de participaciones ACTIVA / EN_CESION
--    supere el 100% en una misma unidad y sincronizar el estado de la unidad
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_validar_tope_participacion_unidad()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_total NUMERIC(7,2);
BEGIN
    -- Solo validamos cuando el registro queda ACTIVA o EN_CESION
    IF NEW.estado IN ('ACTIVA', 'EN_CESION') THEN
        -- Bloqueo pesimista sobre la fila de la unidad para evitar condiciones de carrera
        PERFORM 1 FROM public.unidades WHERE id = NEW.unidad_id FOR UPDATE;

        SELECT COALESCE(SUM(porcentaje_participacion), 0.00)
        INTO v_total
        FROM public.participaciones_socios
        WHERE unidad_id = NEW.unidad_id
          AND estado IN ('ACTIVA', 'EN_CESION')
          AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);

        IF (v_total + NEW.porcentaje_participacion) > 100.00 THEN
            RAISE EXCEPTION
                'La suma de participaciones activas/en cesión (%.2f%%) supera el 100%% disponible en la unidad %',
                (v_total + NEW.porcentaje_participacion),
                NEW.unidad_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_tope_participacion_unidad ON public.participaciones_socios;
CREATE TRIGGER trg_validar_tope_participacion_unidad
    BEFORE INSERT OR UPDATE OF unidad_id, porcentaje_participacion, estado
    ON public.participaciones_socios
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_validar_tope_participacion_unidad();

-- Trigger adicional para mantener actualizado public.unidades.estado
CREATE OR REPLACE FUNCTION public.fn_sync_estado_unidad_participacion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_unidad_id UUID;
    v_total NUMERIC(7,2);
BEGIN
    v_unidad_id := COALESCE(NEW.unidad_id, OLD.unidad_id);

    SELECT COALESCE(SUM(porcentaje_participacion), 0.00)
    INTO v_total
    FROM public.participaciones_socios
    WHERE unidad_id = v_unidad_id
      AND estado IN ('ACTIVA', 'EN_CESION');

    UPDATE public.unidades
    SET estado = CASE
        WHEN v_total >= 100.00 THEN 'COMPLETA'
        WHEN v_total > 0.00 THEN 'PARCIAL'
        ELSE 'DISPONIBLE'
    END,
        updated_at = NOW()
    WHERE id = v_unidad_id;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_estado_unidad_participacion ON public.participaciones_socios;
CREATE TRIGGER trg_sync_estado_unidad_participacion
    AFTER INSERT OR UPDATE OF porcentaje_participacion, estado OR DELETE
    ON public.participaciones_socios
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_sync_estado_unidad_participacion();
