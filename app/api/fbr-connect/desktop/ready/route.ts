import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { hashToken } from "@/lib/tax/fbr-desktop";

/**
 * POST /api/fbr-connect/desktop/ready
 * Electron agent marks that user has logged into IRIS locally and agent is ready
 * Body: { deviceToken, filingDraftId? }
 *
 * Updates trustedDevice.localFbrConnectedAt and fbrConnection status
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}) as any);
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const deviceToken =
      (body as any)?.deviceToken ||
      (body as any)?.deviceAuthToken ||
      bearerToken;
    const {
      filingDraftId,
      salesTaxFilingId,
      connected,
      reason,
      fbrWindowOpen,
    } = body as any;

    if (!deviceToken) {
      return NextResponse.json(
        {
          success: false,
          ok: false,
          error: "deviceToken required (body or Bearer)",
        },
        { status: 400 },
      );
    }

    const deviceTokenHash = hashToken(deviceToken);

    const device = await prisma.trustedDevice.findUnique({
      where: { deviceTokenHash },
    });

    if (!device || device.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, error: "Invalid or inactive device" },
        { status: 401 },
      );
    }

    const isSrbDevice = device.partitionKey.startsWith("srb-portal-");
    if (isSrbDevice && connected !== false && (body as any)?.srbAuthCheckVersion !== 1) {
      return NextResponse.json(
        { success: false, ok: false, error: "Update TR Filing Agent to verify e-SRB sign-in." },
        { status: 409 },
      );
    }

    if (connected === false) {
      const quitDisconnect = reason === "agent_quit";
      const windowOpen = !quitDisconnect && Boolean(fbrWindowOpen);
      const updatedDevice = await prisma.trustedDevice.update({
        where: { id: device.id },
        data: {
          localFbrConnectedAt: null,
          lastSeenAt: quitDisconnect ? null : new Date(),
        },
      });
      try {
        const isSrbDevice = device.partitionKey.startsWith("srb-portal-");
        await prisma.fbrConnection?.updateMany?.({
          where: {
            userId: device.userId,
            status: { in: ["WAITING_FOR_AGENT", "AGENT_CONNECTED"] },
            ...(filingDraftId ? { filingDraftId } : {}),
            ...(salesTaxFilingId ? { salesTaxFilingId } : {}),
          },
          data: {
            status: "WAITING_FOR_AGENT",
            message: windowOpen
              ? isSrbDevice
                ? "e-SRB window is open. Sign in to e.srb.gos.pk in that window to continue."
                : "FBR IRIS window is open. Sign in to FBR in that window to continue."
              : isSrbDevice
                ? "e-SRB window closed or disconnected. Reconnect securely to open e.srb.gos.pk."
                : "FBR window closed or disconnected. Reconnect securely to open FBR.",
            lastHeartbeat: new Date(),
          },
        });
      } catch {
        // Optional connection cleanup must not block disconnect ack.
      }
      try {
        await prisma.taxAuditEvent?.create?.({
          data: {
            userId: device.userId,
            filingDraftId: filingDraftId || null,
            salesTaxFilingId: salesTaxFilingId || null,
            deviceId: device.id,
            eventType: windowOpen
              ? "DEVICE_FBR_WINDOW_OPEN"
              : "DEVICE_FBR_DISCONNECTED",
            eventDataJson: JSON.stringify({
              partitionKey: device.partitionKey,
              reason:
                typeof reason === "string" ? reason.slice(0, 80) : "disconnected",
              fbrWindowOpen: windowOpen,
            }),
          },
        });
      } catch {
        // Optional audit event.
      }
      return NextResponse.json({
        success: true,
        ok: true,
        connected: false,
        fbrWindowOpen: windowOpen,
        device: {
          id: updatedDevice.id,
          partitionKey: updatedDevice.partitionKey,
          localFbrConnectedAt: null,
          status: updatedDevice.status,
        },
      });
    }

    // Update device ready timestamp
    const updatedDevice = await prisma.trustedDevice.update({
      where: { id: device.id },
      data: {
        localFbrConnectedAt: new Date(),
        lastSeenAt: new Date(),
      },
    });

    // If filingDraftId or salesTaxFilingId provided, update its FbrConnection
    if (salesTaxFilingId) {
      // Sales Tax module gate — see lib/feature-flags.ts. The income-tax
      // (filingDraftId) path below is unaffected.
      if (!SALES_TAX_ENABLED) {
        return NextResponse.json(
          { success: false, ok: false, error: "Not found" },
          { status: 404 },
        );
      }
      const stFiling = await prisma.salesTaxFiling.findFirst({
        where: { id: salesTaxFilingId, userId: device.userId },
      });

      if (stFiling) {
        await prisma.fbrConnection.upsert({
          where: { salesTaxFilingId: stFiling.id },
          update: {
            status: "AGENT_CONNECTED",
            agentId: device.id,
            partitionKey: device.partitionKey,
            deviceId: device.id,
            message: `Trusted Desktop Agent connected (partition: ${device.partitionKey})`,
            lastHeartbeat: new Date(),
          },
          create: {
            salesTaxFilingId: stFiling.id,
            userId: device.userId,
            status: "AGENT_CONNECTED",
            agentId: device.id,
            partitionKey: device.partitionKey,
            deviceId: device.id,
            message: `Trusted Desktop Agent connected`,
            startedAt: new Date(),
          },
        });
      }
    } else if (filingDraftId) {
      const draft = await prisma.filingDraft.findFirst({
        where: { id: filingDraftId, userId: device.userId },
      });

      if (draft) {
        await prisma.fbrConnection.upsert({
          where: { filingDraftId: draft.id },
          update: {
            status: "AGENT_CONNECTED",
            agentId: device.id,
            partitionKey: device.partitionKey,
            deviceId: device.id,
            message: `Trusted Desktop Agent connected (partition: ${device.partitionKey})`,
            lastHeartbeat: new Date(),
          },
          create: {
            filingDraftId: draft.id,
            userId: device.userId,
            status: "AGENT_CONNECTED",
            agentId: device.id,
            partitionKey: device.partitionKey,
            deviceId: device.id,
            message: `Trusted Desktop Agent connected`,
            startedAt: new Date(),
          },
        });
      }
    } else {
      // Update waiting connections scoped to this device's portal (SRB vs FBR)
      const isSrbDevice = device.partitionKey.startsWith("srb-portal-");
      await prisma.fbrConnection.updateMany({
        where: {
          userId: device.userId,
          status: { in: ["WAITING_FOR_AGENT", "NOT_STARTED"] },
          ...(isSrbDevice
            ? { salesTaxFiling: { authority: "SRB" } }
            : { NOT: { salesTaxFiling: { authority: "SRB" } } }),
        },
        data: {
          status: "AGENT_CONNECTED",
          agentId: device.id,
          partitionKey: device.partitionKey,
          deviceId: device.id,
          message: isSrbDevice
            ? "Trusted Desktop Agent connected to e-SRB"
            : "Trusted Desktop Agent connected",
          lastHeartbeat: new Date(),
        },
      });
    }

    await prisma.taxAuditEvent.create({
      data: {
        userId: device.userId,
        filingDraftId: filingDraftId || null,
        salesTaxFilingId: salesTaxFilingId || null,
        deviceId: device.id,
        eventType: "DEVICE_READY",
        eventDataJson: JSON.stringify({
          partitionKey: device.partitionKey,
          filingDraftId,
          salesTaxFilingId,
          ...(isSrbDevice ? { srbAuthCheckVersion: 1 } : {}),
        }),
      },
    });

    return NextResponse.json({
      success: true,
      ok: true,
      device: {
        id: updatedDevice.id,
        partitionKey: updatedDevice.partitionKey,
        localFbrConnectedAt: updatedDevice.localFbrConnectedAt?.toISOString(),
        status: updatedDevice.status,
      },
    });
  } catch (error) {
    console.error("Error marking device ready:", error);
    return NextResponse.json(
      { success: false, error: "Failed to mark ready" },
      { status: 500 },
    );
  }
}
