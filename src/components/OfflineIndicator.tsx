import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-18 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[#2b2016]/95 backdrop-blur-md border border-[#f27935]/40 px-4 py-1.5 text-xs font-medium text-[#f8c19e] shadow-[0_8px_24px_rgba(0,0,0,0.45)] whitespace-nowrap">
      <WifiOff className="w-3.5 h-3.5 text-[#f27935] shrink-0" />
      <span>Mode Offline — Data tersimpan di perangkat digunakan sementara.</span>
    </div>
  );
};
