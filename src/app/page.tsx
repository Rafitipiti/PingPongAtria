'use client';

import { useState } from 'react';
import RecordMatchForm from '@/components/RecordMatchForm';
import Leaderboard from '@/components/Leaderboard';
import PendingBalances from '@/components/PendingBalances';
import MatchHistory from '@/components/MatchHistory';

export default function Home() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const refreshData = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      
      {/* Top Section */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
        
        {/* Left Column: Form */}
        <div className="xl:col-span-1 border border-transparent">
          <RecordMatchForm onMatchRecorded={refreshData} />
        </div>
        
        {/* Right Column: Leaderboard & Balances */}
        <div className="xl:col-span-1 grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-1 xl:grid-cols-1 xl:grid-rows-2 gap-8 h-auto">
          
          {/* Leaderboard Table */}
          <div className="h-96 md:h-[450px]">
            <Leaderboard refreshTrigger={refreshTrigger} />
          </div>

          {/* Pending Balances List */}
          <div className="h-96 md:h-[450px]">
            <PendingBalances refreshTrigger={refreshTrigger} onPaymentMade={refreshData} />
          </div>

        </div>
      </div>

      {/* Bottom Section: Match History */}
      <div className="w-full h-96">
        <MatchHistory refreshTrigger={refreshTrigger} onMatchChanged={refreshData} />
      </div>
      
    </div>
  );
}
