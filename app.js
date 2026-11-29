'use strict';

// 1. Данные и небольшие вспомогательные функции.
const STORAGE_KEY = 'strawberry-dream-demo-v1';
const SESSION_KEY = 'strawberry-dream-session';
const DEMO_ADMIN = { id: 'demo-admin', name: 'Администратор', email: 'admin@strawberry.local' };
const DEMO_ADMIN_PASSWORD = 'Dream2026!'; // Только учебный доступ, не настоящая защита.
const STATUS_NAMES = { new: 'Новый', cooking: 'Готовится', ready: 'Готов к выдаче', delivered: 'Получен', cancelled: 'Отменён' };
const $ = selector => document.querySelector(selector);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const money = value => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value);
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const freshState = () => ({ products: structuredClone(INITIAL_PRODUCTS), users: [], orders: [], cart: {}, favorites: [] });
let state = freshState();
let session = null;
let category = 'all';
let authMode = 'login';
let adminTab = 'products';
let checkoutDraft = { delivery: 'courier', payment: 'card' };
let toastTimer;
let returnToCheckout = false;

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved && Array.isArray(saved.products) && Array.isArray(saved.users) && Array.isArray(saved.orders) && Array.isArray(saved.favorites) && saved.cart && typeof saved.cart === 'object') state = saved;
  session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
} catch { /* Если данные повреждены или недоступны, открываем начальный каталог. */ }

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 3600);
}

// Сначала сохраняем копию. При нехватке памяти текущие данные не теряются.
function updateState(change) {
  const next = structuredClone(state);
  change(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    state = next;
    return true;
  } catch {
    toast('Не удалось сохранить. Проверьте доступ к памяти браузера или выберите фотографию меньшего размера.');
    return false;
  }
}

function currentUser() {
  if (session?.id === DEMO_ADMIN.id) return DEMO_ADMIN;
  return state.users.find(user => user.id === session?.id) || null;
}

function isAdmin() { return currentUser()?.id === DEMO_ADMIN.id; }

function setSession(user) {
  const next = user ? { id: user.id } : null;
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(next)); }
  catch { toast('Вход действует до обновления страницы: браузер ограничил сохранение сессии.'); }
  session = next;
  renderHeader();
}

function openDialog(id) {
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  const dialog = document.getElementById(id);
  dialog.showModal();
  dialog.scrollTop = 0;
}

function localDate(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function safeImage(value) {
  if (typeof value !== 'string') return 'assets/slice.png';
  return /^assets\/[a-z-]+\.png$/.test(value) || /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : 'assets/slice.png';
}

// 2. Каталог, поиск и избранное.
function renderHeader() {
  const count = cartItems().reduce((sum, item) => sum + item.quantity, 0);
  $('#cart-count').textContent = count;
  $('#cart-button').setAttribute('aria-label', `Открыть корзину, товаров: ${count}`);
  const user = currentUser();
  $('#account-label').textContent = user ? 'Кабинет' : 'Войти';
  $('#account-button').setAttribute('aria-label', user ? 'Открыть личный кабинет' : 'Войти в личный кабинет');
}

function renderCatalog() {
  const query = $('#search').value.trim().toLocaleLowerCase('ru');
  const products = state.products.filter(product => {
    const matchesCategory = category === 'all' || category === product.category || (category === 'favorite' && state.favorites.includes(product.id));
    return matchesCategory && `${product.name} ${product.subtitle}`.toLocaleLowerCase('ru').includes(query);
  });
  $('#product-grid').innerHTML = products.map(product => {
    const favorite = state.favorites.includes(product.id);
    return `<article class="product-card">
      ${product.badge ? `<span class="badge">${escapeHTML(product.badge)}</span>` : ''}
      <button class="icon-button favorite-button" data-favorite="${escapeHTML(product.id)}" aria-label="${favorite ? 'Убрать из избранного' : 'Добавить в избранное'}: ${escapeHTML(product.name)}" aria-pressed="${favorite}">${icon('heart')}</button>
      <button class="product-photo-button" data-detail="${escapeHTML(product.id)}" aria-label="Подробнее: ${escapeHTML(product.name)}"><img class="product-photo" src="${safeImage(product.image)}" alt="${escapeHTML(product.name)}" width="140" height="140" loading="lazy"></button>
      <h3><button class="product-name" data-detail="${escapeHTML(product.id)}">${escapeHTML(product.name)}</button></h3>
      <p class="product-subtitle">${escapeHTML(product.subtitle)}</p>
      <div class="product-bottom"><div class="price">${money(product.price)}<span class="weight">${escapeHTML(product.weight)}</span></div><button class="button add-button" data-add="${escapeHTML(product.id)}" aria-label="В корзину: ${escapeHTML(product.name)}">В корзину</button></div>
    </article>`;
  }).join('');
  $('#catalog-empty').hidden = products.length > 0;
}

function showProduct(id) {
  const product = state.products.find(item => item.id === id);
  if (!product) return;
  $('#product-content').innerHTML = `<div class="product-detail"><img src="${safeImage(product.image)}" alt="${escapeHTML(product.name)}"><div><h2 id="product-title">${escapeHTML(product.name)}</h2><div class="price">${money(product.price)}<span class="weight">${escapeHTML(product.weight)}</span></div></div></div><p>${escapeHTML(product.description)}</p><p><strong>Состав:</strong> ${escapeHTML(product.ingredients)}</p><p class="allergens">Возможны следы орехов. При аллергии внимательно проверьте состав. Состав и характеристики приведены для учебного проекта.</p><button class="button full-width" data-add="${escapeHTML(product.id)}">Добавить в корзину</button>`;
  openDialog('product-dialog');
}

function toggleFavorite(id) {
  if (updateState(next => { next.favorites = next.favorites.includes(id) ? next.favorites.filter(item => item !== id) : [...next.favorites, id]; })) renderCatalog();
}

// 3. Корзина и оформление заказа.
function cartItems() {
  return state.products.filter(product => Number.isInteger(state.cart[product.id]) && state.cart[product.id] > 0).map(product => ({ ...product, quantity: state.cart[product.id] }));
}

function addToCart(id) {
  if (!state.products.some(product => product.id === id)) return;
  if ((state.cart[id] || 0) >= 99) return toast('Максимум 99 штук одного десерта.');
  if (updateState(next => { next.cart[id] = (next.cart[id] || 0) + 1; })) {
    renderHeader();
    toast('Десерт добавлен в корзину');
  }
}

function rememberCheckout() {
  const form = $('#checkout-form');
  if (form) checkoutDraft = { ...checkoutDraft, ...Object.fromEntries(new FormData(form)), consent: form.elements.consent.checked ? 'on' : '' };
}

function changeQuantity(id, delta) {
  rememberCheckout();
  if (updateState(next => {
    const count = Math.min(99, (next.cart[id] || 0) + delta);
    if (count <= 0) delete next.cart[id]; else next.cart[id] = count;
  })) { renderCart(); renderHeader(); }
}

function cartTotals() {
  const subtotal = cartItems().reduce((sum, product) => sum + product.price * product.quantity, 0);
  const delivery = subtotal > 0 && subtotal < 3000 && checkoutDraft.delivery !== 'pickup' ? 300 : 0;
  return { subtotal, delivery, total: subtotal + delivery };
}

function renderCart() {
  const items = cartItems();
  if (!items.length) {
    $('#cart-content').innerHTML = `<div class="empty-cart">${icon('bag')}<h3>Пока ни одного кусочка</h3><p>В каталоге уже ждёт что-то вкусное.<br>Выберите десерт для своего маленького праздника.</p><button class="button" data-go-catalog>Выбрать десерт</button></div>`;
    return;
  }
  const user = currentUser();
  const d = checkoutDraft;
  const totals = cartTotals();
  $('#cart-content').innerHTML = `${items.map(product => `<article class="cart-item"><img src="${safeImage(product.image)}" alt="${escapeHTML(product.name)}"><div><h3>${escapeHTML(product.name)}</h3><p>${money(product.price)} · ${escapeHTML(product.weight)}</p><div class="quantity"><button data-quantity="${escapeHTML(product.id)}" data-delta="-1" aria-label="Уменьшить количество: ${escapeHTML(product.name)}">−</button><span>${product.quantity}</span><button data-quantity="${escapeHTML(product.id)}" data-delta="1" aria-label="Увеличить количество: ${escapeHTML(product.name)}">+</button></div></div><div><p><strong>${money(product.price * product.quantity)}</strong></p><button class="text-button" data-remove="${escapeHTML(product.id)}">Убрать</button></div></article>`).join('')}
    <div class="cart-summary"><div class="summary-line"><span>Десерты</span><span>${money(totals.subtotal)}</span></div><div class="summary-line"><span>Доставка</span><span id="delivery-cost">${totals.delivery ? money(totals.delivery) : 'Бесплатно'}</span></div><div class="summary-line total"><span>Итого</span><span id="cart-total">${money(totals.total)}</span></div></div>
    <h3 class="checkout-title">Куда доставить мечту?</h3>
    ${user ? '' : '<p class="notice">Для оформления заказа <button class="text-button" id="checkout-login">войдите или зарегистрируйтесь</button>. Введённые поля сохранятся до закрытия вкладки.</p>'}
    <form id="checkout-form" class="form"><label class="field">Ваше имя<input name="name" required maxlength="70" autocomplete="name" value="${escapeHTML(d.name || user?.name || '')}"></label>
    <label class="field">Телефон<input name="phone" type="tel" required maxlength="22" autocomplete="tel" placeholder="+7 900 000-00-00" value="${escapeHTML(d.phone || '')}"></label>
    <div class="form-row"><label class="field">Как получить<select name="delivery"><option value="courier" ${d.delivery !== 'pickup' ? 'selected' : ''}>Курьером</option><option value="pickup" ${d.delivery === 'pickup' ? 'selected' : ''}>Самовывоз</option></select></label><label class="field">Оплата при получении<select name="payment"><option value="card" ${d.payment !== 'cash' ? 'selected' : ''}>Банковской картой</option><option value="cash" ${d.payment === 'cash' ? 'selected' : ''}>Наличными</option></select></label></div>
    <label class="field" id="address-field" ${d.delivery === 'pickup' ? 'hidden' : ''}>Адрес доставки<input name="address" ${d.delivery !== 'pickup' ? 'required' : ''} maxlength="180" autocomplete="street-address" placeholder="Улица, дом, квартира" value="${escapeHTML(d.address || '')}"></label>
    <label class="field">Дата получения<input name="date" type="date" required min="${localDate(1)}" max="${localDate(90)}" value="${escapeHTML(d.date || localDate(1))}"><small>Принимаем предзаказы от 1 до 90 дней вперёд.</small></label>
    <label class="field">Комментарий к заказу<textarea name="comment" maxlength="400" placeholder="Например, пожелания к оформлению">${escapeHTML(d.comment || '')}</textarea></label>
    <label class="check-field"><input type="checkbox" name="consent" required ${d.consent ? 'checked' : ''}><span>Понимаю, что это учебный заказ, и использую вымышленные контактные данные.</span></label>
    <p class="error" id="checkout-error" role="alert"></p><button class="button full-width" type="submit">${user ? 'Подтвердить учебный заказ' : 'Войти и оформить заказ'}</button></form>`;
}

function updateDelivery(form) {
  rememberCheckout();
  const pickup = form.elements.delivery.value === 'pickup';
  $('#address-field').hidden = pickup;
  form.elements.address.required = !pickup;
  const totals = cartTotals();
  $('#delivery-cost').textContent = totals.delivery ? money(totals.delivery) : 'Бесплатно';
  $('#cart-total').textContent = money(totals.total);
}

function placeOrder(event) {
  event.preventDefault();
  rememberCheckout();
  if (!currentUser()) return showLoginForCheckout();
  const d = checkoutDraft;
  const error = $('#checkout-error');
  const digits = (d.phone || '').replace(/\D/g, '');
  if (!d.name.trim()) { error.textContent = 'Укажите имя.'; return; }
  if (digits.length < 10 || digits.length > 15) { error.textContent = 'Укажите телефон: от 10 до 15 цифр.'; return; }
  if (d.date < localDate(1) || d.date > localDate(90)) { error.textContent = 'Выберите дату от завтрашнего дня до 90 дней вперёд.'; return; }
  if (d.delivery === 'courier' && !d.address?.trim()) { error.textContent = 'Укажите адрес для курьера.'; return; }
  const items = cartItems().map(({ id, name, price, quantity }) => ({ id, name, price, quantity }));
  if (!items.length) return renderCart();
  const order = { id: crypto.randomUUID(), number: `КМ-${Date.now().toString().slice(-7)}`, userId: currentUser().id, createdAt: new Date().toISOString(), status: 'new', items, ...cartTotals(), customer: { name: d.name.trim(), phone: d.phone.trim(), address: d.delivery === 'pickup' ? 'Самовывоз: Клубничная улица, 7 (учебный адрес)' : d.address.trim() }, method: d.delivery, payment: d.payment, date: d.date, comment: d.comment || '' };
  if (!updateState(next => { next.orders.unshift(order); next.cart = {}; })) return;
  checkoutDraft = { delivery: 'courier', payment: 'card' };
  renderHeader();
  $('#cart-content').innerHTML = `<div class="empty-cart"><div class="success">Заказ ${escapeHTML(order.number)} сохранён!</div><h3 style="margin-top:24px">Ваш сладкий момент запланирован</h3><p>Итого: ${money(order.total)}.<br>Оплата ${order.payment === 'cash' ? 'наличными' : 'картой'} при получении.</p><p>Это учебный заказ: данные сохранены в вашем браузере и никуда не отправлены.</p><button class="button" id="view-orders">Посмотреть мои заказы</button></div>`;
}

function showLoginForCheckout() {
  rememberCheckout();
  returnToCheckout = true;
  authMode = 'login';
  renderAccount();
  openDialog('account-dialog');
}

// 4. Регистрация и вход. Пароль покупателя хранится в виде хеша с солью.
async function passwordHash(password, salt) {
  if (!crypto.subtle) throw new Error('Откройте сайт по HTTPS или через Live Server, чтобы регистрация работала.');
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: bytes.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function renderAccount() {
  const user = currentUser();
  if (user) {
    const orders = state.orders.filter(order => order.userId === user.id);
    $('#account-content').innerHTML = `<div class="account-heading"><h3>Здравствуйте, ${escapeHTML(user.name)}!</h3><button class="text-button" id="logout">Выйти</button></div><p>${escapeHTML(user.email)}</p>${isAdmin() ? '<button class="button full-width" id="open-admin">Управлять магазином</button>' : ''}<h3 class="checkout-title" style="margin-top:25px">Мои заказы</h3>${orders.length ? orders.map(order => orderHTML(order, false)).join('') : '<p class="empty">Здесь появится ваш первый сладкий заказ.</p>'}`;
    return;
  }
  const register = authMode === 'register';
  $('#account-content').innerHTML = `<div class="auth-tabs" role="group" aria-label="Вход или регистрация"><button data-auth-mode="login" class="${register ? '' : 'active'}" aria-pressed="${!register}">Вход</button><button data-auth-mode="register" class="${register ? 'active' : ''}" aria-pressed="${register}">Регистрация</button></div>
  <p>${register ? 'Сохраните свою маленькую мечту: создайте учебный аккаунт и оформляйте заказы.' : 'Рады видеть вас снова. Войдите, чтобы оформить заказ и посмотреть его статус.'}</p>
  <form id="auth-form" class="form">${register ? '<label class="field">Имя<input name="name" required minlength="2" maxlength="70" autocomplete="name" placeholder="Как к вам обращаться?"></label>' : ''}<label class="field">Электронная почта<input name="email" type="email" required maxlength="120" autocomplete="username" placeholder="name@example.com"></label><label class="field">Пароль<input name="password" type="password" required minlength="8" maxlength="100" autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="Не менее 8 символов"></label>${register ? '<label class="field">Повторите пароль<input name="confirmation" type="password" required minlength="8" maxlength="100" autocomplete="new-password"></label><label class="check-field"><input name="consent" type="checkbox" required><span>Создаю учебный аккаунт с вымышленными данными. Пароль не использую на других сайтах.</span></label>' : ''}<p id="auth-error" class="error" role="alert"></p><button class="button full-width" type="submit">${register ? 'Зарегистрироваться' : 'Войти'}</button></form><p class="notice">Это учебная регистрация в текущем браузере. Настоящую почту и привычные пароли использовать не нужно.</p>`;
}

async function authenticate(event) {
  event.preventDefault();
  const form = event.target;
  const fields = Object.fromEntries(new FormData(form));
  const error = $('#auth-error');
  const button = form.querySelector('[type=submit]');
  const email = fields.email.trim().toLowerCase();
  button.disabled = true;
  error.textContent = '';
  try {
    let user;
    if (authMode === 'register') {
      if (fields.name.trim().length < 2) throw new Error('Имя должно содержать хотя бы 2 символа.');
      if (fields.password !== fields.confirmation) throw new Error('Пароли не совпадают.');
      if (email === DEMO_ADMIN.email || state.users.some(item => item.email === email)) throw new Error('Этот адрес уже зарегистрирован. Войдите или укажите другой.');
      const salt = crypto.randomUUID();
      user = { id: crypto.randomUUID(), name: fields.name.trim(), email, salt, hash: await passwordHash(fields.password, salt) };
      if (!updateState(next => next.users.push(user))) return;
    } else if (email === DEMO_ADMIN.email && fields.password === DEMO_ADMIN_PASSWORD) {
      user = DEMO_ADMIN;
    } else {
      user = state.users.find(item => item.email === email);
      if (!user || await passwordHash(fields.password, user.salt) !== user.hash) throw new Error('Неверная почта или пароль.');
    }
    setSession(user);
    if (returnToCheckout) {
      returnToCheckout = false;
      renderCart();
      openDialog('cart-dialog');
    } else renderAccount();
    toast('Вы вошли в аккаунт');
  } catch (problem) {
    error.textContent = problem.message || 'Не удалось войти. Попробуйте ещё раз.';
  } finally { button.disabled = false; }
}

// 5. Заказы покупателя и администратора.
function orderHTML(order, admin) {
  const status = STATUS_NAMES[order.status] || 'Новый';
  return `<article class="order"><h3>${escapeHTML(order.number)} <span class="order-status">${status}</span></h3><p>Получение: ${escapeHTML(order.date.split('-').reverse().join('.'))} · ${order.method === 'pickup' ? 'самовывоз' : 'курьером'}</p><ul>${order.items.map(item => `<li>${escapeHTML(item.name)} × ${item.quantity} — ${money(item.price * item.quantity)}</li>`).join('')}</ul><p>${order.delivery ? `Доставка: ${money(order.delivery)}.` : 'Доставка или самовывоз: бесплатно.'} Оплата ${order.payment === 'cash' ? 'наличными' : 'картой'} при получении.</p>${admin ? `<p>Покупатель: ${escapeHTML(order.customer.name)} · ${escapeHTML(order.customer.phone)}</p><p>Адрес: ${escapeHTML(order.customer.address)}</p>` : ''}${order.comment ? `<p>Комментарий: ${escapeHTML(order.comment)}</p>` : ''}<div class="order-total"><strong>${money(order.total)}</strong>${admin ? `<label class="field">Статус<select data-order-status="${escapeHTML(order.id)}">${Object.entries(STATUS_NAMES).map(([key, name]) => `<option value="${key}" ${order.status === key ? 'selected' : ''}>${name}</option>`).join('')}</select></label>` : order.status === 'new' ? `<button class="text-button" data-cancel-order="${escapeHTML(order.id)}">Отменить заказ</button>` : ''}</div></article>`;
}

function showAdmin() {
  if (!isAdmin()) {
    authMode = 'login';
    renderAccount();
    openDialog('account-dialog');
    toast('Войдите под учебным аккаунтом администратора. Доступ указан в инструкции.');
    return;
  }
  renderAdmin();
  openDialog('admin-dialog');
}

function renderAdmin() {
  if (!isAdmin()) return;
  $('#admin-content').innerHTML = `<p class="notice">Изменения действуют только в этом браузере. Для переноса каталога используйте экспорт: файл нужно добавить в GitHub по инструкции.</p><div class="auth-tabs" role="group" aria-label="Раздел панели администратора"><button class="${adminTab === 'products' ? 'active' : ''}" data-admin-tab="products">Товары (${state.products.length})</button><button class="${adminTab === 'orders' ? 'active' : ''}" data-admin-tab="orders">Заказы (${state.orders.length})</button></div>${adminTab === 'orders' ? (state.orders.length ? state.orders.map(order => orderHTML(order, true)).join('') : '<p class="empty">Учебных заказов пока нет.</p>') : `<div class="admin-toolbar"><button class="button" id="new-product">Добавить десерт</button><button class="text-button" id="export-catalog">Экспорт каталога для GitHub</button></div><div class="admin-list">${state.products.map(product => `<article class="admin-product"><img src="${safeImage(product.image)}" alt="${escapeHTML(product.name)}"><div><h3>${escapeHTML(product.name)}</h3><p>${money(product.price)} · ${escapeHTML(product.weight)}</p></div><div class="admin-actions"><button class="text-button" data-edit-product="${escapeHTML(product.id)}">Редактировать</button><button class="text-button" data-delete-product="${escapeHTML(product.id)}">Удалить</button></div></article>`).join('')}</div>`}`;
}

function productForm(id) {
  if (!isAdmin()) return;
  const product = state.products.find(item => item.id === id) || { name: '', subtitle: '', price: '', weight: '', category: 'portion', image: 'assets/slice.png', badge: '', description: '', ingredients: '' };
  $('#admin-content').innerHTML = `<h3 class="admin-form-title">${id ? 'Редактировать десерт' : 'Новый десерт'}</h3><form id="product-form" class="form" data-id="${escapeHTML(id || '')}"><label class="field">Название<input name="name" required maxlength="80" value="${escapeHTML(product.name)}"></label><label class="field">Короткое описание<input name="subtitle" required maxlength="100" value="${escapeHTML(product.subtitle)}"></label><div class="form-row"><label class="field">Цена, ₽<input name="price" type="number" required min="1" max="100000" step="1" value="${product.price}"></label><label class="field">Вес<input name="weight" required maxlength="25" placeholder="Например, 150 г" value="${escapeHTML(product.weight)}"></label></div><div class="form-row"><label class="field">Категория<select name="category"><option value="portion" ${product.category === 'portion' ? 'selected' : ''}>Порционный десерт</option><option value="cake" ${product.category === 'cake' ? 'selected' : ''}>Торт</option></select></label><label class="field">Метка на карточке<input name="badge" maxlength="20" placeholder="Например, Новинка" value="${escapeHTML(product.badge)}"></label></div><label class="field">Описание<textarea name="description" required maxlength="600">${escapeHTML(product.description)}</textarea></label><label class="field">Состав<textarea name="ingredients" required maxlength="400">${escapeHTML(product.ingredients)}</textarea></label><label class="field">Фото из исходного каталога<select name="imagePreset"><option value="keep">Оставить текущую фотографию</option>${INITIAL_PRODUCTS.map(item => `<option value="${item.image}">${escapeHTML(item.name)}</option>`).join('')}</select></label><label class="field">Или загрузите новую картинку<input name="imageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><small>PNG, JPG, WebP или GIF до 500 КБ. Без загрузки сохраняется текущая фотография.</small></label><img id="image-preview" class="admin-file-preview" src="${safeImage(product.image)}" alt="Предпросмотр фотографии"><p id="product-error" class="error" role="alert"></p><div class="form-actions"><button class="button" type="submit">Сохранить десерт</button><button class="button button-outline" type="button" id="cancel-edit">Отмена</button></div></form>`;
  $('#admin-dialog').scrollTop = 0;
}

async function readPhoto(file) {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Выберите PNG, JPG, WebP или GIF.');
  if (file.size > 500 * 1024) throw new Error('Фотография слишком большая. Максимум 500 КБ.');
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Не удалось прочитать фотографию.'));
    reader.readAsDataURL(file);
  });
  await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = resolve;
    image.onerror = () => reject(new Error('Файл не является корректной картинкой.'));
    image.src = data;
  });
  return data;
}

async function saveProduct(event) {
  event.preventDefault();
  if (!isAdmin()) return;
  const form = event.target;
  const error = $('#product-error');
  const fields = Object.fromEntries(new FormData(form));
  const original = state.products.find(item => item.id === form.dataset.id);
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    const price = Number(fields.price);
    if (!Number.isInteger(price) || price < 1 || price > 100000) throw new Error('Цена должна быть целым числом от 1 до 100 000 ₽.');
    if (![fields.name, fields.subtitle, fields.weight, fields.description, fields.ingredients].every(value => value.trim())) throw new Error('Заполните обязательные поля текстом.');
    let image = fields.imagePreset === 'keep' ? original?.image || 'assets/slice.png' : fields.imagePreset;
    if (fields.imageFile.size) image = await readPhoto(fields.imageFile);
    const product = { id: original?.id || crypto.randomUUID(), name: fields.name.trim(), subtitle: fields.subtitle.trim(), price, weight: fields.weight.trim(), category: fields.category, image: safeImage(image), badge: fields.badge.trim(), description: fields.description.trim(), ingredients: fields.ingredients.trim() };
    if (!updateState(next => {
      const index = next.products.findIndex(item => item.id === product.id);
      if (index >= 0) next.products[index] = product; else next.products.push(product);
    })) return;
    renderCatalog(); renderAdmin(); renderHeader(); toast('Десерт сохранён');
  } catch (problem) { error.textContent = problem.message; }
  finally { submit.disabled = false; }
}

function exportCatalog() {
  if (!isAdmin()) return;
  const source = '// Каталог экспортирован из учебной панели администратора.\nconst INITIAL_PRODUCTS = ' + JSON.stringify(state.products, null, 2).replace(/</g, '\\u003c') + ';\n';
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'products.js'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Каталог скачан. Замените dist/products.js в GitHub, чтобы опубликовать его для всех.');
}

// 6. Обработка кнопок. Один обработчик работает и для новых карточек.
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-close')) { button.closest('dialog').close(); return; }
  if (button.hasAttribute('data-go-catalog')) { button.closest('dialog')?.close(); $('#catalog').scrollIntoView({ behavior: 'smooth' }); return; }
  if (button.dataset.add) return addToCart(button.dataset.add);
  if (button.dataset.detail) return showProduct(button.dataset.detail);
  if (button.dataset.favorite) return toggleFavorite(button.dataset.favorite);
  if (button.dataset.quantity) return changeQuantity(button.dataset.quantity, Number(button.dataset.delta));
  if (button.dataset.remove) return changeQuantity(button.dataset.remove, -99);
  if (button.dataset.category) {
    category = button.dataset.category;
    document.querySelectorAll('[data-category]').forEach(item => { const active = item === button; item.classList.toggle('active', active); item.setAttribute('aria-pressed', String(active)); });
    return renderCatalog();
  }
  if (button.dataset.authMode) { authMode = button.dataset.authMode; return renderAccount(); }
  if (button.dataset.adminTab && isAdmin()) { adminTab = button.dataset.adminTab; return renderAdmin(); }
  if (button.dataset.editProduct) return productForm(button.dataset.editProduct);
  if (button.dataset.deleteProduct && isAdmin()) {
    if (!confirm('Удалить десерт из каталога? При необходимости его можно будет добавить заново.')) return;
    if (updateState(next => { next.products = next.products.filter(item => item.id !== button.dataset.deleteProduct); delete next.cart[button.dataset.deleteProduct]; next.favorites = next.favorites.filter(id => id !== button.dataset.deleteProduct); })) { renderAdmin(); renderCatalog(); renderHeader(); toast('Десерт удалён'); }
    return;
  }
  if (button.dataset.cancelOrder) {
    const order = state.orders.find(item => item.id === button.dataset.cancelOrder && item.userId === currentUser()?.id && item.status === 'new');
    if (!order || !confirm('Отменить этот учебный заказ?')) return;
    if (updateState(next => { next.orders.find(item => item.id === order.id).status = 'cancelled'; })) { renderAccount(); toast('Заказ отменён'); }
    return;
  }
  switch (button.id) {
    case 'cart-button': renderCart(); openDialog('cart-dialog'); break;
    case 'account-button': returnToCheckout = false; renderAccount(); openDialog('account-dialog'); break;
    case 'checkout-login': showLoginForCheckout(); break;
    case 'view-orders': renderAccount(); openDialog('account-dialog'); break;
    case 'logout': setSession(null); authMode = 'login'; renderAccount(); toast('Вы вышли из аккаунта'); break;
    case 'admin-entry': case 'open-admin': showAdmin(); break;
    case 'new-product': productForm(); break;
    case 'cancel-edit': renderAdmin(); break;
    case 'export-catalog': exportCatalog(); break;
    case 'privacy-button': openDialog('privacy-dialog'); break;
    case 'clear-demo-data':
      if (!confirm('Удалить все учебные аккаунты, заказы и изменения каталога в этом браузере? Это действие нельзя отменить.')) return;
      try { localStorage.removeItem(STORAGE_KEY); sessionStorage.removeItem(SESSION_KEY); state = freshState(); session = null; checkoutDraft = { delivery: 'courier', payment: 'card' }; renderHeader(); renderCatalog(); $('#privacy-dialog').close(); toast('Учебные данные удалены'); } catch { toast('Браузер не разрешил удалить данные.'); }
      break;
    case 'menu-button': {
      const open = $('#navigation').classList.toggle('open');
      button.setAttribute('aria-expanded', String(open)); break;
    }
  }
});

document.addEventListener('submit', event => {
  if (event.target.id === 'checkout-form') placeOrder(event);
  if (event.target.id === 'auth-form') authenticate(event);
  if (event.target.id === 'product-form') saveProduct(event);
});

document.addEventListener('change', async event => {
  const field = event.target;
  if (field.form?.id === 'checkout-form' && field.name === 'delivery') updateDelivery(field.form);
  if (field.dataset.orderStatus && isAdmin() && Object.hasOwn(STATUS_NAMES, field.value)) {
    if (updateState(next => { const order = next.orders.find(item => item.id === field.dataset.orderStatus); if (order) order.status = field.value; })) toast('Статус заказа изменён');
    else renderAdmin();
  }
  if (field.form?.id === 'product-form' && field.name === 'imagePreset' && field.value !== 'keep') $('#image-preview').src = safeImage(field.value);
  if (field.form?.id === 'product-form' && field.name === 'imageFile' && field.files[0]) {
    try { $('#image-preview').src = await readPhoto(field.files[0]); $('#product-error').textContent = ''; }
    catch (problem) { $('#product-error').textContent = problem.message; field.value = ''; }
  }
});

$('#search').addEventListener('input', renderCatalog);
$('#navigation').addEventListener('click', event => {
  if (event.target.closest('a')) { $('#navigation').classList.remove('open'); $('#menu-button').setAttribute('aria-expanded', 'false'); }
});
window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY) {
    try { const saved = JSON.parse(event.newValue); if (saved) state = saved; else state = freshState(); renderCatalog(); renderHeader(); if ($('#cart-dialog').open) { rememberCheckout(); renderCart(); } if ($('#admin-dialog').open) { if (isAdmin()) renderAdmin(); else $('#admin-dialog').close(); } if ($('#account-dialog').open) renderAccount(); }
    catch { toast('Не удалось обновить данные из другой вкладки.'); }
  }
});
$('#year').textContent = new Date().getFullYear();
renderHeader();
renderCatalog();
