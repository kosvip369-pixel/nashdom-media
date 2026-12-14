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
