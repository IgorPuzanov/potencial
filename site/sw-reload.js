/* global self */
/* Телефонная версия: когда встала НОВАЯ версия поверх старой, все открытые окна приложения перезагружаются в неё
   (в том числе окна старой версии 0.1, у которой нет своего механизма обновления).
   При самой первой установке старой версии нет — окна не трогаем, чтобы первый запуск не шёл дважды. */
let isUpdate = false;
self.addEventListener('install', () => {
  isUpdate = !!self.registration.active;
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.claim().then(() =>
      !isUpdate
        ? undefined
        : self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) =>
            Promise.all(clients.filter((c) => !c.url.includes('/v0.1/')).map((c) => c.navigate(c.url).catch(() => undefined))),
          ),
    ),
  );
});