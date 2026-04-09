'use client';

import { supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';
import { Wallet, ArrowRight, CheckCircle2, Gift } from 'lucide-react';

type PendingBalance = {
  debtor_id: string;
  debtor_name: string;
  creditor_id: string;
  creditor_name: string;
  item_type: string;
  amount_owed: number;
};

export default function PendingBalances({ refreshTrigger, onPaymentMade }: { refreshTrigger: number, onPaymentMade: () => void }) {
  const [balances, setBalances] = useState<PendingBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchBalances = async () => {
    const { data, error } = await supabase
      .from('pending_balances')
      .select('*')
      .order('creditor_name');

    if (!error && data) {
      setBalances(data as PendingBalance[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    (async () => {
      await fetchBalances();
    })();
  }, [refreshTrigger]);

  const markAsPaidItem = async (debtorId: string, creditorId: string, itemType: string) => {
    setProcessingId(`${debtorId}-${creditorId}-${itemType}`);

    const { data: rawBets, error } = await supabase
      .from('match_bets')
      .select('id, bet_amount, bet_description, t1_player_id, t2_player_id, created_at, payments(id), matches!inner(winner_id, player1_id, player3_id)')
      // Filtrar el tipo de item
      .or(`bet_description.eq.${itemType}${itemType === 'Otro' ? ',bet_description.is.null' : ''}`)
      // Donde uno de los dos es el debtor y el otro el creditor
      .or(`and(t1_player_id.eq.${debtorId},t2_player_id.eq.${creditorId}),and(t1_player_id.eq.${creditorId},t2_player_id.eq.${debtorId})`);

    if (error || !rawBets) {
      console.error(error);
      setProcessingId(null);
      return;
    }

    const validUnpaidBets = rawBets.filter((bet) => {
      // Si ya tiene pagos registrados, no la contamos
      if (bet.payments && (bet.payments as { id: string }[]).length > 0) return false;

      // Supabase puede devolver el objeto matches o un array con un objeto
      const matchesData = Array.isArray(bet.matches) ? bet.matches[0] : bet.matches;
      if (!matchesData) return false;

      const m = matchesData as { winner_id: string; player1_id: string; player3_id: string | null };
      const team1Won = m.winner_id === m.player1_id || m.winner_id === m.player3_id;
      const betCreditorId = team1Won ? bet.t1_player_id : bet.t2_player_id;
      return betCreditorId === creditorId;
    });

    // El más antiguo primero
    const oldestBet = (validUnpaidBets as { 
      id: string; 
      bet_amount: number; 
      created_at: string; 
    }[]).sort((a, b) =>
      new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
    )[0];

    // Lógica 1 a 1: Si hay más de 1, restamos uno. Si hay 1, saldamos.
    if (oldestBet.bet_amount > 1) {
      const { error: updateError } = await supabase
        .from('match_bets')
        .update({ bet_amount: oldestBet.bet_amount - 1 })
        .eq('id', oldestBet.id);
      
      if (updateError) console.error("Error decrementing bet:", updateError);
    } else {
      const { error: insertError } = await supabase
        .from('payments')
        .insert({
          match_bet_id: oldestBet.id,
          paid_by_id: debtorId,
          paid_to_id: creditorId,
        });
      
      if (insertError) console.error("Error creating payment:", insertError);
    }

    setProcessingId(null);
    onPaymentMade(); // Trigger global refresh
  };

  if (loading) return <div className="glass-panel p-6 animate-pulse h-64"></div>;

  return (
    <div className="glass-panel overflow-hidden flex flex-col h-full">
      <div className="p-5 border-b border-white/10 bg-black/10 flex items-center gap-2">
        <Wallet className="text-primary" size={20} />
        <h3 className="font-bold text-lg">Balance de Apuestas</h3>
      </div>

      <div className="p-5 flex-1 overflow-auto flex flex-col gap-3">
        {balances.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-white/50 py-8">
            <p className="text-center text-lg">¡Libro limpio!<br /><span className="text-sm">Nadie debe nada.</span></p>
          </div>
        ) : (
          balances.map((balance) => {
            const id = `${balance.debtor_id}-${balance.creditor_id}-${balance.item_type}`;
            const isProcessing = processingId === id;

            const isMoney = balance.item_type.toLowerCase() === 'dinero';

            return (
              <div
                key={id}
                className="bg-black/20 border border-white/5 rounded-xl p-4 flex items-center justify-between group hover:bg-white/5 transition-all"
              >
                <div className="flex flex-col">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <span className="text-danger flex-1 text-right">{balance.debtor_name}</span>
                    <ArrowRight size={14} className="text-white/30" />
                    <span className="text-success flex-1">{balance.creditor_name}</span>
                  </div>
                  <div className={`mt-2 font-bold flex items-center gap-2 ${isMoney ? 'text-xl font-mono' : 'text-[1.1rem] text-amber-200'}`}>
                    {!isMoney && <Gift size={16} className="text-amber-400" />}
                    {isMoney ? (
                      `$${balance.amount_owed.toFixed(2)}`
                    ) : (
                      `${balance.amount_owed}x ${balance.item_type}`
                    )}
                  </div>
                </div>

                <button
                  onClick={() => markAsPaidItem(balance.debtor_id, balance.creditor_id, balance.item_type)}
                  disabled={isProcessing}
                  className="ml-4 bg-success/10 hover:bg-success/20 text-success border border-success/30 p-2 sm:p-3 rounded-lg transition-all disabled:opacity-50 flex items-center gap-2 flex-shrink-0"
                  title="Saldar este ítem"
                >
                  <CheckCircle2 size={20} />
                  <span className="hidden sm:inline text-sm font-bold">
                    {isProcessing ? '...' : 'Pagar'}
                  </span>
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
