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

if (one(".gallery")) {
  const old = {"#how":"razmeshchenie/","#clients":"stati/","#why":"razmeshchenie/","#map":"adresa/","#price":"ceny/","#contact":"kontakty/","#leads":"boty/","#uk":"dlya-uk/"};
  if(old[location.hash]) location.replace(old[location.hash]);
  // The steel leaves slide independently. Move the poster only behind closed doors.
  const scenes = [
    ['coffee.webp','Кофейня','Реклама кофе с собой и круассана в лифте'],
    ['flowers.webp','Цветы','Афиша цветочного магазина в лифте'],
    ['optics.webp','Оптика','Рекламный макет для салона оптики']
  ];
  const lift = one('.gallery');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let slide = 0, targetSlide = 0, trip = 0, counter;
  function variantsFor(src) {
    const name = src.split('.')[0];
    return name+'-480.webp 480w, '+name+'-800.webp 800w, '+src+' 1254w';
  }
  function displaySlide(next) {
    slide = next;
    const [src, name, alt] = scenes[next];
    one('#scene').srcset = variantsFor(src);
    one('#scene').src = src;
    one('#scene').alt = 'Визуализация. ' + alt;
    one('#slideName').textContent = name;
    one('#slideNum').textContent = String(next+1).padStart(2,'0');
    one('.line i').style.transform = 'translateX(' + next*100 + '%)';
  }
  function changeSlide(step, initial = false) {
    const turn = ++trip;
    lift.classList.add('started');
    targetSlide = (targetSlide + step + scenes.length) % scenes.length;
    clearInterval(counter);
    if (reduce.matches) {
      displaySlide(targetSlide);
      lift.classList.remove('moving','arrival');
      return;
    }
    const preload = new Image();
    preload.sizes = one('#scene').sizes;
    preload.srcset = variantsFor(scenes[targetSlide][0]);
    preload.src = scenes[targetSlide][0];
    const ready = preload.decode ? preload.decode().catch(() => {}) : Promise.resolve();
    lift.classList.toggle('arrival', initial);
    lift.classList.add('moving');
    let floor = initial ? 1 : 4;
    const indicate = () => {one('#level').textContent = String(floor).padStart(2, '0');};
    indicate();
    counter = setInterval(() => {
      floor = Math.min(7, floor+1);
      indicate();
      if (floor === 7) clearInterval(counter);
    }, initial ? 120 : 180);
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    Promise.all([pause(initial ? 810 : 730),Promise.race([ready,pause(1600)])]).then(() => {
      if (turn !== trip) return;
      displaySlide(targetSlide);
      lift.classList.remove('moving','arrival');
    });
  }
  listen('[data-step]', el => changeSlide(Number(el.dataset.step)));
  listen('header .brand', () => {
    if (lift.getBoundingClientRect().top > -lift.clientHeight) changeSlide(0);
  });
  if (!location.hash || location.hash === '#home') {
    if ('IntersectionObserver' in window) {
      const entrance = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        entrance.disconnect();
        if (!trip) changeSlide(0,true);
      }, {threshold:.16});
      entrance.observe(lift);
    } else changeSlide(0,true);
  }
  let origin;
  one('.visual').addEventListener('touchstart', e => {origin = e.touches[0];}, {passive:true});
  one('.visual').addEventListener('touchend', e => {
    if (!origin) return;
    const dx = origin.clientX - e.changedTouches[0].clientX;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(origin.clientY - e.changedTouches[0].clientY)) changeSlide(Math.sign(dx));
    origin = null;
  });
}

function show(id) {
  one('dialog[open]')?.close();
  const dialog = document.getElementById(id);
  dialog.showModal();
  if (id === 'video') {
    const video = one('video');
    video.poster = video.dataset.poster;
    video.play().catch(() => {});
  }
}
listen('[data-open]', el => show(el.dataset.open));
listen('.dismiss', el => el.closest('dialog').close());
all('dialog').forEach(dialog => dialog.addEventListener('click', e => {
  if (e.target !== dialog) return;
  const b = dialog.getBoundingClientRect();
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close();
}));
one('#video')?.addEventListener('close', () => one('video').pause());
// Keep prices and the phone number visible even when the viewer pauses.
const movie = one('#video video');
if (movie && one('.movie-controls')) {
  const bar = one('.movie-controls'), toggle = one('.movie-toggle'), sound = one('.movie-sound');
  const seek = one('.movie-seek'), timer = one('.movie-time'), full = one('.movie-full');
  function showMovieState() {
    const paused = movie.paused || movie.ended;
    toggle.setAttribute('aria-label', movie.ended ? 'Смотреть снова' : paused ? 'Воспроизвести' : 'Пауза');
    toggle.querySelector('svg').innerHTML = paused ? '<use href="#i-play"/>' : '<path d="M8 5v14m8-14v14" stroke-width="4"/>';
    sound.setAttribute('aria-label', movie.muted ? 'Включить звук' : 'Выключить звук');
    sound.querySelector('.waves').setAttribute('d', movie.muted ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q7 7 0 14');
  }
  function showMovieTime() {
    const duration = Number.isFinite(movie.duration) ? movie.duration : Number(seek.max);
    const elapsed = movie.ended ? Math.round(duration) : Math.floor(movie.currentTime);
    const format = seconds => Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0');
    seek.max = duration;
    seek.value = movie.currentTime;
    timer.textContent = format(elapsed)+' / '+format(Math.round(duration));
    seek.setAttribute('aria-valuetext',timer.textContent);
  }
  function toggleMovie() {
    if (movie.paused) movie.play().catch(showMovieState);
    else movie.pause();
  }
  toggle.addEventListener('click',toggleMovie);
  movie.addEventListener('click',()=>{ if (!movie.controls) toggleMovie(); });
  sound.addEventListener('click',()=>{movie.muted=!movie.muted;});
  seek.addEventListener('input',()=>{movie.currentTime=Number(seek.value);});
  for (const name of ['play','pause','ended','volumechange']) movie.addEventListener(name,showMovieState);
  for (const name of ['timeupdate','loadedmetadata','ended']) movie.addEventListener(name,showMovieTime);
  if (!movie.requestFullscreen && !movie.webkitEnterFullscreen) full.hidden = true;
  full.addEventListener('click',async ()=>{
    movie.controls=true;
    try {
      if (movie.requestFullscreen) await movie.requestFullscreen();
      else movie.webkitEnterFullscreen();
    } catch {movie.controls=false;}
  });
  document.addEventListener('fullscreenchange',()=>{movie.controls=document.fullscreenElement===movie;});
  movie.addEventListener('webkitendfullscreen',()=>{movie.controls=false;});
  showMovieState();
  showMovieTime();
  movie.controls=false;
  bar.hidden=false;
}

if(one('.gallery') && location.hash==='#video') show('video');

// The November price sheet specifies prices per lift. Discounts apply one after the other.
function calculate(rate, count, zones, months, term) {
  const geo = zones === 4 ? 10 : zones > 1 ? 5 : 0;
  const monthly = Math.round(rate * count * (100-geo) * (100-term) / 100000) * 10;
  return {geo, monthly, total: monthly * months};
}
const formats = [
  ['весь рекламный блок','Семь рекламных ячеек под одно предложение. Восьмая остаётся для информации дома.',4,2],
  ['половина стенда','Четыре ячейки для большого изображения и подробного предложения.',2,2],
  ['две ячейки','Подходит для нескольких услуг, меню или крупного фото.',2,1],
  ['одна ячейка','Поместятся фото, описание услуги, телефон и QR-код.',1,1],
  ['половина ячейки','Короткое предложение с телефоном и QR-кодом.',1,0.5],
  ['четверть ячейки','Для одной услуги, цены и телефона.',0.5,0.5],
  ['визитка','Для имени специалиста, услуги и номера телефона.',0.5,0.25]
];

if (one("#price,#map,#topic")) {
  // An optional fragment keeps a chosen quote shareable without indexing filter URLs.
  // No fields from the contact form are written to URLs or storage.
  const {areas, rates, terms} = {"areas":[{"lifts":51,"name":"Попова"},{"lifts":53,"name":"Космонавтов"},{"lifts":54,"name":"Курчатова"},{"lifts":49,"name":"Энтузиастов"}],"terms":{"1":0,"3":5,"6":10,"12":15},"rates":[1100,640,360,200,115,65,40]};
  const valid = /^#c-([0-6])-([0-3]{1,4})-(1|3|6|12)(?:-(ad|bot))?$/;
  const saved = () => {try {return sessionStorage.getItem('ndm-quote');} catch {return null;}};
  const parts = () => valid.exec(location.hash) || valid.exec(saved()) || valid.exec('#c-3-2-1');
  const state = {};
  function read() {
    const [,size,selected,months,topic] = parts();
    state.size = +size;
    state.selected = new Set([...selected].map(Number));
    state.months = +months;
    if(one('#topic')) one('#topic').value = ['#bot','#uk'].includes(location.hash) ? location.hash.slice(1) : topic || 'ad';
  }
  function fragment() {
    return '#c-'+state.size+'-'+[...state.selected].sort().join('')+'-'+state.months;
  }
  function remember() {
    try {sessionStorage.setItem('ndm-quote',fragment());} catch {}
  }
  function linkQuote(element, hash) {
    if (element) element.href = element.href.split('#')[0] + hash;
  }
  let calculation;
  function update() {
    const {size, months} = state;
    const chosen = areas.filter((area,index) => state.selected.has(index));
    const names = chosen.map(area => area.name).join(', ');
    const count = chosen.reduce((n,area) => n + area.lifts,0);
    const rate = rates[size], term = terms[months];
    const {geo, monthly, total} = calculate(rate, count, chosen.length, months, term);
    const lifts = count + ' ' + plural(count,'лифт','лифта','лифтов');
    const duration = months + ' ' + plural(months, 'месяц','месяца','месяцев');
    const choice = 'A' + (size+1) + ' · ' + (chosen.length === 4 ? 'Весь город' : names) + ' · ' + duration;
    all('[data-zone]').forEach(el => pressed(el, state.selected.has(Number(el.dataset.zone))));
    if (one('#coverage')) {
      one('#coverage').textContent = 'В расчёте ' + lifts;
      linkQuote(one('[data-calculate]'),fragment());
    }
    if (one('#price')) {
      const [label, description, w, h] = formats[size];
      all('[data-size]').forEach(el => pressed(el, Number(el.dataset.size) === size));
      all('[data-months]').forEach(el => pressed(el, Number(el.dataset.months) === months));
      pressed(one('[data-all]'), chosen.length === 4);
      one('#module').style.cssText = 'width:'+25*w+'%;height:'+50*h+'%';
      one('#module').textContent = size < 5 ? 'A'+(size+1) : '';
      one('#formatName').textContent = 'A' + (size+1) + ' · ' + label;
      one('#formatText').textContent = description;
      one('#choice').textContent = choice;
      one('#monthly').textContent = amount(monthly);
      one('#qty').textContent = count;
      one('#unit').textContent = amount(rate);
      one('#geo').textContent = geo + '%';
      one('#lengthDiscount').textContent = term + '%';
      one('#total').textContent = amount(total);
      linkQuote(one('[data-request=ad]'),fragment()+'-ad');
    }
    if (one('#topic')) {
      one('#selection').hidden = one('#topic').value === 'uk';
      calculation = choice + ' · ' + lifts + '\n' + amount(monthly) + '/мес. За размещение ' + amount(total);
      if (one('#topic').value === 'bot') {
        calculation += '\nСтоимость бота рассчитывается отдельно.';
        if (size > 4) calculation += '\nДля QR-кода нужен формат A5 или крупнее. Уточните стоимость замены формата.';
      }
      one('#selection span').textContent = calculation;
      linkQuote(one('#selection a'),fragment());
    }
    remember();
  }
  function changed() {
    if (valid.test(location.hash)) history.replaceState(null,'',fragment());
    update();
  }
  listen('[data-zone]', el => {
    const k = Number(el.dataset.zone);
    if (!state.selected.has(k)) state.selected.add(k);
    else if (state.selected.size > 1) state.selected.delete(k);
    else {
      one('#coverage,#choice').textContent = 'Для расчёта нужна хотя бы одна зона';
      setTimeout(update, 2200);
      return;
    }
    changed();
  });
  listen('[data-all]', () => {state.selected = state.selected.size === 4 ? new Set([2]) : new Set([0,1,2,3]); changed();});
  listen('[data-size]', el => {state.size = Number(el.dataset.size);changed();});
  listen('[data-months]', el => {state.months=Number(el.dataset.months);changed();});
  one('#topic')?.addEventListener('change', update);
  listen('[data-jump]', () => {
    one('dialog[open]')?.close();
    one('#address').focus({preventScroll:true});
    one('#addresses').scrollIntoView();
  });
  listen('[data-house]', el => {
    state.selected = new Set([Number(el.dataset.house)]);
    update();
    location.assign(one('[data-calculate]').href);
  });
  function loadQuote() {read();update();}
  loadQuote();
  window.addEventListener('hashchange',loadQuote);
  window.addEventListener('pageshow', event => {if (event.persisted) loadQuote();});
  if (one("#request")) {
    one('#phone').addEventListener('input', () => one('#phone').setCustomValidity(''));
    one('#request').addEventListener('submit', event => {
      event.preventDefault();
      const phone=one('#phone');
      if(!/^\+?[\d\s()\-]+$/.test(phone.value) || !/^\d{10,15}$/.test(phone.value.replace(/\D/g,''))) {
        phone.setCustomValidity('Проверьте номер, включая код города или оператора.');
        phone.reportValidity();return;
      }
      const lines = [
        'Здравствуйте! '+one('#topic').selectedOptions[0].textContent+'.',
        one('#topic').value !== 'uk' && calculation,
        one('#name').value.trim(), phone.value.trim(), one('#business').value.trim(), one('#comment').value.trim()
      ];
      const message = lines.filter(Boolean).join('\n');
      one('#draftText').value = message;
      setLinks(message);
      show('draft');
    });
    function setLinks(text){
      one('#sms').href='sms:+79955007180?body='+encodeURIComponent(text);
      one('#tg').href='https://t.me/Kos2323?text='+encodeURIComponent('Заявка с сайта «Наш дом. Медиа»\n'+text);
    }
    one('#draftText').addEventListener('input', e => setLinks(e.target.value));
    listen('[data-copy]', async button => {
      const isDraft = button.dataset.copy === 'draft';
      const label = button.querySelector('span');
      const value = isDraft ? one('#draftText').value : '+79955007180';
      label.setAttribute('role','status');
      try {
        await navigator.clipboard.writeText(value);
        label.textContent = 'Скопировано';
      } catch {
        if(isDraft) one('#draftText').select();
        else {
          const range = document.createRange();range.selectNodeContents(one('.big-phone'));
          const s = getSelection();s.removeAllRanges();s.addRange(range);
        }
        label.textContent = 'Выделено для копирования';
      }
      setTimeout(() => {label.textContent = isDraft?'Скопировать заявку':'Скопировать номер';},2400);
    });
  }
}

if (one("#address")) {
  const houses = all('[data-house]');
  function clean(text) {
    return text.toLowerCase().replace(/ё/g,'е').replace(/(^|[^а-яa-z0-9])(г|удомля|улица|ул|проспект|пр-кт|пр-т|пр|пер|переулок|д|дом|корпус|корп|к)(?![а-яa-z])/g,' ').replace(/[^а-яa-z0-9/]+/g,' ').trim();
  }
  function filterHouses() {
    const query = clean(one('#address').value).split(/\s+/);
    let count = 0;
    houses.forEach(el => {
      const address = clean(el.querySelector('span').firstChild.textContent);
      el.hidden = !query.every(w => address.split(' ').some(t => /^\d/.test(w) ? t === w || t.startsWith(w+'/') || t.replace(/[а-я]$/,'') === w : t.includes(w)));
      if (!el.hidden) count++;
    });
    one('.results').scrollTop = 0;
    one('#found').textContent = count ? count+' '+plural(count,'дом','дома','домов') : 'Дом не найден. Проверьте улицу или попробуйте другой номер.';
  }
  one('#address').addEventListener('input', filterHouses);
}

// Dates use civil days in Udomlya, independent of the visitor's time zone.
function wave(now) {
  const parts = new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Moscow',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now);
  const n = kind => Number(parts.find(x=>x.type===kind).value);
  const y = n('year'), m = n('month')-1, d = n('day');
  const day = 86400000;
  const start = [Date.UTC(y,m,15),Date.UTC(y,m+1,1),Date.UTC(y,m+1,15)].find(date => date-5*day >= Date.UTC(y,m,d));
  const fmt = date => new Date(date).toLocaleDateString('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'});
  return 'Для выпуска '+fmt(start)+' пришлите материалы до '+fmt(start-5*day)+' включительно.';
}
if(one('#nextDate')) one('#nextDate').textContent = wave(new Date());
const conversations = {
  pizza:['Здравствуйте! Для заказов из вашего дома сегодня морс в подарок. Что приготовить?','Пепперони и Маргариту с доставкой.','Две пиццы и морс. Доставить к 19:40 на Курчатова, 13?','Да, четвёртый подъезд.','Заказ принят. Курьер позвонит у подъезда.'],
  auto:['Здравствуйте! Какая услуга вам нужна?','Хочу сменить резину на Солярисе.','На субботу есть время в 10:00 и 11:30. Когда удобнее?','В 11:30.','Записал вас на субботу в 11:30. Напомню о визите накануне.'],
  dent:['Здравствуйте! На какую процедуру вас записать?','На чистку. Есть время на этой неделе?','Есть два окна. Четверг в 17:00 и пятница в 9:30.','Давайте в четверг.','Записала вас к гигиенисту на четверг, 17:00. Пришлю схему проезда.']
};
function example(el) {
  all('[data-demo]').forEach(item => pressed(item,item===el));
  one('#botName').textContent = el.textContent;
  one('.avatar').textContent = el.textContent[0];
  one('#messages').replaceChildren(...conversations[el.dataset.demo].map(text => {
    const p = document.createElement('p');p.textContent=text;return p;
  }));
}
listen('[data-demo]',example);
if (one('[data-demo]')) example(one('[data-demo]'));
