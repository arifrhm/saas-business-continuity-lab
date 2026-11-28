"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchTimeline, fetchSimulationFailures, toggleFailure, runScenario, runReconciliation } from "@/lib/api";
import {
  AlertOctagon,
  ShieldAlert,
  Server,
  Database,
  Radio,
  Layers,
  CheckCircle,
  Clock,
  Play,
  RotateCcw,
  Zap,
  Lock,
  ChevronRight,
  Terminal,
} from "lucide-react";

export default function SOCIncidentCommand() {
  const queryClient = useQueryClient();
  const { data: timelineData } = useQuery({ queryKey: ["timeline"], queryFn: fetchTimeline });
  const { data: rawControls } = useQuery({ queryKey: ["simulationFailures"], queryFn: fetchSimulationFailures });

  const controls = Array.isArray(rawControls) ? rawControls : [];
  const events = Array.isArray(timelineData?.infrastructure_events) ? timelineData.infrastructure_events : [];

  const [activePlaybook, setActivePlaybook] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null);

  const scenarioMutation = useMutation({
    mutationFn: (name: string) => runScenario(name),
    onMutate: (name) => setActivePlaybook(name),
    onSettled: () => {
      setActivePlaybook(null);
      queryClient.invalidateQueries();
    },
  });

  const isWorkerPaused = controls.find((c) => c.key === "worker_paused")?.enabled || false;
  const isDbDisconnected = controls.find((c) => c.key === "db_disconnect")?.enabled || false;
  const isPrimaryIsolated = controls.find((c) => c.key === "primary_isolated")?.enabled || false;

  const hasActiveIncident = isWorkerPaused || isDbDisconnected || isPrimaryIsolated || activePlaybook !== null;

  return (
    <div className="space-y-4">
      {/* 1. Critical Incident Active Alert Banner matching Lab7 design */}
      <div
        className={`w-full rounded-2xl px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 shadow-lg transition-all ${
          hasActiveIncident
            ? "bg-gradient-to-r from-red-600 to-rose-700 text-white animate-pulse"
            : "bg-[#141622] border border-[#232738] text-[#D8DCE8]"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-xl ${hasActiveIncident ? "bg-white/20" : "bg-emerald-950/80 text-emerald-400 border border-emerald-800"}`}>
            <AlertOctagon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-wider uppercase">
                {hasActiveIncident ? "CRITICAL INCIDENT ACTIVE" : "RESILIENCE POSTURE: NOMINAL"}
              </span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${hasActiveIncident ? "bg-black/30 text-white" : "bg-[#1E2230] text-[#8C93A8]"}`}>
                INC-2026-03-047
              </span>
            </div>
            <p className="text-xs opacity-90 mt-0.5">
              {hasActiveIncident
                ? "Infrastructure failure or containment policy simulated in active cluster."
                : "All distributed financial services, AMQP workers, and databases operating nominal."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono">
          <div>
            <span className="opacity-75 block text-[9px] uppercase">Active Duration</span>
            <span className="font-bold">{hasActiveIncident ? "00:01:24" : "00:00:00"}</span>
          </div>
          <div className="h-6 w-px bg-white/20" />
          <div>
            <span className="opacity-75 block text-[9px] uppercase">Escalation Level</span>
            <span className="font-bold">{hasActiveIncident ? "Level 3 (Core)" : "Level 0 (Nominal)"}</span>
          </div>
          <div className="h-6 w-px bg-white/20" />
          <div>
            <span className="opacity-75 block text-[9px] uppercase">Protected Nodes</span>
            <span className="font-bold">4 Services</span>
          </div>
        </div>
      </div>

      {/* 2. 3-Column SOC Response Layout matching Lab7 design */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column (3 cols): Confirmed Malicious Activity & Fault Events */}
        <div className="lg:col-span-3 bg-[#12141C] border border-[#1F2332] rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between border-b border-[#1C1F2B] pb-2.5 mb-3">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                Fault & Incident Stream
              </span>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 px-1.5 py-0.2 rounded border border-emerald-800/80">
                LIVE
              </span>
            </div>

            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {events.length === 0 ? (
                <div className="text-[11px] text-[#636878] font-mono py-8 text-center">
                  Nominal telemetry. No active fault alerts recorded.
                </div>
              ) : (
                events.map((e: any) => (
                  <div
                    key={e.id}
                    className="p-2.5 bg-[#161824] border border-[#212536] rounded-xl space-y-1 text-xs font-mono"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-[#787E92]">
                        {new Date(e.created_at).toLocaleTimeString()}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                          e.severity === "CRITICAL"
                            ? "bg-rose-950/80 text-rose-400 border border-rose-800"
                            : "bg-amber-950/80 text-amber-400 border border-amber-800"
                        }`}
                      >
                        {e.severity}
                      </span>
                    </div>
                    <div className="text-white text-[11px] font-semibold">{e.event_type}</div>
                    <div className="text-[10px] text-[#8E95A8] truncate">{e.description}</div>
                    <div className="text-[9px] text-[#636878]">{e.component.toUpperCase()}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Center Column (6 cols): Recovery Chain Stepper & Affected Assets */}
        <div className="lg:col-span-6 space-y-4">
          {/* Recovery Chain Progress Stepper matching Lab7 Attack Chain Progress */}
          <div className="bg-[#12141C] border border-[#1F2332] rounded-2xl p-4">
            <div className="text-xs font-bold text-white mb-3 flex items-center justify-between">
              <span>Resilience & Recovery Chain Progress</span>
              <span className="text-[10px] font-mono text-[#787E92]">5-Stage State Machine</span>
            </div>

            <div className="grid grid-cols-5 gap-2 text-center text-[10px] font-mono">
              {/* Step 1 */}
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-emerald-950 border border-emerald-600 text-emerald-400 flex items-center justify-center font-bold mb-1 shadow-md">
                  ✓
                </div>
                <span className="text-emerald-400 font-semibold">1. Baseline</span>
              </div>
              {/* Step 2 */}
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-1 shadow-md ${
                  hasActiveIncident
                    ? "bg-rose-950 border border-rose-500 text-rose-400 animate-pulse"
                    : "bg-[#181B26] border border-[#2B3044] text-[#787E92]"
                }`}>
                  2
                </div>
                <span className={hasActiveIncident ? "text-rose-400 font-semibold" : "text-[#787E92]"}>
                  2. Fault
                </span>
              </div>
              {/* Step 3 */}
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-1 shadow-md ${
                  isWorkerPaused
                    ? "bg-amber-950 border border-amber-500 text-amber-400 animate-pulse"
                    : "bg-[#181B26] border border-[#2B3044] text-[#787E92]"
                }`}>
                  3
                </div>
                <span className={isWorkerPaused ? "text-amber-400 font-semibold" : "text-[#787E92]"}>
                  3. Buffer
                </span>
              </div>
              {/* Step 4 */}
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-1 shadow-md ${
                  activePlaybook === "disaster-recovery"
                    ? "bg-indigo-950 border border-indigo-500 text-indigo-400 animate-pulse"
                    : "bg-[#181B26] border border-[#2B3044] text-[#787E92]"
                }`}>
                  4
                </div>
                <span className={activePlaybook === "disaster-recovery" ? "text-indigo-400 font-semibold" : "text-[#787E92]"}>
                  4. Replay
                </span>
              </div>
              {/* Step 5 */}
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-emerald-950 border border-emerald-600 text-emerald-400 flex items-center justify-center font-bold mb-1 shadow-md">
                  ✓
                </div>
                <span className="text-emerald-400 font-semibold">5. Reconcile</span>
              </div>
            </div>
          </div>

          {/* Affected Assets & Infrastructure Table matching Lab7 */}
          <div className="bg-[#12141C] border border-[#1F2332] rounded-2xl p-4">
            <div className="flex items-center justify-between border-b border-[#1C1F2B] pb-2.5 mb-3">
              <span className="text-xs font-bold text-white">Cluster Nodes & Core Assets</span>
              <span className="text-[10px] font-mono text-[#787E92]">4 Services Monitored</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[#1C1F2B] text-[#5D6375] text-[10px] uppercase">
                    <th className="pb-2 font-semibold">NODE / SERVICE</th>
                    <th className="pb-2 font-semibold">ROLE</th>
                    <th className="pb-2 font-semibold">STATUS</th>
                    <th className="pb-2 font-semibold">SEVERITY</th>
                    <th className="pb-2 font-semibold text-right">LAST PROBE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171924]">
                  {/* Node 1: Worker Pool */}
                  <tr className="hover:bg-[#161824] transition">
                    <td className="py-2.5 text-white flex items-center gap-1.5 font-bold">
                      <Radio className="w-3.5 h-3.5 text-amber-400" />
                      saas-worker-pool
                    </td>
                    <td className="py-2.5 text-[#8A91A3]">AMQP Consumer</td>
                    <td className="py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isWorkerPaused
                          ? "bg-rose-950/80 text-rose-400 border border-rose-800"
                          : "bg-emerald-950/80 text-emerald-400 border border-emerald-800"
                      }`}>
                        {isWorkerPaused ? "CRASHED / PAUSED" : "ACTIVE (4T)"}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <span className={isWorkerPaused ? "text-rose-400 font-bold" : "text-[#787E92]"}>
                        {isWorkerPaused ? "CRITICAL" : "NOMINAL"}
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-[#787E92]">Just now</td>
                  </tr>

                  {/* Node 2: PostgreSQL */}
                  <tr className="hover:bg-[#161824] transition">
                    <td className="py-2.5 text-white flex items-center gap-1.5 font-bold">
                      <Database className="w-3.5 h-3.5 text-blue-400" />
                      saas-postgres-primary
                    </td>
                    <td className="py-2.5 text-[#8A91A3]">ACID Ledger</td>
                    <td className="py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isDbDisconnected
                          ? "bg-rose-950/80 text-rose-400 border border-rose-800"
                          : "bg-emerald-950/80 text-emerald-400 border border-emerald-800"
                      }`}>
                        {isDbDisconnected ? "DISCONNECTED" : "HEALTHY"}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <span className={isDbDisconnected ? "text-rose-400 font-bold" : "text-[#787E92]"}>
                        {isDbDisconnected ? "CRITICAL" : "NOMINAL"}
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-[#787E92]">Just now</td>
                  </tr>

                  {/* Node 3: RabbitMQ */}
                  <tr className="hover:bg-[#161824] transition">
                    <td className="py-2.5 text-white flex items-center gap-1.5 font-bold">
                      <Layers className="w-3.5 h-3.5 text-indigo-400" />
                      saas-rabbitmq-broker
                    </td>
                    <td className="py-2.5 text-[#8A91A3]">Message Broker</td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                        READY (DURABLE)
                      </span>
                    </td>
                    <td className="py-2.5 text-[#787E92]">NOMINAL</td>
                    <td className="py-2.5 text-right text-[#787E92]">Just now</td>
                  </tr>

                  {/* Node 4: API Gateway */}
                  <tr className="hover:bg-[#161824] transition">
                    <td className="py-2.5 text-white flex items-center gap-1.5 font-bold">
                      <Server className="w-3.5 h-3.5 text-purple-400" />
                      saas-api-cluster
                    </td>
                    <td className="py-2.5 text-[#8A91A3]">REST Gateway</td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                        ONLINE (PORT 8080)
                      </span>
                    </td>
                    <td className="py-2.5 text-[#787E92]">NOMINAL</td>
                    <td className="py-2.5 text-right text-[#787E92]">Just now</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* SOC Notes & Analyst Communication */}
          <div className="bg-[#12141C] border border-[#1F2332] rounded-2xl p-4">
            <div className="text-xs font-bold text-white mb-2 flex items-center justify-between">
              <span>SOC Analyst & Automated Engine Notes</span>
              <span className="text-[10px] font-mono text-purple-400">Append-Only Audit</span>
            </div>
            <div className="space-y-1.5 text-xs font-mono">
              <div className="p-2 rounded-lg bg-[#161824] border border-[#202434] text-[#A6ADC0]">
                <span className="text-indigo-400 font-bold">[Auto-Heal 14:47:00]</span> Outbox event publisher active. Polling unprocessed transactions from DB.
              </div>
              <div className="p-2 rounded-lg bg-[#161824] border border-[#202434] text-[#A6ADC0]">
                <span className="text-emerald-400 font-bold">[Audit 14:45:12]</span> Dual idempotency check verified against `processed_messages` table.
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (3 cols): Response Playbook matching Lab7 */}
        <div className="lg:col-span-3 bg-[#12141C] border border-[#1F2332] rounded-2xl p-4 flex flex-col justify-between space-y-4">
          <div>
            <div className="border-b border-[#1C1F2B] pb-2.5 mb-3">
              <span className="text-xs font-bold text-white block">Response Playbook</span>
              <span className="text-[10px] text-[#787E92]">Automated Containment Scenarios</span>
            </div>

            <div className="space-y-2.5">
              {/* Playbook 1 */}
              <div className="p-3 bg-[#161824] border border-[#222638] rounded-xl hover:border-amber-500/50 transition">
                <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                  <span>1. Worker Crash & Drain</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-950/80 text-amber-300 border border-amber-800">
                    SLA: Zero Loss
                  </span>
                </div>
                <div className="text-[11px] text-[#8C93A8] mb-2 leading-relaxed">
                  Holds backlog in AMQP, restarts worker pool, drains all pending transactions.
                </div>
                <button
                  onClick={() => scenarioMutation.mutate("worker-crash")}
                  disabled={activePlaybook !== null}
                  className="w-full py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 rounded-lg text-[11px] font-semibold transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3 h-3" />
                  Execute Containment
                </button>
              </div>

              {/* Playbook 2 */}
              <div className="p-3 bg-[#161824] border border-[#222638] rounded-xl hover:border-cyan-500/50 transition">
                <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                  <span>2. Duplicate Suppression</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-800">
                    Idempotency
                  </span>
                </div>
                <div className="text-[11px] text-[#8C93A8] mb-2 leading-relaxed">
                  Simulates 2x duplicate delivery per message, proves single balance impact.
                </div>
                <button
                  onClick={() => scenarioMutation.mutate("duplicate-delivery")}
                  disabled={activePlaybook !== null}
                  className="w-full py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/50 rounded-lg text-[11px] font-semibold transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3 h-3" />
                  Simulate Duplicates
                </button>
              </div>

              {/* Playbook 3 */}
              <div className="p-3 bg-[#161824] border border-[#222638] rounded-xl hover:border-indigo-500/50 transition">
                <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                  <span>3. Disaster Recovery Failover</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-800">
                    RTO &lt; 2s
                  </span>
                </div>
                <div className="text-[11px] text-[#8C93A8] mb-2 leading-relaxed">
                  Restores backup snapshot, replays outbox journal, runs post-restore reconciliation.
                </div>
                <button
                  onClick={() => scenarioMutation.mutate("disaster-recovery")}
                  disabled={activePlaybook !== null}
                  className="w-full py-1.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/50 rounded-lg text-[11px] font-semibold transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3 h-3" />
                  Trigger DR Replay
                </button>
              </div>
            </div>
          </div>

          {/* Master Emergency Action Button */}
          <div className="pt-2">
            <button
              onClick={() => scenarioMutation.mutate("disaster-recovery")}
              disabled={activePlaybook !== null}
              className="w-full py-3 bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white font-bold text-xs rounded-xl shadow-lg shadow-red-600/20 transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <AlertOctagon className="w-4 h-4" />
              {activePlaybook ? "Executing Playbook..." : "Execute Full DR Containment"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
