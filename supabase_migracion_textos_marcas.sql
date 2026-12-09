-- ==============================================================================
-- FERRETERÍA NÉSTOR: TEXTOS DE LA TIENDA Y MARCAS DEL FILTRO
-- Ejecutar en el SQL Editor de tu panel de Supabase:
-- https://supabase.com/dashboard/project/ernjecfslbwpwjiilavo/sql
-- ==============================================================================

-- 1. Columnas nuevas
--    texto_catalogo: subtítulo de la página Productos (NULL = texto por defecto)
--    texto_portada:  texto debajo del título de la página de inicio (NULL = por defecto)
--    marcas_filtro:  marcas visibles en el filtro de la tienda
--                    (NULL o lista vacía = todas las marcas, automáticamente)
ALTER TABLE public.configuracion ADD COLUMN IF NOT EXISTS texto_catalogo text NULL;
ALTER TABLE public.configuracion ADD COLUMN IF NOT EXISTS texto_portada text NULL;
ALTER TABLE public.configuracion ADD COLUMN IF NOT EXISTS marcas_filtro jsonb NULL;

-- 2. Solo superadmin puede modificarlas (se agregan al trigger existente)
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
       (OLD.envio_domicilio_habilitado IS DISTINCT FROM NEW.envio_domicilio_habilitado) OR
       (OLD.texto_catalogo IS DISTINCT FROM NEW.texto_catalogo) OR
       (OLD.texto_portada IS DISTINCT FROM NEW.texto_portada) OR
       (OLD.marcas_filtro IS DISTINCT FROM NEW.marcas_filtro) OR
       (OLD.formas_pago IS DISTINCT FROM NEW.formas_pago) THEN
      RAISE EXCEPTION 'Operación denegada: Solo superadmin puede modificar la configuración institucional y avanzada.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Que Supabase reconozca las columnas nuevas de inmediato
NOTIFY pgrst, 'reload schema';
