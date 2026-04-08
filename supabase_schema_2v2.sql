-- 1. Tablas y Columnas Base
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS player3_id UUID REFERENCES public.players(id) ON DELETE CASCADE DEFAULT NULL;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS player4_id UUID REFERENCES public.players(id) ON DELETE CASCADE DEFAULT NULL;

-- 2. Eliminamos las vistas anteriores para poder recrearlas con la nueva estructura
DROP VIEW IF EXISTS public.pending_balances;
DROP VIEW IF EXISTS public.player_stats;

-- 3. Vista: player_stats (Soporte para 2v2)
CREATE OR REPLACE VIEW public.player_stats AS
WITH all_match_participations AS (
  -- Jugador 1
  SELECT 
    player1_id AS player_id, 
    id AS match_id,
    CASE WHEN winner_id = player1_id OR winner_id = player3_id THEN 1 ELSE 0 END AS is_win
  FROM public.matches
  UNION ALL
  -- Jugador 2
  SELECT 
    player2_id AS player_id, 
    id AS match_id,
    CASE WHEN winner_id = player2_id OR winner_id = player4_id THEN 1 ELSE 0 END AS is_win
  FROM public.matches
  UNION ALL
  -- Jugador 3 (Dobles)
  SELECT 
    player3_id AS player_id, 
    id AS match_id,
    CASE WHEN winner_id = player1_id OR winner_id = player3_id THEN 1 ELSE 0 END AS is_win
  FROM public.matches
  WHERE player3_id IS NOT NULL
  UNION ALL
  -- Jugador 4 (Dobles)
  SELECT 
    player4_id AS player_id, 
    id AS match_id,
    CASE WHEN winner_id = player2_id OR winner_id = player4_id THEN 1 ELSE 0 END AS is_win
  FROM public.matches
  WHERE player4_id IS NOT NULL
)
SELECT
  p.id AS player_id,
  p.name AS player_name,
  COUNT(amp.match_id) AS total_matches,
  SUM(amp.is_win) AS wins,
  COUNT(amp.match_id) - SUM(amp.is_win) AS losses,
  CASE
    WHEN COUNT(amp.match_id) = 0 THEN 0.0
    ELSE ROUND((SUM(amp.is_win) * 100.0) / COUNT(amp.match_id), 2)
  END AS win_rate
FROM
  public.players p
LEFT JOIN
  all_match_participations amp ON p.id = amp.player_id
GROUP BY
  p.id, p.name;


-- 4. Vista: pending_balances (Soporte para 2v2, asignación 1 a 1 en dobles)
CREATE VIEW public.pending_balances AS
WITH unpaid_matches AS (
  SELECT m.*
  FROM public.matches m
  LEFT JOIN public.payments p ON m.id = p.match_id
  WHERE p.id IS NULL AND m.bet_amount > 0 AND m.bet_description IS NOT NULL AND m.bet_description <> ''
),
debt_assignments AS (
  -- Deuda Principal (P1 vs P2)
  SELECT
    m.id AS match_id,
    CASE WHEN m.winner_id = m.player1_id OR m.winner_id = m.player3_id THEN m.player2_id ELSE m.player1_id END AS debtor_id,
    CASE WHEN m.winner_id = m.player1_id OR m.winner_id = m.player3_id THEN m.player1_id ELSE m.player2_id END AS creditor_id,
    m.bet_amount,
    COALESCE(TRIM(m.bet_description), 'Otro') AS item_type
  FROM unpaid_matches m

  UNION ALL

  -- Deuda Secundaria (P3 vs P4 si es partido doble)
  SELECT
    m.id AS match_id,
    CASE WHEN m.winner_id = m.player1_id OR m.winner_id = m.player3_id THEN m.player4_id ELSE m.player3_id END AS debtor_id,
    CASE WHEN m.winner_id = m.player1_id OR m.winner_id = m.player3_id THEN m.player3_id ELSE m.player4_id END AS creditor_id,
    m.bet_amount,
    COALESCE(TRIM(m.bet_description), 'Otro') AS item_type
  FROM unpaid_matches m
  WHERE m.player3_id IS NOT NULL AND m.player4_id IS NOT NULL
),
aggregated_debts AS (
  SELECT
    debtor_id,
    creditor_id,
    item_type,
    SUM(bet_amount) AS total_owed
  FROM debt_assignments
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
