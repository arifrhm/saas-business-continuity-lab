"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchTimeline } from "@/lib/api";
import { Activity, ShieldAlert, Cpu, Bell, CheckCircle } from "lucide-react";

export default function LiveTimeline() {
  const { data } = useQuery({ queryKey: ["timeline"], queryFn: fetchTimeline });
  const events = data?.infrastructure_events || [];

  return (
    <div className="bg-navy-900/80 border border-navy-800 rounded-xl p-5 shadow-md space-y-3">
      <div className="flex items-center justify-between border-b border-navy-800 pb-3">
        <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
          <Activity className="w-5 h-5 text-emerald-400" />
          Live Infrastructure & Fault Event Stream
        </h2>
        <span className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800 px-2 py-0.5 rounded">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          LIVE STREAM
        </span>
      </div>

      <div className="space-y-2 max-h-64 overflow-y-auto">
        {events.length === 0 ? (
          <div className="text-xs text-slate-500 py-4 text-center font-mono">
            No incident events recorded. System operating nominal.
          </div>
        ) : (
          events.map((e: any) => (
            <div
              key={e.id}
              className="p-2.5 bg-navy-950/70 border border-navy-800 rounded-lg flex items-start gap-2.5 text-xs font-mono"
            >
              <div className="mt-0.5">
                {e.severity === "CRITICAL" ? (
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                ) : e.severity === "WARNING" ? (
                  <Bell className="w-4 h-4 text-amber-400" />
                ) : (
                  <Cpu className="w-4 h-4 text-blue-400" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 text-[11px]">{e.component}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(e.created_at).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-slate-300 text-[11px] mt-0.5">{e.description}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
