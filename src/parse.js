// Reads SEC files. Every value is taken as filed; nothing is guessed here.
import { XMLParser } from 'fast-xml-parser';

const LISTS = new Set(['relatedPersonInfo', 'relationship', 'item', 'issuer']);
const xml = new XMLParser({ parseTagValue: false, trimValues: true, isArray: (name) => LISTS.has(name) });

/** The SEC's daily list: CIK|Company|Form|Date|File. Keeps Form D and D/A, once each. */
export function parseIndex(text) {
  const found = new Map();
  for (const line of text.split(/\r?\n/)) {
    const [cik, name, form, date, file] = line.split('|').map((part) => part.trim());
    if (form !== 'D' && form !== 'D/A') continue;
    const id = file?.match(/(\d{10}-\d{2}-\d{6})\.txt$/)?.[1];
    if (!id) throw new Error(`Cannot read this index line: ${line}`);
    // A filing by several companies is listed once for each of them.
    if (!found.has(id)) found.set(id, { id, cik, name, form, filed: date.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') });
  }
  return [...found.values()];
}

export const isCompleteIndex = (text) => /CIK\|Company Name\|Form Type/i.test(text);
export const isCompleteFiling = (text) => text.includes('<edgarSubmission') && text.includes('</edgarSubmission>');

const money = (value) => (/^\d+$/.test(value ?? '') ? Number(value) : null);
const yes = (value) => value === 'true';
const text = (value) => (typeof value === 'string' ? value : '');

const SECURITIES = {
  isEquityType: 'Equity',
  isDebtType: 'Debt',
  isOptionToAcquireType: 'Option or warrant',
  isSecurityToBeAcquiredType: 'Security to be acquired',
  isPooledInvestmentFundType: 'Fund interests',
  isTenantInCommonType: 'Tenant-in-common',
  isMineralPropertyType: 'Mineral property',
  isOtherType: 'Other',
};

export function parseFiling(source) {
  // The full submission file wraps the same XML in other text, so cut the XML out.
  const start = source.indexOf('<edgarSubmission');
  const end = source.indexOf('</edgarSubmission>');
  if (start < 0 || end < 0) throw new Error('No Form D data in this file');
  const root = xml.parse(source.slice(start, end + 18)).edgarSubmission;
  const company = root.primaryIssuer;
  const offer = root.offeringData;
  if (!company?.entityName || !offer?.offeringSalesAmounts) throw new Error('This Form D is missing its main sections');

  const amounts = offer.offeringSalesAmounts;
  const filing = offer.typeOfFiling ?? {};
  const kinds = offer.typesOfSecuritiesOffered ?? {};
  const address = company.issuerAddress ?? {};
  return {
    live: root.testOrLive === 'LIVE',
    amendment: root.submissionType === 'D/A' || yes(filing.newOrAmendment?.isAmendment),
    amends: text(filing.newOrAmendment?.previousAccessionNumber),
    cik: String(Number(company.cik)),
    name: company.entityName,
    entityType: text(company.entityType),
    incorporated: text(company.yearOfInc?.value),
    city: text(address.city),
    region: text(address.stateOrCountry),
    regionName: text(address.stateOrCountryDescription),
    industry: text(offer.industryGroup?.industryGroupType),
    fundType: text(offer.industryGroup?.investmentFundInfo?.investmentFundType),
    exemptions: offer.federalExemptionsExclusions?.item ?? [],
    merger: yes(offer.businessCombinationTransaction?.isBusinessCombinationTransaction),
    firstSale: text(filing.dateOfFirstSale?.value),
    securities: Object.keys(SECURITIES).filter((key) => yes(kinds[key])).map((key) => SECURITIES[key]),
    otherSecurity: text(kinds.descriptionOfOtherType),
    offered: money(amounts.totalOfferingAmount),
    offeredAsFiled: text(amounts.totalOfferingAmount),
    sold: money(amounts.totalAmountSold),
    soldAsFiled: text(amounts.totalAmountSold),
    amountNote: text(amounts.clarificationOfResponse),
    investorCount: text(offer.investors?.totalNumberAlreadyInvested),
    people: (root.relatedPersonsList?.relatedPersonInfo ?? []).map((person) => {
      const name = person.relatedPersonName ?? {};
      const full = [name.firstName, name.middleName, name.lastName].filter((part) => part && part !== '-').join(' ');
      return `${full} (${(person.relatedPersonRelationshipList?.relationship ?? []).join(', ')})`;
    }),
  };
}
