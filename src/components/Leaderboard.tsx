'use client';

import { Trophy, Medal, Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';

type PlayerStats = {
  player_id: string;
  player_name: string;
  total_matches: number;
  wins: number;
  losses: number;
  win_rate: number;
};

export default function Leaderboard({ refreshTrigger }: { refreshTrigger: number }) {
  const [stats, setStats] = useState<PlayerStats[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLeaderboard = async () => {
    // We sort by win rate descending, then total matches descending
    const { data, error } = await supabase
      .from('player_stats')
      .select('*')
      .order('win_rate', { ascending: false })
      .order('total_matches', { ascending: false });

    if (!error && data) {
      setStats(data as PlayerStats[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    (async () => {
      await fetchLeaderboard();
    })();
  }, [refreshTrigger]);

  const getRankIcon = (index: number) => {
    if (index === 0) return <Trophy className="text-yellow-400" size={20} />;
    if (index === 1) return <Medal className="text-gray-300" size={20} />;
    if (index === 2) return <Medal className="text-amber-600" size={20} />;
    return <Star className="text-white/20" size={16} />;
  };

  if (loading) return <div className="glass-panel p-6 animate-pulse h-64"></div>;

  return (
    <div className="glass-panel overflow-hidden flex flex-col h-full">
      <div className="p-5 border-b border-white/10 bg-black/10 flex items-center gap-2">
        <Trophy className="text-yellow-500" size={20} />
        <h3 className="font-bold text-lg">Ranking General</h3>
      </div>
      
      <div className="p-0 flex-1 overflow-auto">
        <table className="w-full text-sm text-left text-white/80">
          <thead className="text-xs uppercase bg-black/20 text-white/60">
            <tr>
              <th scope="col" className="px-4 py-3 rounded-tl-lg">#</th>
              <th scope="col" className="px-4 py-3">Jugador</th>
              <th scope="col" className="px-4 py-3 text-center">WR %</th>
              <th scope="col" className="px-4 py-3 text-center hidden sm:table-cell">PJ</th>
              <th scope="col" className="px-4 py-3 text-center">G / P</th>
            </tr>
          </thead>
          <tbody>
            {stats.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-8 text-white/50">
                  No hay partidos registrados aún.
                </td>
              </tr>
            ) : (
              stats.map((player, index) => (
                <tr 
                  key={player.player_id} 
                  className="border-b border-white/5 hover:bg-white/5 transition-colors"
                >
                  <td className="px-4 py-3 font-medium flex items-center justify-center w-8">
                    {getRankIcon(index)}
                  </td>
                  <td className="px-4 py-3 font-bold text-white">
                    {player.player_name}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-1 rounded-md text-xs font-bold ${
                      player.win_rate >= 50 ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'
                    }`}>
                      {player.win_rate}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center hidden sm:table-cell text-white/60">
                    {player.total_matches}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="text-success">{player.wins}</span>
                    <span className="text-white/30 mx-1">/</span>
                    <span className="text-danger">{player.losses}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
