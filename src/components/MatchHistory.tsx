'use client';

import { supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';
import { History, CalendarDays, Activity, Users, Gift } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

type Match = {
  id: string;
  player1_id: string;
  player2_id: string;
  player3_id: string | null;
  player4_id: string | null;
  winner_id: string;
  sets_played: number;
  final_score: string;
  created_at: string;
  player1: { name: string };
  player2: { name: string };
  player3?: { name: string };
  player4?: { name: string };
  match_bets: Array<{
    id: string;
    bet_amount: number;
    bet_description: string;
    t1_player_id: string;
    t2_player_id: string;
  }>;
};

export default function MatchHistory({ refreshTrigger }: { refreshTrigger: number }) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMatches();
  }, [refreshTrigger]);

  const fetchMatches = async () => {
    const { data, error } = await supabase
      .from('matches')
      .select(`
        id,
        player1_id,
        player2_id,
        player3_id,
        player4_id,
        winner_id,
        sets_played,
        final_score,
        created_at,
        player1:player1_id ( name ),
        player2:player2_id ( name ),
        player3:player3_id ( name ),
        player4:player4_id ( name ),
        match_bets (
          id,
          bet_amount,
          bet_description,
          t1_player_id,
          t2_player_id
        )
      `)
      .order('created_at', { ascending: false })
      .limit(10);

    if (!error && data) {
      setMatches(data as unknown as Match[]);
    }
    setLoading(false);
  };

  if (loading) return <div className="glass-panel p-6 animate-pulse h-64"></div>;

  return (
    <div className="glass-panel overflow-hidden flex flex-col h-full">
      <div className="p-5 border-b border-white/10 bg-black/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="text-blue-400" size={20} />
          <h3 className="font-bold text-lg">Historial Reciente</h3>
        </div>
      </div>
      
      <div className="p-0 flex-1 overflow-auto">
        {matches.length === 0 ? (
          <div className="p-8 text-center text-white/50">
            Aún no hay partidos registrados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
            {matches.map((match) => {
              const isDoubles = match.player3_id && match.player4_id;
              const team1Won = match.winner_id === match.player1_id || match.winner_id === match.player3_id;
              const team2Won = match.winner_id === match.player2_id || match.winner_id === match.player4_id;
              
              const getPlayerName = (id: string) => {
                if (match.player1_id === id) return match.player1?.name;
                if (match.player2_id === id) return match.player2?.name;
                if (match.player3_id === id) return match.player3?.name;
                if (match.player4_id === id) return match.player4?.name;
                return 'Desconocido';
              };

              return (
                <div 
                  key={match.id} 
                  className="bg-black/20 border border-white/5 p-4 rounded-xl flex flex-col gap-3 hover:bg-white/5 transition-all"
                >
                  <div className="flex justify-between items-center text-xs text-white/40">
                    <span className="flex items-center gap-1">
                      <CalendarDays size={12} />
                      {formatDistanceToNow(new Date(match.created_at), { addSuffix: true, locale: es })}
                    </span>
                    
                    <div className="flex items-center gap-2">
                      {isDoubles && (
                        <span className="bg-blue-500/20 text-blue-300 px-2 flex items-center gap-1 py-0.5 rounded-full font-bold shadow-sm shadow-blue-500/10">
                          <Users size={12}/> 2v2
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between my-2">
                    <div className={`flex-1 text-center font-bold flex flex-col gap-1 items-center ${team1Won ? 'text-success text-lg' : 'text-white'}`}>
                      <div className="flex items-center">
                         {match.player1?.name} {team1Won && <span className="ml-1 text-sm">👑</span>}
                      </div>
                      {isDoubles && match.player3 && (
                        <div className="flex items-center text-sm opacity-80">
                           & {match.player3.name}
                        </div>
                      )}
                    </div>
                    
                    <div className="px-4 text-white/20 font-bold italic">VS</div>
                    
                    <div className={`flex-1 text-center font-bold flex flex-col gap-1 items-center ${team2Won ? 'text-success text-lg' : 'text-white'}`}>
                      <div className="flex items-center">
                        {team2Won && <span className="mr-1 text-sm">👑</span>} {match.player2?.name}
                      </div>
                      {isDoubles && match.player4 && (
                        <div className="flex items-center text-sm opacity-80">
                           & {match.player4.name}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Detalle de apuestas por partido */}
                  {match.match_bets && match.match_bets.length > 0 && (
                    <div className="mt-2 pt-3 border-t border-white/5 flex flex-col gap-1 text-xs justify-center items-center">
                       <span className="text-amber-200/50 mb-1 font-bold flex items-center gap-1">
                          <Gift size={12}/> Apuestas Acordadas:
                       </span>
                       {match.match_bets.map(bet => {
                          const isMoney = bet.bet_description?.toLowerCase() === 'dinero';
                          return (
                            <div key={bet.id} className="bg-black/30 px-2 py-1 rounded text-white/60 flex items-center gap-2 border border-white/5 w-full">
                               <span className="flex-1 truncate">{getPlayerName(bet.t1_player_id)} <span className="text-[10px] uppercase mx-1">vs</span> {getPlayerName(bet.t2_player_id)}</span>
                               <span className="font-bold text-amber-200/80">
                                  {isMoney ? `$${bet.bet_amount}` : `${bet.bet_amount}x ${bet.bet_description}`}
                               </span>
                            </div>
                          );
                       })}
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
