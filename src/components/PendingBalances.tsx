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

  useEffect(() => {
    fetchBalances();
  }, [refreshTrigger]);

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

  const markAsPaidItem = async (debtorId: string, creditorId: string, itemType: string) => {
    setProcessingId(`${debtorId}-${creditorId}-${itemType}`);

    // Obtenemos todas las apuestas impagas para esta cruza de personas y objeto
    // Debemos buscar en match_bets (y sacar el ganador de matches para saber quien debe a quien)
    // Pero para simplificar, usaremos nuestra vista que ya tiene las deudas consolidadas.
    // La vista pending_balances usa match_bets y matches. 
    // Lo ideal es traer los unpaid_bets puros desde la BD. Haremos una subquery rapida.

    const { data: rawBets, error } = await supabase
      .from('match_bets')
      .select('id, bet_description, t1_player_id, t2_player_id, created_at, payments(id), matches!inner(winner_id, player1_id, player3_id)')
      // Filtrar el tipo de item
      .or(`bet_description.eq.${itemType}${itemType === 'Otro' ? ',bet_description.is.null' : ''}`)
      // Donde uno de los dos es el debtor y el otro el creditor
      .or(`and(t1_player_id.eq.${debtorId},t2_player_id.eq.${creditorId}),and(t1_player_id.eq.${creditorId},t2_player_id.eq.${debtorId})`);

    if (error || !rawBets) {
      console.error(error);
      setProcessingId(null);
      return;
    }

    // Filtrar aquellas que no tengan pagos registrados y donde el creditor_id realmente ganó la partida asociada.
    const validUnpaidBets = rawBets.filter((bet: any) => {
      if (bet.payments && bet.payments.length > 0) return false;
      const m = bet.matches;
      // Determinar quién fue el creditor en esta apuesta en base a quién ganó
      const team1Won = m.winner_id === m.player1_id || m.winner_id === m.player3_id;
      const betCreditorId = team1Won ? bet.t1_player_id : bet.t2_player_id;
      // Queremos pagar una donde el acreedor sea el de nuestra tarjeta
      return betCreditorId === creditorId;
    });

    if (validUnpaidBets.length === 0) {
      setProcessingId(null);
      return;
    }

    // Pagar uno por uno (el más antiguo primero)
    const oldestBet = validUnpaidBets.sort((a: any, b: any) =>
      new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
    )[0];

    const { error: insertError } = await supabase
      .from('payments')
      .insert({
        match_bet_id: oldestBet.id,
        paid_by_id: debtorId,
        paid_to_id: creditorId,
      });

    setProcessingId(null);

    if (!insertError) {
      onPaymentMade(); // Trigger global refresh
    }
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
