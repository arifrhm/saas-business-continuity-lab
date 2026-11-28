"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchBalanceAudits, fetchRecentReconciliations, runReconciliation } from "@/lib/api";
import { ShieldCheck, RefreshCw, AlertCircle, CheckCircle2, FileSearch } from "lucide-react";
import { useState } from "react";

export default function ReconciliationAudit() {
  const queryClient = useQueryClient();
  const { data: rawAudits } = useQuery({ queryKey: ["balanceAudits"], queryFn: fetchBalanceAudits });
  const { data: rawRuns } = useQuery({ queryKey: ["reconciliations"], queryFn: fetchRecentReconciliations });

  const audits = Array.isArray(rawAudits) ? rawAudits : [];
  const runs = Array.isArray(rawRuns) ? rawRuns : [];

  const [running, setRunning] = useState(false);

  const reconcileMutation = useMutation({
    mutationFn: runReconciliation,
    onMutate: () => setRunning(true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["balanceAudits"] });
      queryClient.invalidateQueries({ queryKey: ["reconciliations"] });
    },
    onSettled: () => setRunning(false),
  });

  const latestRun = runs.length > 0 ? runs[0] : null;

  return (
    <div className="bg-navy-900/80 border border-navy-800 rounded-xl p-5 shadow-md space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-navy-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
            Automated Financial Reconciliation & Balance Audit Engine
          </h2>
          <p className="text-xs text-slate-400">
            Independent mathematical verification between Accounts, Transaction Records, and Immutable Journal.
          </p>
        </div>
        <button
          onClick={() => reconcileMutation.mutate()}
          disabled={running}
          className="flex items-center gap-2 px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold transition disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${running ? "animate-spin" : ""}`} />
          {running ? "Auditing Records..." : "Run Reconciliation"}
        </button>
      </div>

      {/* Latest Run KPI Summary */}
      {latestRun && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-navy-950/70 p-3 rounded-lg border border-navy-800 text-xs font-mono">
          <div>
            <span className="text-slate-400 block text-[10px]">TOTAL TRANSACTIONS</span>
            <span className="text-slate-200 font-bold">{latestRun.total_transactions}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">MATCHED IN JOURNAL</span>
            <span className="text-emerald-400 font-bold">{latestRun.matched_transactions}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">MISSING JOURNAL</span>
            <span className={`font-bold ${latestRun.missing_transactions > 0 ? "text-red-400" : "text-slate-400"}`}>
              {latestRun.missing_transactions}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">DUPLICATE APPLIED</span>
            <span className={`font-bold ${latestRun.duplicate_transactions > 0 ? "text-red-400" : "text-emerald-400"}`}>
              {latestRun.duplicate_transactions} (Zero)
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">AMOUNT MISMATCH</span>
            <span className={`font-bold ${latestRun.mismatched_transactions > 0 ? "text-red-400" : "text-emerald-400"}`}>
              {latestRun.mismatched_transactions}
            </span>
          </div>
        </div>
      )}

      {/* Discrepancy Items Alert (if any detected) */}
      {latestRun?.items && latestRun.items.length > 0 && (
        <div className="p-3 rounded-lg bg-red-950/50 border border-red-800 text-xs text-red-200">
          <div className="font-bold flex items-center gap-1.5 mb-1 text-red-300">
            <AlertCircle className="w-4 h-4 text-red-400" />
            Detected {latestRun.items.length} Discrepancy Alert(s):
          </div>
          <div className="space-y-1">
            {latestRun.items.map((it) => (
              <div key={it.id} className="p-2 bg-navy-950/80 rounded border border-red-900/50 font-mono text-[11px]">
                <span className="text-amber-400 font-semibold">{it.discrepancy_type}</span>: Expected {JSON.stringify(it.expected_value)} vs Actual {JSON.stringify(it.actual_value)}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Account Balance Audit Table */}
      <div className="overflow-x-auto rounded-lg border border-navy-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-navy-950 text-slate-400 font-mono uppercase text-[10px] border-b border-navy-800">
            <tr>
              <th className="py-2.5 px-3">Account Number</th>
              <th className="py-2.5 px-3">Actual DB Balance</th>
              <th className="py-2.5 px-3">Journal Calculated Balance</th>
              <th className="py-2.5 px-3">Net Variance</th>
              <th className="py-2.5 px-3 text-right">Integrity Audit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-800/60 font-mono">
            {audits.map((a) => (
              <tr key={a.account_id} className="hover:bg-navy-800/30 transition">
                <td className="py-2.5 px-3 font-semibold text-slate-200">{a.account_number}</td>
                <td className="py-2.5 px-3 text-slate-300 font-bold">
                  Rp {parseFloat(a.current_balance).toLocaleString("id-ID")}
                </td>
                <td className="py-2.5 px-3 text-cyan-300">
                  Rp {parseFloat(a.calculated_balance).toLocaleString("id-ID")}
                </td>
                <td className={`py-2.5 px-3 font-bold ${a.is_reconciled ? "text-emerald-400" : "text-red-400"}`}>
                  Rp {parseFloat(a.net_variance).toLocaleString("id-ID")}
                </td>
                <td className="py-2.5 px-3 text-right">
                  {a.is_reconciled ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-800/80 px-2 py-0.5 rounded">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      RECONCILED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-400 bg-red-950/60 border border-red-800/80 px-2 py-0.5 rounded">
                      <AlertCircle className="w-3 h-3 text-red-400" />
                      MISMATCH
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
