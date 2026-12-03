const test = require('node:test'), assert = require('node:assert');
const C = require('../src/core.js');
function setup() { const db = C.emptyDb(); db.staff = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]; return db; }

test('создание заявки и нумерация', () => {
  const db = setup(); const o1 = C.createOrder(db, { client: 'X' }); const o2 = C.createOrder(db, { client: 'Y' });
  assert.equal(o1.num, 1); assert.equal(o2.num, 2); assert.equal(o1.status, 'request'); assert.equal(db.orders[0], o2);
  assert.throws(() => C.createOrder(db, { client: '  ' }), /клиента/);
});
test('итоги заказа', () => {
  const o = C.createOrder(setup(), { client: 'X' });
  o.works = [{ qty: '2', price: '1500,5' }, { qty: 1, price: 1000 }]; o.expenses = [{ sum: 500 }]; o.payments = [{ sum: 2000 }];
  assert.deepEqual(C.totals(o), { works: 4001, expenses: 500, paid: 2000, debt: 2001, profit: 3501 });
});
test('правила статусов', () => {
  const o = C.createOrder(setup(), { client: 'X' });
  assert.throws(() => C.setStatus(o, 'done'), /Нельзя перевести/);
  assert.throws(() => C.setStatus(o, 'work'), /исполнителя/);
  o.crew = ['a']; C.setStatus(o, 'work');
  assert.throws(() => C.setStatus(o, 'done'), /работы/);
  o.works = [{ qty: 1, price: 1000 }]; C.setStatus(o, 'done');
  assert.throws(() => C.setStatus(o, 'closed'), /долг/);
  o.payments = [{ sum: 1000 }]; C.setStatus(o, 'closed'); assert.ok(o.closedAt);
  C.setStatus(o, 'done'); assert.equal(o.closedAt, null);
  assert.ok(o.history.length >= 5);
});
test('распределение заработка без потери копеек', () => {
  const o = C.createOrder(setup(), { client: 'X' }); o.crew = ['a', 'b', 'c']; o.works = [{ qty: 1, price: 1000 }];
  const e = C.orderEarnings(o, { companyPercent: 0 });
  const sum = Object.values(e.per).reduce((s, x) => s + x, 0);
  assert.equal(C.round2(sum), 1000); assert.equal(e.per.b, 333.33); assert.equal(e.per.a, 333.34);
  const e2 = C.orderEarnings(o, { companyPercent: 20 }); assert.equal(e2.company, 200); assert.equal(e2.pool, 800);
});
test('полный цикл и отчёт за период', () => {
  const db = setup(); db.settings.companyPercent = 10;
  const o = C.createOrder(db, { client: 'X' }); o.crew = ['a', 'b']; C.setStatus(o, 'work');
  o.works = [{ qty: 10, price: 350 }]; o.expenses = [{ sum: 500 }]; C.setStatus(o, 'done');
  o.payments = [{ sum: 3500 }]; C.setStatus(o, 'closed');
  const open = C.createOrder(db, { client: 'Y' }); open.works = [{ qty: 1, price: 9999 }];
  const today = new Date().toISOString().slice(0, 10);
  const r = C.earningsReport(db, today, today);
  assert.equal(r.count, 1); assert.equal(r.revenue, 3500); assert.equal(r.profit, 3000); assert.equal(r.company, 300);
  assert.equal(r.rows.find((x) => x.id === 'a').sum, 1350); assert.equal(r.rows.find((x) => x.id === 'c').sum, 0);
  assert.equal(C.earningsReport(db, '2000-01-01', '2000-01-31').count, 0);
});
test('поиск и фильтры', () => {
  const db = setup(); C.createOrder(db, { client: 'Иванов', phone: '8900' }); const o = C.createOrder(db, { client: 'Петров' });
  o.crew = ['a']; C.setStatus(o, 'cancel');
  assert.equal(C.search(db, 'иван', 'active').length, 1); assert.equal(C.search(db, '', 'active').length, 1);
  assert.equal(C.search(db, '', 'all').length, 2); assert.equal(C.search(db, '8900', 'all').length, 1); assert.equal(C.search(db, '', 'cancel').length, 1);
});
test('миграция старых/пустых данных', () => {
  const d = C.migrate({ orders: [{ id: 1, status: 'request' }] }); assert.deepEqual(d.orders[0].works, []); assert.equal(d.settings.companyPercent, 0);
  assert.equal(C.migrate(null).orders.length, 0);
});
