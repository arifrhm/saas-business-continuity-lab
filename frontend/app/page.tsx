"use client";

import Navbar from "@/components/Navbar";
import ExecutiveOverview from "@/components/ExecutiveOverview";
import OneClickDemos from "@/components/OneClickDemos";
import IncidentControlCenter from "@/components/IncidentControlCenter";
import ReconciliationAudit from "@/components/ReconciliationAudit";
import TransactionExplorer from "@/components/TransactionExplorer";
import LiveTimeline from "@/components/LiveTimeline";

export default function Home() {
  return (
    <div className="min-h-screen bg-navy-950 pb-12">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Executive Overview */}
        <ExecutiveOverview />

        {/* Guided Scenarios: 3 One-Click Demos */}
        <OneClickDemos />

        {/* Chaos Engineering & Failure Injection Controls */}
        <IncidentControlCenter />

        {/* Financial Reconciliation & Balance Audit Engine */}
        <ReconciliationAudit />

        {/* Transaction Stream & State Transitions */}
        <TransactionExplorer />

        {/* Live Infrastructure Stream */}
        <LiveTimeline />
      </main>
    </div>
  );
}
