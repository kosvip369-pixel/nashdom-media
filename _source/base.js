'use strict';
const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const listen = (selector, action) => all(selector).forEach(button => button.addEventListener('click', () => action(button)));
const pressed = (element, value) => element.setAttribute('aria-pressed', String(value));
const amount = price => price.toLocaleString('ru-RU').replace(/(?<=\d) (?=\d)/g, '\u00a0') + '\u00a0₽';
const plural = (n, singular, few, many) => n % 100 >= 11 && n % 100 <= 14 ? many : n % 10 === 1 ? singular : n % 10 >= 2 && n % 10 <= 4 ? few : many;

// Navigation, gallery and dialogs
function menu(open) {
  one('#menu').setAttribute('aria-expanded', open);
  one('#header').classList.toggle('open', open);
}
listen('#menu', button => menu(button.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', e => {
  if (!e.target.closest('#menu')) menu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && one('#header.open')) {menu(false); one('#menu').focus();}
});
document.addEventListener('focusin', e => { if (!e.target.closest('#header')) menu(false); });
