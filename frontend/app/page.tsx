"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchHealth, resetDemo } from "@/lib/api";
import Sidebar from "@/components/Sidebar";
import TopNavbar from "@/components/TopNavbar";
import SentinelOverview from "@/components/SentinelOverview";
import SOCIncidentCommand from "@/components/SOCIncidentCommand";
import QuadraticReconciliation from "@/components/QuadraticReconciliation";
import ChaosLabPanel from "@/components/ChaosLabPanel";
import TransactionExplorer from "@/components/TransactionExplorer";
import { Transaction } from "@/types";

export default function Home() {
  const queryClient = useQueryClient();
  const { data: health } = useQuery({ queryKey: ["health"], queryFn: fetchHealth });

  const [activeTab, setActiveTab] = useState("overview");
  const [resetting, setResetting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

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

  return (
    <div className="min-h-screen bg-[#090A0E] text-[#EDEDED] flex">
      {/* 1. Left Navigation Sidebar matching Sentinel AI design */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} health={health} />

      {/* 2. Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <TopNavbar
          health={health}
          onReset={handleReset}
          resetting={resetting}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
        />

        {/* Dynamic View Canvas */}
        <main className="p-6 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === "overview" && (
            <SentinelOverview
              onSelectTx={(tx) => {
                setSelectedTx(tx);
                setActiveTab("transactions");
              }}
              searchTerm={searchTerm}
            />
          )}

          {activeTab === "incident" && <SOCIncidentCommand />}

          {activeTab === "reconciliation" && <QuadraticReconciliation />}

          {activeTab === "transactions" && <TransactionExplorer />}

          {activeTab === "chaos" && <ChaosLabPanel />}
        </main>
      </div>
    </div>
  );
}
