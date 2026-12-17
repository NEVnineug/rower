# Rower.in.ua — редизайн сайту

Статичний, повністю робочий сайт веломагазину Rower.in.ua: головна, каталог із фільтрами (490 товарів),
сторінки товарів, доставка/оплата, гарантія, акції, відгуки, контакти, опт, підбір розміру, міста доставки,
юридичні сторінки, 404, `sitemap.xml`, `robots.txt`.

Готовий сайт лежить у `docs/` — його можна відкрити з будь-якого статичного хостингу
(GitHub Pages, Netlify, Cloudflare Pages, звичайний хостинг через FTP).

```
src/
  build.py            генератор сайту (Python + Jinja2) → docs/
  templates/          шаблони сторінок
  static/css/main.css дизайн-система: токени, компоненти, адаптив
  static/js/app.js    меню, пошук, модалки, форми заявок, галерея, підбір
  static/js/catalog.js фільтри каталогу (стан у URL)
  static/js/config.js НАЛАШТУВАННЯ ЗАЯВОК ← редагувати тут
  data/products.json  нормалізований каталог
tools/                скрипти збору й нормалізації даних з rower.in.ua
docs/                 зібраний сайт (не редагувати вручну)
```

## Збірка

```bash
pip install jinja2
```

```bash
python3 src/build.py
```

Перегляд локально:

```bash
python3 -m http.server 8080 --directory docs
```

Усі внутрішні посилання відносні, тому сайт працює і в корені домену, і в підпапці.
Лише `404.html` використовує абсолютний шлях — задайте його змінною `BASE_PATH`:

```bash
BASE_PATH=/ python3 src/build.py
```

(`/rower/` за замовчуванням — для GitHub Pages проєкту; `/` — для власного домену.)

## Заявки (найважливіше)

Усі форми — «Передзвоніть мені», «Купити», підбір велосипеда, оптовий запит, консультація —
надсилають заявку на адресу з `src/static/js/config.js` → `leadEndpoint`.

**Поки адреса порожня**, заявка не губиться: клієнт бачить екран «Майже готово» з кнопками
«Viber» (текст заявки копіюється), «На пошту» (лист на info@rower.in.ua з готовим текстом) і «Зателефонувати».
Але щоб заявки приходили автоматично, підключіть обробник — найпростіше Google Таблиця:

1. Створіть Google Таблицю → «Розширення» → «Apps Script».
2. Вставте код і збережіть:

```js
function doPost(e) {
  var p = e.parameter;
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sh.getLastRow() === 0) sh.appendRow(["Час", "Тип", "Ім'я", "Телефон", "Товар", "Ціна", "Відповіді", "Коментар", "Сторінка"]);
  sh.appendRow([new Date(), p.type, p.name, p.phone, p.product || "", p.price || "", p.answers || "", p.comment || "", p.page]);
  MailApp.sendEmail("info@rower.in.ua", "Нова заявка з сайту: " + p.name + " " + p.phone, p.text || "");
  return ContentService.createTextOutput("ok");
}
```

3. «Розгорнути» → «Нове розгортання» → тип «Вебзастосунок», доступ: «Усі».
4. Скопіюйте URL розгортання у `config.js`:

```js
window.ROWER_CONFIG = { leadEndpoint: "https://script.google.com/macros/s/…/exec", leadMode: "form" };
```

5. Перезберіть сайт (`python3 src/build.py`) і надішліть тестову заявку.

Для власного обробника або CRM-вебхука, що приймає JSON, поставте `leadMode: "json"`.
Поля заявки: `type` (callback / order / picker / wholesale), `name`, `phone`, `page`, `title`, `time`,
а також `product`, `price`, `product_url`, `answers`, `comment` — якщо є.

## Аналітика

Сайт пише події в `dataLayer`: `generate_lead`, `begin_checkout`, `click_call`, `click_messenger`,
`modal_open`, `picker_complete`. Щоб підключити Google Tag Manager, вкажіть ID контейнера
в `SITE["gtm"]` у `src/build.py` (на старому сайті був `GTM-TBD7QW7J`) і перезберіть.

## Месенджери

Увімкнено Viber (`SITE["viber"]`). Кнопки Telegram і WhatsApp з’являться автоматично,
якщо заповнити `SITE["telegram"]` / `SITE["whatsapp"]` у `src/build.py`
(на старому сайті вони були приховані, тому за замовчуванням вимкнені).

## Оновлення каталогу

Каталог — знімок rower.in.ua на дату збору. Для оновлення використовуються скрипти з `tools/`
(порядок: `scrape_cats.py` → `scrape_prods.py` → `normalize.py` → `fetch_images.py`; вхідні та вихідні
файли — у `src/data/raw/`, деталі в коментарях на початку кожного скрипта), після чого — `python3 src/build.py`.

Обкладинки товарів зберігаються локально у WebP; додаткові фото галереї підвантажуються з
`rower.in.ua/images/stories/virtuemart/product/` — старий сайт має лишатися доступним за цією адресою,
або перенесіть фото й змініть `SITE["img_base"]`.
