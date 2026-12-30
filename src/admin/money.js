// What came in, and what it would take to reach the target. Guesses are always marked as guesses.
import { DAY } from '../intel/clean.js';

export function totals(sales) {
  const months = {};
  for (const sale of sales) if (sale.paidOn) months[sale.paidOn.slice(0, 7)] = (months[sale.paidOn.slice(0, 7)] ?? 0) + Number(sale.usd || 0);
  return { paid: Object.values(months).reduce((a, b) => a + b, 0), waiting: sales.filter((s) => !s.paidOn).reduce((sum, s) => sum + Number(s.usd || 0), 0), months: Object.entries(months).sort().map(([month, usd]) => ({ month, usd })) };
}

/** How many buyers each offer alone would need. offers: [{ name, who, price, monthly }]. months: how many monthly payments fit in the time left. */
export const needs = (left, months, offers = []) => offers.map((offer) => ({ ...offer, buyers: Math.ceil(left / (offer.price * (offer.monthly ? months : 1))) }));

const workingDays = (from, to) => {
  let days = 0;
  for (let at = Date.parse(from); at <= Date.parse(to); at += DAY) if (![0, 6].includes(new Date(at).getUTCDay())) days++;
  return days;
};

/** plan: { goal, by, messagesADay, replyRate, buyRate, price, months } where months is how many months a buyer pays for within the period. */
export function path(plan, paid, today) {
  const left = Math.max(0, plan.goal - paid), days = workingDays(today, plan.by), messages = plan.messagesADay * days, replies = messages * plan.replyRate, buyers = replies * plan.buyRate, each = plan.price * plan.months;
  const buyersNeeded = each ? Math.ceil(left / each) : null, messagesNeeded = buyersNeeded && plan.replyRate * plan.buyRate ? Math.ceil(buyersNeeded / (plan.replyRate * plan.buyRate)) : null;
  return { left, days, messages, replies: Math.round(replies), buyers: Math.round(buyers * 10) / 10, brings: Math.round(buyers * each), buyersNeeded, messagesNeeded, messagesADayNeeded: messagesNeeded && days ? Math.ceil(messagesNeeded / days) : null };
}

/** Rates from the owner's own log, once there is enough of it. */
export function ownRates(leads) {
  const sent = leads.filter((l) => l.firstSent).length, replied = leads.filter((l) => l.firstSent && ['replied', 'sample', 'client'].includes(l.stage)).length, bought = leads.filter((l) => l.stage === 'client').length;
  return { sent, replied, bought, replyRate: sent >= 30 ? replied / sent : null, buyRate: replied >= 20 ? bought / replied : null };
}
