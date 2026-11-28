"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchTransactions, fetchAccounts, sendTransfer, fetchTransactionJournal } from "@/lib/api";
import { Transaction, JournalEntry } from "@/types";
import { Send, History, CheckCircle2, Clock, XCircle, AlertCircle, ArrowRight, ExternalLink } from "lucide-react";

export default function TransactionExplorer() {
  const queryClient = useQueryClient();
  const { data: rawTransactions } = useQuery({ queryKey: ["transactions"], queryFn: fetchTransactions });
  const { data: rawAccounts } = useQuery({ queryKey: ["accounts"], queryFn: fetchAccounts });

  const transactions = Array.isArray(rawTransactions) ? rawTransactions : [];
  const accounts = Array.isArray(rawAccounts) ? rawAccounts : [];

  // Custom transfer form state
  const [sourceId, setSourceId] = useState("");
  const [destId, setDestId] = useState("");
  const [amount, setAmount] = useState("100000");
  const [customKey, setCustomKey] = useState("");
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  // Journal query for selected transaction
  const { data: rawJournal } = useQuery({
    queryKey: ["journal", selectedTx?.id],
    queryFn: () => (selectedTx ? fetchTransactionJournal(selectedTx.id) : Promise.resolve([])),
    enabled: !!selectedTx,
  });

  const journal = Array.isArray(rawJournal) ? rawJournal : [];

  const transferMutation = useMutation({
    mutationFn: sendTransfer,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
    },
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceId || !destId || sourceId === destId) {
      alert("Please select different source and destination accounts");
      return;
    }
    transferMutation.mutate({
      source_account_id: sourceId,
      destination_account_id: destId,
      amount,
      currency: "IDR",
      idempotency_key: customKey || undefined,
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/80 text-emerald-400 border border-emerald-800">COMPLETED</span>;
      case "PENDING":
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-950/80 text-amber-400 border border-amber-800">PENDING</span>;
      case "PROCESSING":
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-950/80 text-blue-400 border border-blue-800">PROCESSING</span>;
      case "FAILED":
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-red-950/80 text-red-400 border border-red-800">FAILED</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">{status}</span>;
    }
  };

  const accountMap = new Map(accounts.map((a) => [a.id, a.account_number]));

  return (
    <div className="bg-navy-900/80 border border-navy-800 rounded-xl p-5 shadow-md space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-navy-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <History className="w-5 h-5 text-blue-400" />
            Transaction Ledger & State Machine Explorer
          </h2>
          <p className="text-xs text-slate-400">
            Real-time transaction stream with atomic balance audit and immutable journal tracking.
          </p>
        </div>
      </div>

      {/* Manual Transfer Form */}
      <form onSubmit={handleSend} className="bg-navy-950/60 p-3.5 rounded-lg border border-navy-800 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end">
        <div>
          <label className="text-[10px] uppercase font-mono text-slate-400 block mb-1">Source Account</label>
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="w-full bg-navy-900 border border-navy-700 rounded px-2.5 py-1.5 text-slate-200"
          >
            <option value="">Select Source</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.account_number} (Rp {parseFloat(a.balance).toLocaleString("id-ID")})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] uppercase font-mono text-slate-400 block mb-1">Destination Account</label>
          <select
            value={destId}
            onChange={(e) => setDestId(e.target.value)}
            className="w-full bg-navy-900 border border-navy-700 rounded px-2.5 py-1.5 text-slate-200"
          >
            <option value="">Select Destination</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.account_number}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] uppercase font-mono text-slate-400 block mb-1">Amount (IDR)</label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full bg-navy-900 border border-navy-700 rounded px-2.5 py-1.5 text-slate-200 font-mono"
            placeholder="100000"
          />
        </div>

        <div>
          <label className="text-[10px] uppercase font-mono text-slate-400 block mb-1">Idempotency Key (Optional)</label>
          <input
            type="text"
            value={customKey}
            onChange={(e) => setCustomKey(e.target.value)}
            className="w-full bg-navy-900 border border-navy-700 rounded px-2.5 py-1.5 text-slate-200 font-mono"
            placeholder="e.g. req-abc-123"
          />
        </div>

        <button
          type="submit"
          disabled={transferMutation.isPending}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded font-semibold transition disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          {transferMutation.isPending ? "Submitting..." : "Send Transfer"}
        </button>
      </form>

      {/* Transaction Table */}
      <div className="overflow-x-auto rounded-lg border border-navy-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-navy-950 text-slate-400 font-mono uppercase text-[10px] border-b border-navy-800">
            <tr>
              <th className="py-2 px-3">Transaction ID</th>
              <th className="py-2 px-3">Route (From → To)</th>
              <th className="py-2 px-3">Amount</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Idempotency Key</th>
              <th className="py-2 px-3 text-right">Journal Audit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-800/60 font-mono">
            {transactions.slice(0, 15).map((t) => (
              <tr key={t.id} className="hover:bg-navy-800/30 transition">
                <td className="py-2 px-3 font-semibold text-slate-300">
                  {t.id.substring(0, 8)}...
                </td>
                <td className="py-2 px-3 text-slate-400 flex items-center gap-1">
                  <span>{accountMap.get(t.source_account_id) || "ACC-SRC"}</span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                  <span className="text-slate-200 font-medium">{accountMap.get(t.destination_account_id) || "ACC-DST"}</span>
                </td>
                <td className="py-2 px-3 text-emerald-400 font-bold">
                  Rp {parseFloat(t.amount).toLocaleString("id-ID")}
                </td>
                <td className="py-2 px-3">{getStatusBadge(t.status)}</td>
                <td className="py-2 px-3 text-[11px] text-slate-400 truncate max-w-[140px]">
                  {t.idempotency_key}
                </td>
                <td className="py-2 px-3 text-right">
                  <button
                    onClick={() => setSelectedTx(t)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-navy-800 hover:bg-navy-700 text-cyan-300 border border-navy-600 rounded text-[10px] transition"
                  >
                    View Timeline
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Transaction Journal Timeline Modal */}
      {selectedTx && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-navy-900 border border-navy-700 rounded-xl p-5 max-w-lg w-full space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-navy-800 pb-2">
              <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-cyan-400" />
                Immutable Journal Audit Trail
              </h3>
              <button
                onClick={() => setSelectedTx(null)}
                className="text-slate-400 hover:text-white text-xs font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-1 bg-navy-950 p-2.5 rounded font-mono border border-navy-800">
              <div>Tx ID: <span className="text-cyan-400">{selectedTx.id}</span></div>
              <div>Idempotency Key: <span className="text-amber-400">{selectedTx.idempotency_key}</span></div>
              <div>Amount: <span className="text-emerald-400">Rp {parseFloat(selectedTx.amount).toLocaleString("id-ID")}</span></div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {journal.map((j) => (
                <div key={j.id} className="p-2.5 bg-navy-950/80 border border-navy-800 rounded text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-cyan-300 text-[11px] font-mono">{j.event_type}</span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(j.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono">
                    State: <span className="text-amber-400">{j.previous_state || "INIT"}</span> → <span className="text-emerald-400">{j.new_state}</span>
                  </div>
                  {j.metadata && Object.keys(j.metadata).length > 0 && (
                    <div className="text-[10px] text-slate-400 bg-navy-900/60 p-1.5 rounded font-mono break-all">
                      {JSON.stringify(j.metadata)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
