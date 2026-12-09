-- ==============================================================================
-- FERRETERÍA NÉSTOR: PRECIO ANTERIOR (PRECIO TACHADO EN OFERTAS)
-- Ejecutar en el SQL Editor de tu panel de Supabase:
-- https://supabase.com/dashboard/project/ernjecfslbwpwjiilavo/sql
-- ==============================================================================

-- Precio "antes" que se muestra tachado junto al precio actual.
-- NULL = sin precio anterior (no se muestra descuento).
ALTER TABLE public.productos
  ADD COLUMN IF NOT EXISTS precio_anterior numeric NULL;

-- Que Supabase reconozca la columna nueva de inmediato.
NOTIFY pgrst, 'reload schema';
