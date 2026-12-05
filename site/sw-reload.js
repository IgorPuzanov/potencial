/* global self */
/* Телефонная версия: когда новая версия встала, все открытые окна приложения перезагружаются в неё
   (в том числе окна старой версии 0.1, у которой нет своего механизма обновления). */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.claim().then(() =>
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) =>
        Promise.all(clients.filter((c) => !c.url.includes('/v0.1/')).map((c) => c.navigate(c.url).catch(() => undefined))),
      ),
    ),
  );
});