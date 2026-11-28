"use client";

import {
  LayoutDashboard,
  ShieldAlert,
  FileCheck2,
  Activity,
  Zap,
  Settings,
  Bot,
  Database,
  Layers,
  CheckCircle2,
} from "lucide-react";
import { SystemHealth } from "@/types";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  health?: SystemHealth;
}

export default function Sidebar({ activeTab, setActiveTab, health }: SidebarProps) {
  const navItems = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, badge: "Fintech" },
    { id: "incident", label: "Incident Command", icon: ShieldAlert, badge: "SOC" },
    { id: "reconciliation", label: "Reconciliation & Audit", icon: FileCheck2, badge: "Audit" },
    { id: "transactions", label: "Real-Time Ledger", icon: Activity },
    { id: "chaos", label: "Chaos & Failure Lab", icon: Zap, badge: "Chaos" },
  ];

  return (
    <aside className="w-64 bg-[#0D0E14] border-r border-[#1C1F2B] flex flex-col justify-between shrink-0 h-screen sticky top-0 select-none">
      <div>
        {/* Brand Header */}
        <div className="h-16 flex items-center px-5 border-b border-[#1C1F2B] gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <ShieldAlert className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold text-white tracking-tight flex items-center gap-1.5">
              Sentinel Lab
              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-purple-950/80 text-purple-300 border border-purple-800/80">
                PROD
              </span>
            </div>
            <p className="text-[11px] text-[#7E8494] font-medium leading-none mt-0.5">
              Resilience & Ledger SOC
            </p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="p-3 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#5A6072] px-3 py-1 font-semibold">
            Operations & Resiliency
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-[#1E2230] text-white shadow-sm border border-[#2D3347]"
                    : "text-[#8F96A8] hover:text-white hover:bg-[#141620]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? "text-indigo-400" : "text-[#707689]"
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                      isActive
                        ? "bg-indigo-950/80 text-indigo-300 border border-indigo-800"
                        : "bg-[#161822] text-[#6E7588]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Health & Copilot Widget */}
      <div className="p-3 border-t border-[#1C1F2B] space-y-3">
        {/* Infrastructure Heartbeats */}
        <div className="bg-[#13151F] border border-[#1F2332] rounded-xl p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-[#707688] font-mono uppercase">
            <span>Cluster Heartbeats</span>
            <span className="flex items-center gap-1 text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              100% NOMINAL
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
            <div className="bg-[#0E1017] px-2 py-1 rounded border border-[#1A1D2A] flex items-center justify-between text-[#8E95A8]">
              <span>PG 16</span>
              <span className="text-emerald-400">UP</span>
            </div>
            <div className="bg-[#0E1017] px-2 py-1 rounded border border-[#1A1D2A] flex items-center justify-between text-[#8E95A8]">
              <span>RMQ 3</span>
              <span className="text-emerald-400">READY</span>
            </div>
            <div className="bg-[#0E1017] px-2 py-1 rounded border border-[#1A1D2A] flex items-center justify-between text-[#8E95A8]">
              <span>REDIS</span>
              <span className="text-emerald-400">LOCK</span>
            </div>
            <div className="bg-[#0E1017] px-2 py-1 rounded border border-[#1A1D2A] flex items-center justify-between text-[#8E95A8]">
              <span>WORKERS</span>
              <span className="text-indigo-400">4T</span>
            </div>
          </div>
        </div>

        {/* AI Resilience Copilot Bar */}
        <div className="bg-[#13151F] border border-[#1F2332] rounded-xl p-2.5 flex items-center gap-2">
          <Bot className="w-4 h-4 text-purple-400 shrink-0" />
          <div className="text-[11px] text-[#858B9C] truncate">
            Resilience Copilot: 0 discrepancies
          </div>
        </div>
      </div>
    </aside>
  );
}
