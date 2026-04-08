-- Habilitar extensión pgcrypto para UUIDs
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. Tablas
-- ==============================================================================

-- Tabla de Jugadores
CREATE TABLE IF NOT EXISTS public.players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de Partidos (Matches)
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player1_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  player2_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  winner_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  
  -- Apuesta original (por si recién se crea)
  bet_amount NUMERIC DEFAULT 1,
  bet_description TEXT DEFAULT 'Dinero',

  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT matches_players_check CHECK (player1_id <> player2_id),
  CONSTRAINT matches_winner_check CHECK (winner_id = player1_id OR winner_id = player2_id)
);

-- Migración para añadir los nuevos campos sin perder datos si la tabla ya existía
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS sets_played INTEGER DEFAULT NULL;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS final_score TEXT DEFAULT NULL;

-- Tabla de Pagos (Payments)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE UNIQUE,
  paid_by_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  paid_to_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  paid_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==============================================================================
-- 2. Vistas (Views) para cálculo en tiempo real
-- ==============================================================================

-- Vista: player_stats
CREATE OR REPLACE VIEW public.player_stats AS
SELECT
  p.id AS player_id,
  p.name AS player_name,
  COUNT(m.id) AS total_matches,
  COUNT(m.id) FILTER (WHERE m.winner_id = p.id) AS wins,
  COUNT(m.id) FILTER (WHERE m.winner_id <> p.id) AS losses,
  CASE
    WHEN COUNT(m.id) = 0 THEN 0.0
    ELSE ROUND((COUNT(m.id) FILTER (WHERE m.winner_id = p.id) * 100.0) / COUNT(m.id), 2)
  END AS win_rate
FROM
  public.players p
LEFT JOIN
  public.matches m ON p.id = m.player1_id OR p.id = m.player2_id
GROUP BY
  p.id, p.name;

-- Vista: pending_balances_items
-- Agrupa por debtor, creditor y bet_description (ej: Almuerzo)
CREATE OR REPLACE VIEW public.pending_balances AS
WITH unpaid_debts AS (
  SELECT
    CASE 
      WHEN m.winner_id = m.player1_id THEN m.player2_id 
      ELSE m.player1_id 
    END AS debtor_id,
    m.winner_id AS creditor_id,
    m.bet_amount,
    COALESCE(TRIM(m.bet_description), 'Otro') AS item_type
  FROM
    public.matches m
  LEFT JOIN
    public.payments p ON m.id = p.match_id
  WHERE
    p.id IS NULL AND m.bet_amount > 0 AND m.bet_description IS NOT NULL AND m.bet_description <> ''
),
aggregated_debts AS (
  SELECT
    debtor_id,
    creditor_id,
    item_type,
    SUM(bet_amount) AS total_owed
  FROM
    unpaid_debts
  GROUP BY
    debtor_id, creditor_id, item_type
),
netted_balances AS (
  SELECT
    a.debtor_id,
    a.creditor_id,
    a.item_type,
    a.total_owed,
    COALESCE(b.total_owed, 0) AS reverse_owed,
    a.total_owed - COALESCE(b.total_owed, 0) AS net_owed
  FROM
    aggregated_debts a
  LEFT JOIN
    aggregated_debts b ON a.debtor_id = b.creditor_id AND a.creditor_id = b.debtor_id AND a.item_type = b.item_type
)
SELECT
  nb.debtor_id,
  d.name AS debtor_name,
  nb.creditor_id,
  c.name AS creditor_name,
  nb.item_type,
  nb.net_owed AS amount_owed
FROM
  netted_balances nb
JOIN
  public.players d ON nb.debtor_id = d.id
JOIN
  public.players c ON nb.creditor_id = c.id
WHERE
  nb.net_owed > 0;

-- ==============================================================================
-- 3. Funciones Adicionales
-- ==============================================================================
-- INSERT INTO public.players (name) VALUES ('Jesús Yaya'), ('Mirella Campos'), ('Eduardo La Hoz'), ('Rafael Andrade'), ('Luis Zavala'), ('Diego Loureiro'), ('Nicole Menéndez');

-- ==============================================================================
-- 4. RLS (Row Level Security)
-- ==============================================================================
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous read/write access to players" ON public.players;
CREATE POLICY "Allow anonymous read/write access to players" ON public.players FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anonymous read/write access to matches" ON public.matches;
CREATE POLICY "Allow anonymous read/write access to matches" ON public.matches FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anonymous read/write access to payments" ON public.payments;
CREATE POLICY "Allow anonymous read/write access to payments" ON public.payments FOR ALL USING (true) WITH CHECK (true);
