// Потенциал — бизнес-логика (без DOM). Работает в браузере и в Node (для тестов).
(function (root) {
  const STATUSES = {
    request: { label: 'Заявка', color: '#7c5cff' },
    work: { label: 'В работе', color: '#e8a317' },
    done: { label: 'Выполнен', color: '#2f9e6b' },
    closed: { label: 'Закрыт', color: '#6b7280' },
    cancel: { label: 'Отменён', color: '#d64545' },
  };
  // Разрешённые переходы статусов
  const FLOW = {
    request: ['work', 'cancel'],
    work: ['done', 'request', 'cancel'],
    done: ['closed', 'work'],
    closed: ['done'],
    cancel: ['request'],
  };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : 0; };
  const round2 = (n) => Math.round(n * 100) / 100;

  function emptyDb() {
    return {
      version: 1,
      seq: 0,
      orders: [],
      staff: [],
      prices: [],
      settings: { companyPercent: 0, title: 'Потенциал' },
    };
  }

  function migrate(db) {
    const d = Object.assign(emptyDb(), db || {});
    d.settings = Object.assign(emptyDb().settings, d.settings || {});
    d.orders = (d.orders || []).map((o) => Object.assign({ works: [], expenses: [], payments: [], crew: [], history: [] }, o));
    return d;
  }

  function createOrder(db, data) {
    if (!String(data.client || '').trim()) throw new Error('Укажите клиента');
    db.seq += 1;
    const now = new Date().toISOString();
    const o = {
      id: uid(), num: db.seq, status: 'request', createdAt: now, closedAt: null,
      client: String(data.client).trim(), phone: data.phone || '', address: data.address || '',
      description: data.description || '', plannedDate: data.plannedDate || '',
      works: [], expenses: [], payments: [], crew: [],
      history: [{ at: now, text: 'Заявка создана' }],
    };
    db.orders.unshift(o);
    return o;
  }

  function totals(o) {
    const works = round2(o.works.reduce((s, w) => s + num(w.qty) * num(w.price), 0));
    const expenses = round2(o.expenses.reduce((s, e) => s + num(e.sum), 0));
    const paid = round2(o.payments.reduce((s, p) => s + num(p.sum), 0));
    return { works, expenses, paid, debt: round2(works - paid), profit: round2(works - expenses) };
  }

  function canMove(o, to) { return (FLOW[o.status] || []).includes(to); }

  function setStatus(o, to) {
    if (!canMove(o, to)) throw new Error(`Нельзя перевести из «${STATUSES[o.status].label}» в «${STATUSES[to].label}»`);
    if (to === 'work' && o.crew.length === 0) throw new Error('Назначьте хотя бы одного исполнителя');
    if (to === 'done' && o.works.length === 0) throw new Error('Добавьте выполненные работы');
    if (to === 'closed') {
      const t = totals(o);
      if (t.debt > 0) throw new Error(`Нельзя закрыть: долг клиента ${t.debt} ₽`);
      o.closedAt = new Date().toISOString();
    } else if (o.status === 'closed') {
      o.closedAt = null;
    }
    o.history.push({ at: new Date().toISOString(), text: `Статус: ${STATUSES[o.status].label} → ${STATUSES[to].label}` });
    o.status = to;
    return o;
  }

  // Распределение заработка по закрытому заказу.
  // Прибыль = работы − расходы; доля фирмы = companyPercent %; остаток делится поровну между бригадой.
  function orderEarnings(o, settings) {
    const t = totals(o);
    const company = round2(t.profit * num(settings.companyPercent) / 100);
    const pool = round2(t.profit - company);
    const n = o.crew.length;
    const each = n ? Math.floor((pool / n) * 100) / 100 : 0;
    const per = {};
    o.crew.forEach((id, i) => { per[id] = i === 0 ? round2(pool - each * (n - 1)) : each; });
    return { profit: t.profit, company, pool, per };
  }

  function inPeriod(iso, from, to) {
    if (!iso) return false;
    const d = iso.slice(0, 10);
    return (!from || d >= from) && (!to || d <= to);
  }

  function earningsReport(db, from, to) {
    const rows = {};
    db.staff.forEach((s) => { rows[s.id] = { id: s.id, name: s.name, sum: 0, orders: 0 }; });
    let company = 0, revenue = 0, profit = 0, count = 0;
    db.orders.filter((o) => o.status === 'closed' && inPeriod(o.closedAt, from, to)).forEach((o) => {
      const e = orderEarnings(o, db.settings);
      count++; company += e.company; profit += e.profit; revenue += totals(o).works;
      Object.entries(e.per).forEach(([id, sum]) => {
        if (!rows[id]) rows[id] = { id, name: '(удалён)', sum: 0, orders: 0 };
        rows[id].sum = round2(rows[id].sum + sum); rows[id].orders++;
      });
    });
    return { rows: Object.values(rows), company: round2(company), revenue: round2(revenue), profit: round2(profit), count };
  }

  function search(db, q, status) {
    q = String(q || '').toLowerCase().trim();
    const okStatus = (o) => status === 'all' ? true
      : (!status || status === 'active') ? ['request', 'work', 'done'].includes(o.status)
      : o.status === status;
    return db.orders.filter((o) => okStatus(o)
      && (!q || [o.num, o.client, o.phone, o.address, o.description].join(' ').toLowerCase().includes(q)));
  }

  const api = { STATUSES, FLOW, uid, num, round2, emptyDb, migrate, createOrder, totals, canMove, setStatus, orderEarnings, earningsReport, search };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
