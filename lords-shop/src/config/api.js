// Централізований конфіг для API запитів
// Якщо задано VITE_API_URL — використовуємо його.
// Якщо сторінка відкрита локально на Vite dev-сервері (порт 5173) — направляємо на бекенд http://localhost:8000.
// У всіх інших випадках (ngrok, Telegram WebApp на телефоні, продакшен) — використовуємо відносний шлях '',
// щоб браузер звертався до того самого домену та протоколу (HTTPS без Mixed Content блокувань).
export const API_URL = import.meta.env.PROD
  ? (import.meta.env.VITE_API_URL || '')
  : (import.meta.env.VITE_API_URL || (typeof window !== 'undefined' && window.location.port === '5173' ? 'http://localhost:8000' : ''));

export const API_TIMEOUT = parseInt(import.meta.env.VITE_API_TIMEOUT || '30000', 10);

export const API_ENDPOINTS = {
  // Аутентифікація
  LOGIN: '/api/login',
  LOGOUT: '/api/logout',
  REFRESH_TOKEN: '/api/refresh-token',
  REGISTER: '/api/register',

  // Акаунти
  ACCOUNTS: '/api/accounts',
  ACCOUNT_DETAILS: (id) => `/api/accounts/${id}`,
  ACCOUNT_CREATE: '/api/accounts',
  ACCOUNT_UPDATE: (id) => `/api/accounts/${id}`,
  ACCOUNT_DELETE: (id) => `/api/accounts/${id}`,
  ACCOUNT_STATUS: (id) => `/api/accounts/${id}/status`,

  // Ресурси
  RESOURCES: '/api/resources',
  RESOURCES_BULK: '/api/resources/bulk',

  // Самоцвіти (Gems)
  GEMS: '/api/gems',
  GEMS_BULK: '/api/gems/bulk',

  // Інші предмети
  OTHER_ITEMS: '/api/other-items',
  OTHER_ITEMS_BULK: '/api/other-items/bulk',

  // Замовлення
  CHECKOUT: '/api/checkout',
  ORDERS: '/api/orders',
  ORDERS_ACTIVE_SUMMARY: '/api/orders/active-summary',
  ORDER_STATUS: (id) => `/api/orders/${id}/status`,

  // Промокоди
  PROMOCODES: '/api/promocodes',
  PROMOCODE_VALIDATE: (code) => `/api/promocodes/validate/${code}`,
  PROMOCODE_CREATE: '/api/promocodes',
  PROMOCODE_DELETE: (id) => `/api/promocodes/${id}`,
  PROMOCODE_TOGGLE: (id) => `/api/promocodes/${id}/toggle`,

  // Кешбек
  CASHBACK_SETTINGS: '/api/cashback/settings',
  CASHBACK_SETTINGS_PUBLIC: '/api/cashback/settings/public',

  // Користувач
  USER_DATA: (id) => `/api/users/${id}`,
  USER_UPDATE: (id) => `/api/users/${id}/update`,
  USER_NOTIFICATIONS: (id) => `/api/users/${id}/notifications`,
  USER_NOTIFICATIONS_READ: (id) => `/api/users/${id}/notifications/read`,

  // Admin - користувачі
  ADMIN_USERS: '/api/admin/users',
  ADMIN_USER_BAN: (id) => `/api/admin/users/${id}/ban`,
  ADMIN_USER_UNBAN: (id) => `/api/admin/users/${id}/unban`,
  ADMIN_USER_BALANCE: (id) => `/api/admin/users/${id}/balance`,
  ADMIN_CHANGE_PASSWORD: '/api/admin/change-password',
  ADMIN_DASHBOARD_STATS: '/api/admin/dashboard/stats',
  ADMIN_MARGIN_AUDIT: '/api/admin/margin-audit',
  ADMIN_AUTH_STATUS: '/api/admin/auth/status',
  ADMIN_AUTH_REQUEST_OTP: '/api/admin/auth/request-otp',
  ADMIN_AUTH_VERIFY_OTP: '/api/admin/auth/verify-otp',
  ADMIN_AUTH_LOGOUT_DEVICE: '/api/admin/auth/logout-device',
  ADMIN_AUTH_REVOKE_DEVICES: '/api/admin/auth/revoke-devices',
  STORE_STATUS: '/api/store/status',
  ADMIN_HOME_SHOWCASE: '/api/admin/home-showcase',

  // Admin - Автодоставка ресурсів
  ADMIN_AUTO_RSS_OVERVIEW: '/api/admin/auto-rss/overview',
  ADMIN_AUTO_RSS_DRY_RUN_MODE: '/api/admin/auto-rss/dry-run-mode',
  ADMIN_AUTO_RSS_IMPORT_KEYS: '/api/admin/auto-rss/keys/import',
  ADMIN_AUTO_RSS_SYNC_KEYS: '/api/admin/auto-rss/keys/sync',
  ADMIN_AUTO_RSS_TOGGLE_KEY: (id) => `/api/admin/auto-rss/keys/${id}/toggle`,
  ADMIN_AUTO_RSS_REASSIGN_KEY: (id) => `/api/admin/auto-rss/keys/${id}/resource`,
  ADMIN_AUTO_RSS_DELETE_KEY: (id) => `/api/admin/auto-rss/keys/${id}`,
  ADMIN_AUTO_RSS_TEST_DRY_RUN: '/api/admin/auto-rss/test-dry-run',
  ADMIN_AUTO_RSS_DELIVERY_STATUS: (id) => `/api/admin/auto-rss/deliveries/${id}/live-status`,
  ADMIN_AUTO_RSS_DISPATCH_ORDER: (id) => `/api/admin/auto-rss/orders/${id}/dispatch`,

  // Admin - інші товари
  OTHER_ITEM_CREATE: '/api/other-items',
  OTHER_ITEM_UPDATE: (id) => `/api/other-items/${id}`,
  OTHER_ITEM_DELETE: (id) => `/api/other-items/${id}`,
  OTHER_ITEM_PUBLISH_TG: (id) => `/api/other-items/${id}/publish-tg`,
  OTHER_ITEM_UPLOAD_IMAGES: '/api/other-items/upload-images',

  // Telegram Вітрина (Синхронізація)
  TELEGRAM_SYNC_STOREFRONT: '/api/telegram/sync-storefront',
  TELEGRAM_CLEAR_STOREFRONT: '/api/telegram/storefront-messages',
};

/**
 * Утиліта для формування повного URL
 * @param {string} endpoint - Параметр endpoint з API_ENDPOINTS
 * @returns {string} - Повний URL до API
 */
export const getFullUrl = (endpoint) => {
  if (typeof endpoint === 'function') {
    throw new Error('Параметризований endpoint повинен бути викликаний з ID перед передачею до getFullUrl');
  }
  return `${API_URL}${endpoint}`;
};

/**
 * Конвертує URL зображення (відносний або абсолютний) у повний URL
 * Потрібно, бо зображення тепер зберігаються як /static/uploads/... (відносно бекенду)
 * але фронтенд на іншому порті
 * @param {string} imageUrl - URL зображення з бази даних
 * @returns {string} - Повний URL до зображення
 */
export const getImageUrl = (imageUrl) => {
  if (!imageUrl) return '';
  // Якщо URL містить localhost або 127.0.0.1 (старі записи), видаляємо його, роблячи шлях відносним
  let cleanUrl = imageUrl.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/, '');
  // Зовнішні сторонні URL (наприклад з imgur, cloudinary тощо) — повертаємо без змін
  if (cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) return cleanUrl;
  // Забезпечуємо коректний слеш
  if (!cleanUrl.startsWith('/')) cleanUrl = `/${cleanUrl}`;
  // Відносний шлях — додаємо API_URL
  return `${API_URL}${cleanUrl}`;
};
