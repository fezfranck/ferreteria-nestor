-- ==============================================================================
-- FERRETERÍA NÉSTOR: HABILITAR / DESHABILITAR ENVÍO A DOMICILIO
-- Ejecutar en el SQL Editor de tu panel de Supabase:
-- https://supabase.com/dashboard/project/ernjecfslbwpwjiilavo/sql
-- ==============================================================================

-- 1. Nueva columna: por defecto el envío a domicilio queda habilitado
ALTER TABLE public.configuracion
  ADD COLUMN IF NOT EXISTS envio_domicilio_habilitado boolean NOT NULL DEFAULT true;

-- 2. Solo superadmin puede modificarla (se agrega al trigger existente)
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
       (OLD.formas_pago IS DISTINCT FROM NEW.formas_pago) THEN
      RAISE EXCEPTION 'Operación denegada: Solo superadmin puede modificar la configuración institucional y avanzada.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
