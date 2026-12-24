"use server";
import { createHash, randomUUID } from "node:crypto";
import { getServerSession } from "next-auth/next";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SALES_TAX_ENABLED } from "@/lib/feature-flags";
import { activeRates, emptyMonth, capitalSchedule, invoiceTax, latePaymentChecks, paisa, withholdingCases, withholdingFor, type WithholdingCase, type InputTreatment, type CapitalAsset, type CapitalPlan, type Month, type BankRow } from "@/lib/sales-tax/kpra/month";
import { refineUnclearBankRows } from "@/lib/sales-tax/bank-ai-review";
import { parseSalesTaxBankSpreadsheet } from "@/lib/sales-tax/bank-extract";
import { prepareSrbBankXlsx } from "@/lib/sales-tax/srb/safe-bank-xlsx";
import { isSrbBankCategory, categoryAllowed, suggestSrbBankClassification } from "@/lib/sales-tax/srb/bank-intelligence";

import * as XLSX from "@e965/xlsx";
import { invoiceColumns } from "@/lib/sales-tax/kpra/invoice-columns";

async function invoiceSheet(file: FormDataEntryValue | null, direction: keyof typeof invoiceColumns) {
  if (!(file instanceof File) || !file.size || file.size > 900_000 || !/\.(xlsx|csv)$/i.test(file.name))
    throw Error("Choose a template CSV or XLSX under 900 KB.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const workbook = /\.xlsx$/i.test(file.name)
    ? XLSX.read(await prepareSrbBankXlsx(bytes), {type:"buffer", cellFormula:true})
    : XLSX.read(new TextDecoder("utf-8", {fatal:true}).decode(bytes), {type:"string", raw:true, FS:","});
  if (workbook.SheetNames.length !== 1) throw Error("Use one invoice worksheet per upload.");
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const range = XLSX.utils.decode_range(sheet["!ref"] || "A1");
  if (range.s.r || range.s.c || range.e.r > 500 || range.e.c > 25) throw Error("Start at A1 and upload up to 500 invoices.");
  if (Object.entries(sheet).some(([key, cell]) => !key.startsWith("!") && (cell.f || cell.F))) throw Error("Replace formulas with values before importing.");
  const [headers, ...rows] = XLSX.utils.sheet_to_json<string[]>(sheet, {header:1, raw:false, defval:"", blankrows:true});
  const entries = Object.entries(invoiceColumns[direction]);
  const keys = headers?.map(h => entries.find(([,label]) => label === h.trim())?.[0]) || [];
  if (keys.some(k => !k) || new Set(keys).size !== keys.length || !["number","party","date","value",direction==="SALES"?"rateId":"tax"].every(k => keys.includes(k)))
    throw Error("Use the column headings in the template for this step.");
  const records = rows.flatMap((cells, index) => {
    if (!cells.some(c => c.trim())) return [];
    const record = new FormData();
    cells.forEach((value, i) => record.set(keys[i]!, value.trim()));
    for (const key of ["utilityBill","reviewConfirmed"]) {
      const flag = String(record.get(key) || "").toLowerCase();
      if (!["","yes","no","on"].includes(flag)) throw Error("Row "+(index+2)+": enter yes or no for checkbox fields.");
      record.set(key, flag==="yes" || flag==="on" ? "on" : "");
    }
    return [{record, row:index+2}];
  });
  if (!records.length) throw Error("Add at least one invoice below the headings.");
  return records;
}

async function owned(id: string) {
  if (!SALES_TAX_ENABLED) return null;
  const email = (await getServerSession(authOptions))?.user?.email;
  if (!email) return null;
  return prisma.salesTaxFiling.findFirst({where:{id, authority:"KPRA", user:{email}},select:{id:true,userId:true,businessId:true,status:true,periodMonth:true,periodYear:true,figures:true,updatedAt:true,business:{select:{businessName:true,registrationNo:true}}}});
}
export async function getKpraMonth(id:string) {
  const f = await owned(id);
  if (!f) return null;
  const previous = await prisma.salesTaxFiling.findMany({
    where:{businessId:f.businessId,userId:f.userId,authority:"KPRA",OR:[{periodYear:{lt:f.periodYear}},{periodYear:f.periodYear,periodMonth:{lt:f.periodMonth}}]},
    select:{figures:true}
  });
  const priorAssets: CapitalAsset[] = [];
  const period=f.periodYear+"-"+String(f.periodMonth).padStart(2,"0");
  for(const filing of previous)for(const invoice of (filing.figures as unknown as Month|null)?.invoices ?? []){
    if(invoice.capital && capitalSchedule(invoice.capital).some(row=>row.period===period))priorAssets.push({id:invoice.id,number:invoice.number,party:invoice.party,capital:invoice.capital});
  }
  return {priorAssets,id:f.id, period:f.periodYear+"-"+String(f.periodMonth).padStart(2,"0"), business:f.business, version:f.updatedAt.toISOString(), month:(f.figures as unknown as Month | null) ?? emptyMonth()};
}
export async function updateKpraMonth(id:string, version:string, form:FormData) {
  try {
    const f=await owned(id);
    if (!f || f.status!=="DRAFT") throw Error("This draft is unavailable.");
    if(f.updatedAt.toISOString()!==version) throw Error("This draft changed. Reopen it before editing.");
    const month=(f.figures as unknown as Month | null) ?? emptyMonth();
    let source=form;
    const str=(key:string)=>String(source.get(key)??"").trim();
    const op=str("action"), period=f.periodYear+"-"+String(f.periodMonth).padStart(2,"0");
    const direction=str("direction");
    if (op==="invoice" || op==="importInvoices" || op==="nil") {
      if(direction!=="PURCHASE" && direction!=="SALES") throw Error("Select an invoice type.");
      const nil=direction==="SALES"?"nilSales":"nilPurchases";
      if(op==="nil"){
        if(month.invoices.some(i=>i.direction===direction)) throw Error("Invoices are already recorded.");
        month[nil]=str("confirmed")==="yes";
      } else {
        const records=op==="importInvoices"?await invoiceSheet(form.get("file"),direction):[{record:form,row:0}];
        for(const {record,row} of records){
          source=record;
          try {
            const number=str("number"), party=str("party"), date=str("date"), rateId=str("rateId"), basis=str("basis");
            if(month.invoices.length>=2000 || !number || number.length>100 || !party || party.length>160 || basis.length>500) throw Error("Check invoice details and the 2,000 invoice limit.");
            if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date || (direction==="SALES"?date.slice(0,7)!==period:date.slice(0,7)>period)) throw Error("Check invoice date against the return month.");
            if(month.invoices.some(i=>i.direction===direction && i.party.toLowerCase()===party.toLowerCase() && i.number.toLowerCase()===number.toLowerCase())) throw Error("This invoice is already recorded.");
            const value=paisa(str("value"));
            const saleRule=direction==="SALES"?activeRates(date).find(r=>r.Entry_ID===rateId):undefined;
            const expected=saleRule?invoiceTax(saleRule,value,date):null;
            const tax=str("tax")?paisa(str("tax")):expected;
            if(tax===null) throw Error("Enter the invoice tax for this entry.");
            const eligible=direction==="PURCHASE"?paisa(str("eligible")||"0"):0;
            const treatment=str("withholdingCase") || "none";
            if (!Object.prototype.hasOwnProperty.call(withholdingCases,treatment)) throw Error("Select the withholding treatment.");
            const withholdingCase=treatment as WithholdingCase;
            const withheld=direction==="PURCHASE"?withholdingFor(tax,withholdingCase):paisa(str("withheld")||"0");
            const inputTreatment=(str("inputTreatment") || "excluded") as InputTreatment;
            if (!["excluded","ordinary","manual"].includes(inputTreatment)) throw Error("Select an input treatment.");
            if(eligible && (inputTreatment==="excluded" || withholdingCase==="inactive")) throw Error("This purchase cannot claim input with the selected treatment.");
            if(inputTreatment==="manual" && eligible>0 && str("reviewConfirmed")!=="on") throw Error("Confirm the review decision before recording this input credit.");
            if(direction==="SALES"){
              if(!saleRule) throw Error("Select an applicable KP service rate.");
              if(expected!==null && tax!==expected)throw Error("Sales tax differs from the selected rate.");
              if(expected===null && !basis)throw Error("Record the basis for the invoice tax under this service entry.");
            }
            if(direction==="PURCHASE" && eligible>0){
              const age=(f.periodYear-Number(date.slice(0,4)))*12+f.periodMonth-Number(date.slice(5,7));
              if(age>6)throw Error("This invoice is outside the ordinary six-period claim window. Record it with zero ordinary input pending review.");
            }
            if(eligible>tax || withheld>tax || ((eligible || (direction==="SALES" && withheld)) && !basis)) throw Error("Check tax amounts and enter the supporting reference.");
            const supplierId=str("supplierId").replace(/[-\s]/g,"").toUpperCase();
            if(supplierId && !/^[A-Z0-9]{5,20}$/.test(supplierId)) throw Error("Check the supplier registration number.");
            let capital:CapitalPlan|undefined;
            if(direction==="PURCHASE" && str("capitalChapter")){
              const chapter=str("capitalChapter"),firstMonth=str("firstMonth"),principal=paisa(str("principal")),residualMonth=Number(str("residualMonth") || "10");
              if(!["84","85"].includes(chapter) || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(firstMonth) || firstMonth<date.slice(0,7) || !principal || principal>tax || eligible || withholdingCase==="inactive" || !basis || !Number.isInteger(residualMonth) || residualMonth<1 || residualMonth>10 || (principal%10 && !str("residualMonth")))throw Error("Check the chapter, start month, eligible capital tax, rounding choice and review reference. Enter zero ordinary input for a scheduled asset.");
              capital={chapter:chapter as "84"|"85",firstMonth,principal,residualMonth};
            }
            month.invoices.push({id:randomUUID(),direction,number,party,date,rateId,value,tax,eligible,withheld,basis,...(direction==="PURCHASE"?{withholdingCase,inputTreatment,supplierId,utilityBill:str("utilityBill")==="on",...(capital?{capital}:{})}:{})}); month[nil]=false;
          } catch(error) {
            if(row && error instanceof Error) throw Error("Row "+row+": "+error.message);
            throw error;
          }
        }
        source=form;
      }
    } else if(op==="remove"){
      month.invoices=month.invoices.filter(i=>i.id!==str("invoiceId"));
      for(const s of month.statements) for(const row of s.rows) row.links=row.links.filter(l=>l.invoiceId!==str("invoiceId"));
    } else if(op==="statement"){
      const file=form.get("file");
      if(!(file instanceof File)||!file.size||file.size>2*1024*1024||!(/\.(csv|xlsx)$/i.test(file.name))) throw Error("Choose a CSV or XLSX up to 2 MB.");
      const buffer=Buffer.from(await file.arrayBuffer()),digest=createHash("sha256").update(buffer).digest("hex");
      if(month.statements.some(s=>s.digest===digest)) throw Error("This statement is already imported.");
      const xlsx=/\.xlsx$/i.test(file.name);
      if(!xlsx){ new TextDecoder("utf-8",{fatal:true}).decode(buffer); if(buffer.some(b=>b<32 && ![9,10,13].includes(b)))throw Error("Use a UTF-8 CSV file."); }
      const parsed=parseSalesTaxBankSpreadsheet(xlsx?await prepareSrbBankXlsx(buffer):buffer,{year:f.periodYear,month:f.periodMonth},{maxRows:3000,maxCells:150000,maxColumns:100});
      if(!parsed.transactions.length || parsed.transactions.length+month.statements.reduce((n,s)=>n+s.rows.length,0)>2000) throw Error("Import between 1 and 2,000 transactions per month.");
      const rows:BankRow[]=parsed.transactions.map(r=>({id:randomUUID(),date:r.date,description:[r.description,r.referenceNo].filter(Boolean).join(" ").slice(0,600),debit:r.debit?.toFixed(2)??"",credit:r.credit?.toFixed(2)??"",suggestion:suggestSrbBankClassification(r).category,category:null,links:[]}));
      month.statements.push({name:file.name.slice(0,180),digest,rows});
    } else if(op==="suggest"){
      const statement=month.statements.find(s=>s.digest===str("digest"));
      if(!statement)throw Error("Statement unavailable.");
      const candidates=statement.rows.filter(r=>!r.category && r.suggestion==="OTHER").map(r=>({
        id:r.id,date:r.date,description:r.description,debit:Number(r.debit)||null,credit:Number(r.credit)||null,
        reference:null,suggestion:r.suggestion,category:null,confidence:0,confidenceSource:"RULE" as const,confidenceReason:""
      }));
      await refineUnclearBankRows(candidates,f.userId,"kpra");
      const suggestions=new Map(candidates.filter(r=>r.suggestion!=="OTHER").map(r=>[r.id,r.suggestion]));
      if(!suggestions.size)throw Error("No new AI suggestions. Review the transaction categories manually.");
      for(const row of statement.rows)row.suggestion=suggestions.get(row.id)??row.suggestion;
    } else if(op==="reviewRow" || op==="link"){
      const rows=month.statements.flatMap(s=>s.rows), row=rows.find(r=>r.id===str("rowId"));
      if(!row) throw Error("Transaction unavailable.");
      if(op==="reviewRow"){
        const category=str("category");
        if(!isSrbBankCategory(category)||!categoryAllowed(category,Number(row.debit)||null,Number(row.credit)||null)) throw Error("Choose a category matching the payment direction.");
        row.category=category;
      }else{
        const invoice=month.invoices.find(i=>i.id===str("invoiceId"));
        if(!invoice || (invoice.direction==="SALES")!==Boolean(Number(row.credit)))throw Error("Choose an invoice matching the payment direction.");
        const amount=paisa(str("amount")),old=row.links.find(l=>l.invoiceId===invoice.id)?.amount??0;
        const paid=rows.flatMap(r=>r.links).filter(l=>l.invoiceId===invoice.id).reduce((n,l)=>n+l.amount,0)-old;
        if(amount+paid>invoice.value+invoice.tax || amount+row.links.reduce((n,l)=>n+l.amount,0)-old>paisa(Number(row.credit)?row.credit:row.debit))throw Error("Amount exceeds the remaining balance.");
        row.links=row.links.filter(l=>l.invoiceId!==invoice.id); if(amount)row.links.push({invoiceId:invoice.id,amount});
        if(amount!==old && invoice.direction==="PURCHASE" && invoice.eligible>0 && invoice.inputTreatment==="manual") delete invoice.inputTreatment;
      }
    }else if(op==="reviewCredit"){
      const invoice=month.invoices.find(i=>i.id===str("invoiceId") && i.direction==="PURCHASE");
      if(!invoice)throw Error("Purchase invoice unavailable.");
      const amount=paisa(str("eligible")), reason=str("basis");
      if(amount>invoice.tax || (invoice.withholdingCase==="inactive" && amount>0) || amount>invoice.eligible || !reason || reason.length>500)throw Error("Keep or reduce the recorded credit and enter the review reason.");
      invoice.eligible=amount; invoice.inputTreatment="manual"; invoice.basis=reason;
    }else if(op==="review"){
      if(latePaymentChecks(month).some(({invoice})=>invoice.eligible>0 && invoice.inputTreatment!=="manual"))throw Error("Review late purchase payments under Check problems.");
      if((!month.nilSales&&!month.invoices.some(i=>i.direction==="SALES"))||(!month.nilPurchases&&!month.invoices.some(i=>i.direction==="PURCHASE"))||month.statements.some(s=>s.rows.some(r=>!r.category)))throw Error("Complete invoice and bank review first.");
    }else throw Error("Unknown action.");
    month.reviewed=op==="review";
    const stamp=new Date(Math.max(Date.now(),f.updatedAt.getTime()+1));
    const saved=await prisma.salesTaxFiling.updateMany({where:{id:f.id,userId:f.userId,authority:"KPRA",status:"DRAFT",updatedAt:f.updatedAt},data:{figures:month as unknown as Prisma.InputJsonValue,updatedAt:stamp}});
    if(!saved.count)throw Error("This draft changed. Reopen it before editing.");
    return {ok:true as const,month,version:stamp.toISOString()};
  }catch(e){return {ok:false as const,error:e instanceof Error && !("clientVersion" in e)?e.message:"Could not save this draft."};}
}
