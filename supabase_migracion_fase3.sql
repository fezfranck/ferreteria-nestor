-- ==============================================================================
-- FERRETERÍA NÉSTOR: MIGRACIÓN FASE 3 (Categorías, Ofertas, Redes y Realtime)
-- Ejecutar en el SQL Editor de tu panel de Supabase:
-- https://supabase.com/dashboard/project/ernjecfslbwpwjiilavo/sql
-- ==============================================================================

-- 1. CATEGORÍAS: agregar columnas emoji y created_at faltantes en la tabla existente
ALTER TABLE public.categorias ADD COLUMN IF NOT EXISTS emoji text DEFAULT '📦';
ALTER TABLE public.categorias ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL;

-- Asignar íconos iniciales a las categorías base si no tienen uno personalizado
UPDATE public.categorias SET emoji = '⚡' WHERE lower(nombre) = 'electricidad' AND (emoji IS NULL OR emoji = '📦');
UPDATE public.categorias SET emoji = '🔨' WHERE lower(nombre) = 'herramientas' AND (emoji IS NULL OR emoji = '📦');
UPDATE public.categorias SET emoji = '💡' WHERE lower(slug) = 'iluminacion' AND (emoji IS NULL OR emoji = '📦');
UPDATE public.categorias SET emoji = '🔌' WHERE lower(nombre) = 'cables' AND (emoji IS NULL OR emoji = '📦');
UPDATE public.categorias SET emoji = '📋' WHERE lower(nombre) = 'tableros' AND (emoji IS NULL OR emoji = '📦');
UPDATE public.categorias SET emoji = '🦺' WHERE lower(nombre) = 'seguridad' AND (emoji IS NULL OR emoji = '📦');

-- Sincronizar secuencia de ID de categorias
SELECT setval(
  pg_get_serial_sequence('public.categorias', 'id'),
  COALESCE((SELECT MAX(id) FROM public.categorias), 1)
);

-- Políticas RLS de categorias
ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura publica de categorias" ON public.categorias;
CREATE POLICY "Permitir lectura publica de categorias"
ON public.categorias FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Permitir admin y superadmin gestionar categorias" ON public.categorias;
CREATE POLICY "Permitir admin y superadmin gestionar categorias"
ON public.categorias FOR ALL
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

-- 2. PRODUCTOS: nueva columna en_oferta independiente de categoria_id
ALTER TABLE public.productos ADD COLUMN IF NOT EXISTS en_oferta boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_productos_en_oferta
ON public.productos (en_oferta)
WHERE en_oferta = true;

-- 3. CONFIGURACIÓN: permitir a superadmin y admin editar redes_sociales
CREATE OR REPLACE FUNCTION public.proteger_columnas_superadmin_config()
RETURNS trigger AS $$
DECLARE
  caller_role text;
BEGIN
  SELECT rol INTO caller_role FROM public.usuarios WHERE id = auth.uid();

  IF caller_role IS DISTINCT FROM 'superadmin' THEN
    IF (OLD.redes_sociales IS DISTINCT FROM NEW.redes_sociales) AND caller_role IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'Operación denegada: Solo superadmin o administrador pueden modificar las redes sociales.';
    END IF;

    IF (OLD.accesos_rapidos IS DISTINCT FROM NEW.accesos_rapidos) OR
       (OLD.horarios IS DISTINCT FROM NEW.horarios) OR
       (OLD.telefono IS DISTINCT FROM NEW.telefono) OR
       (OLD.whatsapp_contacto IS DISTINCT FROM NEW.whatsapp_contacto) OR
       (OLD.email_contacto IS DISTINCT FROM NEW.email_contacto) OR
       (OLD.direccion IS DISTINCT FROM NEW.direccion) OR
       (OLD.costo_envio IS DISTINCT FROM NEW.costo_envio) OR
       (OLD.formas_pago IS DISTINCT FROM NEW.formas_pago) THEN
      RAISE EXCEPTION 'Operación denegada: Solo superadmin puede modificar la configuración institucional y avanzada.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_proteger_columnas_config ON public.configuracion;
CREATE TRIGGER trg_proteger_columnas_config
BEFORE UPDATE ON public.configuracion
FOR EACH ROW
EXECUTE FUNCTION public.proteger_columnas_superadmin_config();

-- 4. SUPABASE REALTIME: habilitar publicación para productos, categorias y configuracion
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['productos', 'categorias', 'configuracion']
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
