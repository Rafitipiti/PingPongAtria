'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Trophy, Gift, Users, Plus, Trash2 } from 'lucide-react';

type Player = { id: string; name: string };
type Prize = { id: string; name: string };

type Bet = {
  id: number;
  t1Player: string;
  t2Player: string;
  amount: string;
  itemType: string;
  customPrize: string;
};

export default function RecordMatchForm({ onMatchRecorded }: { onMatchRecorded: () => void }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [prizesList, setPrizesList] = useState<Prize[]>([]);
  const [loading, setLoading] = useState(true);

  const [isDoubles, setIsDoubles] = useState(false);

  const [player1, setPlayer1] = useState('');
  const [player2, setPlayer2] = useState('');
  const [player3, setPlayer3] = useState('');
  const [player4, setPlayer4] = useState('');

  const [winnerTeam, setWinnerTeam] = useState<1 | 2 | null>(null);

  // Apuestas
  const [hasBets, setHasBets] = useState(true);
  const [bets, setBets] = useState<Bet[]>([]);

  // Initialize bets once on mount to avoid purity issues in initial state
  useEffect(() => {
    if (bets.length === 0) {
      setBets([{
        id: Date.now(),
        t1Player: '',
        t2Player: '',
        amount: '1',
        itemType: 'Almuerzo',
        customPrize: ''
      }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMSG, setErrorMSG] = useState('');

  const fetchInitialData = async () => {
    const { data: pData } = await supabase.from('players').select('*').order('name');
    if (pData) setPlayers(pData);

    const { data: prizeData } = await supabase.from('prizes').select('*').order('name');
    if (prizeData) setPrizesList(prizeData);

    setLoading(false);
  };

  const getActivePlayers = () => {
    const active = [player1, player2];
    if (isDoubles) {
      active.push(player3, player4);
    }
    return active.filter(Boolean);
  };

  const isPlayerDisabled = (playerId: string, currentDropdownValue: string) => {
    return playerId !== currentDropdownValue && getActivePlayers().includes(playerId);
  };

  const getTeamPlayers = (team: 1 | 2) => {
    if (team === 1) return [player1, player3].filter(Boolean);
    return [player2, player4].filter(Boolean);
  };

  const addBet = () => {
    setBets(currentBets => [...currentBets, {
      id: Date.now(),
      t1Player: '',
      t2Player: '',
      amount: '1',
      itemType: 'Almuerzo',
      customPrize: ''
    }]);
  };

  const removeBet = (id: number) => {
    setBets(currentBets => currentBets.filter(b => b.id !== id));
  };

  const updateBet = (id: number, field: keyof Bet, value: string) => {
    setBets(currentBets => currentBets.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  // Auto-fill 1v1 players into bets
  useEffect(() => {
    if (!isDoubles && player1 && player2 && bets.length === 1 && !bets[0].t1Player && !bets[0].t2Player) {
      updateBet(bets[0].id, 't1Player', player1);
      updateBet(bets[0].id, 't2Player', player2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player1, player2, isDoubles, bets.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!winnerTeam) {
      setErrorMSG('Debes seleccionar qué equipo ganó.');
      return;
    }

    if (isDoubles && (!player3 || !player4)) {
      setErrorMSG('Debes seleccionar a todos los jugadores para un partido de dobles.');
      return;
    }

    const activePlayers = getActivePlayers();
    if (new Set(activePlayers).size !== activePlayers.length) {
      setErrorMSG('Un jugador no puede estar duplicado en el partido.');
      return;
    }

    // Validar apuestas
    if (hasBets) {
      if (bets.length === 0) {
        setErrorMSG('Si has activado las apuestas, debes añadir al menos una.');
        return;
      }
      for (const bet of bets) {
        if (!bet.t1Player || !bet.t2Player) {
          setErrorMSG('Hay apuestas incompletas. Asegúrate de seleccionar quién contra quién.');
          return;
        }
        if (!bet.amount || parseFloat(bet.amount) <= 0 || !Number.isInteger(Number(bet.amount))) {
          setErrorMSG('El monto de la apuesta debe ser un número entero mayor a 0.');
          return;
        }
        if (bet.itemType === 'Otro' && !bet.customPrize.trim()) {
          setErrorMSG('Por favor, especifica el premio personalizado.');
          return;
        }
      }
    }

    setIsSubmitting(true);
    setErrorMSG('');

    const winnerIdToSave = winnerTeam === 1 ? player1 : player2;

    // 1. Guardar partido
    const { data: matchData, error: matchError } = await supabase.from('matches').insert([{
      player1_id: player1,
      player2_id: player2,
      player3_id: isDoubles ? player3 : null,
      player4_id: isDoubles ? player4 : null,
      winner_id: winnerIdToSave
    }]).select().single();

    if (matchError || !matchData) {
      setErrorMSG('Error al registrar el partido.');
      console.error(matchError);
      setIsSubmitting(false);
      return;
    }

    // 2. Guardar las apuestas vinculadas (match_bets)
    if (hasBets && bets.length > 0) {
      const betsToInsert = bets.map(b => ({
        match_id: matchData.id,
        t1_player_id: b.t1Player,
        t2_player_id: b.t2Player,
        bet_amount: parseFloat(b.amount) || 1,
        bet_description: b.itemType === 'Otro' ? b.customPrize : b.itemType
      }));

      const { error: betsError } = await supabase.from('match_bets').insert(betsToInsert);

      if (betsError) {
        console.error("Error al insertar apuestas:", betsError);
      }
    }

    setIsSubmitting(false);

    // Configurar Reseteo
    setPlayer1(''); setPlayer2(''); setPlayer3(''); setPlayer4('');
    setWinnerTeam(null);
    setHasBets(true);
    setBets([{
      id: Date.now(), t1Player: '', t2Player: '', amount: '1', itemType: 'Almuerzo', customPrize: ''
    }]);

    onMatchRecorded();
  };

  const getPlayerName = (id: string) => players.find(p => p.id === id)?.name || 'Desconocido';

  if (loading) return <div className="glass-panel p-6 animate-pulse h-64"></div>;

  return (
    <div className="glass-panel p-3 sm:p-6 flex flex-col gap-4 animate-fade-in w-full overflow-hidden">
      <div className="flex items-center justify-between mb-2 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2">
          <Trophy className="text-primary hidden sm:block" size={24} />
          <h2 className="text-xl font-bold bg-gradient-to-r from-primary to-blue-300 bg-clip-text text-transparent">
            Registrar
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsDoubles(!isDoubles);
            // Reset all state
            setPlayer1(''); setPlayer2(''); setPlayer3(''); setPlayer4('');
            setWinnerTeam(null);
            setErrorMSG('');
            setBets([{
              id: Date.now(), t1Player: '', t2Player: '', amount: '1', itemType: 'Almuerzo', customPrize: ''
            }]);
          }}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-bold transition-colors ${isDoubles ? 'bg-primary/20 text-primary border border-primary/50' : 'bg-white/5 text-white/50 border border-white/10 hover:bg-white/10'
            }`}
        >
          <Users size={16} />
          {isDoubles ? '2 vs 2' : '1 vs 1'}
        </button>
      </div>

      {errorMSG && (
        <div className="bg-danger/20 border border-danger/50 text-danger px-4 py-2 rounded-md font-medium text-sm">
          {errorMSG}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">

        <div className="flex flex-col gap-4">
          {/* Equipo 1 */}
          <div className="p-3 rounded-lg border border-white/5 bg-black/10">
            <label className="text-sm font-bold text-white mb-2 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-500"></span> Equipo 1
            </label>
            <div className={`grid gap-3 ${isDoubles ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
              <select
                required
                className="bg-black/20 border border-white/10 rounded-lg p-3 text-white focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
                value={player1}
                onChange={(e) => setPlayer1(e.target.value)}
              >
                <option value="" disabled className="bg-slate-800">Jugador...</option>
                {players.map(p => (
                  <option key={p.id} value={p.id} disabled={isPlayerDisabled(p.id, player1)} className="bg-slate-800">{p.name}</option>
                ))}
              </select>

              {isDoubles && (
                <select
                  required
                  className="bg-black/20 border border-white/10 rounded-lg p-3 text-white focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
                  value={player3}
                  onChange={(e) => setPlayer3(e.target.value)}
                >
                  <option value="" disabled className="bg-slate-800">Jugador...</option>
                  {players.map(p => (
                    <option key={p.id} value={p.id} disabled={isPlayerDisabled(p.id, player3)} className="bg-slate-800">{p.name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex justify-center -my-2 z-10">
            <span className="bg-slate-800 border border-white/10 text-white/50 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-widest">vs</span>
          </div>

          {/* Equipo 2 */}
          <div className="p-3 rounded-lg border border-white/5 bg-black/10">
            <label className="text-sm font-bold text-white mb-2 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-red-500"></span> Equipo 2
            </label>
            <div className={`grid gap-3 ${isDoubles ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
              <select
                required
                className="bg-black/20 border border-white/10 rounded-lg p-3 text-white focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
                value={player2}
                onChange={(e) => setPlayer2(e.target.value)}
              >
                <option value="" disabled className="bg-slate-800">Jugador...</option>
                {players.map(p => (
                  <option key={p.id} value={p.id} disabled={isPlayerDisabled(p.id, player2)} className="bg-slate-800">{p.name}</option>
                ))}
              </select>

              {isDoubles && (
                <select
                  required
                  className="bg-black/20 border border-white/10 rounded-lg p-3 text-white focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
                  value={player4}
                  onChange={(e) => setPlayer4(e.target.value)}
                >
                  <option value="" disabled className="bg-slate-800">Compañero...</option>
                  {players.map(p => (
                    <option key={p.id} value={p.id} disabled={isPlayerDisabled(p.id, player4)} className="bg-slate-800">{p.name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        {player1 && player2 && (
          <div className="flex flex-col gap-1 animate-fade-in">
            <label className="text-sm font-semibold text-white/80">¿Quién ganó?</label>
            <div className="flex gap-2">
              <button
                type="button"
                className={`flex-1 py-3 px-2 rounded-lg font-bold border outline-none transition-all ${winnerTeam === 1 ? 'bg-success/20 border-success text-success scale-105 shadow-lg' : 'bg-black/20 border-white/10 text-white/60 hover:bg-white/5'}`}
                onClick={() => setWinnerTeam(1)}
              >
                Equip 1 👑
              </button>
              <button
                type="button"
                className={`flex-1 py-3 px-2 rounded-lg font-bold border outline-none transition-all ${winnerTeam === 2 ? 'bg-success/20 border-success text-success scale-105 shadow-lg' : 'bg-black/20 border-white/10 text-white/60 hover:bg-white/5'}`}
                onClick={() => setWinnerTeam(2)}
              >
                Equip 2 👑
              </button>
            </div>
          </div>
        )}

        {/* Bets System */}
        <div className="mt-2 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between mb-4">
            <label className="text-sm font-semibold text-amber-200 flex items-center gap-1 cursor-pointer select-none">
              <input
                type="checkbox"
                className="w-4 h-4 accent-amber-500 mr-1"
                checked={hasBets}
                onChange={(e) => setHasBets(e.target.checked)}
              />
              <Gift size={16} /> Jugar con Apuestas
            </label>
            {hasBets && (
              <button type="button" onClick={addBet} className="text-xs bg-amber-500/20 text-amber-200 px-2 py-1 flex items-center gap-1 rounded hover:bg-amber-500/30">
                <Plus size={14} /> Añadir Apuesta
              </button>
            )}
          </div>

          {hasBets ? (
            <div className="flex flex-col gap-3">
              {bets.map((bet) => (
                <div key={bet.id} className="p-3 bg-black/20 border border-amber-500/30 rounded-xl flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <select
                      className="flex-1 bg-black/30 border border-white/5 text-xs text-white p-2 outline-none rounded"
                      value={bet.t1Player}
                      onChange={(e) => updateBet(bet.id, 't1Player', e.target.value)}
                    >
                      <option value="">(Equip 1) Jugador...</option>
                      {getTeamPlayers(1).map(id => <option key={id} value={id}>{getPlayerName(id)}</option>)}
                    </select>

                    <span className="text-[10px] text-white/30 uppercase">vs</span>

                    <select
                      className="flex-1 bg-black/30 border border-white/5 text-xs text-white p-2 outline-none rounded"
                      value={bet.t2Player}
                      onChange={(e) => updateBet(bet.id, 't2Player', e.target.value)}
                    >
                      <option value="">(Equip 2) Jugador...</option>
                      {getTeamPlayers(2).map(id => <option key={id} value={id}>{getPlayerName(id)}</option>)}
                    </select>
                  </div>
                    <div className="flex items-center gap-2">
                      <input type="number" step="1" min="1" className="w-16 bg-black/30 border border-white/5 p-2 text-xs rounded text-center text-white outline-none" value={bet.amount} onChange={(e) => updateBet(bet.id, 'amount', e.target.value)} />
                      <select className="flex-1 bg-black/30 border border-white/5 p-2 text-xs rounded text-white outline-none" value={bet.itemType} onChange={(e) => updateBet(bet.id, 'itemType', e.target.value)}>
                      {prizesList.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                      <option value="Otro">Otro...</option>
                    </select>
                    <button type="button" onClick={() => removeBet(bet.id)} className="p-2 text-danger/60 hover:text-danger bg-white/5 rounded">
                      <Trash2 size={16} />
                    </button>
                  </div>
                  {bet.itemType === 'Otro' && (
                    <input type="text" placeholder="Especifica el premio" className="bg-black/30 w-full text-xs p-2 rounded text-white border-b border-amber-500/30 outline-none" value={bet.customPrize} onChange={(e) => updateBet(bet.id, 'customPrize', e.target.value)} />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 bg-black/20 border border-white/5 rounded-xl text-center text-white/50 text-sm italic">
              Este partido será solo válido para la tabla de Ranking General.
            </div>
          )}
        </div>

        {/* Botón Final */}
        <button
          type="submit"
          disabled={isSubmitting || !player1 || !player2 || !winnerTeam || (isDoubles && (!player3 || !player4))}
          className="mt-6 w-full bg-primary hover:bg-primary-hover text-white font-bold py-5 rounded-xl shadow-lg shadow-primary/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed text-lg tracking-wide"
        >
          {isSubmitting ? 'Guardando...' : '¡Registrar!'}
        </button>
      </form>
    </div>
  );
}
