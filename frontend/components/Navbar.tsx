"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchHealth, resetDemo } from "@/lib/api";
import { ShieldAlert, RefreshCw, FileText, Database, Layers, Radio, CheckCircle2, AlertTriangle } from "lucide-react";
import { useState } from "react";

export default function Navbar() {
  const queryClient = useQueryClient();
  const { data: health } = useQuery({ queryKey: ["health"], queryFn: fetchHealth });
  const [resetting, setResetting] = useState(false);

  const handleReset = async () => {
    if (confirm("Reset lab environment to clean seed state?")) {
      setResetting(true);
      try {
        await resetDemo();
        queryClient.invalidateQueries();
      } finally {
        setResetting(false);
      }
    }
  };

  const downloadReport = () => {
    window.open("/api/v1/demo/report", "_blank");
  };

  return (
    <header className="border-b border-navy-800 bg-navy-900/90 backdrop-blur sticky top-0 z-50 px-6 py-3.5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 max-w-7xl mx-auto">
        {/* Title & Badge */}
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-navy-700/60 border border-navy-600 rounded-lg text-blue-400">
            <ShieldAlert className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-100 tracking-tight">
                SaaS Business Continuity & Transaction Reliability Lab
              </h1>
              <span className="text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                PROD-GRADE SIMULATION
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Distributed Transaction Durability • Idempotency • Outbox Pattern • Automated Reconciliation
            </p>
          </div>
        </div>

        {/* System Health Indicators & Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Service Health Pills */}
          <div className="flex items-center gap-2 bg-navy-950/70 border border-navy-800 rounded-lg px-3 py-1.5 text-xs">
            <div className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-slate-300 font-medium">Postgres:</span>
              <span className={`px-1.5 py-0.2 rounded font-mono text-[10px] ${
                health?.database === "healthy" ? "bg-emerald-900/60 text-emerald-300" : "bg-red-900/60 text-red-300"
              }`}>
                {health?.database || "ONLINE"}
              </span>
            </div>
            <div className="h-3 w-px bg-navy-700 mx-1" />
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-red-400" />
              <span className="text-slate-300 font-medium">RabbitMQ:</span>
              <span className="px-1.5 py-0.2 rounded font-mono text-[10px] bg-emerald-900/60 text-emerald-300">
                {health?.rabbitmq || "CONNECTED"}
              </span>
            </div>
            <div className="h-3 w-px bg-navy-700 mx-1" />
            <div className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-slate-300 font-medium">Workers:</span>
              <span className="px-1.5 py-0.2 rounded font-mono text-[10px] bg-emerald-900/60 text-emerald-300">
                4 THREADS
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <button
            onClick={downloadReport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-navy-800 hover:bg-navy-700 border border-navy-600 text-xs font-medium text-slate-200 rounded-lg transition"
            title="Download execution audit data report"
          >
            <FileText className="w-3.5 h-3.5 text-cyan-400" />
            Incident Report
          </button>

          <button
            onClick={handleReset}
            disabled={resetting}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-950/60 hover:bg-red-900/60 border border-red-800/80 text-xs font-medium text-red-300 rounded-lg transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${resetting ? "animate-spin" : ""}`} />
            Reset Lab
          </button>
        </div>
      </div>
    </header>
  );
}
