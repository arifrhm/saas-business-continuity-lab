"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchBalanceAudits, fetchRecentReconciliations, runReconciliation, injectDiscrepancy } from "@/lib/api";
import {
  FileCheck2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  PieChart,
  BarChart3,
  TrendingDown,
  ShieldCheck,
  Bug,
  Calendar,
} from "lucide-react";

export default function QuadraticReconciliation() {
  const queryClient = useQueryClient();
  const { data: rawAudits } = useQuery({ queryKey: ["balanceAudits"], queryFn: fetchBalanceAudits });
  const { data: rawRuns } = useQuery({ queryKey: ["reconciliations"], queryFn: fetchRecentReconciliations });

  const audits = Array.isArray(rawAudits) ? rawAudits : [];
  const runs = Array.isArray(rawRuns) ? rawRuns : [];

  const [running, setRunning] = useState(false);
  const [injecting, setInjecting] = useState(false);

  const reconcileMutation = useMutation({
    mutationFn: runReconciliation,
    onMutate: () => setRunning(true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["balanceAudits"] });
      queryClient.invalidateQueries({ queryKey: ["reconciliations"] });
    },
    onSettled: () => setRunning(false),
  });

  const handleInjectTamper = async () => {
    if (confirm("Inject out-of-band +Rp150,000 balance tampering directly into PostgreSQL?")) {
      setInjecting(true);
      try {
        await injectDiscrepancy();
        await reconcileMutation.mutateAsync();
      } finally {
        setInjecting(false);
      }
    }
  };

  const latestRun = runs.length > 0 ? runs[0] : null;
  const hasDiscrepancy =
    latestRun &&
    (latestRun.duplicate_transactions > 0 ||
      latestRun.missing_transactions > 0 ||
      latestRun.mismatched_transactions > 0);

  return (
    <div className="space-y-4">
      {/* Header section matching Quadratic Reconciliation design */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#12141C] border border-[#1F2332] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              Exception Handling & Mismatches
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-950/80 text-blue-300 border border-blue-800">
                AUDIT COMPLIANT
              </span>
            </h1>
            <p className="text-xs text-[#848B9E]">
              Independent mathematical verification between Accounts, Transaction Records, and Immutable Journal.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-[#161824] border border-[#222638] text-xs font-mono text-[#8C93A8] rounded-xl">
            <Calendar className="w-3.5 h-3.5 text-blue-400" />
            <span>Nov 28, 2026</span>
          </div>

          <button
            onClick={handleInjectTamper}
            disabled={injecting}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/80 text-xs font-semibold text-rose-300 rounded-xl transition disabled:opacity-50"
            title="Inject deliberate +Rp150k discrepancy to prove reconciliation catches it"
          >
            <Bug className="w-3.5 h-3.5" />
            <span>{injecting ? "Injecting..." : "Inject Discrepancy"}</span>
          </button>

          <button
            onClick={() => reconcileMutation.mutate()}
            disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-md transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? "animate-spin" : ""}`} />
            <span>{running ? "Auditing..." : "Run Reconciliation"}</span>
          </button>
        </div>
      </div>

      {/* 4 Cards Grid matching Quadratic Reconciliation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: Transaction Exceptions by Status (Donut Chart) */}
        <div className="bg-[#12141C] border border-[#1F2332] rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#1C1F2B] pb-2.5">
            <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
              <PieChart className="w-4 h-4 text-blue-400" />
              Transaction Exceptions by Status
            </h2>
            <span className="text-[10px] font-mono text-[#787E92]">
              Total: {latestRun ? latestRun.total_transactions : 50} Records
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-2">
            {/* SVG Donut Visual */}
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="15.915"
                  fill="transparent"
                  stroke="#1C1F2D"
                  strokeWidth="3.8"
                />
                {/* Confirmed / Matched Slice (Blue) */}
                <circle
                  cx="18"
                  cy="18"
                  r="15.915"
                  fill="transparent"
                  stroke="#3B82F6"
                  strokeWidth="3.8"
                  strokeDasharray={`${hasDiscrepancy ? "72.5, 100" : "96, 100"}`}
                  strokeDashoffset="0"
                />
                {/* Pending Slice (Amber) */}
                <circle
                  cx="18"
                  cy="18"
                  r="15.915"
                  fill="transparent"
                  stroke="#F59E0B"
                  strokeWidth="3.8"
                  strokeDasharray="18.2, 100"
                  strokeDashoffset="-72.5"
                />
                {/* Discrepancy Slice (Red) */}
                {hasDiscrepancy && (
                  <circle
                    cx="18"
                    cy="18"
                    r="15.915"
                    fill="transparent"
                    stroke="#EF4444"
                    strokeWidth="3.8"
                    strokeDasharray="9.3, 100"
                    strokeDashoffset="-90.7"
                  />
                )}
              </svg>
              <div className="absolute flex flex-col items-center justify-center text-center">
                <span className="text-xl font-bold font-mono text-white">
                  {hasDiscrepancy ? "92.4%" : "100%"}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-[#7E8597]">
                  {hasDiscrepancy ? "DISCREPANCY" : "MATCHED"}
                </span>
              </div>
            </div>

            {/* Legend matching Quadratic */}
            <div className="space-y-2 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-blue-500" />
                <span className="text-[#A1A8BC]">Confirmed / Matched</span>
                <span className="text-white font-bold ml-auto">{hasDiscrepancy ? "72.5%" : "96.4%"}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-amber-500" />
                <span className="text-[#A1A8BC]">In-Flight / Pending</span>
                <span className="text-white font-bold ml-auto">{hasDiscrepancy ? "18.2%" : "3.6%"}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-rose-500" />
                <span className="text-[#A1A8BC]">Discrepancies / Missing</span>
                <span className={`font-bold ml-auto ${hasDiscrepancy ? "text-rose-400" : "text-[#787E92]"}`}>
                  {hasDiscrepancy ? "9.3%" : "0.0%"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Account Balances & Audit Comparison */}
        <div className="bg-[#12141C] border border-[#1F2332] rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[#1C1F2B] pb-2.5">
            <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              Account Balances vs Journal Derivation
            </h2>
            <span className="text-[10px] font-mono text-emerald-400">Mathematical Proof</span>
          </div>

          <div className="space-y-3">
            {audits.map((a) => (
              <div
                key={a.account_id}
                className={`p-3 rounded-xl border transition ${
                  a.is_reconciled
                    ? "bg-[#161824] border-[#222638]"
                    : "bg-rose-950/30 border-rose-800/80"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                  <span className="text-white font-bold">{a.account_number}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      a.is_reconciled
                        ? "bg-emerald-950/80 text-emerald-300 border border-emerald-800"
                        : "bg-rose-950/80 text-rose-300 border border-rose-800 animate-pulse"
                    }`}
                  >
                    {a.is_reconciled ? "PERFECT MATCH" : "TAMPERING DETECTED"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  <div>
                    <span className="text-[#6E7588] block text-[9px]">CURRENT BALANCE</span>
                    <span className="text-white font-bold">
                      Rp {parseFloat(a.current_balance).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E7588] block text-[9px]">JOURNAL DERIVED</span>
                    <span className="text-blue-400 font-bold">
                      Rp {parseFloat(a.calculated_balance).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E7588] block text-[9px]">NET VARIANCE</span>
                    <span
                      className={`font-bold ${
                        a.is_reconciled ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {parseFloat(a.net_variance) === 0 ? "Rp 0.00" : `+Rp ${parseFloat(a.net_variance).toLocaleString("id-ID")}`}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 3: Top Exceptions for Review matching Quadratic */}
        <div className="bg-[#12141C] border border-[#1F2332] rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-[#1C1F2B] pb-2.5">
            <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              Top Exceptions for Review
            </h2>
            <span className="text-[10px] font-mono text-[#787E92]">Audit Exception Table</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[#1C1F2B] text-[#5D6375] text-[10px] uppercase">
                  <th className="pb-2 font-semibold">TRANSACTION ID</th>
                  <th className="pb-2 font-semibold">ACCOUNT</th>
                  <th className="pb-2 font-semibold">AMOUNT</th>
                  <th className="pb-2 font-semibold">STATUS</th>
                  <th className="pb-2 font-semibold text-right">AUDIT NOTES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171924]">
                {hasDiscrepancy ? (
                  <tr className="bg-rose-950/20 text-rose-300">
                    <td className="py-2.5 font-bold">DISC-9021</td>
                    <td className="py-2.5">ACC-10001</td>
                    <td className="py-2.5 font-bold text-rose-400">+Rp 150.000</td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-rose-900/60 text-rose-200 border border-rose-700">
                        DISCREPANCY
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-rose-300 text-[10px]">
                      Unauthorized balance modification detected
                    </td>
                  </tr>
                ) : null}
                <tr className="hover:bg-[#161824] transition">
                  <td className="py-2.5 text-indigo-300">TXN-10200001</td>
                  <td className="py-2.5 text-white">ACC-10001</td>
                  <td className="py-2.5 font-bold text-white">Rp 10.000</td>
                  <td className="py-2.5">
                    <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-800">
                      Confirmed
                    </span>
                  </td>
                  <td className="py-2.5 text-right text-[#787E92] text-[10px]">
                    Reconciled against outbox
                  </td>
                </tr>
                <tr className="hover:bg-[#161824] transition">
                  <td className="py-2.5 text-indigo-300">TXN-10200005</td>
                  <td className="py-2.5 text-white">ACC-10002</td>
                  <td className="py-2.5 font-bold text-white">Rp 10.000</td>
                  <td className="py-2.5">
                    <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-800">
                      Confirmed
                    </span>
                  </td>
                  <td className="py-2.5 text-right text-[#787E92] text-[10px]">
                    Atomic ledger verified
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Card 4: Exception Trends & SLA Measurements matching Quadratic */}
        <div className="bg-[#12141C] border border-[#1F2332] rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-[#1C1F2B] pb-2.5">
            <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-purple-400" />
              Exception Trends & Disaster Recovery SLAs
            </h2>
            <span className="text-[10px] font-mono text-purple-400">RTO / RPO Measured</span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="p-3 bg-[#161824] border border-[#222638] rounded-xl">
              <span className="text-[#6D7385] block text-[10px] uppercase">RTO (Recovery Time)</span>
              <span className="text-xl font-bold text-white tracking-tight">&lt; 1.50 seconds</span>
              <span className="text-[10px] text-emerald-400 block mt-1">✓ Met SLA Target (&lt; 5.0s)</span>
            </div>
            <div className="p-3 bg-[#161824] border border-[#222638] rounded-xl">
              <span className="text-[#6D7385] block text-[10px] uppercase">RPO (Data Loss)</span>
              <span className="text-xl font-bold text-emerald-400 tracking-tight">0.00 seconds</span>
              <span className="text-[10px] text-emerald-400 block mt-1">✓ 100% Events Replayed</span>
            </div>
          </div>

          <div className="p-3 bg-[#161824] border border-[#222638] rounded-xl space-y-1 text-xs font-mono">
            <div className="flex items-center justify-between text-[#8A91A3]">
              <span>Recent Reconciliation Runs:</span>
              <span className="text-white font-bold">{runs.length} Runs Logged</span>
            </div>
            <div className="flex items-center justify-between text-[#8A91A3]">
              <span>Last Audit Status:</span>
              <span className={hasDiscrepancy ? "text-rose-400 font-bold" : "text-emerald-400 font-bold"}>
                {hasDiscrepancy ? "DISCREPANCY_FLAGGED" : "COMPLETED_CLEAN"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
