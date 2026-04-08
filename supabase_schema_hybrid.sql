-- ==============================================================================
-- 1. Tablas y Adaptaciones para multi-apuestas (Modelo Híbrido)
-- ==============================================================================

-- Tabla para almacenar las múltiples apuestas por partido
CREATE TABLE IF NOT EXISTS public.match_bets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  
  -- El jugador del Equipo 1 y el del Equipo 2 que pactan esta apuesta
  t1_player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  t2_player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  
  bet_amount NUMERIC DEFAULT 1,
  bet_description TEXT DEFAULT 'Dinero',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Adaptación de tabla de pagos para soportar multi-apuestas
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS match_bet_id UUID REFERENCES public.match_bets(id) ON DELETE CASCADE;
-- Quitamos la restricción única del match_id en los pagos, ya que ahora 1 partido puede tener múltiples pagos granulares
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_match_id_key;
-- Hacemos que match_id deje de ser obligatoriamente NOT NULL si migramos 100% a match_bet_id
ALTER TABLE public.payments ALTER COLUMN match_id DROP NOT NULL;


-- RLS para la nueva tabla
ALTER TABLE public.match_bets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow anonymous read/write access to match_bets" ON public.match_bets;
CREATE POLICY "Allow anonymous read/write access to match_bets" ON public.match_bets FOR ALL USING (true) WITH CHECK (true);

-- ==============================================================================
-- 2. Vistas (Views) reconstruidas para el Modelo Híbrido
-- ==============================================================================

DROP VIEW IF EXISTS public.pending_balances;

-- Vista: pending_balances 
CREATE VIEW public.pending_balances AS
WITH unpaid_bets AS (
  SELECT 
    mb.id AS match_bet_id,
    m.id AS match_id,
    -- Quien pierde es el debtor, quien gana es el creditor
    CASE 
      WHEN m.winner_id = m.player1_id OR m.winner_id = m.player3_id THEN mb.t2_player_id
      ELSE mb.t1_player_id
    END AS debtor_id,
    CASE 
      WHEN m.winner_id = m.player1_id OR m.winner_id = m.player3_id THEN mb.t1_player_id
      ELSE mb.t2_player_id
    END AS creditor_id,
    mb.bet_amount,
    COALESCE(TRIM(mb.bet_description), 'Otro') AS item_type
  FROM public.match_bets mb
  JOIN public.matches m ON m.id = mb.match_id
  LEFT JOIN public.payments p ON p.match_bet_id = mb.id
  WHERE p.id IS NULL AND mb.bet_amount > 0 AND mb.bet_description IS NOT NULL AND mb.bet_description <> ''
),
aggregated_debts AS (
  SELECT
    debtor_id,
    creditor_id,
    item_type,
    SUM(bet_amount) AS total_owed
  FROM unpaid_bets
  GROUP BY debtor_id, creditor_id, item_type
),
netted_balances AS (
  SELECT
    a.debtor_id,
    a.creditor_id,
    a.item_type,
    a.total_owed,
    COALESCE(b.total_owed, 0) AS reverse_owed,
    a.total_owed - COALESCE(b.total_owed, 0) AS net_owed
  FROM aggregated_debts a
  LEFT JOIN aggregated_debts b 
  ON a.debtor_id = b.creditor_id AND a.creditor_id = b.debtor_id AND a.item_type = b.item_type
)
SELECT
  nb.debtor_id,
  d.name AS debtor_name,
  nb.creditor_id,
  c.name AS creditor_name,
  nb.item_type,
  nb.net_owed AS amount_owed
FROM netted_balances nb
JOIN public.players d ON nb.debtor_id = d.id
JOIN public.players c ON nb.creditor_id = c.id
WHERE nb.net_owed > 0;
