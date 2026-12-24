"use client";

import { Download, ExternalLink, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PraConnectReadiness } from "./pra-connect-readiness";

/** Portal-only launch; this is not a trusted-device connection or login check. */
export function PraConnectStep({ draftId, periodLabel }: { draftId: string; periodLabel: string }) {
  return <div className="space-y-5">
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2"><Monitor className="h-4 w-4 text-amanah" aria-hidden="true" />Connect to PRA</span>
          <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Login status not checked</span>
        </CardTitle>
        <p className="text-xs leading-5 text-muted-foreground">Open the official PRA sign-in for your {periodLabel} return in TR Filing Agent. Sign in yourself when you have your credentials.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="grid gap-2 text-xs sm:grid-cols-3">
          <li className="rounded-lg border border-amanah/40 bg-amanah/10 px-3 py-2"><span className="font-semibold">1. Open TR Filing Agent</span><p className="mt-0.5 text-muted-foreground">Open the PRA sign-in window</p></li>
          <li className="rounded-lg border bg-muted/40 px-3 py-2"><span className="font-semibold">2. Sign in yourself</span><p className="mt-0.5 text-muted-foreground">Use the official PRA window</p></li>
          <li className="rounded-lg border bg-muted/40 px-3 py-2"><span className="font-semibold">3. Return preparation</span><p className="mt-0.5 text-muted-foreground">Automatic PRA entry is not available yet</p></li>
        </ol>
        <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
          <p className="text-xs leading-5 text-muted-foreground">Use the updated TR Filing Agent on this computer. Your browser and the agent may ask for permission before opening PRA.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5"><a href="/api/downloads/taxrocket-agent/windows"><Download className="h-3.5 w-3.5" aria-hidden="true" />Download TR Filing Agent (Windows)</a></Button>
            <Button asChild size="sm" className="gap-1.5"><a href="taxrocket-connect://pra-portal"><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />Open PRA sign-in</a></Button>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">The download is available after the updated Windows installer has been built and made available by your TaxRocket installation.</p>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">Opening the portal does not connect your return, verify sign-in or send saved information. Autofill, submission and payment are not available here.</p>
      </CardContent>
    </Card>
    <details className="rounded-xl border bg-card p-4">
      <summary className="cursor-pointer text-sm font-semibold">Local preparation details</summary>
      <div className="mt-4"><PraConnectReadiness draftId={draftId} /></div>
    </details>
  </div>;
}
