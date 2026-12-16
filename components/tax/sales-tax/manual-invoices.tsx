"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";

import {
  removeSalesTaxManualInvoiceAction,
  saveSalesTaxManualInvoiceAction,
  type SalesTaxInvoiceState,
  type SalesTaxManualRow,
} from "@/app/actions/sales-tax";
import { Button } from "@/components/ui/button";
import {
  addMonthsIso,
  firstDayOfMonth,
  lastDayOfMonth,
} from "@/lib/sales-tax/dates";
import {
  computeEleventhScheduleWithholding,
  ELEVENTH_SCHEDULE_CATEGORIES,
  type EleventhScheduleCategory,
} from "@/lib/sales-tax/compliance";
import {
  assessEInvoice72HourWindow,
  parseFbrDigitalInvoicesJson,
} from "@/lib/sales-tax/einvoice";
import {
  emptyManualInvoice,
  isNote,
  manualOptions,
  needsReference,
  partyWord,
  rateChoices,
  rateLabel,
  suggestTax,
  treatmentOf,
  validateManualInvoice,
  type ManualInvoice,
  type ManualKind,
} from "@/lib/sales-tax/manual-invoices";
import { formatRupees, toPaisa } from "@/lib/sales-tax/money";

const fieldClass =
  "h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none transition-colors focus:border-amanah focus:ring-2 focus:ring-amanah/20";

function Field({
  label,
  hint,
  required,
  missing,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  /** A starred box left empty after the person tried to save. */
  missing?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`block space-y-1 text-sm font-medium text-foreground ${
        missing ? "[&_input]:border-red-500 [&_select]:border-red-500" : ""
      }`}
    >
      <span className="block">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-red-700">
            *
          </span>
        )}
      </span>
      {children}
      {missing ? (
        <span className="block text-xs font-normal text-red-700">
          This box is needed.
        </span>
      ) : (
        hint && (
          <span className="block text-xs font-normal text-muted-foreground">
            {hint}
          </span>
        )
      )}
    </label>
  );
}

/** The boxes an invoice cannot be saved without; the same rules as the server and the checks. */
function requiredFields(entry: ManualInvoice): Array<keyof ManualInvoice> {
  const keys: Array<keyof ManualInvoice> = [
    "partyType",
    "originProvince",
    "destinationProvince",
    "documentType",
    "documentNo",
    "documentDate",
    "tradeType",
    "rate",
    "value",
  ];
  if (entry.partyType === "Registered") keys.push("partyRegistrationNo");
  if (isNote(entry.documentType)) keys.push("invoiceRefNo", "reason");
  return keys;
}

/**
 * Invoices typed in by hand, next to the Excel upload of the same step. Each
 * one becomes a row of the same sheet the file is read into, so the checks and
 * the return figures treat them exactly like uploaded invoices.
 */
export function ManualInvoices({
  filingId,
  kind,
  rows,
  period,
  onInvoices,
  onError,
  onDirtyChange,
}: {
  filingId: string;
  kind: ManualKind;
  rows: SalesTaxManualRow[];
  period: { year: number; month: number };
  onInvoices: (next: SalesTaxInvoiceState) => void;
  onError: (message: string | null) => void;
  /** Tells the wizard whether the open form holds typed values that are not saved yet. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const word = partyWord(kind);
  const partyLabel = word === "buyer" ? "Buyer" : "Seller";
  const options = useMemo(() => manualOptions(kind), [kind]);

  const [open, setOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [entry, setEntry] = useState<ManualInvoice>(() =>
    emptyManualInvoice(kind),
  );
  const [salesTaxTyped, setSalesTaxTyped] = useState(false);
  const [furtherTyped, setFurtherTyped] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [furtherExempt, setFurtherExempt] = useState(false);
  const [stwhCategory, setStwhCategory] = useState<EleventhScheduleCategory>(
    kind === "SALES" ? "ecommerce_cod_or_digital" : "active_registered_general",
  );
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonImportText, setJsonImportText] = useState("");
  const [jsonImportStatus, setJsonImportStatus] = useState<string | null>(null);
  const [jsonImportNotice, setJsonImportNotice] = useState<{
    message: string;
    warn: boolean;
  } | null>(null);
  const [formError, setFormErrorState] = useState<string | null>(null);
  const [formErrorTick, setFormErrorTick] = useState(0);
  const formErrorRef = useRef<HTMLParagraphElement | null>(null);
  const setFormError = useCallback((next: string | null) => {
    setFormErrorState(next);
    if (next) setFormErrorTick((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!formError || formErrorTick === 0) return;
    const raf = requestAnimationFrame(() => {
      formErrorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [formError, formErrorTick]);
  const [busy, setBusy] = useState(false);
  const [showRequired, setShowRequired] = useState(false);
  // What the form held when it was opened, to tell typed-but-unsaved values from an untouched form.
  const initialEntry = useRef<string>(JSON.stringify(entry));
  const dirty = open && JSON.stringify(entry) !== initialEntry.current;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const required = new Set<string>(requiredFields(entry));
  const isMissing = (key: keyof ManualInvoice) =>
    showRequired && required.has(key) && (entry[key] ?? "").trim() === "";

  const treatment = treatmentOf(entry.tradeType);
  const rates = rateChoices(kind, entry.tradeType, period);
  const askReference = needsReference(entry.tradeType);
  const askFixed = treatment === "third_schedule";
  const note = isNote(entry.documentType);

  /** Applies a change and refills the tax boxes the person has not typed in. */
  function update(patch: Partial<ManualInvoice>, exemptOverride?: boolean) {
    const isExempt = exemptOverride ?? furtherExempt;
    setEntry((current) => {
      let next = { ...current, ...patch };
      if ("tradeType" in patch) {
        const choices = rateChoices(kind, next.tradeType, period);
        if (!choices.includes(next.rate))
          next = { ...next, rate: choices.length === 1 ? choices[0] : "" };
        if (!needsReference(next.tradeType) && !showMore) {
          next = { ...next, exemptionSroNo: "", exemptionItemSrNo: "" };
        }
      }
      // A tax box the person is typing in, or has typed in, is left alone.
      const suggested = suggestTax(kind, next, period, {
        furtherTaxExempt: isExempt,
      });
      if (!salesTaxTyped && !("salesTax" in patch))
        next = { ...next, salesTax: suggested.salesTax };
      if (!furtherTyped && !("furtherTax" in patch))
        next = { ...next, furtherTax: suggested.furtherTax };
      return next;
    });
    setFormError(null);
  }

  function openNew(carry?: ManualInvoice) {
    const fresh = emptyManualInvoice(kind);
    const next = carry
      ? {
          ...fresh,
          originProvince: carry.originProvince,
          destinationProvince: carry.destinationProvince,
          documentType: carry.documentType,
          tradeType: carry.tradeType,
          rate: carry.rate,
        }
      : fresh;
    const choices = rateChoices(kind, next.tradeType, period);
    const start = {
      ...next,
      rate: choices.length === 1 ? choices[0] : next.rate,
    };
    initialEntry.current = JSON.stringify(start);
    setEntry(start);
    setShowRequired(false);
    setEditingIndex(null);
    setSalesTaxTyped(false);
    setFurtherTyped(false);
    setFurtherExempt(false);
    setShowMore(false);
    setJsonImportNotice(null);
    setFormError(null);
    setOpen(true);
  }

  function openEdit(row: SalesTaxManualRow) {
    initialEntry.current = JSON.stringify(row.invoice);
    setShowRequired(false);
    setEntry(row.invoice);
    setEditingIndex(row.index);
    // The stored tax is what the person confirmed; do not overwrite it.
    setSalesTaxTyped(true);
    setFurtherTyped(true);
    setShowMore(
      row.invoice.withheld !== "" ||
        (!needsReference(row.invoice.tradeType) &&
          (row.invoice.exemptionSroNo !== "" ||
            row.invoice.exemptionItemSrNo !== "")) ||
        (treatmentOf(row.invoice.tradeType) !== "third_schedule" &&
          row.invoice.fixedValue !== ""),
    );
    setJsonImportNotice(null);
    setFormError(null);
    onError(null);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setEditingIndex(null);
    setJsonImportNotice(null);
    setFormError(null);
  }

  async function save(andAnother: boolean) {
    if (busy) return;
    // Starred boxes that are still empty are stopped here, before anything is sent.
    const blanks = requiredFields(entry).filter(
      (key) => (entry[key] ?? "").trim() === "",
    );
    if (blanks.length > 0) {
      setShowRequired(true);
      setFormError(
        `Fill in the boxes marked with * before you save (${blanks.length} still empty).`,
      );
      return;
    }
    const checked = validateManualInvoice(kind, entry, period);
    if (checked.ok === false) {
      setFormError(checked.error);
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const result = await saveSalesTaxManualInvoiceAction({
        filingId,
        kind,
        index: editingIndex,
        invoice: checked.value,
      });
      if (result.success === false) {
        setFormError(result.error);
        return;
      }
      onInvoices(result.invoices);
      if (andAnother) openNew(checked.value);
      else close();
    } catch {
      setFormError(
        "Could not save this invoice. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: SalesTaxManualRow) {
    if (busy) return;
    if (!window.confirm("Remove this invoice?")) return;
    setBusy(true);
    onError(null);
    try {
      const result = await removeSalesTaxManualInvoiceAction(
        filingId,
        kind,
        row.index,
      );
      if (result.success === false) {
        onError(result.error);
        return;
      }
      onInvoices(result.invoices);
      if (editingIndex !== null) close();
    } catch {
      onError("Could not remove this invoice. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const referenceFields = (
    <>
      <Field label="SRO or schedule number">
        <select
          className={fieldClass}
          value={entry.exemptionSroNo}
          onChange={(event) => update({ exemptionSroNo: event.target.value })}
        >
          <option value="">None</option>
          {options.sroNumbers.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Item serial number">
        <input
          className={fieldClass}
          list={`item-serials-${kind}`}
          value={entry.exemptionItemSrNo}
          onChange={(event) =>
            update({ exemptionItemSrNo: event.target.value })
          }
          placeholder="Pick from the list"
          maxLength={30}
        />
        <datalist id={`item-serials-${kind}`}>
          {options.itemSerials.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
      </Field>
    </>
  );

  const fixedField = (
    <Field
      label="Fixed or retail value (Rs)"
      hint={
        askFixed
          ? "Third Schedule goods are taxed on the retail price."
          : undefined
      }
    >
      <input
        className={fieldClass}
        inputMode="decimal"
        value={entry.fixedValue}
        onChange={(event) => update({ fixedValue: event.target.value })}
        placeholder="0.00"
      />
    </Field>
  );

  return (
    <section
      aria-label="Invoices typed in by hand"
      data-testid={`manual-${kind.toLowerCase()}`}
      className="space-y-4 rounded-2xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-foreground">
            Type invoices in by hand
            {rows.length > 0 && (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({rows.length} typed in)
              </span>
            )}
          </h3>
          <p className="text-xs text-muted-foreground">
            {kind === "SALES"
              ? "Add individual sales invoices directly or paste FBR Digital Invoice JSON."
              : "Add individual purchase invoices directly if not in your Excel file."}
          </p>
        </div>
        {!open && (
          <div className="flex flex-wrap gap-2">
            {kind === "SALES" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowJsonImport((v) => !v);
                  setJsonImportStatus(null);
                }}
              >
                Import Digital Invoice JSON (S.R.O. 709)
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => openNew()}
            >
              <Plus className="h-3.5 w-3.5" />
              {rows.length > 0 ? "Add another invoice" : "Add an invoice"}
            </Button>
          </div>
        )}
      </div>

      {kind === "SALES" && showJsonImport && !open && (
        <div className="space-y-3 rounded-xl border bg-background p-3.5 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              Paste FBR Digital Invoice JSON (PRAL / S.R.O. 709(I)/2025)
            </p>
            <p className="text-muted-foreground">
              Loads the first line item into the invoice form and checks the STGO 01/2026 72-hour edit window.
            </p>
          </div>
          <textarea
            value={jsonImportText}
            onChange={(e) => setJsonImportText(e.target.value)}
            rows={4}
            placeholder='{"invoiceNumber":"INV-1","invoiceDate":"2026-08-12","irn":"IRN-2026-001","buyerRegistrationType":"Registered","buyerNTNCNIC":"1234567","items":[{"rate":18,"valueSalesExcludingST":10000,"salesTaxApplicable":1800}]}'
            className="w-full rounded-lg border bg-card p-2 font-mono text-xs outline-none focus:border-amanah"
          />
          {jsonImportStatus && (
            <p className="text-foreground">{jsonImportStatus}</p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const parsed = parseFbrDigitalInvoicesJson(jsonImportText);
                if (parsed.ok === false) {
                  setJsonImportStatus(parsed.error);
                  return;
                }
                const first = parsed.rows[0];
                const windowCheck = first.issuedAtIso
                  ? assessEInvoice72HourWindow(first.issuedAtIso)
                  : null;
                const mapped: ManualInvoice = {
                  partyType: first.buyerType,
                  partyRegistrationNo: first.buyerRegistrationNo,
                  partyName: first.buyerName,
                  originProvince: first.originProvince,
                  destinationProvince: first.destinationProvince,
                  documentType: first.documentType,
                  documentNo: first.documentNo,
                  documentDate: first.documentDate,
                  tradeType: first.saleType,
                  rate: first.rate,
                  value: first.valueRupees,
                  salesTax: first.salesTaxRupees,
                  furtherTax: first.furtherTaxRupees,
                  fixedValue: first.fixedValueRupees,
                  withheld: first.withheldRupees,
                  exemptionSroNo: first.exemptionSroNo,
                  exemptionItemSrNo: first.exemptionItemSrNo,
                  invoiceRefNo: first.invoiceRefNo,
                  reason: first.reason,
                };
                initialEntry.current = JSON.stringify(emptyManualInvoice(kind));
                setEntry(mapped);
                setSalesTaxTyped(true);
                setFurtherTyped(true);
                setEditingIndex(null);
                setShowMore(Number(first.withheldRupees) > 0);
                const extraItemsNote =
                  parsed.rows.length > 1
                    ? ` JSON contained ${parsed.rows.length} items — only the first (${first.documentNo}) was loaded; save and add remaining items separately.`
                    : "";
                const statusMsg = `Loaded ${first.documentNo}${first.irn ? ` (IRN: ${first.irn})` : ""}${windowCheck ? ` · ${windowCheck.message}` : ""}.${extraItemsNote}`;
                setJsonImportStatus(statusMsg);
                setJsonImportNotice({
                  message: statusMsg,
                  warn: Boolean(
                    (windowCheck && !windowCheck.within72Hours) ||
                      parsed.rows.length > 1,
                  ),
                });
                setShowJsonImport(false);
                setOpen(true);
              }}
            >
              Load into invoice form
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowJsonImport(false)}
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[26rem] text-left text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Row</th>
                <th className="px-3 py-2 font-medium">
                  {partyLabel} and invoice
                </th>
                <th className="px-3 py-2 text-right font-medium">Value</th>
                <th className="px-3 py-2 text-right font-medium">Sales tax</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const value = toPaisa(row.invoice.value);
                const tax = toPaisa(row.invoice.salesTax);
                return (
                  <tr key={row.index} className="border-t">
                    <td className="px-3 py-2 text-muted-foreground">
                      {row.sourceRow}
                    </td>
                    <td className="px-3 py-2">
                      <span className="block font-medium text-foreground">
                        {row.invoice.partyName ||
                          row.invoice.partyRegistrationNo ||
                          row.invoice.partyType}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {row.invoice.documentNo} · {row.invoice.documentDate}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {value === null ? "" : formatRupees(value)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {tax === null ? "" : formatRupees(tax)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 gap-1 px-2"
                          disabled={busy}
                          onClick={() => openEdit(row)}
                          aria-label={`Edit invoice ${row.invoice.documentNo}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 gap-1 px-2 text-red-700"
                          disabled={busy}
                          onClick={() => remove(row)}
                          aria-label={`Remove invoice ${row.invoice.documentNo}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {open && (
        <div className="space-y-4 rounded-xl border bg-background p-4">
          <p className="text-sm font-semibold text-foreground">
            {editingIndex === null ? "New invoice" : "Change this invoice"}
          </p>
          {jsonImportNotice && (
            <p
              className={`rounded-lg border px-3 py-2 text-xs ${
                jsonImportNotice.warn
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900"
              }`}
            >
              {jsonImportNotice.message}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={`${partyLabel} type`}
              required
              missing={isMissing("partyType")}
            >
              <select
                className={fieldClass}
                value={entry.partyType}
                onChange={(event) => update({ partyType: event.target.value })}
              >
                <option value="">Choose…</option>
                {options.partyTypes.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={`${partyLabel} registration no. (STRN, NTN or CNIC)`}
              required={required.has("partyRegistrationNo")}
              missing={isMissing("partyRegistrationNo")}
            >
              <input
                className={fieldClass}
                value={entry.partyRegistrationNo}
                onChange={(event) =>
                  update({ partyRegistrationNo: event.target.value })
                }
                inputMode="numeric"
                maxLength={30}
              />
            </Field>
            <Field label={`${partyLabel} name`}>
              <input
                className={fieldClass}
                value={entry.partyName}
                onChange={(event) => update({ partyName: event.target.value })}
                maxLength={120}
              />
            </Field>
            <Field
              label="Invoice type"
              required
              missing={isMissing("documentType")}
            >
              <select
                className={fieldClass}
                value={entry.documentType}
                onChange={(event) =>
                  update({ documentType: event.target.value })
                }
              >
                {options.documentTypes.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Invoice number"
              required
              missing={isMissing("documentNo")}
            >
              <input
                className={fieldClass}
                value={entry.documentNo}
                onChange={(event) => update({ documentNo: event.target.value })}
                maxLength={50}
              />
            </Field>
            <Field
              label="Invoice date"
              hint={
                kind === "PURCHASES"
                  ? "Current month, or up to 6 earlier months if not claimed before (section 7(1))."
                  : undefined
              }
              required
              missing={isMissing("documentDate")}
            >
              <input
                type="date"
                className={fieldClass}
                value={entry.documentDate}
                min={
                  kind === "PURCHASES"
                    ? addMonthsIso(firstDayOfMonth(period), -6)
                    : firstDayOfMonth(period)
                }
                max={lastDayOfMonth(period)}
                onChange={(event) =>
                  update({ documentDate: event.target.value })
                }
              />
            </Field>
            <Field
              label="Supply starts from"
              required
              missing={isMissing("originProvince")}
            >
              <select
                className={fieldClass}
                value={entry.originProvince}
                onChange={(event) =>
                  update({ originProvince: event.target.value })
                }
              >
                <option value="">Choose…</option>
                {options.provinces.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Supply goes to"
              required
              missing={isMissing("destinationProvince")}
            >
              <select
                className={fieldClass}
                value={entry.destinationProvince}
                onChange={(event) =>
                  update({ destinationProvince: event.target.value })
                }
              >
                <option value="">Choose…</option>
                {options.provinces.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={kind === "SALES" ? "Sale type" : "Purchase type"}
              required
              missing={isMissing("tradeType")}
            >
              <select
                className={fieldClass}
                value={entry.tradeType}
                onChange={(event) => update({ tradeType: event.target.value })}
              >
                {options.tradeTypes.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Rate" required missing={isMissing("rate")}>
              <select
                className={fieldClass}
                value={entry.rate}
                onChange={(event) => update({ rate: event.target.value })}
              >
                {rates.length !== 1 && <option value="">Choose…</option>}
                {rates.map((value) => (
                  <option key={value} value={value}>
                    {rateLabel(value)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Value excluding sales tax (Rs)"
              required
              missing={isMissing("value")}
            >
              <input
                className={fieldClass}
                inputMode="decimal"
                value={entry.value}
                onChange={(event) => update({ value: event.target.value })}
                placeholder="0.00"
              />
            </Field>
            <Field
              label="Sales tax (Rs)"
              hint="Filled in from the rate; change it if your invoice shows a different amount."
            >
              <input
                className={fieldClass}
                inputMode="decimal"
                value={entry.salesTax}
                onChange={(event) => {
                  setSalesTaxTyped(true);
                  update({ salesTax: event.target.value });
                }}
                placeholder="0.00"
              />
            </Field>
            {kind === "SALES" && (
              <div className="space-y-1.5">
                <Field
                  label="Further tax (Rs)"
                  hint="4% applies to sales to unregistered buyers unless exempt under S.R.O. 648(I)/2013."
                >
                  <input
                    className={fieldClass}
                    inputMode="decimal"
                    value={entry.furtherTax}
                    onChange={(event) => {
                      setFurtherTyped(true);
                      update({ furtherTax: event.target.value });
                    }}
                    placeholder="0.00"
                  />
                </Field>
                {(entry.partyType === "Unregistered" ||
                  entry.partyType === "Unregistered Distributor" ||
                  entry.partyType === "Retail Consumer") && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={furtherExempt}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setFurtherExempt(checked);
                        setFurtherTyped(false);
                        update(
                          checked ? { furtherTax: "0.00" } : {},
                          checked,
                        );
                      }}
                      className="h-3.5 w-3.5 accent-[#094b30]"
                    />
                    Exempt from 4% Further Tax (S.R.O. 648(I)/2013 / 3rd Schedule / End Consumer)
                  </label>
                )}
              </div>
            )}
            {askFixed && fixedField}
            {askReference && referenceFields}
            {note && (
              <>
                <Field
                  label="Original invoice number"
                  required
                  missing={isMissing("invoiceRefNo")}
                >
                  <input
                    className={fieldClass}
                    value={entry.invoiceRefNo}
                    onChange={(event) =>
                      update({ invoiceRefNo: event.target.value })
                    }
                    maxLength={50}
                  />
                </Field>
                <Field label="Reason" required missing={isMissing("reason")}>
                  <select
                    className={fieldClass}
                    value={entry.reason}
                    onChange={(event) => update({ reason: event.target.value })}
                  >
                    <option value="">Choose…</option>
                    {options.reasons.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
          </div>

          <div>
            <button
              type="button"
              className="text-sm font-medium text-amanah underline-offset-2 hover:underline"
              onClick={() => setShowMore((value) => !value)}
              aria-expanded={showMore}
            >
              {showMore ? "Hide more details" : "More details"}
            </button>
            {showMore && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Field label="Tax withheld (Rs)">
                    <input
                      className={fieldClass}
                      inputMode="decimal"
                      value={entry.withheld}
                      onChange={(event) =>
                        update({ withheld: event.target.value })
                      }
                      placeholder="0.00"
                    />
                  </Field>
                  <div className="flex gap-1.5">
                    <select
                      value={stwhCategory}
                      onChange={(e) =>
                        setStwhCategory(e.target.value as EleventhScheduleCategory)
                      }
                      aria-label="Eleventh Schedule category"
                      className="h-8 w-full rounded border bg-background px-2 text-xs"
                    >
                      {ELEVENTH_SCHEDULE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 shrink-0 text-xs"
                      onClick={() => {
                        const grossPaisa = toPaisa(entry.value) ?? 0;
                        const taxPaisa = toPaisa(entry.salesTax) ?? 0;
                        const calc = computeEleventhScheduleWithholding({
                          category: stwhCategory,
                          grossValuePaisa: grossPaisa,
                          salesTaxPaisa: taxPaisa,
                        });
                        update({
                          withheld: `${Math.floor(calc.withheldPaisa / 100)}.${String(calc.withheldPaisa % 100).padStart(2, "0")}`,
                        });
                      }}
                    >
                      Apply rate
                    </Button>
                  </div>
                </div>
                {!askFixed && fixedField}
                {!askReference && referenceFields}
                {!note && (
                  <>
                    <Field label="Original invoice number">
                      <input
                        className={fieldClass}
                        value={entry.invoiceRefNo}
                        onChange={(event) =>
                          update({ invoiceRefNo: event.target.value })
                        }
                        maxLength={50}
                      />
                    </Field>
                    <Field label="Reason">
                      <select
                        className={fieldClass}
                        value={entry.reason}
                        onChange={(event) =>
                          update({ reason: event.target.value })
                        }
                      >
                        <option value="">None</option>
                        {options.reasons.map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </>
                )}
              </div>
            )}
          </div>

          {formError && (
            <p
              ref={formErrorRef}
              role="alert"
              className="scroll-mt-24 text-sm text-red-700"
            >
              {formError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              disabled={busy}
              onClick={() => save(false)}
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save invoice
            </Button>
            {editingIndex === null && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={busy}
                onClick={() => save(true)}
              >
                Save and add another
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
