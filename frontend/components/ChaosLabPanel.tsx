"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchSimulationFailures, toggleFailure, injectDiscrepancy } from "@/lib/api";
import {
  Zap,
  AlertTriangle,
  PauseCircle,
  Copy,
  Database,
  Network,
  ShieldX,
  Bug,
  Activity,
  CheckCircle,
} from "lucide-react";
import { useState } from "react";

export default function ChaosLabPanel() {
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
    if (confirm("Deliberately tamper with Account balance (+Rp150k) to prove reconciliation detects it?")) {
      setInjecting(true);
      try {
        await injectDiscrepancy();
        queryClient.invalidateQueries();
      } finally {
        setInjecting(false);
      }
    }
  };

  const failureCards = [
    {
      key: "worker_paused",
      title: "Pause AMQP Workers",
      desc: "Simulate worker crash. Stops consuming RabbitMQ queue; holds transactions in durable buffer.",
      icon: PauseCircle,
      activeColor: "border-amber-500 bg-amber-950/30 text-amber-300",
    },
    {
      key: "duplicate_delivery",
      title: "Duplicate Message Delivery",
      desc: "Deliberately publishes every transactional event 2x to test idempotency dedup table.",
      icon: Copy,
      activeColor: "border-cyan-500 bg-cyan-950/30 text-cyan-300",
    },
    {
      key: "db_disconnect",
      title: "Database Disconnection",
      desc: "Simulates sudden loss of primary PostgreSQL connection pool. API cleanly rejects new writes.",
      icon: Database,
      activeColor: "border-rose-500 bg-rose-950/30 text-rose-300",
    },
    {
      key: "latency_injection",
      title: "Introduce Latency (+1,500ms)",
      desc: "Simulates degraded network conditions during ledger processing and external settlement calls.",
      icon: Network,
      activeColor: "border-purple-500 bg-purple-950/30 text-purple-300",
    },
    {
      key: "primary_isolated",
      title: "Isolate Primary Infrastructure",
      desc: "Simulates split-brain or primary site quarantine. Forces promotion of recovery environment.",
      icon: ShieldX,
      activeColor: "border-red-500 bg-red-950/30 text-red-300",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#12141C] border border-[#1F2332] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              Chaos Engineering & Fault Injection Controller
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800">
                CHAOS LAB
              </span>
            </h1>
            <p className="text-xs text-[#848B9E]">
              Controlled failure injection mechanisms to stress-test resilience boundaries in real time.
            </p>
          </div>
        </div>

        <button
          onClick={handleInjectDiscrepancy}
          disabled={injecting}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/80 text-xs font-semibold text-rose-300 rounded-xl transition disabled:opacity-50 self-start sm:self-auto"
        >
          <Bug className="w-3.5 h-3.5" />
          <span>{injecting ? "Injecting..." : "Inject Out-of-Band Discrepancy (+Rp150k)"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {failureCards.map((f) => {
          const Icon = f.icon;
          const isEnabled = getControlState(f.key);

          return (
            <div
              key={f.key}
              className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                isEnabled
                  ? f.activeColor
                  : "bg-[#12141C] border-[#1F2332] hover:border-[#2E3348]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 font-bold text-xs text-white">
                    <Icon className="w-4 h-4 text-amber-400" />
                    {f.title}
                  </div>
                  <button
                    onClick={() => toggleMutation.mutate({ key: f.key, enabled: !isEnabled })}
                    className={`px-3 py-1 rounded-lg text-[10px] font-mono font-bold transition shadow-sm ${
                      isEnabled
                        ? "bg-rose-600 text-white hover:bg-rose-500"
                        : "bg-[#181B26] text-[#787E92] hover:text-white border border-[#272C3D]"
                    }`}
                  >
                    {isEnabled ? "ACTIVE" : "OFF"}
                  </button>
                </div>
                <p className="text-xs text-[#8E95A8] leading-relaxed mb-4">{f.desc}</p>
              </div>

              <div className="text-[10px] font-mono text-[#5A6072] flex items-center justify-between border-t border-[#1C1F2B] pt-2">
                <span>CONTROL KEY: {f.key}</span>
                <span className={isEnabled ? "text-rose-400 font-bold" : "text-[#787E92]"}>
                  {isEnabled ? "SIMULATING" : "IDLE"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
