-- ==============================================================================
-- Tabla de Premios/Apuestas Dinámicas
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.prizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insertar los premios predeterminados que usábamos antes
INSERT INTO public.prizes (name) 
VALUES 
  ('Almuerzo'), 
  ('Pan con palta'), 
  ('Queque'), 
  ('Cuarto de pollo'), 
  ('Gaseosa'),
  ('Galleta')
ON CONFLICT (name) DO NOTHING;

-- Habilitar RLS estricta para lectura pública 
-- (Si quieres añadir o borrar premios, lo harás directo desde tu panel de administrador en Supabase)
ALTER TABLE public.prizes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous read access to prizes" ON public.prizes;
CREATE POLICY "Allow anonymous read access to prizes" ON public.prizes FOR SELECT USING (true);
