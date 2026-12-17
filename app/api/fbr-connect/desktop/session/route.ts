import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { formatPeriod } from "@/lib/sales-tax/profile";
import { loadSalesTaxFbrContext } from "@/lib/sales-tax/fbr-server-loader";
import { loadSalesTaxSrbContext } from "@/lib/sales-tax/srb/server-loader";
import {
  generateLaunchToken,
  generatePartitionKey,
  generateSrbPartitionKey,
  hashToken,
  buildDesktopSessionConfig,
  buildSrbDesktopSessionConfig,
  chooseDesktopAccountReference,
} from "@/lib/tax/fbr-desktop";
import { issueConnectNonce } from "@/lib/tax/connect-nonce";

/**
 * POST /api/fbr-connect/desktop/session
 * Creates a short-lived launch token for Electron desktop agent
 * Body: { filingDraftId } OR { salesTaxFilingId }
 *
 * Returns: { launchToken, partitionKey, deepLink, localhostUrl, expiresAt }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const email = session?.user?.email;
    if (!email) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, cnic: true, ntn: true },
    });
    if (!user) {
      return NextResponse.json(
        { success: false, error: "User not found" },
        { status: 404 },
      );
    }

    const body = await req.json().catch(() => ({}) as any);
    const { filingDraftId, salesTaxFilingId } = body || {};

    if (!filingDraftId && !salesTaxFilingId) {
      return NextResponse.json(
        { success: false, error: "filingDraftId or salesTaxFilingId required" },
        { status: 400 },
      );
    }

    // Generate launch token and partition key
    const launchToken = generateLaunchToken();
    const partitionKey = generatePartitionKey(user.id);
    const deviceTokenHash = hashToken(launchToken);

    if (salesTaxFilingId) {
      // Sales Tax module gate — see lib/feature-flags.ts. Only the sales-tax
      // branch is refused; the income-tax (filingDraftId) path is unaffected.
      if (!SALES_TAX_ENABLED) {
        return NextResponse.json(
          { success: false, error: "Not found" },
          { status: 404 },
        );
      }
      const filingHead = await prisma.salesTaxFiling.findFirst({
        where: { id: String(salesTaxFilingId), userId: user.id },
        select: { id: true, authority: true },
      });
      if (!filingHead) {
        return NextResponse.json(
          { success: false, error: "Sales tax filing not found" },
          { status: 404 },
        );
      }

      if (filingHead.authority === "SRB") {
        const srbCtx = await loadSalesTaxSrbContext(user.id, filingHead.id);
        if (!srbCtx) {
          return NextResponse.json(
            { success: false, error: "SRB filing not found" },
            { status: 404 },
          );
        }
        if (!srbCtx.readiness.ready) {
          return NextResponse.json(
            {
              success: false,
              error:
                srbCtx.readiness.blockers[0] ||
                "Approve this SRB return before connecting e-SRB.",
            },
            { status: 400 },
          );
        }
        const srbPartitionKey = generateSrbPartitionKey(user.id);
        const srbAccountRef =
          srbCtx.business.registrationNo || user.ntn || user.cnic || "";
        const { nonce: srbNonce } = issueConnectNonce("srb");
        const srbConfig = buildSrbDesktopSessionConfig({
          launchToken,
          partitionKey: srbPartitionKey,
          deviceTokenHash,
          accountReference: srbAccountRef,
          nonce: srbNonce,
        });
        const existingSrbDev = await prisma.trustedDevice.findUnique({
          where: { partitionKey: srbPartitionKey },
        });
        if (existingSrbDev && existingSrbDev.userId !== user.id) {
          return NextResponse.json(
            { success: false, error: "Device partition ownership mismatch" },
            { status: 409 },
          );
        }
        const srbDevice = await prisma.trustedDevice.upsert({
          where: { partitionKey: srbPartitionKey },
          update: {
            deviceTokenHash,
            status: "PENDING",
            createdAt: new Date(),
            localFbrConnectedAt: null,
            lastSeenAt: new Date(),
          },
          create: {
            userId: user.id,
            deviceName: `Desktop-SRB-${new Date().toISOString().slice(0, 10)}`,
            deviceTokenHash,
            partitionKey: srbPartitionKey,
            status: "PENDING",
            lastSeenAt: new Date(),
          },
        });
        await prisma.taxAuditEvent.create({
          data: {
            userId: user.id,
            salesTaxFilingId: srbCtx.filing.id,
            deviceId: srbDevice.id,
            eventType: "DESKTOP_SESSION_CREATED",
            eventDataJson: JSON.stringify({
              jobScope: "SALES_TAX",
              authority: "SRB",
              partitionKey: srbPartitionKey,
              packetFingerprint: srbCtx.fingerprint,
              expiresAt: srbConfig.expiresAt,
            }),
          },
        });
        return NextResponse.json({
          success: true,
          session: srbConfig,
          device: {
            id: srbDevice.id,
            partitionKey: srbDevice.partitionKey,
            status: srbDevice.status,
          },
          salesTaxFiling: {
            id: srbCtx.filing.id,
            authority: "SRB",
            periodLabel: formatPeriod(srbCtx.period),
            registrationNo: srbCtx.business.registrationNo,
          },
        });
      }

      // Never route PRA or another authority into the FBR desktop flow.
      // Income tax sessions and the explicit SRB branch above are unaffected.
      if (filingHead.authority !== "FBR") {
        return NextResponse.json(
          { success: false, error: "This authority is not supported by FBR Connect." },
          { status: 400 },
        );
      }

      const stCtx = await loadSalesTaxFbrContext(
        user.id,
        String(salesTaxFilingId),
      );
      if (!stCtx) {
        return NextResponse.json(
          { success: false, error: "Sales tax filing not found" },
          { status: 404 },
        );
      }
      if (!stCtx.readiness.ready) {
        return NextResponse.json(
          {
            success: false,
            error:
              stCtx.readiness.blockers[0] ||
              "Approve this Sales Tax return before connecting FBR.",
          },
          { status: 400 },
        );
      }

      const accountReference =
        stCtx.business.registrationNo || user.ntn || user.cnic || "";
      const { nonce } = issueConnectNonce("fbr");
      const config = buildDesktopSessionConfig({
        launchToken,
        partitionKey,
        deviceTokenHash,
        accountReference,
        nonce,
      });

      const existingDevice = await prisma.trustedDevice.findUnique({
        where: { partitionKey },
      });
      if (existingDevice && existingDevice.userId !== user.id) {
        return NextResponse.json(
          { success: false, error: "Device partition ownership mismatch" },
          { status: 409 },
        );
      }
      const device = await prisma.trustedDevice.upsert({
        where: { partitionKey },
        update: {
          deviceTokenHash,
          status: "PENDING",
          createdAt: new Date(),
          localFbrConnectedAt: null,
          lastSeenAt: new Date(),
        },
        create: {
          userId: user.id,
          deviceName: `Desktop-${new Date().toISOString().slice(0, 10)}`,
          deviceTokenHash,
          partitionKey,
          status: "PENDING",
          lastSeenAt: new Date(),
        },
      });

      await prisma.taxAuditEvent.create({
        data: {
          userId: user.id,
          salesTaxFilingId: stCtx.filing.id,
          deviceId: device.id,
          eventType: "DESKTOP_SESSION_CREATED",
          eventDataJson: JSON.stringify({
            jobScope: "SALES_TAX",
            partitionKey,
            packetFingerprint: stCtx.fingerprint,
            expiresAt: config.expiresAt,
          }),
        },
      });

      return NextResponse.json({
        success: true,
        session: config,
        device: {
          id: device.id,
          partitionKey: device.partitionKey,
          status: device.status,
        },
        salesTaxFiling: {
          id: stCtx.filing.id,
          periodLabel: stCtx.portalMap.periodLabel,
          registrationNo: stCtx.business.registrationNo,
        },
      });
    }

    // Income Tax FilingDraft branch
    const draft = await prisma.filingDraft.findFirst({
      where: { id: filingDraftId, userId: user.id },
      select: { id: true, taxYear: true, status: true, filerType: true },
    });

    if (!draft) {
      return NextResponse.json(
        { success: false, error: "Filing draft not found" },
        { status: 404 },
      );
    }

    const latestPacket = await prisma.filingPacket.findFirst({
      where: {
        filingDraftId: draft.id,
        userId: user.id,
        status: { not: "SUPERSEDED" },
        approvalStatus: "APPROVED",
      },
      orderBy: { version: "desc" },
    });

    if (!latestPacket) {
      return NextResponse.json(
        {
          success: false,
          error: "No approved packet found. Generate packet first.",
        },
        { status: 400 },
      );
    }

    const accountReference = chooseDesktopAccountReference({
      filerType: draft.filerType,
      cnic: user.cnic,
      ntn: user.ntn,
    });

    const { nonce } = issueConnectNonce("fbr");
    const config = buildDesktopSessionConfig({
      launchToken,
      partitionKey,
      deviceTokenHash,
      accountReference,
      nonce,
    });

    // The partition key is STABLE per user (the Electron profile holds the
    // IRIS login), and partitionKey is UNIQUE in the DB. Reconnecting must
    // therefore REUSE this user's device row instead of creating a second
    // one — a plain create throws P2002 here and surfaces in the UI as
    // "Failed to create desktop session".
    const existingDevice = await prisma.trustedDevice.findUnique({
      where: { partitionKey },
    });

    if (existingDevice && existingDevice.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: "Device partition ownership mismatch" },
        { status: 409 },
      );
    }
    const device = await prisma.trustedDevice.upsert({
      where: { partitionKey },
      update: {
        deviceTokenHash,
        status: "PENDING",
        createdAt: new Date(), // existing register endpoint's 10-minute launch clock
        localFbrConnectedAt: null, // do not inherit an old ready timestamp
        lastSeenAt: new Date(),
      },
      create: {
        userId: user.id,
        deviceName: `Desktop-${new Date().toISOString().slice(0, 10)}`,
        deviceTokenHash,
        partitionKey,
        status: "PENDING",
        lastSeenAt: new Date(),
      },
    });

    // Audit event
    await prisma.taxAuditEvent.create({
      data: {
        userId: user.id,
        filingDraftId: draft.id,
        deviceId: device.id,
        eventType: "DESKTOP_SESSION_CREATED",
        eventDataJson: JSON.stringify({
          partitionKey,
          packetVersion: latestPacket.version,
          expiresAt: config.expiresAt,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      session: config,
      device: {
        id: device.id,
        partitionKey: device.partitionKey,
        status: device.status,
      },
      packet: {
        id: latestPacket.id,
        version: latestPacket.version,
        taxYear: draft.taxYear,
      },
    });
  } catch (error) {
    console.error("Error creating desktop session:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create desktop session" },
      { status: 500 },
    );
  }
}
