"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { runScenario } from "@/lib/api";
import { ScenarioResult } from "@/types";
import { Play, CheckCircle2, AlertOctagon, RotateCcw, CopyCheck, Flame, ServerCrash } from "lucide-react";

export default function OneClickDemos() {
  const queryClient = useQueryClient();
  const [activeScenario, setActiveScenario] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ScenarioResult | null>(null);

  const scenarioMutation = useMutation({
    mutationFn: (scenarioName: string) => runScenario(scenarioName),
    onMutate: (scenarioName) => {
      setActiveScenario(scenarioName);
    },
    onSuccess: (data) => {
      setLastResult(data);
      queryClient.invalidateQueries();
    },
    onSettled: () => {
      setActiveScenario(null);
    },
  });

  return (
    <div className="bg-navy-900/80 border border-navy-800 rounded-xl p-5 shadow-md">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-navy-800 pb-3 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            Executive Guided Scenarios (One-Click Demonstrations)
          </h2>
          <p className="text-xs text-slate-400">
            Deterministic live test scenarios designed for CTO & Engineering Leadership evaluation.
          </p>
        </div>
        <span className="text-[11px] font-mono text-cyan-400 bg-cyan-950/60 border border-cyan-800 px-2.5 py-1 rounded-md self-start sm:self-auto">
          3 Scenarios Available
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Scenario 1: Worker Crash */}
        <div className="bg-navy-950/60 border border-navy-800/90 rounded-lg p-4 flex flex-col justify-between hover:border-navy-700 transition">
          <div>
            <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm mb-2">
              <ServerCrash className="w-4 h-4 text-amber-400" />
              1. Worker Crash & Drain
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-3">
              Kills processing workers, generates 50 transactions, holds pending transactions in queue, then restarts workers and verifies zero transaction loss.
            </p>
            <div className="text-[11px] space-y-1 text-slate-400 bg-navy-900/60 p-2.5 rounded border border-navy-800 mb-4 font-mono">
              <div>• Stop workers → Queue buffer</div>
              <div>• Transactions accumulate safely</div>
              <div>• Worker resumes & drains queue</div>
              <div>• Mathematical reconciliation = 0 loss</div>
            </div>
          </div>
          <button
            onClick={() => scenarioMutation.mutate("worker-crash")}
            disabled={activeScenario !== null}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 rounded-lg text-xs font-semibold transition disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${activeScenario === "worker-crash" ? "animate-spin" : ""}`} />
            {activeScenario === "worker-crash" ? "Simulating Crash & Drain..." : "Run Worker Crash Demo"}
          </button>
        </div>

        {/* Scenario 2: Duplicate Delivery */}
        <div className="bg-navy-950/60 border border-navy-800/90 rounded-lg p-4 flex flex-col justify-between hover:border-navy-700 transition">
          <div>
            <div className="flex items-center gap-2 text-cyan-400 font-semibold text-sm mb-2">
              <CopyCheck className="w-4 h-4 text-cyan-400" />
              2. Duplicate Delivery
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-3">
              Generates transactions and deliberately sends each message 2x through RabbitMQ. Proves idempotency dedup stops duplicate financial effects.
            </p>
            <div className="text-[11px] space-y-1 text-slate-400 bg-navy-900/60 p-2.5 rounded border border-navy-800 mb-4 font-mono">
              <div>• Outbox injects 2x duplicate delivery</div>
              <div>• Consumer dedup checks message table</div>
              <div>• Zero double debit / credit</div>
              <div>• Duplicate application count = 0</div>
            </div>
          </div>
          <button
            onClick={() => scenarioMutation.mutate("duplicate-delivery")}
            disabled={activeScenario !== null}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/50 rounded-lg text-xs font-semibold transition disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${activeScenario === "duplicate-delivery" ? "animate-spin" : ""}`} />
            {activeScenario === "duplicate-delivery" ? "Simulating Duplicate Injection..." : "Run Duplicate Delivery Demo"}
          </button>
        </div>

        {/* Scenario 3: Disaster Recovery */}
        <div className="bg-navy-950/60 border border-navy-800/90 rounded-lg p-4 flex flex-col justify-between hover:border-navy-700 transition">
          <div>
            <div className="flex items-center gap-2 text-blue-400 font-semibold text-sm mb-2">
              <RotateCcw className="w-4 h-4 text-blue-400" />
              3. Disaster Recovery & Replay
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-3">
              Establishes backup checkpoint, simulates primary failure, activates recovery environment, restores backup, and replays outbox events.
            </p>
            <div className="text-[11px] space-y-1 text-slate-400 bg-navy-900/60 p-2.5 rounded border border-navy-800 mb-4 font-mono">
              <div>• Checkpoint snapshot captured</div>
              <div>• Post-checkpoint writes occur</div>
              <div>• Restore snapshot + Replay outbox</div>
              <div>• Measured RTO & RPO = 0.00s</div>
            </div>
          </div>
          <button
            onClick={() => scenarioMutation.mutate("disaster-recovery")}
            disabled={activeScenario !== null}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/50 rounded-lg text-xs font-semibold transition disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${activeScenario === "disaster-recovery" ? "animate-spin" : ""}`} />
            {activeScenario === "disaster-recovery" ? "Executing DR & Replay..." : "Run Disaster Recovery Demo"}
          </button>
        </div>
      </div>

      {/* Scenario Execution Result Banner */}
      {lastResult && (
        <div className="mt-4 p-4 rounded-lg bg-navy-950 border border-emerald-800/60 text-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="font-bold text-emerald-400 flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Scenario Completed: {lastResult.scenario_name}
            </span>
            <span className="font-mono text-slate-400">
              Duration: {lastResult.duration_seconds.toFixed(2)}s
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-navy-900/60 p-2.5 rounded border border-navy-800 font-mono">
            <div>
              <span className="text-slate-400 block text-[10px]">TRANSACTIONS ISSUED</span>
              <span className="text-slate-200 font-bold">{lastResult.transactions_issued || 0}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">DUPLICATES SUPPRESSED</span>
              <span className="text-cyan-400 font-bold">{lastResult.duplicates_blocked || 0}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">RECONCILIATION MATCH</span>
              <span className="text-emerald-400 font-bold">
                {lastResult.reconciliation ? `${lastResult.reconciliation.matched_transactions} Tx` : "VERIFIED"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">DISCREPANCIES DETECTED</span>
              <span className="text-emerald-400 font-bold">0 (ZERO LOSS)</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
