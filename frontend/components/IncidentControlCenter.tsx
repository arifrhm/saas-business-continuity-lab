"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchSimulationFailures, toggleFailure, injectDiscrepancy } from "@/lib/api";
import { AlertTriangle, PauseCircle, Copy, Database, Network, ShieldX, Bug, CheckCircle } from "lucide-react";
import { useState } from "react";

export default function IncidentControlCenter() {
  const queryClient = useQueryClient();
  const { data: rawControls } = useQuery({
    queryKey: ["simulationFailures"],
    queryFn: fetchSimulationFailures,
  });

  const controls = Array.isArray(rawControls) ? rawControls : [];
  const [injecting, setInjecting] = useState(false);

  const toggleMutation = useMutation({
    mutationFn: ({ key, enabled, config }: { key: string; enabled: boolean; config?: Record<string, any> }) =>
      toggleFailure(key, enabled, config || {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["simulationFailures"] });
      queryClient.invalidateQueries({ queryKey: ["timeline"] });
    },
  });

  const getControlState = (key: string) => {
    return controls.find((c) => c.key === key)?.enabled || false;
  };

  const handleInjectDiscrepancy = async () => {
    if (confirm("Inject a deliberate Rp 150,000 discrepancy into ACC-CORP-ALPHA-1001 to prove Reconciliation detection?")) {
      setInjecting(true);
      try {
        await injectDiscrepancy();
        queryClient.invalidateQueries();
      } finally {
        setInjecting(false);
      }
    }
  };

  return (
    <div className="bg-navy-900/80 border border-navy-800 rounded-xl p-5 shadow-md">
      <div className="flex items-center justify-between border-b border-navy-800 pb-3 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-400" />
            Failure Injection & Chaos Engineering Controls
          </h2>
          <p className="text-xs text-slate-400">
            Simulate real production infrastructure failures in real time and observe system resilience.
          </p>
        </div>
        <span className="text-[11px] font-mono text-red-400 bg-red-950/60 border border-red-800 px-2.5 py-1 rounded-md">
          ISOLATED LAB MODE
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* Toggle 1: Pause Workers */}
        <div className="bg-navy-950/70 border border-navy-800 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-md ${getControlState("worker_paused") ? "bg-amber-950 text-amber-400 border border-amber-800" : "bg-navy-900 text-slate-400"}`}>
              <PauseCircle className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-200">Pause Workers</div>
              <div className="text-[10px] text-slate-400">Hold messages in queue</div>
            </div>
          </div>
          <button
            onClick={() => toggleMutation.mutate({ key: "worker_paused", enabled: !getControlState("worker_paused") })}
            className={`px-3 py-1 rounded text-xs font-semibold transition ${
              getControlState("worker_paused")
                ? "bg-amber-600 text-white hover:bg-amber-500"
                : "bg-navy-800 text-slate-300 hover:bg-navy-700 border border-navy-700"
            }`}
          >
            {getControlState("worker_paused") ? "ACTIVE" : "OFF"}
          </button>
        </div>

        {/* Toggle 2: Duplicate Delivery */}
        <div className="bg-navy-950/70 border border-navy-800 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-md ${getControlState("duplicate_delivery_rate") ? "bg-cyan-950 text-cyan-400 border border-cyan-800" : "bg-navy-900 text-slate-400"}`}>
              <Copy className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-200">Duplicate Delivery</div>
              <div className="text-[10px] text-slate-400">Publish same message 2x</div>
            </div>
          </div>
          <button
            onClick={() => toggleMutation.mutate({ key: "duplicate_delivery_rate", enabled: !getControlState("duplicate_delivery_rate") })}
            className={`px-3 py-1 rounded text-xs font-semibold transition ${
              getControlState("duplicate_delivery_rate")
                ? "bg-cyan-600 text-white hover:bg-cyan-500"
                : "bg-navy-800 text-slate-300 hover:bg-navy-700 border border-navy-700"
            }`}
          >
            {getControlState("duplicate_delivery_rate") ? "ACTIVE" : "OFF"}
          </button>
        </div>

        {/* Toggle 3: DB Outage */}
        <div className="bg-navy-950/70 border border-navy-800 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-md ${getControlState("db_outage_simulated") ? "bg-red-950 text-red-400 border border-red-800" : "bg-navy-900 text-slate-400"}`}>
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-200">DB Disconnection</div>
              <div className="text-[10px] text-slate-400">Reject write endpoints</div>
            </div>
          </div>
          <button
            onClick={() => toggleMutation.mutate({ key: "db_outage_simulated", enabled: !getControlState("db_outage_simulated") })}
            className={`px-3 py-1 rounded text-xs font-semibold transition ${
              getControlState("db_outage_simulated")
                ? "bg-red-600 text-white hover:bg-red-500"
                : "bg-navy-800 text-slate-300 hover:bg-navy-700 border border-navy-700"
            }`}
          >
            {getControlState("db_outage_simulated") ? "ACTIVE" : "OFF"}
          </button>
        </div>

        {/* Toggle 4: Latency 1500ms */}
        <div className="bg-navy-950/70 border border-navy-800 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-md ${getControlState("network_latency_ms") ? "bg-purple-950 text-purple-400 border border-purple-800" : "bg-navy-900 text-slate-400"}`}>
              <Network className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-200">Inject Latency</div>
              <div className="text-[10px] text-slate-400">+1,500ms per event</div>
            </div>
          </div>
          <button
            onClick={() => toggleMutation.mutate({ key: "network_latency_ms", enabled: !getControlState("network_latency_ms"), config: { latency_ms: 1500 } })}
            className={`px-3 py-1 rounded text-xs font-semibold transition ${
              getControlState("network_latency_ms")
                ? "bg-purple-600 text-white hover:bg-purple-500"
                : "bg-navy-800 text-slate-300 hover:bg-navy-700 border border-navy-700"
            }`}
          >
            {getControlState("network_latency_ms") ? "ACTIVE" : "OFF"}
          </button>
        </div>

        {/* Toggle 5: Primary Isolated */}
        <div className="bg-navy-950/70 border border-navy-800 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-md ${getControlState("primary_isolated") ? "bg-rose-950 text-rose-400 border border-rose-800" : "bg-navy-900 text-slate-400"}`}>
              <ShieldX className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-200">Isolate Primary</div>
              <div className="text-[10px] text-slate-400">Lock writes for DR test</div>
            </div>
          </div>
          <button
            onClick={() => toggleMutation.mutate({ key: "primary_isolated", enabled: !getControlState("primary_isolated") })}
            className={`px-3 py-1 rounded text-xs font-semibold transition ${
              getControlState("primary_isolated")
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "bg-navy-800 text-slate-300 hover:bg-navy-700 border border-navy-700"
            }`}
          >
            {getControlState("primary_isolated") ? "ACTIVE" : "OFF"}
          </button>
        </div>

        {/* Deliberate Discrepancy Injection Tool */}
        <div className="bg-navy-950/70 border border-navy-800 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-md bg-navy-900 text-red-400 border border-red-900/50">
              <Bug className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-200">Inject Discrepancy</div>
              <div className="text-[10px] text-slate-400">Prove Audit catches it</div>
            </div>
          </div>
          <button
            onClick={handleInjectDiscrepancy}
            disabled={injecting}
            className="px-3 py-1 bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-800/80 rounded text-xs font-semibold transition"
          >
            {injecting ? "Injecting..." : "Inject Rp150K"}
          </button>
        </div>
      </div>
    </div>
  );
}
