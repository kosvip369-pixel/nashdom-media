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
