/**
 * First Schedule exemptions (Section 10(1)) and Section 8(2) reduced-rate
 * notifications for Sindh Sales Tax on Services.
 *
 * Sources:
 * - Sindh Sales Tax on Services Act 2011, consolidated text updated through
 *   the Sindh Finance Act 2026 (Sindh Act XX of 2026, w.e.f. 1 July 2026),
 *   First Schedule (S.Nos 1 to 44) and footnotes 408–412 (pre-FA2026 text).
 * - Notification No. SRB-3-4/18/2026 (25 May 2026): 2% reduced rate for
 *   owners/drivers of two-wheeler vehicles using cab aggregators (CPC 64115).
 * - Notification No. SRB-3-4/19/2021 as amended & extended to 30 June 2028
 *   by SRB-3-4/22/2026 (30 June 2026): 5% reduced rate for standalone recruiting
 *   agents for overseas employment (CPC 851).
 *
 * Notice: under Section 15A(1)(a) & Rule 22(2)–(3), input tax paid on inputs
 * used in exempt or reduced-rate services is NOT admissible and must be
 * excluded/apportioned in SST-03 Row 4.
 */

import type { IsoDate } from "../../types";
import { cpcIsUnder, normalizeCpcCode } from "./cpc";
import {
  findRateOption,
  rateOptionsForCpc,
  SRB_FIRST_SUPPORTED_DATE,
  type SrbRateOption,
} from "./rates";

const FA2026_START: IsoDate = "2026-07-01";
const FA2026_END_OLD: IsoDate = "2026-06-30";

type ExemptDraft = {
  sNo: string;
  label: string;
  covers: readonly string[];
  except?: readonly string[];
  condition: string | null;
  effectiveFrom?: IsoDate;
  effectiveTo?: IsoDate | null;
};

function makeExemptions(drafts: ExemptDraft[]): SrbRateOption[] {
  return drafts.map((d) => ({
    id: `fs-${d.sNo.toLowerCase()}`,
    part: "exempt",
    reference: `First Schedule, S.No ${d.sNo}`,
    label: `Exempt (0%) — ${d.label}`,
    basis: "percent",
    rate: 0,
    covers: d.covers,
    except: d.except ?? [],
    condition: d.condition,
    optionRequired: false,
    row: "exempt",
    effectiveFrom: d.effectiveFrom ?? SRB_FIRST_SUPPORTED_DATE,
    effectiveTo: d.effectiveTo ?? null,
  }));
}

const FIRST_SCHEDULE_DRAFTS: ExemptDraft[] = [
  {
    sNo: "1",
    label: "Construction services (exempt categories)",
    covers: ["54"],
    except: ["546"],
    condition:
      "Only: (1) EPZ, SEZ & diplomatic/consular buildings; (2) own independent private house <= 10,000 sq ft; (3) Federal/Sindh low-cost public housing (<= 125 sq yd plot / <= 900 sq ft flat); (4) agri/horticulture/animal-husbandry/dairy repair; or (5) annual turnover <= Rs 4M.",
  },
  {
    sNo: "2",
    label: "Wholesale trade services (other than fee/contract)",
    covers: ["611"],
    condition: "Not applicable to services provided or rendered by ship chandlers.",
  },
  {
    sNo: "3",
    label: "Retail trade services (other than fee/contract)",
    covers: ["62"],
    except: ["625"],
    condition: "Not applicable to services provided or rendered on a fee or contract basis.",
  },
  {
    sNo: "4",
    label: "Accommodation, food and beverage services (exempt categories)",
    covers: ["63"],
    condition:
      "Only: (1) clubs with initiation fee <= Rs 30,000 and monthly fee <= Rs 500; (2) student residences attached to educational institutions; (3) international flight-kitchen meals; or (4) single-branch non-AC restaurants/caterers outside malls/hotels with annual turnover <= Rs 5M, not franchisors/franchisees, and monthly utility bills <= Rs 40,000.",
  },
  {
    sNo: "5",
    label: "Passenger transport services (general)",
    covers: ["64"],
    condition:
      "Excludes rent-a-car/vehicle rental, cab-aggregator vehicle owners/drivers, and chartered flights within or originating from Sindh.",
  },
  {
    sNo: "6",
    label: "Storage and warehousing of food and agricultural commodities",
    covers: ["672"],
    condition: "Only services relating to food and agricultural commodities (pre-Finance Act 2026).",
    effectiveFrom: SRB_FIRST_SUPPORTED_DATE,
    effectiveTo: FA2026_END_OLD,
  },
  {
    sNo: "6",
    label: "Storage and warehousing of food grains and fresh produce",
    covers: ["672"],
    condition: "Only services relating to food grains and fresh vegetables and fruits not subjected to further processing.",
    effectiveFrom: FA2026_START,
    effectiveTo: null,
  },
  {
    sNo: "7",
    label: "Supporting services for railway transport",
    covers: ["673"],
    condition: null,
  },
  {
    sNo: "8",
    label: "Electricity, gas and water distribution on own account",
    covers: ["69"],
    except: ["69111"],
    condition: "Excludes electric power transmission/distribution falling under CPC 69111.",
  },
  {
    sNo: "9",
    label: "Central banking services",
    covers: ["71110"],
    condition: null,
  },
  {
    sNo: "10",
    label: "Insurance and pension services (exempt life/crop/health/export marine)",
    covers: ["713"],
    condition:
      "Only: (1) individual life insurance up to Rs 500,000 coverage (excl. group life); (2) crop insurance; (3) individual health insurance; and (4) marine insurance for exports.",
    effectiveFrom: SRB_FIRST_SUPPORTED_DATE,
    effectiveTo: FA2026_END_OLD,
  },
  {
    sNo: "10",
    label: "Insurance and pension services (exempt life/crop/health/export marine)",
    covers: ["713"],
    condition:
      "Only: (1) individual life insurance up to Rs 3,500,000 coverage (excl. group life); (2) crop insurance; (3) individual health insurance; and (4) marine insurance for exports.",
    effectiveFrom: FA2026_START,
    effectiveTo: null,
  },
  {
    sNo: "10A",
    label: "Reinsurance services for crop and export marine insurance",
    covers: ["714"],
    condition: "Only reinsurance services for crop insurance and marine insurance for exports.",
    effectiveFrom: FA2026_START,
    effectiveTo: null,
  },
  {
    sNo: "11",
    label: "Financial market regulatory services (SBP, CCP, SECP)",
    covers: ["71552"],
    condition: "Only services provided by the State Bank of Pakistan, Competition Commission of Pakistan, and SECP.",
  },
  {
    sNo: "12",
    label: "Rental or leasing of property (religious, agri, residential, student hostels)",
    covers: ["7211"],
    condition:
      "Only renting by a religious body to another religious body; vacant land/premises solely for agriculture, aquaculture, farming, forestry or animal husbandry; or buildings solely for residential use or recognized student hostels.",
  },
  {
    sNo: "13",
    label: "Trade services of buildings and vacant/subdivided land",
    covers: ["7212", "7213"],
    condition: null,
  },
  {
    sNo: "14",
    label: "Export of computer software, IT & hosting services",
    covers: ["7331", "8313", "8314", "8315", "8316"],
    condition:
      "Only services exported and delivered outside Pakistan where export proceeds are received in foreign exchange through banking channels in the business bank account and reported to SBP.",
  },
  {
    sNo: "15",
    label: "Research and development services by recognized universities",
    covers: ["81"],
    condition: "Only services provided by educational institutions recognized by HEC and/or Sindh HEC.",
  },
  {
    sNo: "16",
    label: "Export of accounting, auditing and bookkeeping services",
    covers: ["822"],
    condition:
      "Only services exported and delivered outside Pakistan where export proceeds are received in foreign exchange through banking channels in the business bank account and reported to SBP.",
  },
  {
    sNo: "17",
    label: "Veterinary services",
    covers: ["835"],
    condition: null,
  },
  {
    sNo: "18",
    label: "Advertising space/time (government grants, polio, print, Sindh newspaper sites)",
    covers: ["8363"],
    condition:
      "Only: (1) govt grant-in-aid funded ads; (2) UNICEF polio eradication public-service ads; (3) print media advertising space under CPC 83631 (except on commission); and (4) internet ad space on websites of newspapers/periodicals published in Sindh (except on commission).",
  },
  {
    sNo: "19",
    label: "News agency services",
    covers: ["844"],
    condition: null,
  },
  {
    sNo: "20",
    label: "Library and archive services",
    covers: ["845"],
    condition: null,
  },
  {
    sNo: "21",
    label: "Cleaning and fumigation for agriculture and dairy",
    covers: ["853"],
    condition: "Only fumigation and cleaning services for agriculture, horticulture, animal husbandry or dairy farming.",
  },
  {
    sNo: "22",
    label: "Tour operators for Hajj, Umrah and educational trips",
    covers: ["855"],
    condition:
      "Only tour operator services for Hajj and Umrah, or educational journeys arranged for an educational institution (other than commercial training/coaching centres).",
  },
  {
    sNo: "23",
    label: "Export of call centre services",
    covers: ["85931", "85999"],
    condition:
      "Only call centre services exported and delivered outside Pakistan where export proceeds are received in foreign exchange through banking channels in the business bank account and reported to SBP.",
  },
  {
    sNo: "24",
    label: "Small non-AC marriage halls and lawns (<= 800 sq yd)",
    covers: ["85961"],
    condition:
      "Only plots <= 800 sq yd, not air-conditioned, outside taxable hotels/clubs/restaurants, not operated by taxable caterers, not franchisors/franchisees, and only one hall/lawn in Sindh.",
  },
  {
    sNo: "25",
    label: "Support services to agriculture, forestry and fishing",
    covers: ["861"],
    except: ["8613"],
    condition: "Excludes support and operation services to hunting falling under CPC 8613.",
  },
  {
    sNo: "26",
    label: "Repair of agri machinery & small workshops (<= Rs 4M turnover)",
    covers: ["871"],
    condition:
      "Only repair of agri/horticulture/dairy machinery, or auto workshops, electrical/electronics/computer workshops, or car-wash stations with annual turnover <= Rs 4M.",
  },
  {
    sNo: "27",
    label: "Toll manufacturing subject to Federal Sales Tax Act 1990",
    covers: ["88", "892", "893"],
    condition:
      "Only manufacturing/processing for others on toll basis levied to Federal sales tax under the Sales Tax Act, 1990 (excludes services to non-industrial consumers).",
  },
  {
    sNo: "28",
    label: "Printing/reproduction of newspapers, periodicals, journals & textbooks",
    covers: ["8912"],
    condition: "Only services provided in respect of newspapers, periodicals, journals and textbooks.",
  },
  {
    sNo: "29",
    label: "Public administration & social security by Federal/Provincial/Local Govt",
    covers: ["91"],
    condition: "Only services provided by the Federal Government, Government of Sindh, and Local Governments.",
  },
  {
    sNo: "30",
    label: "Education services (fee <= Rs 500k/year, individual sports coaching, special/adult)",
    covers: ["92"],
    condition:
      "Only education where fee/charges do not exceed Rs 500,000 per student per annum (and sports education under CPC 92912 provided by an individual not an employee).",
    effectiveFrom: SRB_FIRST_SUPPORTED_DATE,
    effectiveTo: FA2026_END_OLD,
  },
  {
    sNo: "30",
    label: "Education services (921–925 <= Rs 500k/year, individual 92912, special needs & adult literacy)",
    covers: ["92"],
    condition:
      "Only: (1) CPC 921–925 where fee <= Rs 500,000 per student per annum; (2) sports education under CPC 92912 by an individual not an employee; and (3) special education for children with special needs & adult literacy programmes.",
    effectiveFrom: FA2026_START,
    effectiveTo: null,
  },
  {
    sNo: "31",
    label: "Human health services (non-cosmetic, fee <= Rs 3,000, room <= Rs 25,000/day)",
    covers: ["931"],
    condition:
      "Excludes cosmetic/plastic surgery for aesthetic purposes, medical consultation fees > Rs 3,000 per visit, and hospital bed/room charges > Rs 25,000 per day.",
  },
  {
    sNo: "32",
    label: "Small beauty parlours & slimming clinics (<= Rs 2.5M turnover)",
    covers: ["931", "972"],
    condition:
      "Only annual turnover <= Rs 2.5M, outside taxable hotels/clubs, not franchisors/franchisees, single branch in Sindh, and monthly utility bill <= Rs 25,000.",
  },
  {
    sNo: "33",
    label: "Residential care for elderly/disabled & social services",
    covers: ["932", "933", "934", "935"],
    condition: null,
  },
  {
    sNo: "34",
    label: "Environmental remediation and protection services by Government",
    covers: ["944", "949"],
    condition: "Only services provided or rendered by Government.",
  },
  {
    sNo: "35",
    label: "Services of membership organizations against fixed membership fee",
    covers: ["95"],
    condition: "Only against fixed membership fee (other fees and charges remain taxable).",
  },
  {
    sNo: "36",
    label: "Motion picture projection services (cinemas)",
    covers: ["96150"],
    condition: null,
  },
  {
    sNo: "37",
    label: "Performing and other artists",
    covers: ["963"],
    condition: "Excludes stage designers, set designers, lighting designers and costume designers.",
  },
  {
    sNo: "38",
    label: "Museum and preservation services",
    covers: ["964"],
    condition: null,
  },
  {
    sNo: "39",
    label: "Services of athletes and related support services",
    covers: ["966"],
    condition: null,
  },
  {
    sNo: "40",
    label: "Small laundries and dry cleaners (<= Rs 2.5M turnover)",
    covers: ["971"],
    condition:
      "Only annual turnover <= Rs 2.5M, outside taxable hotels/clubs, not franchisors/franchisees, single branch in Sindh, and monthly utility bill <= Rs 25,000.",
  },
  {
    sNo: "41",
    label: "Funeral, cremation and undertaking services",
    covers: ["973"],
    condition: null,
  },
  {
    sNo: "42",
    label: "Domestic services",
    covers: ["98"],
    condition: null,
  },
  {
    sNo: "43",
    label: "Services provided by extraterritorial organizations and bodies",
    covers: ["99"],
    condition: null,
  },
  {
    sNo: "44",
    label: "Small-turnover general exemption (annual turnover <= Rs 4M)",
    covers: [],
    condition:
      "Available only if total annual turnover <= Rs 4M and NOT: (1) provided to section 13 withholding agents; (2) provided to SRB/FBR registered persons/businesses; (3) categories with a separate turnover threshold under the Act; or (4) services taxable on annual turnover basis on 30 June 2025.",
  },
];

export const SRB_FIRST_SCHEDULE_EXEMPTIONS: SrbRateOption[] = makeExemptions(FIRST_SCHEDULE_DRAFTS);

/**
 * Reduced rates notified under Section 8(2) outside the Second Schedule table.
 */
export const SRB_NOTIFICATION_RATES: SrbRateOption[] = [
  {
    id: "notif-2026-18",
    part: "notification",
    reference: "Notification No. SRB-3-4/18/2026 (25 May 2026)",
    label: "Two-wheeler cab aggregator drivers/owners, 2%",
    basis: "percent",
    rate: 0.02,
    covers: ["64115"],
    except: [],
    condition:
      "Only services of owners or drivers of two-wheeler vehicles using cab aggregator services in relation to passenger rides.",
    optionRequired: false,
    row: "9b",
    effectiveFrom: "2026-05-25",
    effectiveTo: null,
  },
  {
    id: "notif-2021-19",
    part: "notification",
    reference: "Notification No. SRB-3-4/19/2021 (extended to 30 Jun 2028 by SRB-3-4/22/2026)",
    label: "Standalone recruiting agents for overseas employment, 5%",
    basis: "percent",
    rate: 0.05,
    covers: ["851"],
    except: [],
    condition:
      "Only standalone recruiting agents involved in recruitment of individuals or groups for overseas employment in countries outside Pakistan.",
    optionRequired: false,
    row: "9b",
    effectiveFrom: SRB_FIRST_SUPPORTED_DATE,
    effectiveTo: "2028-06-30",
  },
];

function inForce(option: SrbRateOption, asOf: IsoDate): boolean {
  return (
    option.effectiveFrom <= asOf &&
    (option.effectiveTo === null || option.effectiveTo >= asOf)
  );
}

function covers(option: SrbRateOption, cpc: string): boolean {
  const code = normalizeCpcCode(cpc);
  if (option.except.some((excluded) => cpcIsUnder(code, excluded))) return false;
  if (option.covers.length === 0) return true;
  return option.covers.some(
    (entry) => cpcIsUnder(code, entry) || cpcIsUnder(entry, code),
  );
}

export function exemptionsInForce(asOf: IsoDate): SrbRateOption[] {
  return SRB_FIRST_SCHEDULE_EXEMPTIONS.filter((o) => inForce(o, asOf));
}

export function exemptionsForCpc(cpc: string, asOf: IsoDate): SrbRateOption[] {
  return exemptionsInForce(asOf).filter((o) => covers(o, cpc));
}

export function notificationRatesInForce(asOf: IsoDate): SrbRateOption[] {
  return SRB_NOTIFICATION_RATES.filter((o) => inForce(o, asOf));
}

export function notificationRatesForCpc(cpc: string, asOf: IsoDate): SrbRateOption[] {
  return notificationRatesInForce(asOf).filter((o) => covers(o, cpc));
}

/**
 * All selectable rate options for a CPC code on a date: statutory taxable rates
 * (Standard / Part I / Part II), optional Section 8(2) notification reduced
 * rates, and optional First Schedule (Section 10(1)) exemptions.
 */
export function allSelectableRatesForCpc(
  cpc: string,
  asOf: IsoDate,
  opts: { includeExempt?: boolean; includeNotifications?: boolean } = {},
): SrbRateOption[] {
  const includeExempt = opts.includeExempt ?? true;
  const includeNotifications = opts.includeNotifications ?? true;
  return [
    ...rateOptionsForCpc(cpc, asOf),
    ...(includeNotifications ? notificationRatesForCpc(cpc, asOf) : []),
    ...(includeExempt ? exemptionsForCpc(cpc, asOf) : []),
  ];
}

export function findAnyRateOption(id: string, asOf: IsoDate): SrbRateOption | null {
  const core = findRateOption(id, asOf);
  if (core) return core;
  const notif = notificationRatesInForce(asOf).filter((o) => o.id === id);
  if (notif.length > 1) throw new Error(`Notification rate option ${id} has overlapping rows on ${asOf}.`);
  if (notif[0]) return notif[0];
  const exempt = exemptionsInForce(asOf).filter((o) => o.id === id);
  if (exempt.length > 1) throw new Error(`Exemption option ${id} has overlapping rows on ${asOf}.`);
  return exempt[0] ?? null;
}
