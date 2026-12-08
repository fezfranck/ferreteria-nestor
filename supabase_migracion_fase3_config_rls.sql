-- ==============================================================================
-- FERRETERÍA NÉSTOR: POLÍTICA RLS DE CONFIGURACIÓN PARA ADMIN + SUPERADMIN
-- Ejecutar en el SQL Editor de tu panel de Supabase:
-- https://supabase.com/dashboard/project/ernjecfslbwpwjiilavo/sql
-- ==============================================================================

-- Permitir que tanto superadmin como admin puedan hacer UPDATE en configuracion
-- (el trigger proteger_columnas_superadmin_config sigue restringiendo campos
-- institucionales/avanzados solo a superadmin, y habilita redes_sociales y
-- descuento_porcentaje para admin y superadmin)
ALTER TABLE public.configuracion ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir admin y superadmin actualizar configuracion" ON public.configuracion;
CREATE POLICY "Permitir admin y superadmin actualizar configuracion"
ON public.configuracion FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.usuarios
    WHERE usuarios.id = auth.uid()
    AND usuarios.rol IN ('superadmin', 'admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.usuarios
    WHERE usuarios.id = auth.uid()
    AND usuarios.rol IN ('superadmin', 'admin')
  )
);
