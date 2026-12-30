import type {
  CalendarEvent,
  Client,
  ClientPayment,
  CompanyProfile,
  CurrencyCode,
  FinanceEntry,
  Invoice,
  Quote,
  ServicePack,
  StaffMember,
  StoredDocument,
} from '../types';
import { getInvoiceTotalTTC, getTodayIso } from './paymentMath';
import { calculateQuoteTotals, roundCurrency } from './quoteMath';

interface SnapshotInput {
  companyProfile: CompanyProfile;
  currency: CurrencyCode;
  clients: Client[];
  staff: StaffMember[];
  packs: ServicePack[];
  quotes: Quote[];
  invoices: Invoice[];
  payments: ClientPayment[];
  financeEntries: FinanceEntry[];
  events: CalendarEvent[];
  documents: StoredDocument[];
}

export function buildAgencyDataSnapshot(data: SnapshotInput) {
  const today = getTodayIso();
  const currentMonth = today.slice(0, 7);

  const packById = new Map(data.packs.map((p) => [p.id, p]));
  const paymentsByInvoice = new Map<string, number>();
  for (const p of data.payments) {
    paymentsByInvoice.set(p.invoiceId, roundCurrency((paymentsByInvoice.get(p.invoiceId) ?? 0) + p.amount));
  }

  // Clients & MRR
  const activeClients = data.clients.filter((c) => c.status === 'actif');
  const pausedClients = data.clients.filter((c) => c.status === 'en_pause');
  const mrr = roundCurrency(activeClients.reduce((sum, c) => sum + c.monthlyAmount, 0));

  const packPerformance = data.packs.map((pack) => {
    const packClients = activeClients.filter((c) => c.packId === pack.id);
    const revenue = roundCurrency(packClients.reduce((sum, c) => sum + c.monthlyAmount, 0));
    return {
      packName: pack.shortName || pack.name,
      category: pack.serviceCategory,
      price: pack.price,
      activeClients: packClients.length,
      monthlyRevenue: revenue,
      shareOfMrrPercent: mrr > 0 ? Math.round((revenue / mrr) * 1000) / 10 : 0,
    };
  });

  // Staff & payroll
  const activeStaff = data.staff.filter((s) => s.status === 'actif');
  const monthlyPayroll = roundCurrency(activeStaff.reduce((sum, s) => sum + s.salary, 0));
  const rolesCount: Record<string, number> = {};
  for (const member of activeStaff) {
    rolesCount[member.role] = (rolesCount[member.role] ?? 0) + 1;
  }

  // Quotes
  const quoteByStatus: Record<string, { count: number; totalTTC: number }> = {};
  for (const q of data.quotes) {
    const totals = calculateQuoteTotals(q.items, q.globalDiscountPercent, q.taxRate);
    if (!quoteByStatus[q.status]) {
      quoteByStatus[q.status] = { count: 0, totalTTC: 0 };
    }
    quoteByStatus[q.status].count += 1;
    quoteByStatus[q.status].totalTTC = roundCurrency(quoteByStatus[q.status].totalTTC + totals.totalTTC);
  }
  const decidedQuotes = (quoteByStatus.accepte?.count ?? 0) + (quoteByStatus.refuse?.count ?? 0);
  const quoteAcceptanceRate =
    decidedQuotes > 0 ? Math.round(((quoteByStatus.accepte?.count ?? 0) / decidedQuotes) * 100) : null;

  // Invoices & overdue
  let totalInvoicedTTC = 0;
  let totalOutstanding = 0;
  let totalOverdue = 0;
  const overdueInvoices: {
    number: string;
    clientName: string;
    dueDate: string;
    daysOverdue: number;
    totalTTC: number;
    paid: number;
    remaining: number;
  }[] = [];
  const invoiceByStatus: Record<string, { count: number; totalTTC: number }> = {};

  for (const inv of data.invoices) {
    const totalTTC = getInvoiceTotalTTC(inv);
    const paid = paymentsByInvoice.get(inv.id) ?? 0;
    const remaining = Math.max(0, roundCurrency(totalTTC - paid));

    if (!invoiceByStatus[inv.status]) {
      invoiceByStatus[inv.status] = { count: 0, totalTTC: 0 };
    }
    invoiceByStatus[inv.status].count += 1;
    invoiceByStatus[inv.status].totalTTC = roundCurrency(invoiceByStatus[inv.status].totalTTC + totalTTC);

    if (inv.status !== 'annulee' && inv.status !== 'brouillon') {
      totalInvoicedTTC = roundCurrency(totalInvoicedTTC + totalTTC);
      totalOutstanding = roundCurrency(totalOutstanding + remaining);

      if (remaining > 0.01 && inv.dueDate < today) {
        const diffMs = new Date(today).getTime() - new Date(inv.dueDate).getTime();
        const daysOverdue = Math.max(1, Math.round(diffMs / 86400000));
        totalOverdue = roundCurrency(totalOverdue + remaining);
        overdueInvoices.push({
          number: inv.number,
          clientName: inv.clientName,
          dueDate: inv.dueDate,
          daysOverdue,
          totalTTC,
          paid,
          remaining,
        });
      }
    }
  }

  // Payments
  const totalPaymentsCollected = roundCurrency(data.payments.reduce((s, p) => s + p.amount, 0));
  const paymentsByMethod: Record<string, number> = {};
  for (const p of data.payments) {
    paymentsByMethod[p.method] = roundCurrency((paymentsByMethod[p.method] ?? 0) + p.amount);
  }

  // Client balances
  const clientBalancesMap = new Map<string, { clientName: string; billed: number; paid: number; remaining: number }>();
  for (const inv of data.invoices) {
    if (inv.status === 'annulee' || inv.status === 'brouillon') continue;
    const totalTTC = getInvoiceTotalTTC(inv);
    const paid = paymentsByInvoice.get(inv.id) ?? 0;
    const cur = clientBalancesMap.get(inv.clientName) ?? {
      clientName: inv.clientName,
      billed: 0,
      paid: 0,
      remaining: 0,
    };
    cur.billed = roundCurrency(cur.billed + totalTTC);
    cur.paid = roundCurrency(cur.paid + paid);
    cur.remaining = Math.max(0, roundCurrency(cur.billed - cur.paid));
    clientBalancesMap.set(inv.clientName, cur);
  }

  // Finances (invoice payments + manual finance entries)
  const extraRevenues = data.financeEntries.filter((f) => f.type === 'revenu');
  const expenses = data.financeEntries.filter((f) => f.type === 'depense');

  const totalExtraRevenue = roundCurrency(extraRevenues.reduce((s, f) => s + f.amount, 0));
  const totalRevenueAll = roundCurrency(totalPaymentsCollected + totalExtraRevenue);
  const totalExpensesAll = roundCurrency(expenses.reduce((s, f) => s + f.amount, 0));
  const netProfitAll = roundCurrency(totalRevenueAll - totalExpensesAll);
  const profitMarginPercent =
    totalRevenueAll > 0 ? Math.round((netProfitAll / totalRevenueAll) * 1000) / 10 : 0;

  const expensesByCategory: Record<string, number> = {};
  for (const e of expenses) {
    expensesByCategory[e.category] = roundCurrency((expensesByCategory[e.category] ?? 0) + e.amount);
  }

  // Monthly P&L (last 6 months)
  const monthlyMap = new Map<string, { month: string; revenues: number; expenses: number; profit: number }>();
  const touchMonth = (m: string) => {
    if (!monthlyMap.has(m)) monthlyMap.set(m, { month: m, revenues: 0, expenses: 0, profit: 0 });
    return monthlyMap.get(m)!;
  };
  for (const p of data.payments) {
    const bucket = touchMonth(p.date.slice(0, 7));
    bucket.revenues = roundCurrency(bucket.revenues + p.amount);
  }
  for (const f of data.financeEntries) {
    const bucket = touchMonth(f.date.slice(0, 7));
    if (f.type === 'revenu') {
      bucket.revenues = roundCurrency(bucket.revenues + f.amount);
    } else {
      bucket.expenses = roundCurrency(bucket.expenses + f.amount);
    }
  }
  const monthlyPL = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6)
    .map((m) => ({
      ...m,
      profit: roundCurrency(m.revenues - m.expenses),
    }));

  // Calendar upcoming (next 30 days)
  const in30Days = new Date(new Date(today).getTime() + 30 * 86400000).toISOString().slice(0, 10);
  const upcomingEvents = data.events
    .filter((ev) => ev.status === 'planifie' && ev.date >= today && ev.date <= in30Days)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 12)
    .map((ev) => ({
      title: ev.title,
      type: ev.type,
      date: ev.date,
      time: ev.allDay ? 'Journée' : ev.startTime,
      priority: ev.priority,
    }));

  // Documents count by category
  const docsByCategory: Record<string, number> = {};
  for (const d of data.documents) {
    docsByCategory[d.category] = (docsByCategory[d.category] ?? 0) + 1;
  }

  return {
    asOfDate: today,
    currentMonth,
    company: {
      name: data.companyProfile.name,
      currency: data.currency,
      email: data.companyProfile.email,
    },
    kpis: {
      activeClients: activeClients.length,
      pausedClients: pausedClients.length,
      mrr,
      arrProjected: roundCurrency(mrr * 12),
      activeStaff: activeStaff.length,
      monthlyPayroll,
      payrollToMrrRatioPercent: mrr > 0 ? Math.round((monthlyPayroll / mrr) * 1000) / 10 : null,
      totalInvoicedTTC,
      totalPaymentsCollected,
      totalOutstanding,
      totalOverdue,
      totalRevenueAll,
      totalExpensesAll,
      netProfitAll,
      profitMarginPercent,
      quoteAcceptanceRatePercent: quoteAcceptanceRate,
    },
    packs: packPerformance,
    topClients: [...activeClients]
      .sort((a, b) => b.monthlyAmount - a.monthlyAmount)
      .slice(0, 10)
      .map((c) => ({
        companyName: c.companyName,
        contactName: c.contactName,
        pack: packById.get(c.packId)?.shortName ?? 'N/A',
        monthlyAmount: c.monthlyAmount,
        startDate: c.startDate,
        status: c.status,
      })),
    pausedClients: pausedClients.map((c) => ({
      companyName: c.companyName,
      monthlyAmount: c.monthlyAmount,
      pack: packById.get(c.packId)?.shortName ?? 'N/A',
    })),
    staff: {
      activeCount: activeStaff.length,
      inactiveCount: data.staff.length - activeStaff.length,
      monthlyPayroll,
      byRole: rolesCount,
      members: activeStaff.map((s) => ({
        fullName: s.fullName,
        role: s.role,
        salary: s.salary,
        hireDate: s.hireDate,
      })),
    },
    quotes: {
      totalCount: data.quotes.length,
      byStatus: quoteByStatus,
      acceptanceRatePercent: quoteAcceptanceRate,
      pendingQuotes: data.quotes
        .filter((q) => q.status === 'envoye' || q.status === 'brouillon')
        .slice(0, 10)
        .map((q) => ({
          number: q.number,
          clientName: q.clientName,
          title: q.title,
          status: q.status,
          validUntil: q.validUntil,
          totalTTC: calculateQuoteTotals(q.items, q.globalDiscountPercent, q.taxRate).totalTTC,
        })),
    },
    invoices: {
      totalCount: data.invoices.length,
      byStatus: invoiceByStatus,
      overdueInvoices,
    },
    payments: {
      count: data.payments.length,
      totalCollected: totalPaymentsCollected,
      byMethod: paymentsByMethod,
      clientBalances: Array.from(clientBalancesMap.values())
        .sort((a, b) => b.remaining - a.remaining)
        .slice(0, 10),
    },
    finances: {
      totalExtraRevenue,
      totalExpenses: totalExpensesAll,
      expensesByCategory,
      monthlyPL,
    },
    calendar: {
      upcomingEventsCount: upcomingEvents.length,
      upcomingEvents,
    },
    documents: {
      storedCount: data.documents.length,
      syncedQuotesAndInvoices: data.quotes.length + data.invoices.length,
      byCategory: docsByCategory,
    },
  };
}
