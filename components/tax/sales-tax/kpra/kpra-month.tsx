"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { WizardShellLayout } from "@/components/tax/filing/wizard-shell-layout";
import { StepHeading } from "@/components/tax/wizard-ui";
import { Button } from "@/components/ui/button";
import { BankInvoiceOverview } from "../bank-invoice-overview";
import { activeRates, capitalSchedule, supplierPayments, type CapitalAsset, invoiceTax, latePaymentChecks, money, paisa, withholdingCases, withholdingFor, type WithholdingCase, type InputTreatment, steps, totals, type Month } from "@/lib/sales-tax/kpra/month";
import { categoryAllowed, SRB_BANK_CATEGORIES, type SrbBankCategory } from "@/lib/sales-tax/srb/bank-intelligence";
import { invoiceColumns } from "@/lib/sales-tax/kpra/invoice-columns";
import { updateKpraMonth } from "@/app/actions/sales-tax-kpra";

type Props={priorAssets:CapitalAsset[];id:string; period:string; business:{businessName:string; registrationNo:string}; month:Month; version:string};
const field="block w-full rounded-lg border bg-background px-3 py-2 text-sm";
function Input({label,name,type="text",required=false,initial}:{label:string;name:string;type?:string;required?:boolean;initial?:string}){
  return <label className="text-sm">{label}<input className={field} name={name} type={type} required={required} defaultValue={initial} step={type==="number"?"0.01":undefined} min={type==="number"?0:undefined}/></label>;
}
export function KpraMonth({data}:{data:Props}){
  const [month,setMonth]=useState(data.month),[version,setVersion]=useState(data.version),[step,setStep]=useState(4);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[adding,setAdding]=useState(false);
  const [tab,setTab]=useState(true),[date,setDate]=useState(data.period+"-01"),[rate,setRate]=useState("");
  const [value,setValue]=useState(""),[selected,setSelected]=useState("");
  const [inputTreatment,setInputTreatment]=useState<InputTreatment>("excluded");
  const [whCase,setWhCase]=useState<WithholdingCase>("none");
  const [chapter,setChapter]=useState("");
  const [capitalTax,setCapitalTax]=useState("");
  const [purchaseTax,setPurchaseTax]=useState("");
  const rows=month.statements.flatMap(s=>s.rows),direction=step===4?"SALES":"PURCHASE";
  const invoices=month.invoices.filter(i=>i.direction===direction),summary=totals(month);
  const rules=activeRates(date),rule=rules.find(r=>r.Entry_ID===rate);
  const previewTax=invoiceTax(rule,/^\d{1,10}(\.\d{1,2})?$/.test(value)?paisa(value):0,date);
  const paymentChecks=step===7?supplierPayments(month,data.period):[];
  const assets=step===8?[...data.priorAssets,...month.invoices.flatMap(i=>i.capital?[{id:i.id,party:i.party,number:i.number,capital:i.capital}]:[])]:[];
  const block=(index:number)=>{
    if(index===4 && !month.nilSales && !month.invoices.some(i=>i.direction==="SALES"))return "Add a sales invoice or confirm there were no sales.";
    if(index===5 && !month.nilPurchases && !month.invoices.some(i=>i.direction==="PURCHASE"))return "Add a purchase invoice or confirm there were no purchases.";
    if(index===7 && rows.some(r=>!r.category))return "Review the imported bank transactions before continuing.";
    if(index===9 && latePaymentChecks(month).some(({invoice})=>invoice.eligible>0 && invoice.inputTreatment!=="manual"))return "Review late purchase payments under Check problems.";
    if(index===9 && !month.reviewed)return "Confirm the local worksheet review before continuing.";
    return "";
  };
  function move(next:number){
    if(busy || next===step)return;
    if(adding){setError("Save or cancel the open invoice first.");return;}
    for(let index=step;index<next;index++){const reason=block(index);if(reason){setStep(index);setError(reason);return;}}
    setError("");setStep(next);window.scrollTo({top:0});
  }
  async function save(action:string, form=new FormData()){
    if(busy)return false;
    setBusy(true);setError("");form.set("action",action);
    try{const r=await updateKpraMonth(data.id,version,form);if(!r.ok){setError(r.error);return false;}
      setMonth(r.month);setVersion(r.version);return true;
    }catch{setError("Could not save. Reopen the draft and try again.");return false;}finally{setBusy(false);}
  }
  function fields(entries:Record<string,string>){const form=new FormData();for(const [k,v] of Object.entries(entries))form.set(k,v);return form;}
  async function invoiceSubmit(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=new FormData(e.currentTarget);form.set("direction",direction);if(await save("invoice",form))setAdding(false);}
  const reviewRows=month.invoices.map(i=>({direction:i.direction,number:i.number,party:i.party,date:i.date,total:((i.value+i.tax)/100).toFixed(2),linkedPaisa:String(rows.reduce((sum,r)=>sum+r.links.filter(l=>l.invoiceId===i.id).reduce((n,l)=>n+l.amount,0),0))}));
  const summaryRows=[{label:"Business",value:data.business.businessName},{label:"Registration",value:data.business.registrationNo},{label:"Authority",value:"KPRA"},{label:"Period",value:data.period},{label:"Status",value:month.reviewed?"Local worksheet reviewed":"Local draft"}];
  const figures=[["Output tax",summary.output],["Reviewed input",summary.input],["Withholding credited",summary.withholding],["Estimated payable",summary.payable],["Excess for review",summary.excess],["Withheld as agent",summary.agentTax]] as const;
  return <div className="mx-auto max-w-7xl"><header className="flex items-center justify-between"><h1 className="text-lg font-semibold">Sales tax return · {data.period}</h1><Link href="/tax/sales-tax" className="text-sm underline">All returns</Link></header>
  <WizardShellLayout showRail railItems={steps.map((label,i)=>({label,current:i===step,completed:i<step,canNavigate:!busy&&i!==step}))} summaryRows={summaryRows} blockers={error?[error]:[]} noBlockersMessage="KPRA local preparation" onRailItemClick={move}>
    <div className="space-y-5"><StepHeading eyebrow={"Step "+(step+1)} title={steps[step]} />
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {step<4 && <dl>{(step===3?summaryRows.slice(0,4):step===0?summaryRows.slice(0,2):[summaryRows[step+1]]).map(r=><div className="flex justify-between border-b py-2" key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>}
    {(step===4||step===5) && <>
      {!adding && <section className="space-y-3 rounded-xl border p-4">
        <h3 className="font-semibold">Import {step===4?"sales":"purchase"} invoices</h3>
        <p className="text-sm text-muted-foreground">Use one row per invoice and dates in YYYY-MM-DD format. {step===4?"Enter the service entry ID. Standard tax is calculated automatically.":"Enter the tax shown on each invoice. Blank input credit is recorded as zero."}</p>
        <div className="flex flex-wrap items-center gap-4"><label className="relative cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-within:ring-2">{busy?"Saving...":"Upload CSV or XLSX"}<input aria-label="Upload invoice spreadsheet" type="file" accept=".csv,.xlsx" disabled={busy} className="absolute inset-0 w-full cursor-pointer opacity-0" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file){const form=fields({direction});form.set("file",file);void save("importInvoices",form);}}}/></label>
        <a className="text-sm underline" download={direction.toLowerCase()+"-invoices.csv"} href={"data:text/csv;charset=utf-8,"+encodeURIComponent(Object.values(invoiceColumns[direction]).join(",")+"\r\n")}>Download template</a></div>
        {step===4 && <details className="text-sm"><summary className="cursor-pointer">Service entry IDs</summary><ul className="mt-2 max-h-52 overflow-auto">{activeRates(data.period+"-01").map(r=><li key={r.Entry_ID}>{r.Entry_ID} - {r.Description}</li>)}</ul></details>}
      </section>}
      {invoices.map(i=><div key={i.id} className="flex items-center justify-between rounded-lg border p-3"><div><strong>{i.number}</strong><p className="text-sm">{i.party} · {i.date} · Rs {money(i.value+i.tax)}</p></div><button disabled={busy} onClick={()=>{if(confirm("Remove this invoice and its payment links?"))void save("remove",fields({invoiceId:i.id}));}} className="text-xs text-red-700">Remove</button></div>)}
      {!adding && <Button variant="outline" disabled={busy} onClick={()=>{setInputTreatment("excluded");setWhCase("none");setPurchaseTax("");setChapter("");setCapitalTax("");setAdding(true);setRate("");setValue("");setDate(data.period+"-01");}}>Add an invoice manually</Button>}
      {!invoices.length&&!adding && <label className="block text-sm"><input type="checkbox" checked={direction==="SALES"?month.nilSales:month.nilPurchases} disabled={busy} onChange={async e=>{const checked=e.target.checked;const key=direction==="SALES"?"nilSales":"nilPurchases";const previous=month[key];setMonth(current=>({...current,[key]:checked}));if(!await save("nil",fields({direction,confirmed:checked?"yes":"no"})))setMonth(current=>({...current,[key]:previous}));}}/> No {step===4?"sales":"purchases"} this month</label>}
      {adding && <form onSubmit={invoiceSubmit} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
        <Input label="Invoice number" name="number" required/><Input label={step===4?"Customer":"Supplier"} name="party" required/>
        <label className="text-sm">Invoice date<input name="date" type="date" className={field} required value={date} onChange={e=>{setDate(e.target.value);setRate("");}}/></label>
        <label className="text-sm">Value before tax<input name="value" type="number" min="0" step="0.01" required className={field} value={value} onChange={e=>setValue(e.target.value)}/></label>
        {step===4&&<label className="text-sm sm:col-span-2">Service and rate<select required name="rateId" className={field} value={rate} onChange={e=>setRate(e.target.value)}><option value="">Choose applicable entry</option>{rules.map(r=><option key={r.Entry_ID} value={r.Entry_ID}>{r.Entry_ID} · {r.Rate} · {r.Description.replace(/^MISSING IN V1\s*[^A-Za-z]+/,"").slice(0,100)}</option>)}</select>{rule&&<span className="text-xs text-muted-foreground">{rule.Tax_Base} · {rule.Conditions}</span>}</label>}
        {step===4 && previewTax!==null ? <label className="text-sm">Sales tax<input readOnly className={field} name="tax" value={(previewTax/100).toFixed(2)}/></label> : step===5 ? <label className="text-sm">Tax on invoice<input name="tax" type="number" min="0" step="0.01" required className={field} value={purchaseTax} onChange={e=>setPurchaseTax(e.target.value)}/></label> : <Input label="Tax on invoice" name="tax" type="number" required/>}
        {step===5 && <>
          <label className="text-sm">Withholding as buyer<select className={field} name="withholdingCase" value={whCase} onChange={e=>{const next=e.target.value as WithholdingCase;setWhCase(next);if(next==="inactive")setInputTreatment("excluded");}}>{Object.entries(withholdingCases).map(([key,[label]])=><option key={key} value={key}>{label}</option>)}</select></label>
          {whCase!=="none" && <p className="self-end text-sm">Withhold {withholdingCases[whCase][1]}% of invoice tax / Rs {money(withholdingFor(/^\d{1,10}(\.\d{1,2})?$/.test(purchaseTax)?paisa(purchaseTax):0,whCase))}</p>}
          <details className="sm:col-span-2 rounded-lg border px-3 py-2"><summary className="cursor-pointer text-sm">Supplier and purchase details</summary><div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Input name="supplierId" label="Supplier registration number (optional)"/>
            <label className="self-center text-sm"><input name="utilityBill" type="checkbox"/> Utility bill</label>
            <label className="text-sm">Capital asset<select name="capitalChapter" value={chapter} className={field} onChange={e=>{setChapter(e.target.value);if(e.target.value)setInputTreatment("excluded");}}><option value="">No capital schedule</option><option value="84">Customs chapter 84</option><option value="85">Customs chapter 85</option></select></label>
            {chapter && <><Input name="firstMonth" label="Reviewed first instalment month" type="month" required/>
              <label className="text-sm">Eligible capital tax<input name="principal" type="number" min="0.01" step="0.01" className={field} required value={capitalTax} onChange={e=>setCapitalTax(e.target.value)}/></label>
              {/^\d{1,10}(\.\d{1,2})?$/.test(capitalTax) && paisa(capitalTax)%10!==0 && <label className="text-sm">Allocate leftover paisa to instalment<select name="residualMonth" className={field} required defaultValue=""><option value="">Choose</option>{Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label>}</>}
          </div></details>
          {!chapter && <label className="text-sm">Input credit<select name="inputTreatment" className={field} value={inputTreatment} onChange={e=>setInputTreatment(e.target.value as InputTreatment)}><option value="excluded">No credit claimed</option><option value="ordinary" disabled={whCase==="inactive"}>Ordinary eligible purchase</option><option value="manual" disabled={whCase==="inactive"}>Partial payment, capital or other special case</option></select></label>}
          {inputTreatment!=="excluded" && <Input label="Reviewed admissible input" name="eligible" type="number" initial="0"/>}
          {inputTreatment==="manual" && <label className="text-sm sm:col-span-2"><input type="checkbox" name="reviewConfirmed"/> I reviewed the amount claimed and recorded my reason below.</label>}
        </>}
        {step===4 && <Input label="Deposited withholding credit" name="withheld" type="number" initial="0"/>}
        <Input label={step===4 && rule && previewTax===null?"Calculation basis and evidence reference":"Eligibility or deposit evidence reference"} name="basis"/>
        <div className="flex gap-2 sm:col-span-2"><Button disabled={busy}>Save invoice</Button><Button type="button" disabled={busy} variant="outline" onClick={()=>{setAdding(false);setError("");}}>Cancel</Button></div>
      </form>}
    </>}
    {step===6&&<div className="rounded-lg border p-4"><p>{month.invoices.length} invoices recorded</p><p className="text-sm text-muted-foreground">Check service conditions and supporting references before reviewing the estimate.</p>
      {latePaymentChecks(month).map(({invoice,onTime,late})=><div key={invoice.id} className="mt-3 rounded-lg border p-3 text-sm">
        <strong>{invoice.number} / Payment after 180 days</strong><p>Linked within 180 days: Rs {money(onTime)}. Linked later: Rs {money(late)}.</p>
        {invoice.eligible>0 && invoice.inputTreatment!=="manual" ? <form className="mt-2 grid gap-2" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);form.set("invoiceId",invoice.id);void save("reviewCredit",form);}}>
          <Input name="eligible" label="Credit after review" type="number" required initial={(invoice.eligible/100).toFixed(2)}/><Input name="basis" label="Review reason and evidence" required/><Button disabled={busy}>Save credit review</Button>
        </form> : <p>{invoice.eligible>0?"Reviewed: "+invoice.basis:"No input credit claimed."}</p>}
      </div>)}</div>}
    {step===7&&<>
      <label className="block rounded-xl border p-4 text-sm font-semibold">Bank statement<input className="mt-2 block w-full text-sm" aria-label="Upload statement" type="file" accept=".csv,.xlsx" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file){const form=new FormData();form.set("file",file);void save("statement",form);}}}/></label>
      {month.statements.map(s=><p className="text-sm" key={s.digest}>{s.name} · {s.rows.length} transactions</p>)}
      {paymentChecks.length>0 && <details className="rounded-lg border p-3 text-sm"><summary className="cursor-pointer">Supplier payment check ? {paymentChecks.filter(p=>p.overThreshold).length} above Rs 50,000</summary><p className="my-2 text-xs text-muted-foreground">Linked debits dated in this return month, including tax. Check unlinked payments and declared accounts separately.</p>{paymentChecks.map(p=><p key={p.supplierId||p.party} className="border-t py-2">{p.party} ? {p.supplierId||"Grouped by name"} ? Rs {money(p.paid)}{p.utility>0 && " ? Utility bills excluded: Rs "+money(p.utility)}{p.overThreshold && " ? Review banking evidence"}</p>)}</details>}
      <BankInvoiceOverview invoices={reviewRows} rows={rows} reviewed={rows.filter(r=>r.category).length} invoiceTab={tab} onTab={setTab} onRow={row=>{setTab(false);setSelected(row.id);requestAnimationFrame(()=>document.getElementById(row.id)?.scrollIntoView({block:"center"}));}}/>
      {!tab && rows.map(r=><details key={r.id} id={r.id} open={selected===r.id||undefined} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm">{r.description} · Rs {Number(r.debit)?r.debit:r.credit} · {r.category?"Reviewed":"Needs review"}</summary>
      <form className="my-3 flex gap-2" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);form.set("rowId",r.id);void save("reviewRow",form);}}><select className={field} name="category" defaultValue={r.category??r.suggestion}>{Object.entries(SRB_BANK_CATEGORIES).filter(([c])=>categoryAllowed(c as SrbBankCategory,Number(r.debit)||null,Number(r.credit)||null)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><Button disabled={busy}>Confirm</Button></form>
      {r.links.map(l=><p key={l.invoiceId} className="text-sm">{month.invoices.find(i=>i.id===l.invoiceId)?.number} · Rs {money(l.amount)} <button disabled={busy} className="underline" onClick={()=>void save("link",fields({rowId:r.id,invoiceId:l.invoiceId,amount:"0"}))}>Unlink</button></p>)}
      <form className="grid gap-2 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);form.set("rowId",r.id);void save("link",form);}}><label className="text-sm">Invoice<select name="invoiceId" className={field} required><option value="">Select invoice</option>{month.invoices.filter(i=>i.direction===(Number(r.credit)?"SALES":"PURCHASE")).map(i=><option key={i.id} value={i.id}>{i.number} · {i.party}</option>)}</select></label><Input label="Amount to link" name="amount" type="number" required/><Button disabled={busy} variant="outline">Save payment link</Button></form></details>)}
    </>}
    {assets.length>0 && <section className="rounded-lg border p-3"><h3 className="font-semibold">Capital instalments</h3><p className="my-2 text-xs text-muted-foreground">Scheduled amounts are shown separately from claimed input.</p>{assets.map(asset=><details key={asset.id} className="border-t py-2 text-sm"><summary className="cursor-pointer">{asset.number} ? {asset.party} ? Rs {money(asset.capital.principal)}</summary><table className="mt-2 w-full text-right"><thead><tr><th className="text-left">Month</th><th>Scheduled</th><th>Unscheduled balance</th></tr></thead><tbody>{capitalSchedule(asset.capital).map(row=><tr key={row.period} className={row.period===data.period?"font-semibold":""}><td className="text-left">{row.period}</td><td>{money(row.scheduled)}</td><td>{money(row.balance)}</td></tr>)}</tbody></table></details>)}</section>}
    {(step===8||step===9)&&<><p className="text-sm">Current invoice worksheet. Input and withholding use the amounts you reviewed.</p><dl>{figures.map(([k,v])=><div key={k} className="flex justify-between border-b py-2"><dt>{k}</dt><dd>Rs {money(v)}</dd></div>)}</dl>{step===9&&<Button disabled={busy||month.reviewed} onClick={()=>void save("review")}>{month.reviewed?"Worksheet reviewed":"Mark worksheet reviewed"}</Button>}</>}
    {step===10&&<p className="text-sm">Local preparation complete. Portal filing and payment status are unverified.</p>}
    <footer className="flex justify-between border-t pt-4"><Button disabled={!step||busy} variant="outline" onClick={()=>move(step-1)}>Back</Button>{step<10&&<Button disabled={busy} onClick={()=>move(step+1)}>Continue</Button>}</footer>
    </div></WizardShellLayout></div>;
}
