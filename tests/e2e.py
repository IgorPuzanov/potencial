"""Сквозной сценарий в Chromium (экран смартфона): заявка → бригада → работы → расход → оплата → закрытие → заработок."""
import pathlib, sys
from playwright.sync_api import sync_playwright
URL = pathlib.Path('dist/standalone.html').resolve().as_uri()
SS = pathlib.Path('screenshots'); errors = []; step = 0
def shot(p, name):
    global step; step += 1; p.screenshot(path=str(SS / f'{step:02d}-{name}.png'), full_page=True)
def ok(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg)
    if not cond: errors.append(msg)
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    p = ctx.new_page(); p.on('pageerror', lambda e: errors.append('JS: ' + str(e))); p.on('dialog', lambda d: d.accept())
    p.goto(URL); ok('Заказов нет' in p.content(), 'пустой список'); shot(p, 'pustoy-spisok')
    # сотрудники и прайс
    p.click('text=Ещё')
    for n in ['Иван Петров', 'Сергей Козлов']: p.fill('#staffadd input[name=name]', n); p.click('#staffadd button')
    p.fill('#priceadd input[name=name]', 'Замер сопротивления изоляции'); p.fill('#priceadd input[name=price]', '350'); p.fill('#priceadd input[name=unit]', 'линия'); p.click('#priceadd button')
    p.fill('#cp', '20'); p.press('#cp', 'Tab'); ok(p.locator('text=Иван Петров').count() == 1, 'сотрудник добавлен'); shot(p, 'eshche-nastroyki')
    # заявка
    p.click('text=Заказы'); p.click('.fab'); shot(p, 'novaya-zayavka')
    p.click('#newf button'); ok('#/new' in p.url, 'нельзя создать без клиента')
    p.fill('[name=client]', 'ООО Тест'); p.fill('[name=phone]', '+7 900 000-00-00'); p.fill('[name=address]', 'ул. Пробная, 1'); p.fill('[name=description]', 'Замеры изоляции'); p.click('#newf button')
    p.wait_for_selector('text=Заказ №1'); ok('Заказ №1' in p.inner_text('header'), 'заявка №1 создана, открыта карточка')
    p.click('[data-status=work]'); ok(p.locator('.toast.err').count() == 1, 'в работу без бригады — запрет'); p.wait_for_timeout(2700)
    p.click('[data-act=crew]'); p.check('text=Иван Петров'); p.check('text=Сергей Козлов'); p.click('.sheet button:not(.ghost)')
    p.click('[data-status=work]'); ok('В работе' in p.inner_text('main'), 'статус «В работе»')
    p.click('[data-act=work]'); p.select_option('#pp', index=1); p.fill('.sheet [name=qty]', '10'); shot(p, 'dobavlenie-raboty'); p.click('.sheet button:not(.ghost)')
    p.click('[data-act=expense]'); p.fill('.sheet [name=name]', 'Бензин'); p.fill('.sheet [name=sum]', '500'); p.click('.sheet button:not(.ghost)')
    p.click('[data-status=done]'); p.click('[data-status=closed]'); ok(p.locator('.toast.err').count() >= 1, 'закрыть с долгом — запрет'); p.wait_for_timeout(2700)
    p.click('[data-act=pay]'); p.fill('.sheet [name=sum]', '1500'); p.click('.sheet button:not(.ghost)')
    ok('2 000 ₽' in p.inner_text('main'), 'долг 2000 после частичной оплаты'); shot(p, 'kartochka-vypolnen')
    p.click('[data-act=payall]'); p.click('[data-status=closed]'); ok('Закрыт' in p.inner_text('main .badge'), 'заказ закрыт'); shot(p, 'kartochka-zakryt')
    p.click('.back'); p.click('[data-filter=closed]'); ok(p.locator('.order').count() == 1, 'фильтр «Закрыты»'); 
    p.click('text=Заработок'); p.wait_for_selector('text=По сотрудникам'); import re; t = re.sub(r'[\s\u00a0\u202f]+', ' ', p.inner_text('main'))
    # 3500 − 500 = 3000; фирма 20% = 600; бригаде 2400 → по 1200
    ok('3 000 ₽' in t and '600 ₽' in t and t.count('1 200 ₽') == 2, 'заработок: прибыль 3000, фирма 600, по 1200'); shot(p, 'zarabotok')
    p.reload(); p.click('text=Заказы'); p.click('[data-filter=all]'); ok(p.locator('.order').count() == 1, 'данные сохраняются после перезагрузки')
    # демо и десктоп
    p.click('text=Ещё'); p.click('[data-act=demo]'); p.click('text=Заказы'); shot(p, 'spisok-zakazov')
    p.fill('#q', 'уют'); ok(p.locator('.order').count() == 1, 'поиск'); p.fill('#q', '')
    p.locator('.order').first.click(); shot(p, 'kartochka-v-rabote')
    d = b.new_page(viewport={'width': 1280, 'height': 800}); d.goto(URL); d.click('text=Ещё'); d.click('[data-act=demo]'); d.click('nav [data-go="#/orders"]'); d.wait_for_selector('.order'); d.screenshot(path=str(SS / '99-kompyuter.png'))
    b.close()
print('ОШИБКИ:', errors) if errors else print('ВСЁ ПРОЙДЕНО'); sys.exit(1 if errors else 0)
