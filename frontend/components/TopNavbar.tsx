"use client";

import { Search, SlidersHorizontal, RefreshCw, FileText, RotateCcw, ShieldCheck, User } from "lucide-react";
import { SystemHealth } from "@/types";

interface TopNavbarProps {
  health?: SystemHealth;
  onReset: () => void;
  resetting: boolean;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
}

export default function TopNavbar({
  health,
  onReset,
  resetting,
  searchTerm,
  setSearchTerm,
}: TopNavbarProps) {
  const downloadReport = () => {
    window.open("/api/v1/demo/report", "_blank");
  };

  return (
    <header className="h-16 bg-[#0D0E14] border-b border-[#1C1F2B] px-6 flex items-center justify-between sticky top-0 z-40 select-none">
      {/* Search Input & Filters */}
      <div className="flex items-center gap-3 w-96">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-[#686E80] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search TXN ID, User ID, Idempotency Key..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#141620] border border-[#222533] focus:border-indigo-500 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-[#686E80] focus:outline-none transition"
          />
        </div>
        <button
          className="p-2 rounded-xl bg-[#141620] border border-[#222533] text-[#8E95A8] hover:text-white hover:bg-[#1A1D2A] transition"
          title="Filters"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Right Action Area */}
      <div className="flex items-center gap-3">
        {/* Engine Status Pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#131520] border border-[#222636] text-[11px] font-mono text-emerald-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Resilience Engine Active</span>
        </div>

        {/* Incident Report Button */}
        <button
          onClick={downloadReport}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#171A24] hover:bg-[#1F2230] border border-[#262B3A] text-xs font-semibold text-[#D4D8E2] rounded-xl transition"
        >
          <FileText className="w-3.5 h-3.5 text-indigo-400" />
          <span>Incident Report</span>
        </button>

        {/* Reset Lab Button */}
        <button
          onClick={onReset}
          disabled={resetting}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-red-950/40 hover:bg-red-900/50 border border-red-800/60 text-xs font-semibold text-red-300 rounded-xl transition disabled:opacity-50"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${resetting ? "animate-spin" : ""}`} />
          <span>Reset Lab</span>
        </button>

        {/* Evaluator Profile Avatar */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#222636]">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 p-0.5 flex items-center justify-center">
            <div className="w-full h-full bg-[#0D0E14] rounded-full flex items-center justify-center text-xs font-bold text-white">
              CTO
            </div>
          </div>
          <div className="hidden md:block text-left">
            <div className="text-xs font-semibold text-white leading-tight">Engineering Leadership</div>
            <div className="text-[10px] text-[#6E7588]">Auditor Mode</div>
          </div>
        </div>
      </div>
    </header>
  );
}
