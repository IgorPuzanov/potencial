// Потенциал — интерфейс
(function () {
  const C = window.Core, KEY = 'potencial-db-v1';
  let mem = null;
  function load() { try { const s = localStorage.getItem(KEY); return C.migrate(s ? JSON.parse(s) : null); } catch (e) { return mem || C.emptyDb(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { mem = db; } }
  let db = load();
  const ui = { filter: 'active', q: '', from: monthStart(), to: '' };

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '<span style="white-space:nowrap">' + (Math.round(n * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 }).replace(/\s/g, ' ') + ' ₽</span>';
  const dt = (iso) => iso ? new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
  const today = () => new Date().toISOString().slice(0, 10);
  function monthStart() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1, 12).toISOString().slice(0, 10); }
  const badge = (s) => `<span class="badge" style="background:${C.STATUSES[s].color}">${C.STATUSES[s].label}</span>`;
  const staffName = (id) => (db.staff.find((s) => s.id === id) || { name: '(удалён)' }).name;

  function toast(msg, err) {
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  }
  function guard(fn) { return (...a) => { try { fn(...a); save(); render(); } catch (e) { toast(e.message, true); } }; }

  function header(title, back) {
    return `<header>${back ? `<button class="back" data-go="${back}" aria-label="Назад">‹</button>` : '<span class="logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="cu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E0A06A"/><stop offset="1" stop-color="#9C5A22"/></linearGradient><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8FAFC"/><stop offset="1" stop-color="#94A3B8"/></linearGradient></defs><rect width="512" height="512" rx="112" fill="#0F172A"/><path d="M128 400V150q0-34 34-34h188q34 0 34 34v250h-62V178H190v222z" fill="url(#ag)"/><path d="M276 168l-96 150h66l-34 120 112-168h-70l38-102z" fill="url(#cu)" stroke="#0F172A" stroke-width="10" stroke-linejoin="round"/></svg></span>'}<h1>${esc(title)}</h1></header>`;
  }
  function tabs(cur) {
    const t = [['orders', '☰', 'Заказы'], ['earn', '₽', 'Заработок'], ['more', '⚙', 'Ещё']];
    return `<nav class="tabs">${t.map(([k, i, l]) => `<button class="${cur === k ? 'on' : ''}" data-go="#/${k}"><b>${i}</b>${l}</button>`).join('')}</nav>`;
  }

  // ---------- Экраны ----------
  function viewOrders() {
    const list = C.search(db, ui.q, ui.filter);
    const f = [['active', 'Активные'], ['request', 'Заявки'], ['work', 'В работе'], ['done', 'Выполнены'], ['closed', 'Закрыты'], ['cancel', 'Отменены'], ['all', 'Все']];
    const count = (k) => C.search(db, '', k).length;
    return header('Потенциал') + `<main>
      <input id="q" type="search" placeholder="Поиск: клиент, телефон, адрес, №" value="${esc(ui.q)}">
      <div class="chips">${f.map(([k, l]) => `<button data-filter="${k}" class="${ui.filter === k ? 'on' : ''}">${l} · ${count(k)}</button>`).join('')}</div>
      ${list.length ? list.map((o) => { const t = C.totals(o); return `<a class="card order" data-go="#/order/${o.id}">
        <div class="top"><span class="num">№${o.num} · ${dt(o.createdAt)}${o.plannedDate ? ' · план ' + dt(o.plannedDate) : ''}</span>${badge(o.status)}</div>
        <div class="cl">${esc(o.client)}</div>
        <div class="top"><span class="sub">${esc(o.address || o.description || '—')}</span><span class="sum">${t.works ? money(t.works) : ''}</span></div>
        ${t.debt > 0 && ['done', 'work'].includes(o.status) ? `<div class="sub" style="color:var(--bad)">Долг ${money(t.debt)}</div>` : ''}
      </a>`; }).join('') : `<div class="empty">Заказов нет.<br>Нажмите «+», чтобы принять заявку.</div>`}
      </main><button class="btn fab" data-go="#/new" aria-label="Новая заявка">+</button>` + tabs('orders');
  }

  function viewNew() {
    return header('Новая заявка', '#/orders') + `<main><form id="newf" class="card">
      <label>Клиент *</label><input name="client" required autocomplete="off" placeholder="ФИО или организация">
      <label>Телефон</label><input name="phone" type="tel" placeholder="+7…">
      <label>Адрес / объект</label><input name="address">
      <label>Что нужно сделать</label><textarea name="description"></textarea>
      <label>Плановая дата</label><input name="plannedDate" type="date">
      <div style="height:14px"></div><button class="btn wide">Создать заявку</button></form></main>`;
  }

  function viewOrder(id) {
    const o = db.orders.find((x) => x.id === id);
    if (!o) return header('Не найден', '#/orders') + '<main><div class="empty">Заказ не найден</div></main>';
    const t = C.totals(o), lock = o.status === 'closed' || o.status === 'cancel';
    const next = C.FLOW[o.status].map((s) => `<button class="btn ${s === 'cancel' || (C.FLOW[o.status][0] !== s) ? 'ghost' : ''}" data-status="${s}">${{ work: 'В работу', done: 'Выполнен', closed: 'Закрыть заказ', cancel: 'Отменить', request: 'Вернуть в заявки' }[s]}${o.status === 'closed' && s === 'done' ? ' (переоткрыть)' : ''}</button>`).join('');
    const earn = C.orderEarnings(o, db.settings);
    return header('Заказ №' + o.num, '#/orders') + `<main>
      <div class="card"><div class="top row" style="justify-content:space-between"><b style="font-size:18px">${esc(o.client)}</b><span class="fit">${badge(o.status)}</span></div>
        ${o.phone ? `<div><a class="tel" href="tel:${esc(o.phone)}">📞 ${esc(o.phone)}</a></div>` : ''}
        ${o.address ? `<div class="sub">📍 ${esc(o.address)}</div>` : ''}
        ${o.description ? `<div style="margin-top:6px">${esc(o.description)}</div>` : ''}
        <div class="sub" style="margin-top:6px;color:var(--mute);font-size:13px">Создан ${dt(o.createdAt)}${o.plannedDate ? ' · план ' + dt(o.plannedDate) : ''}${o.closedAt ? ' · закрыт ' + dt(o.closedAt) : ''}</div>
        ${lock ? '' : `<div style="margin-top:8px"><button class="btn ghost sm" data-act="edit">Изменить</button></div>`}
      </div>
      <div class="flow">${next}</div>
      <div class="kpis" style="margin-top:10px"><div class="kpi"><div class="v">${money(t.works)}</div><div class="l">Сумма работ</div></div>
        <div class="kpi"><div class="v">${money(t.paid)}</div><div class="l">Оплачено</div></div>
        <div class="kpi ${t.debt > 0 ? 'debt' : ''}"><div class="v">${money(t.debt)}</div><div class="l">Долг клиента</div></div>
        <div class="kpi"><div class="v">${money(t.profit)}</div><div class="l">Прибыль (после расходов)</div></div></div>

      <h3>Бригада</h3><div class="card">${o.crew.length ? o.crew.map((c) => `<div class="line"><span>${esc(staffName(c))}</span><span class="m">${o.status === 'closed' || o.status === 'done' ? money(earn.per[c]) : ''}</span></div>`).join('') : '<div class="m" style="color:var(--mute)">Не назначена</div>'}
        ${lock ? '' : `<div style="margin-top:8px"><button class="btn ghost sm" data-act="crew">Назначить</button></div>`}</div>

      <h3>Работы</h3><div class="card">${o.works.map((w, i) => `<div class="line"><span>${esc(w.name)}<div class="m">${C.num(w.qty)} × ${money(C.num(w.price))}</div></span><span class="row fit"><b>${money(C.num(w.qty) * C.num(w.price))}</b>${lock ? '' : `<button class="btn bad" data-del="works:${i}" aria-label="Удалить">✕</button>`}</span></div>`).join('') || '<div class="m" style="color:var(--mute)">Пока нет</div>'}
        ${lock ? '' : `<div style="margin-top:8px"><button class="btn ghost sm" data-act="work">+ Работа</button></div>`}</div>

      <h3>Расходы (материалы и пр.)</h3><div class="card">${o.expenses.map((e, i) => `<div class="line"><span>${esc(e.name)}</span><span class="row fit"><b>${money(C.num(e.sum))}</b>${lock ? '' : `<button class="btn bad" data-del="expenses:${i}">✕</button>`}</span></div>`).join('') || '<div class="m" style="color:var(--mute)">Нет</div>'}
        ${lock ? '' : `<div style="margin-top:8px"><button class="btn ghost sm" data-act="expense">+ Расход</button></div>`}</div>

      <h3>Оплаты</h3><div class="card">${o.payments.map((p, i) => `<div class="line"><span>${dt(p.date)}<div class="m">${esc(p.note || '')}</div></span><span class="row fit"><b>${money(C.num(p.sum))}</b>${lock ? '' : `<button class="btn bad" data-del="payments:${i}">✕</button>`}</span></div>`).join('') || '<div class="m" style="color:var(--mute)">Нет</div>'}
        ${lock ? '' : `<div style="margin-top:8px" class="row"><button class="btn ghost sm fit" data-act="pay">+ Оплата</button>${t.debt > 0 ? `<button class="btn ghost sm fit" data-act="payall">Оплачено полностью (${money(t.debt)})</button>` : ''}</div>`}</div>

      <h3>Распределение заработка</h3><div class="card">
        <div class="line"><span>Прибыль</span><b>${money(earn.profit)}</b></div>
        <div class="line"><span>Доля фирмы (${C.num(db.settings.companyPercent)}%)</span><b>${money(earn.company)}</b></div>
        <div class="line"><span>Бригаде</span><b>${money(earn.pool)}</b></div>
        <div class="m" style="color:var(--mute);font-size:12px;margin-top:4px">В отчёт «Заработок» попадает после закрытия заказа.</div></div>

      <h3>История</h3><div class="card hist">${o.history.slice().reverse().map((h) => `<div>${new Date(h.at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })} — ${esc(h.text)}</div>`).join('')}</div>
      </main>`;
  }

  function viewEarn() {
    const r = C.earningsReport(db, ui.from, ui.to);
    return header('Заработок') + `<main>
      <div class="row"><div><label>С</label><input type="date" id="from" value="${ui.from}"></div><div><label>По</label><input type="date" id="to" value="${ui.to}"></div></div>
      <div class="chips" style="margin-top:8px"><button data-period="month">Этот месяц</button><button data-period="prev">Прошлый месяц</button><button data-period="all">Всё время</button></div>
      <div class="kpis"><div class="kpi"><div class="v">${r.count}</div><div class="l">Закрыто заказов</div></div>
        <div class="kpi"><div class="v">${money(r.revenue)}</div><div class="l">Выручка</div></div>
        <div class="kpi"><div class="v">${money(r.profit)}</div><div class="l">Прибыль</div></div>
        <div class="kpi"><div class="v">${money(r.company)}</div><div class="l">Доля фирмы</div></div></div>
      <h3>По сотрудникам</h3><div class="card">${r.rows.length ? r.rows.sort((a, b) => b.sum - a.sum).map((x) => `<div class="line"><span>${esc(x.name)}<div class="m">заказов: ${x.orders}</div></span><b>${money(x.sum)}</b></div>`).join('') : '<div class="m" style="color:var(--mute)">Добавьте сотрудников в разделе «Ещё»</div>'}</div>
      <h3>Неоплаченные долги</h3><div class="card">${(() => { const d = db.orders.filter((o) => ['work', 'done'].includes(o.status) && C.totals(o).debt > 0); return d.length ? d.map((o) => `<div class="line" data-go="#/order/${o.id}" style="cursor:pointer"><span>№${o.num} ${esc(o.client)}</span><b style="color:var(--bad)">${money(C.totals(o).debt)}</b></div>`).join('') : '<div class="m" style="color:var(--mute)">Долгов нет</div>'; })()}</div>
      </main>` + tabs('earn');
  }

  function viewMore() {
    return header('Ещё') + `<main>
      <h3>Сотрудники</h3><div class="card">${db.staff.map((s) => `<div class="line"><span>${esc(s.name)}</span><button class="btn bad" data-delstaff="${s.id}">✕</button></div>`).join('') || '<div class="m" style="color:var(--mute)">Пока никого</div>'}
        <form id="staffadd" class="row" style="margin-top:8px"><input name="name" placeholder="Имя сотрудника" required><button class="btn fit">Добавить</button></form></div>
      <h3>Прайс работ</h3><div class="card">${db.prices.map((p) => `<div class="line"><span>${esc(p.name)}<div class="m">${money(C.num(p.price))}${p.unit ? ' / ' + esc(p.unit) : ''}</div></span><button class="btn bad" data-delprice="${p.id}">✕</button></div>`).join('') || '<div class="m" style="color:var(--mute)">Пусто — добавьте типовые работы для быстрого выбора</div>'}
        <form id="priceadd" style="margin-top:8px"><input name="name" placeholder="Название работы" required><div class="row" style="margin-top:6px"><input name="price" inputmode="decimal" placeholder="Цена, ₽" required><input name="unit" placeholder="Ед. (шт, м)"><button class="btn fit">+</button></div></form></div>
      <h3>Расчёт заработка</h3><div class="card"><label style="margin-top:0">Доля фирмы с прибыли заказа, %</label>
        <input id="cp" inputmode="decimal" value="${C.num(db.settings.companyPercent)}"><div class="m" style="color:var(--mute);font-size:12px;margin-top:6px">Прибыль = сумма работ − расходы. После вычета доли фирмы остаток делится поровну между бригадой заказа.</div></div>
      <h3>Данные</h3><div class="card"><div class="m" style="color:var(--mute);font-size:13px;margin-bottom:8px">Данные хранятся на этом устройстве. Делайте резервную копию регулярно.</div>
        <div class="flow"><button class="btn ghost" data-act="export">Скачать копию</button><label class="btn ghost" style="margin:0;color:var(--acc)">Загрузить копию<input type="file" id="imp" accept=".json,application/json" hidden></label><button class="btn ghost" data-act="demo">Демо-данные</button></div></div>
      <div class="m" style="text-align:center;color:var(--mute);font-size:12px;margin-top:16px">Потенциал · версия 0.1</div>
      </main>` + tabs('more');
  }

  // ---------- Шторки (формы) ----------
  function sheet(html, onSubmit) {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<form class="sheet">${html}<div class="row" style="margin-top:14px"><button type="button" class="btn ghost" data-x>Отмена</button><button class="btn">Сохранить</button></div></form>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.hasAttribute('data-x')) close(); });
    bg.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      try { onSubmit(Object.fromEntries(new FormData(e.target)), e.target); save(); close(); render(); } catch (err) { toast(err.message, true); }
    });
    const f = bg.querySelector('input:not([type=hidden]),textarea'); if (f && matchMedia('(pointer:fine)').matches) f.focus();
  }

  function orderAction(o, act) {
    const log = (t) => o.history.push({ at: new Date().toISOString(), text: t });
    if (act === 'work') {
      sheet(`<h2>Работа</h2>${db.prices.length ? `<label>Из прайса</label><select id="pp"><option value="">— вручную —</option>${db.prices.map((p) => `<option value="${p.id}">${esc(p.name)} — ${money(C.num(p.price))}</option>`).join('')}</select>` : ''}
        <label>Название</label><input name="name" required><div class="row"><div><label>Кол-во</label><input name="qty" inputmode="decimal" value="1" required></div><div><label>Цена, ₽</label><input name="price" inputmode="decimal" required></div></div>`,
        (d) => { if (C.num(d.qty) <= 0) throw new Error('Количество должно быть больше 0'); o.works.push({ name: d.name.trim(), qty: C.num(d.qty), price: C.num(d.price) }); log(`Работа: ${d.name}`); });
      const pp = $('#pp'); if (pp) pp.onchange = () => { const p = db.prices.find((x) => x.id === pp.value); if (p) { const f = pp.form; f.name.value = p.name; f.price.value = p.price; } };
    } else if (act === 'expense') {
      sheet(`<h2>Расход</h2><label>Что</label><input name="name" required placeholder="Кабель, автомат, бензин…"><label>Сумма, ₽</label><input name="sum" inputmode="decimal" required>`,
        (d) => { o.expenses.push({ name: d.name.trim(), sum: C.num(d.sum) }); log(`Расход: ${d.name} ${d.sum} ₽`); });
    } else if (act === 'pay') {
      sheet(`<h2>Оплата</h2><label>Сумма, ₽</label><input name="sum" inputmode="decimal" required value="${Math.max(0, C.totals(o).debt) || ''}"><label>Дата</label><input name="date" type="date" value="${today()}"><label>Комментарий</label><input name="note" placeholder="наличные / перевод">`,
        (d) => { if (C.num(d.sum) <= 0) throw new Error('Сумма должна быть больше 0'); o.payments.push({ sum: C.num(d.sum), date: d.date || today(), note: d.note }); log(`Оплата ${d.sum} ₽`); });
    } else if (act === 'payall') {
      const debt = C.totals(o).debt; o.payments.push({ sum: debt, date: today(), note: '' }); log(`Оплата ${debt} ₽`); save(); render();
    } else if (act === 'crew') {
      if (!db.staff.length) { toast('Сначала добавьте сотрудников в разделе «Ещё»', true); return; }
      sheet(`<h2>Бригада</h2>${db.staff.map((s) => `<label class="check"><input type="checkbox" name="s_${s.id}" ${o.crew.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}`,
        (d) => { o.crew = db.staff.filter((s) => d['s_' + s.id]).map((s) => s.id); log('Бригада: ' + (o.crew.map(staffName).join(', ') || '—')); });
    } else if (act === 'edit') {
      sheet(`<h2>Заказ №${o.num}</h2><label>Клиент</label><input name="client" required value="${esc(o.client)}"><label>Телефон</label><input name="phone" type="tel" value="${esc(o.phone)}"><label>Адрес / объект</label><input name="address" value="${esc(o.address)}"><label>Описание</label><textarea name="description">${esc(o.description)}</textarea><label>Плановая дата</label><input name="plannedDate" type="date" value="${esc(o.plannedDate)}">`,
        (d) => { Object.assign(o, d); log('Данные изменены'); });
    }
  }

  // ---------- Роутер и события ----------
  function render() {
    const h = location.hash || '#/orders', app = $('#app');
    const m = h.match(/^#\/order\/(.+)$/);
    app.innerHTML = m ? viewOrder(m[1]) : h === '#/new' ? viewNew() : h === '#/earn' ? viewEarn() : h === '#/more' ? viewMore() : viewOrders();
    const q = $('#q'); if (q) q.oninput = () => { ui.q = q.value; const pos = q.selectionStart; render(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
    const nf = $('#newf'); if (nf) nf.onsubmit = (e) => { e.preventDefault(); try { const o = C.createOrder(db, Object.fromEntries(new FormData(nf))); save(); location.hash = '#/order/' + o.id; toast('Заявка №' + o.num + ' создана'); } catch (err) { toast(err.message, true); } };
    const sa = $('#staffadd'); if (sa) sa.onsubmit = guard((e) => { e.preventDefault(); db.staff.push({ id: C.uid(), name: sa.name.value.trim() }); });
    const pa = $('#priceadd'); if (pa) pa.onsubmit = guard((e) => { e.preventDefault(); db.prices.push({ id: C.uid(), name: pa.name.value.trim(), price: C.num(pa.price.value), unit: pa.unit.value.trim() }); });
    const cp = $('#cp'); if (cp) cp.onchange = guard(() => { const v = C.num(cp.value); if (v < 0 || v > 100) throw new Error('От 0 до 100'); db.settings.companyPercent = v; toast('Сохранено'); });
    ['from', 'to'].forEach((k) => { const el = $('#' + k); if (el) el.onchange = () => { ui[k] = el.value; render(); }; });
    const imp = $('#imp'); if (imp) imp.onchange = () => { const f = imp.files[0]; if (!f) return; f.text().then((t) => { try { const d = JSON.parse(t); if (!d.orders) throw 0; if (!confirmReplace()) return; db = C.migrate(d); save(); render(); toast('Копия загружена'); } catch (e) { toast('Файл не подходит', true); } }); };
    window.scrollTo(0, 0);
  }
  function confirmReplace() { return db.orders.length === 0 || window.confirm('Заменить текущие данные загруженной копией?'); }

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); location.hash = g.dataset.go; return; }
    const f = e.target.closest('[data-filter]'); if (f) { ui.filter = f.dataset.filter; render(); return; }
    const p = e.target.closest('[data-period]'); if (p) {
      const d = new Date();
      if (p.dataset.period === 'month') { ui.from = monthStart(); ui.to = ''; }
      else if (p.dataset.period === 'prev') { ui.from = new Date(d.getFullYear(), d.getMonth() - 1, 1, 12).toISOString().slice(0, 10); ui.to = new Date(d.getFullYear(), d.getMonth(), 0, 12).toISOString().slice(0, 10); }
      else { ui.from = ''; ui.to = ''; }
      render(); return;
    }
    const m = location.hash.match(/^#\/order\/(.+)$/), o = m && db.orders.find((x) => x.id === m[1]);
    const s = e.target.closest('[data-status]'); if (s && o) { guard(() => { C.setStatus(o, s.dataset.status); toast(C.STATUSES[o.status].label); })(); return; }
    const del = e.target.closest('[data-del]'); if (del && o) { const [k, i] = del.dataset.del.split(':'); guard(() => { const [x] = o[k].splice(+i, 1); o.history.push({ at: new Date().toISOString(), text: 'Удалено: ' + (x.name || (x.sum + ' ₽')) }); })(); return; }
    const a = e.target.closest('[data-act]'); if (a) {
      if (o) return orderAction(o, a.dataset.act);
      if (a.dataset.act === 'export') { const b = new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' }); const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = `potencial-${today()}.json`; l.click(); return; }
      if (a.dataset.act === 'demo') { if (!confirmReplace()) return; db = demo(); save(); render(); toast('Демо-данные загружены'); return; }
    }
    const ds = e.target.closest('[data-delstaff]'); if (ds) { if (db.orders.some((o) => o.crew.includes(ds.dataset.delstaff) && o.status !== 'closed')) return toast('Сотрудник назначен на активный заказ', true); guard(() => { db.staff = db.staff.filter((x) => x.id !== ds.dataset.delstaff); })(); return; }
    const dp = e.target.closest('[data-delprice]'); if (dp) { guard(() => { db.prices = db.prices.filter((x) => x.id !== dp.dataset.delprice); })(); }
  });

  function demo() {
    const d = C.emptyDb(); d.settings.companyPercent = 20;
    const [a, b, c] = ['Иван Петров', 'Сергей Козлов', 'Алексей Смирнов'].map((name) => { const s = { id: C.uid(), name }; d.staff.push(s); return s.id; });
    d.prices = [['Замер сопротивления изоляции', 350, 'линия'], ['Проверка петли фаза-ноль', 300, 'точка'], ['Испытание УЗО', 400, 'шт'], ['Технический отчёт', 3000, 'шт']].map(([name, price, unit]) => ({ id: C.uid(), name, price, unit }));
    const o1 = C.createOrder(d, { client: 'ООО «СтройМонтаж»', phone: '+7 900 123-45-67', address: 'ул. Ленина, 15, склад', description: 'Электроизмерения перед вводом в эксплуатацию' });
    o1.crew = [a, b]; o1.works = [{ name: 'Замер сопротивления изоляции', qty: 24, price: 350 }, { name: 'Технический отчёт', qty: 1, price: 3000 }]; o1.expenses = [{ name: 'Бензин', sum: 800 }];
    C.setStatus(o1, 'work'); C.setStatus(o1, 'done'); o1.payments = [{ sum: 11400, date: today(), note: 'перевод' }]; C.setStatus(o1, 'closed');
    const o2 = C.createOrder(d, { client: 'ТСЖ «Рассвет»', phone: '+7 911 555-00-11', address: 'пр. Мира, 8', description: 'Испытание УЗО в щитах', plannedDate: today() });
    o2.crew = [b, c]; C.setStatus(o2, 'work'); o2.works = [{ name: 'Испытание УЗО', qty: 12, price: 400 }]; o2.payments = [{ sum: 2000, date: today(), note: 'аванс' }];
    C.createOrder(d, { client: 'Кафе «Уют»', phone: '+7 922 000-77-88', address: 'ул. Садовая, 3', description: 'Проверка петли фаза-ноль, 10 точек' });
    return d;
  }

  window.addEventListener('hashchange', render);
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
