"use client";

import { Button } from "@/components/ui/button";

type ConnectConfirmDialogProps = {
  open: boolean;
  portalLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * H2-C — in-app confirmation before a taxrocket-connect:// deep link is
 * fired at the desktop agent. The browser shows its own external-protocol
 * prompt as well; this dialog makes the hand-off explicit inside TaxRocket
 * first, so a stray click never launches the agent unasked.
 */
export function ConnectConfirmDialog({
  open,
  portalLabel,
  onConfirm,
  onCancel,
}: ConnectConfirmDialogProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-confirm-title"
    >
      <div className="w-full max-w-sm space-y-4 rounded-xl border bg-background p-6 shadow-lg">
        <h2
          id="connect-confirm-title"
          className="text-base font-semibold text-foreground"
        >
          Open Desktop Agent?
        </h2>
        <p className="text-sm text-muted-foreground">
          TaxRocket will hand over to the desktop agent on this computer to
          continue securely with {portalLabel}. You stay in control of every
          OTP, CAPTCHA, and PIN.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={onConfirm}>
            Open Agent
          </Button>
        </div>
      </div>
    </div>
  );
}
