"use client";

import "./globals.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchInterval: 2000, // Real-time 2s polling
            refetchOnWindowFocus: true,
          },
        },
      })
  );

  return (
    <html lang="en">
      <head>
        <title>SaaS Business Continuity & Transaction Reliability Lab</title>
        <meta
          name="description"
          content="Production-grade distributed transaction reliability and disaster recovery lab."
        />
      </head>
      <body className="min-h-screen bg-navy-950 text-slate-100 antialiased">
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </body>
    </html>
  );
}
