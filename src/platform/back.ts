/**
 * Кнопка «Назад» Android через History API.
 *
 * В истории всегда лежит «запасная» запись игры. Нажатие «Назад» снимает её (popstate), мы тут же
 * кладём её обратно и отдаём событие верхнему обработчику из стека: модалка закрывается,
 * игровая сцена уходит в меню, главное меню спрашивает «Выйти?». Случайно выйти нельзя.
 *
 * Ограничение Chrome (history manipulation intervention): запись, добавленную без жеста пользователя,
 * системная кнопка «Назад» пропускает, пока на странице не было ни одного касания. Поэтому
 * до первого тапа «Назад» во вкладке Chrome/PWA уходит со страницы — обойти это нельзя (браузер
 * намеренно не даёт «запереть» пользователя). После любого касания документ получает user activation,
 * и запасные записи, в том числе повторно положенные в onPopState, больше не пропускаются.
 * Android-клиент (android/) вызывает history.back() из JS, на него ограничение не действует.
 */
type BackHandler = () => void;

const handlers: BackHandler[] = [];
let exiting = false;

const STATE = { dustBelt: true };

function onPopState(): void {
  if (exiting) return;
  history.pushState(STATE, '');
  handlers[handlers.length - 1]?.();
}

export function initBackButton(): void {
  history.pushState(STATE, '');
  window.addEventListener('popstate', onPopState);
}

/** Регистрирует обработчик поверх остальных. Возвращает функцию снятия. */
export function pushBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const i = handlers.lastIndexOf(handler);
    if (i >= 0) handlers.splice(i, 1);
  };
}

/**
 * Выход из игры по подтверждению. Уходим за пределы своей записи истории: в TWA/PWA это закрывает
 * приложение (если истории больше нет — закроет следующее «Назад»), во вкладке — возврат на прошлую страницу.
 */
export function exitApp(): void {
  exiting = true;
  window.removeEventListener('popstate', onPopState);
  window.close();
  history.back();
}
