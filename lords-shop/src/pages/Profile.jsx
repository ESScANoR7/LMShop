import { API_URL } from "../config/api.js";
import React, { useState, useEffect, useRef } from 'react';
import { User, Package, LogOut, KeyRound, Coins, Mail, Lock, Camera, Settings, Shield, CheckCircle2, XCircle, ArrowRight, Loader2, Clock, Check, ShieldCheck, Eye, EyeOff, Heart, CreditCard, Users, Bell, Gift, Smartphone, Send, Monitor, Copy, ChevronDown, ChevronUp, Plus, ShoppingCart, Trash2, CheckCheck, AlertTriangle, Menu, X, Truck, MessageCircle, HelpCircle, Info, Crown, Award, Globe } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext'; 
import { useCart } from '../context/CartContext'; 
import toast from 'react-hot-toast';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { apiGet } from '../config/apiClient';
import { getFullUrl, getImageUrl } from '../config/api';
import { PriceDisplay } from '../context/CurrencyContext';
import OrderTicketChat from '../components/profile/OrderTicketChat';

// ==========================================
// КОМПОНЕНТ ВАЛІДАЦІЇ ПАРОЛІВ
// ==========================================
const ValidationMessage = ({ value, minLength, isPasswordConfirm, matchValue, t }) => {
  if (!value) return null; 

  if (isPasswordConfirm) {
    if (value !== matchValue) {
      return (
        <div translate="no" className="notranslate text-red-500 text-[11px] mt-1.5 flex items-center gap-1.5 font-bold animate-in fade-in slide-in-from-top-1">
          <XCircle className="w-3.5 h-3.5"/> <span>{t('profile.validation.passMismatch', 'Паролі не співпадають')}</span>
        </div>
      );
    } else {
      return (
        <div translate="no" className="notranslate text-amber-500 text-[11px] mt-1.5 flex items-center gap-1.5 font-bold animate-in fade-in slide-in-from-top-1">
          <CheckCircle2 className="w-3.5 h-3.5"/> <span>{t('profile.validation.passMatch', 'Паролі співпадають!')}</span>
        </div>
      );
    }
  }

  if (value.length < minLength) {
    return (
      <div translate="no" className="notranslate text-red-500 text-[11px] mt-1.5 flex items-center gap-1.5 font-bold animate-in fade-in slide-in-from-top-1">
        <XCircle className="w-3.5 h-3.5"/> <span>{t('profile.validation.minChars', 'Мінімум символів')} {minLength} ({t('profile.validation.left', 'залишилось')} {minLength - value.length})</span>
      </div>
    );
  }

  return (
    <div translate="no" className="notranslate text-amber-500 text-[11px] mt-1.5 flex items-center gap-1.5 font-bold animate-in fade-in slide-in-from-top-1">
      <CheckCircle2 className="w-3.5 h-3.5"/> <span>{t('profile.validation.perfect', 'Відмінно!')}</span>
    </div>
  );
};

const Profile = ({ defaultRegister = false }) => {
  const { t } = useTranslation(); 
  const { isLoggedIn, user, login, logout, updateBalance, updateUser } = useAuth();
  const { wishlist, removeFromWishlist } = useWishlist(); 
  const { addToCart } = useCart(); 
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const isRegisterParam = defaultRegister || 
    location.pathname === '/register' || 
    searchParams.get('mode') === 'register' || 
    Boolean(searchParams.get('ref'));

  const [isLoginView, setIsLoginView] = useState(!isRegisterParam);
  const [isForgotView, setIsForgotView] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');

  const initialTab = searchParams.get('tab') || (location.state?.justOrdered ? 'orders' : 'settings');
  const [activeTab, setActiveTab] = useState(initialTab);

  // Синхронізація активної вкладки при зміні ?tab=... у посиланні
  useEffect(() => {
    const orderIdParam = searchParams.get('order_id');
    const tab = searchParams.get('tab') || (orderIdParam || location.state?.justOrdered ? 'orders' : null);
    if (tab && tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [searchParams, location.state]);

  // Захоплення та збереження реферального коду
  const [activeRefCode, setActiveRefCode] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return (urlParams.get('ref') || sessionStorage.getItem('refCode') || localStorage.getItem('refCode') || '').trim();
  });

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const ref = urlParams.get('ref') || sessionStorage.getItem('refCode') || localStorage.getItem('refCode');
    if (ref) {
      const cleanRef = ref.trim();
      setActiveRefCode(cleanRef);
      localStorage.setItem('refCode', cleanRef);
      sessionStorage.setItem('refCode', cleanRef);
    }
  }, [searchParams]);

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLinkingTg, setIsLinkingTg] = useState(false); 
  const [telegramId, setTelegramId] = useState(null); 
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // 🔥 Захист від старих даних у таймері (Stale Closures) 🔥
  const userRef = useRef(user);
  const tgRef = useRef(telegramId);
  useEffect(() => { userRef.current = user; }, [user]);
  useEffect(() => { tgRef.current = telegramId; }, [telegramId]);

  const [authForm, setAuthForm] = useState({ username: '', email: '', password: '', confirmPassword: '' });
  const [profileForm, setProfileForm] = useState({ username: '', telegram: '', discord: '' });
  const [passwordForm, setPasswordForm] = useState({ newPassword: '', confirmPassword: '' });

  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [showAuthConfirmPassword, setShowAuthConfirmPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

  const [rememberMe, setRememberMe] = useState(true);

  // Helper to extract cached/optimistic order from checkout
  const getInitialOrders = () => {
    if (location.state?.optimisticOrder) {
      return [location.state.optimisticOrder];
    }
    try {
      const cached = sessionStorage.getItem('latest_order');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.id && (Date.now() - new Date(parsed.created_at).getTime() < 120000)) {
          return [parsed];
        }
      }
    } catch (e) {}
    return [];
  };

  const getInitialExpandedOrderId = () => {
    if (location.state?.newOrderId) return location.state.newOrderId;
    const fromParam = searchParams.get('order_id');
    if (fromParam) return parseInt(fromParam, 10);
    try {
      const cached = sessionStorage.getItem('latest_order');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.id && (Date.now() - new Date(parsed.created_at).getTime() < 120000)) {
          return parsed.id;
        }
      }
    } catch (e) {}
    return null;
  };

  const initialOrdersList = getInitialOrders();
  const initialExpId = getInitialExpandedOrderId();

  const [myOrders, setMyOrders] = useState(initialOrdersList);
  const [expandedOrderId, setExpandedOrderId] = useState(initialExpId);

  useEffect(() => {
    const orderIdParam = searchParams.get('order_id');
    if (orderIdParam) {
      const parsedId = parseInt(orderIdParam, 10);
      if (Number.isFinite(parsedId)) {
        setExpandedOrderId(parsedId);
      }
    }
  }, [searchParams]);
  const [hasLoadedOrdersOnce, setHasLoadedOrdersOnce] = useState(initialOrdersList.length > 0);
  const [isLoadingOrders, setIsLoadingOrders] = useState(() => {
    const isOrders = (searchParams.get('tab') === 'orders') || Boolean(location.state?.justOrdered);
    return isOrders && initialOrdersList.length === 0;
  });
  const [defaultPayment, setDefaultPayment] = useState(localStorage.getItem('defaultPayment') || 'crypto');

  const [notifications, setNotifications] = useState([]);
  const unreadCount = notifications.filter(n => !n.is_read).length;

  const [refData, setRefData] = useState({ count: 0, earnings: 0, list: [], isLoading: false });
  const [userTierData, setUserTierData] = useState(null);
  const [isLoadingTier, setIsLoadingTier] = useState(false);

  // СТЕЙТИ ДЛЯ ЧАТУ
  const [chatData, setChatData] = useState(() => {
    if (initialExpId && (location.state?.justOrdered || initialOrdersList.length > 0)) {
      return {
        [initialExpId]: [
          {
            id: 'init_sys',
            sender: 'system',
            text: 'Вітаємо! Ваше замовлення створено. Очікуйте реквізити для оплати.',
            created_at: new Date().toISOString()
          }
        ]
      };
    }
    return {};
  });
  const [chatInputs, setChatInputs] = useState({});
  const [isChatLoading, setIsChatLoading] = useState({});

  useEffect(() => {
    if (user) setProfileForm(prev => ({ ...prev, username: user.username }));
  }, [user]);

  const fetchUserData = async (silent = false) => {
    if (!userRef.current?.id) return;
    try {
      const res = await fetch(`${API_URL}/api/users/${userRef.current.id}?t=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store'
      });
      const data = await res.json();
      if (data.balance !== undefined && data.balance !== userRef.current.balance) {
        updateBalance(data.balance); 
      }
      if (data.avatar !== undefined && data.avatar !== userRef.current?.avatar) {
        if (updateUser) updateUser({ avatar: data.avatar });
      }
      if (data.telegram !== undefined) {
        const isLinked = Boolean(data.telegram);
        if (isLinked !== Boolean(tgRef.current)) {
          setTelegramId(isLinked ? (data.telegram_id || true) : null);
        }
      }
    } catch (err) { console.error(err); }
  };

  const fetchMyOrders = async (silent = false) => {
    if (!silent) setIsLoadingOrders(true);
    try {
      const response = await fetch(`${API_URL}/api/orders?t=${Date.now()}`, { 
        credentials: 'include',
        cache: 'no-store'
      });
      if (response.ok) {
        const allOrders = await response.json();
        setMyOrders(prev => {
          if (Array.isArray(allOrders) && allOrders.length > 0) {
            return allOrders;
          }
          if (prev.length > 0 && prev[0]?.id && (Date.now() - new Date(prev[0].created_at).getTime() < 60000)) {
            return prev;
          }
          return allOrders;
        });
        setHasLoadedOrdersOnce(true);
        try {
          sessionStorage.removeItem('latest_order');
        } catch (e) {}
      }
    } catch (error) { 
      console.error("Помилка завантаження замовлень"); 
    } finally {
      if (!silent) setIsLoadingOrders(false);
      setHasLoadedOrdersOnce(true);
    }
  };

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const res = await fetch(`${API_URL}/api/users/${user.id}/notifications`);
      if (res.ok) setNotifications(await res.json());
    } catch (e) { console.error("Помилка завантаження сповіщень"); }
  };

  const fetchReferrals = async () => {
    if (!user) return;
    setRefData(prev => ({ ...prev, isLoading: true }));
    try {
      const res = await fetch(`${API_URL}/api/users/${user.id}/referrals`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setRefData({
          count: data.referral_count || 0,
          earnings: data.referral_earnings || 0,
          list: data.referrals || [],
          botUsername: data.bot_username || 'LordTreasury_bot',
          categoryPercents: data.category_percents || {},
          isLoading: false
        });
      } else {
        setRefData(prev => ({ ...prev, isLoading: false }));
      }
    } catch (e) { setRefData(prev => ({ ...prev, isLoading: false })); }
  };

  const fetchChat = async (orderId, silent = false) => {
    if (!silent) setIsChatLoading(prev => ({ ...prev, [orderId]: true }));
    try {
      const res = await fetch(`${API_URL}/api/orders/${orderId}/chat?t=${Date.now()}`, { 
        credentials: 'include',
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setChatData(prev => ({ ...prev, [orderId]: data }));
      }
    } catch (err) { console.error(err); }
    if (!silent) setIsChatLoading(prev => ({ ...prev, [orderId]: false }));
  };

  const fetchCashbackTier = async () => {
    if (!user?.id) return;
    setIsLoadingTier(true);
    try {
      const data = await apiGet(getFullUrl(`/api/users/${user.id}/cashback-tier?t=${Date.now()}`));
      if (data) {
        setUserTierData(data);
      }
    } catch (e) {
      console.error("Помилка завантаження рангу кешбеку", e);
    } finally {
      setIsLoadingTier(false);
    }
  };

  // 🔥 МИТТЄВЕ ЗАВАНТАЖЕННЯ ДАНИХ ПРИ ПЕРЕХОДІ НА ВКЛАДКУ
  useEffect(() => {
    if (isLoggedIn && user?.id) {
      fetchUserData();
      fetchNotifications();
      fetchCashbackTier();
      if (activeTab === 'orders') {
        fetchMyOrders(myOrders.length === 0 ? false : true);
      } else if (activeTab === 'referrals') {
        fetchReferrals();
      } else if (activeTab === 'cashback') {
        fetchCashbackTier();
      }
    }
  }, [isLoggedIn, user?.id, activeTab]); 

  // ⚡ СИНХРОНІЗАТОР СПИСКУ ЗАМОВЛЕНЬ (10 СЕК — статуси відкритого тікета прилітають миттєво по WebSocket)
  useEffect(() => {
    let orderInterval;
    if (isLoggedIn && user?.id && activeTab === 'orders') {
      orderInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        fetchMyOrders(true);
      }, 10000);
    }
    return () => clearInterval(orderInterval);
  }, [isLoggedIn, user?.id, activeTab]);

  // 🔄 СИНХРОНІЗАТОР БАЛАНСУ ТА РЕФЕРАЛІВ (10 СЕК)
  useEffect(() => {
    let interval;
    if (isLoggedIn && user?.id) {
      interval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        fetchUserData(true);
        if (activeTab === 'referrals') fetchReferrals();
      }, 10000);
    }
    return () => clearInterval(interval);
  }, [isLoggedIn, user?.id, activeTab]);

  // 🔔 СПОВІЩЕННЯ — окремий повільний таймер (30 сек)
  useEffect(() => {
    let notifInterval;
    if (isLoggedIn && user?.id) {
      notifInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        fetchNotifications();
      }, 30000);
    }
    return () => clearInterval(notifInterval);
  }, [isLoggedIn, user?.id]);

  // ==========================================
  // 🔥 ФУНКЦІЇ ТЕЛЕГРАМУ (ПРИВ'ЯЗКА ТА ВІДВ'ЯЗКА)
  // ==========================================
  const handleLinkTelegram = async () => {
    setIsLinkingTg(true);
    try {
      const res = await fetch(`${API_URL}/api/telegram/get-link`, {
        method: 'GET',
        credentials: 'include'
      });
      const data = await res.json();

      if (res.ok && data.link) {
        window.open(data.link, '_blank');
        toast.success("Перейдіть у Telegram та натисніть Start!");
      } else {
        toast.error(t('common.error', 'Помилка отримання посилання'));
      }
    } catch (err) {
      toast.error(t('common.error', 'Помилка сервера'));
    } finally {
      setIsLinkingTg(false);
    }
  };

  const handleUnlinkTelegram = async () => {
    setIsLinkingTg(true);
    try {
      const res = await fetch(`${API_URL}/api/users/${user.id}/unlink-telegram`, {
        method: 'POST',
        credentials: 'include'
      });
      
      if (res.ok) {
        setTelegramId(null);
        toast.success("Акаунт Telegram успішно відв'язано!");
      } else {
        toast.error("Помилка відв'язування");
      }
    } catch (err) {
      toast.error(t('common.error', 'Помилка сервера'));
    } finally {
      setIsLinkingTg(false);
    }
  };

  const handleSendMessage = async (orderId) => {
    const text = chatInputs[orderId];
    if (!text?.trim()) return;

    try {
      const res = await fetch(`${API_URL}/api/orders/${orderId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text: text, is_secret: false })
      });
      if (res.ok) {
        setChatInputs(prev => ({ ...prev, [orderId]: '' }));
        fetchChat(orderId);
      } else {
        toast.error("Помилка відправки");
      }
    } catch (e) { console.error(e); }
  };

  const handleConfirmDelivery = async (orderId) => {
    try {
      // Оптимістичне миттєве оновлення статусу, щоб чек відобразився одразу без лагів
      setMyOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'completed' } : o));

      const res = await fetch(`${API_URL}/api/orders/${orderId}/confirm`, {
        method: 'POST',
        credentials: 'include'
      });
      const data = await res.json();

      if (res.ok) {
        toast.success(data.message || t('common.success', 'Успішно підтверджено!'));
        fetchUserData();
        fetchMyOrders(true);
        fetchChat(orderId, true); 
      } else {
        toast.error(data.detail || t('common.error', 'Помилка'));
        fetchMyOrders(true);
      }
    } catch (error) {
      toast.error(t('common.error', 'Виникла помилка. Спробуйте пізніше.'));
      fetchMyOrders(true);
    }
  };

  const closeMobileMenu = () => setIsMobileMenuOpen(false);
  const handleMobileTabClick = (tab) => { setActiveTab(tab); closeMobileMenu(); navigate(`/profile?tab=${tab}`); };
  const handleMobileLogout = () => { logout(); closeMobileMenu(); navigate('/profile'); };

  const handleMarkNotificationAsRead = async (notif) => {
    if (!notif || notif.is_read || !user) return;
    try {
      await fetch(`${API_URL}/api/users/${user.id}/notifications/${notif.id}/read`, { method: 'PUT' });
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, is_read: true } : n));
    } catch (e) {
      console.error('Помилка позначення повідомлення прочитаним:', e);
    }
  };

  const renderProductIcon = (item, className = "w-full h-full object-cover") => {
    const type = (item?.type || item?.category || item?.product?.type || item?.product?.category || '').toLowerCase();
    const name = (item?.name || item?.title || item?.product?.name || item?.product?.title || '').toLowerCase();
    const image = item?.image || item?.product?.image || (item?.images && item.images[0]) || (item?.product?.images && item.product.images[0]);

    // 1. Account (Акаунт)
    if (type.includes('acc') || name.includes('акаунт') || name.includes('account')) {
      if (image) {
        return <img src={getImageUrl(image)} alt="" className={className} />;
      }
      return <img src="/icons/account.jpg" alt="Account" className={className} />;
    }
    // 2. RSS (Ресурси)
    if (type.includes('rss') || type.includes('resource') || name.includes('rss') || name.includes('ресурс') || name.includes('дерево') || name.includes('руда') || name.includes('золото') || name.includes('зерно')) {
      return <img src="/icons/rss.jpg" alt="RSS" className={className} />;
    }
    // 3. Gems (Самоцвіти)
    if (type.includes('gem') || name.includes('gem') || name.includes('самоцвіт')) {
      return <img src="/icons/gems.jpg" alt="Gems" className={className} />;
    }
    // 4. Coins / Other items (Монети та інші товари)
    if (type.includes('coin') || type.includes('topup') || type.includes('other') || name.includes('монет') || name.includes('coin') || name.includes('інше')) {
      return <img src="/icons/coins.jpg" alt="Coins" className={className} />;
    }
    if (image) {
      return <img src={getImageUrl(image)} alt="" className={className} />;
    }
    return <img src="/icons/coins.jpg" alt="Item" className={className} />;
  };

  const renderOrderIcon = (order) => {
    const firstItem = order?.cart?.[0] || {};
    return renderProductIcon(firstItem, "w-full h-full object-cover");
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const toastId = toast.loading('Завантаження аватара...');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch(`${API_URL}/api/users/${user.id}/avatar`, {
        method: 'POST',
        body: formData,
        credentials: 'include'
      });
      const data = await res.json();
      if (res.ok && data.avatar) {
        if (updateUser) updateUser({ avatar: data.avatar });
        toast.success(t('profile.avatarSuccess', 'Аватар успішно оновлено!'), { id: toastId });
      } else {
        toast.error(data.detail || t('common.error'), { id: toastId });
      }
    } catch (err) {
      toast.error(t('common.error'), { id: toastId });
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleSelectPresetAvatar = async (avatarUrl) => {
    if (!user) return;
    const toastId = toast.loading('Оновлення аватара...');
    const formData = new FormData();
    formData.append('avatar_url', avatarUrl);
    try {
      const res = await fetch(`${API_URL}/api/users/${user.id}/avatar`, {
        method: 'POST',
        body: formData,
        credentials: 'include'
      });
      const data = await res.json();
      if (res.ok && data.avatar) {
        if (updateUser) updateUser({ avatar: data.avatar });
        toast.success(t('profile.avatarSuccess', 'Аватар успішно оновлено!'), { id: toastId });
      } else {
        toast.error(data.detail || t('common.error'), { id: toastId });
      }
    } catch (err) {
      toast.error(t('common.error'), { id: toastId });
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await fetch(`${API_URL}/api/users/${user.id}/notifications/read`, { method: 'PUT' });
      setNotifications(notifications.map(n => ({ ...n, is_read: true })));
      toast.success(t('common.success', 'Успішно'));
    } catch (e) {
      toast.error(t('common.error', 'Помилка'));
    }
  };

  const formatNotificationMessage = (msg, title) => {
    if (!msg) return '';
    let text = String(msg);
    // Прибираємо дублювання заголовку у повідомленні: 🔔 <b>Title</b> або Title
    if (title) {
      const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(`^(?:🔔\\s*)?<b[^>]*>\\s*${escapedTitle}\\s*<\\/b>\\s*`, 'i'), '');
      text = text.replace(new RegExp(`^(?:🔔\\s*)?${escapedTitle}\\s*`, 'i'), '');
    }
    // Прибираємо будь-які сирі HTML-теги
    text = text.replace(/<\/?[^>]+(>|$)/g, '');
    text = text.replace(/^[🔔❌🚚🟢⏳✅🎉]\s*/gu, '');
    // Оновлюємо стару назву
    text = text.replace(/LORDS\s*SHOP/gi, 'LordTreasury');
    return text.trim();
  };

  const localizeNotification = (notif) => {
    let rawTitle = notif?.title || '';
    let rawMsg = formatNotificationMessage(notif?.message, rawTitle);

    let localizedTitle = rawTitle;
    let localizedMsg = rawMsg;

    // 1. Локалізація заголовка
    const orderUpdatedMatch = rawTitle.match(/(?:Order|Замовлення|Bestellung)\s*#(\d+)\s*(?:updated|оновлено|aktualisiert)/i);
    if (orderUpdatedMatch) {
      const orderId = orderUpdatedMatch[1];
      localizedTitle = t('profile.notifications.orderUpdated', { id: orderId, defaultValue: `Order #${orderId} updated` });
    } else if (/Order Created|Замовлення оформлено|Bestellung aufgegeben/i.test(rawTitle)) {
      localizedTitle = t('profile.notifications.orderCreated', 'Замовлення оформлено!');
    } else if (/Welcome|Ласкаво просимо|Herzlich willkommen/i.test(rawTitle)) {
      localizedTitle = t('profile.notifications.welcomeTitle', 'Ласкаво просимо!');
    } else if (/Telegram.*(Linked|прив'язано|verknüpft|Авторизація)/i.test(rawTitle)) {
      localizedTitle = t('profile.notifications.tgLinkedTitle', "Telegram прив'язано");
    } else if (/Баланс|Balance|Guthaben/i.test(rawTitle)) {
      localizedTitle = t('profile.notifications.balanceUpdatedTitle', 'Баланс змінено');
    }

    // 2. Локалізація тіла повідомлення
    const orderCreatedDescMatch = rawMsg.match(/(?:Order|Замовлення|Bestellung)\s*#(\d+)\s*(?:created|створено|erstellt)/i);
    if (orderCreatedDescMatch) {
      const orderId = orderCreatedDescMatch[1];
      localizedMsg = t('profile.notifications.orderCreatedDesc', { id: orderId, defaultValue: `Order #${orderId} created. Go to chat for details.` });
    } else if (/completed successfully|успішно виконано|erfolgreich abgeschlossen/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.orderCompleted', 'Замовлення успішно виконано! Дякуємо за покупку.');
    } else if (/is delivered|доставлено|geliefert/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.orderDelivered', 'Ваше замовлення доставлено! Будь ласка, перевірте товар та підтвердіть отримання.');
    } else if (/Payment received|Оплату отримано|Zahlung erhalten/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.paymentReceived', 'Оплату отримано! Ваше замовлення взято в роботу.');
    } else if (/Awaiting your payment|Очікуємо на вашу оплату|Warten auf Ihre Zahlung/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.awaitingPayment', 'Замовлення створено. Очікуємо на вашу оплату.');
    } else if (/cancelled|скасовано|storniert/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.orderCancelled', 'На жаль, ваше замовлення було скасовано.');
    } else if (/Order status changed|Статус замовлення змінено|Bestellstatus wurde geändert/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.orderStatusChanged', 'Статус замовлення змінено.');
    } else if (/Welcome to LordTreasury|Ласкаво просимо в LordTreasury|Willkommen bei LordTreasury|Дякуємо за реєстрацію/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.welcomeDesc', 'Ласкаво просимо в LordTreasury!');
    } else if (/Telegram.*(синхронізовані|підключено|linked|synced|synchronisiert)/i.test(rawMsg)) {
      localizedMsg = t('profile.notifications.tgLinkedDesc', 'Ваш Telegram акаунт успішно підключено! Тепер сповіщення та баланс синхронізовані.');
    } else {
      const balMatch = rawMsg.match(/\$(\d+(?:\.\d+)?)/);
      if (/баланс.*змінено|balance.*adjusted|guthaben.*angepasst/i.test(rawMsg) && balMatch) {
        localizedMsg = t('profile.notifications.balanceUpdatedDesc', { balance: balMatch[1], defaultValue: rawMsg });
      }
    }

    return { title: localizedTitle, message: localizedMsg };
  };

  const handleAuthChange = (e) => setAuthForm({ ...authForm, [e.target.name]: e.target.value.replace(/\s/g, '') });

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!isLoginView) {
      // Валідація нікнейму
      if (authForm.username.length < 3) {
        return toast.error('Нікнейм повинен бути мінімум 3 символи');
      }
      if (authForm.username.length > 20) {
        return toast.error('Нікнейм не може бути довшим за 20 символів');
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(authForm.username)) {
        return toast.error('Нікнейм може містити тільки букви, цифри, _ та -');
      }
      // Валідація email
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authForm.email)) {
        return toast.error('Введіть коректний email');
      }
      // Валідація пароля
      if (authForm.password.length < 8) {
        return toast.error('Пароль повинен бути мінімум 8 символів');
      }
      if (authForm.password !== authForm.confirmPassword) {
        return toast.error(t('profile.validation.passMismatch'));
      }
    }
    setIsLoading(true);
    try {
      if (isLoginView) {
        const res = await fetch(`${API_URL}/api/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({ username: authForm.username, password: authForm.password })
        });
        const data = await res.json();
        if (res.ok) {
          toast.success(`${t('profile.welcome', 'Вітаємо')}, ${data.username}!`);
          login({ id: data.user_id, username: data.username, balance: data.balance || 0, rememberMe: rememberMe });
        } else toast.error(data.detail || t('common.error'));
      } else {
        const urlParams = new URLSearchParams(window.location.search);
        let refCode = (activeRefCode || urlParams.get('ref') || sessionStorage.getItem('refCode') || localStorage.getItem('refCode') || "").trim();

        const res = await fetch(`${API_URL}/api/register`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({ 
            username: authForm.username, 
            email: authForm.email, 
            password: authForm.password,
            ref: refCode 
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          toast.success(data.message || t('common.success'), { duration: 4000, icon: '🎉' });
          setIsLoginView(true);
          setAuthForm({ username: authForm.username, email: '', password: '', confirmPassword: '' });
          localStorage.removeItem('refCode'); 
          sessionStorage.removeItem('refCode');
          setActiveRefCode('');
        } else {
          toast.error(data.detail || data.message || t('common.error'));
        }
      }
    } catch (error) { toast.error(t('common.error')); } 
    finally { setIsLoading(false); }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail })
      });
      if (res.ok) {
        toast.success('Якщо email знайдено, ми надіслали інструкції!', { duration: 5000 });
        setIsForgotView(false);
        setForgotEmail('');
      } else {
        toast.error('Помилка відправки');
      }
    } catch (err) {
      toast.error('Помилка сервера');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateProfile = async (type) => {
    if (!user) return;
    setIsSaving(true);
    let updateData = {};

    if (type === 'username') {
      if (profileForm.username.length < 5) { toast.error(t('common.error')); setIsSaving(false); return; }
      if (profileForm.username === user.username) { toast("Нікнейм не змінився", { icon: "ℹ️" }); setIsSaving(false); return; }
      updateData = { username: profileForm.username };
    } 

    if (type === 'password') {
      if (passwordForm.newPassword.length < 6) { toast.error(t('common.error')); setIsSaving(false); return; }
      if (passwordForm.newPassword !== passwordForm.confirmPassword) { toast.error(t('profile.validation.passMismatch')); setIsSaving(false); return; }
      updateData = { new_password: passwordForm.newPassword };
    }

    try {
      const res = await fetch(`${API_URL}/api/users/${user.id}/update`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updateData)
      });
      if (res.ok) {
        toast.success(t('common.success'));
        if (type === 'username') login({ ...user, username: profileForm.username });
        else setPasswordForm({ newPassword: '', confirmPassword: '' });
      } else toast.error(t('common.error'));
    } catch (error) { toast.error(t('common.error')); } 
    finally { setIsSaving(false); }
  };

  const copyToClipboard = (text) => { navigator.clipboard.writeText(text); toast.success(t('common.success', 'Скопійовано!'), { icon: '📋' }); };
  const handleSavePaymentMethod = (method) => { setDefaultPayment(method); localStorage.setItem('defaultPayment', method); toast.success(t('common.success')); };

  // ==========================================
  // ЕКРАН АВТОРИЗАЦІЇ
  // ==========================================
  if (!isLoggedIn) {
    if (isForgotView) {
      return (
        <div translate="no" className="relative flex flex-col items-center justify-center py-10 px-4 max-w-md mx-auto min-h-[75vh] notranslate">
          <div
            aria-hidden="true"
            className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[300px] z-0 opacity-75"
          />

          <div className="relative z-10 w-full flex flex-col items-center">
            <div
              className="w-12 h-12 rounded-xl border flex items-center justify-center mb-5"
              style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
            >
              <Mail className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-2" style={{ color: 'var(--text-primary)' }}>
              {t('profile.forgot.title', 'Відновлення')}
            </h2>
            <p className="text-sm mb-7 text-center leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t('profile.forgot.desc', 'Введіть email, який ви вказували при реєстрації.')}
            </p>

            <form
              translate="no"
              className="w-full relative overflow-hidden border p-6 rounded-2xl notranslate"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              onSubmit={handleForgotSubmit}
            >
              <div aria-hidden="true" className="flame-top-edge absolute top-0 inset-x-0 h-[1px]" />

              <div className="mb-5 relative">
                <Mail
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                  strokeWidth={1.75}
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  translate="no"
                  required
                  type="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder={t('profile.forgot.emailPlaceholder', 'Ваш Email')}
                  className="lords-input w-full h-11 pl-10 pr-4 text-sm"
                />
              </div>

              <button
                disabled={isLoading}
                type="submit"
                translate="no"
                className="w-full h-11 rounded-xl text-sm font-semibold transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 notranslate"
                style={{ background: 'var(--gold)', color: '#090d14' }}
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" strokeWidth={1.75} />}
                <span>{t('profile.forgot.sendBtn', 'Відправити лист')}</span>
              </button>

              <div
                className="mt-6 text-center text-sm border-t pt-5"
                style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}
              >
                {t('profile.forgot.rememberPass', 'Згадали пароль?')}{' '}
                <button
                  type="button"
                  translate="no"
                  onClick={() => setIsForgotView(false)}
                  className="font-semibold transition-opacity hover:opacity-80 ml-1 cursor-pointer notranslate"
                  style={{ color: 'var(--gold)' }}
                >
                  <span>{t('profile.forgot.back', 'Повернутись')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      );
    }

    return (
      <div translate="no" className="relative flex flex-col items-center justify-center py-10 px-4 max-w-md mx-auto min-h-[75vh] notranslate">
        <div
          aria-hidden="true"
          className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[300px] z-0 opacity-75"
        />

        <div className="relative z-10 w-full flex flex-col items-center">
          <div
            className="w-12 h-12 rounded-xl border flex items-center justify-center mb-5"
            style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
          >
            <KeyRound className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-2" style={{ color: 'var(--text-primary)' }}>
            {isLoginView ? t('profile.login.title') : t('profile.register.title')}
          </h2>
          <div
            className="inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl border mb-7 text-xs font-medium"
            style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.28)', color: 'var(--gold)' }}
          >
            <Coins className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{t('profile.login.subtitle')}</span>
          </div>

          <form
            translate="no"
            className="w-full relative overflow-hidden border p-6 rounded-2xl notranslate"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            onSubmit={handleAuthSubmit}
          >
            <div aria-hidden="true" className="flame-top-edge absolute top-0 inset-x-0 h-[1px]" />

            {!isLoginView && activeRefCode && (
              <div
                className="mb-4 p-3 rounded-xl border flex items-center gap-2.5 text-xs font-medium"
                style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
              >
                <Users className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                <span>
                  Вас запросив: <strong style={{ color: 'var(--text-primary)' }}>{activeRefCode}</strong> (Бонус буде активовано)
                </span>
              </div>
            )}

            <div className="mb-3.5">
              <div className="relative">
                <User
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                  strokeWidth={1.75}
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  translate="no"
                  required
                  name="username"
                  value={authForm.username}
                  onChange={handleAuthChange}
                  placeholder={isLoginView ? t('profile.login.username') : t('profile.register.username')}
                  className="lords-input w-full h-11 pl-10 pr-4 text-sm"
                />
              </div>
              {!isLoginView && <ValidationMessage value={authForm.username} minLength={3} t={t} />}
            </div>

            {!isLoginView && (
              <div className="mb-3.5 relative">
                <Mail
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                  strokeWidth={1.75}
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  translate="no"
                  required
                  type="email"
                  name="email"
                  value={authForm.email}
                  onChange={handleAuthChange}
                  placeholder={t('profile.register.email')}
                  className="lords-input w-full h-11 pl-10 pr-4 text-sm"
                />
              </div>
            )}

            <div className="mb-3.5">
              <div className="relative">
                <Lock
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                  strokeWidth={1.75}
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  translate="no"
                  required
                  type={showAuthPassword ? 'text' : 'password'}
                  name="password"
                  value={authForm.password}
                  onChange={handleAuthChange}
                  placeholder={t('profile.login.password')}
                  className="lords-input w-full h-11 pl-10 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword(!showAuthPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showAuthPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.75} /> : <Eye className="w-4 h-4" strokeWidth={1.75} />}
                </button>
              </div>
              {!isLoginView && <ValidationMessage value={authForm.password} minLength={8} t={t} />}
            </div>

            {!isLoginView && (
              <div className="mb-5">
                <div className="relative">
                  <ShieldCheck
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                    strokeWidth={1.75}
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    translate="no"
                    required
                    type={showAuthConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    value={authForm.confirmPassword}
                    onChange={handleAuthChange}
                    placeholder={t('profile.register.confirmPassword')}
                    className="lords-input w-full h-11 pl-10 pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthConfirmPassword(!showAuthConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showAuthConfirmPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.75} /> : <Eye className="w-4 h-4" strokeWidth={1.75} />}
                  </button>
                </div>
                <ValidationMessage value={authForm.confirmPassword} isPasswordConfirm matchValue={authForm.password} t={t} />
              </div>
            )}

            {isLoginView && (
              <div className="mb-5 mt-1 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <div
                    className="w-4 h-4 rounded flex items-center justify-center border transition-colors"
                    style={
                      rememberMe
                        ? { background: 'var(--accent)', borderColor: 'var(--border-accent)' }
                        : { background: 'var(--bg-base)', borderColor: 'var(--border-default)' }
                    }
                  >
                    {rememberMe && <Check className="w-3 h-3 text-white" strokeWidth={2.5} />}
                  </div>
                  <input type="checkbox" className="hidden" checked={rememberMe} onChange={() => setRememberMe(!rememberMe)} />
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('profile.login.remember')}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setIsForgotView(true)}
                  className="text-xs font-medium transition-opacity hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--text-accent)' }}
                >
                  {t('profile.login.forgot')}
                </button>
              </div>
            )}

            <button
              disabled={isLoading}
              type="submit"
              translate="no"
              className="w-full h-11 rounded-xl text-sm font-semibold text-white transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 notranslate"
              style={{
                background: 'var(--accent)',
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.16)',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--accent)')}
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{!isLoading && (isLoginView ? t('profile.login.btn') : t('profile.register.btn'))}</span>
            </button>

            <div
              className="mt-6 text-center text-sm border-t pt-5"
              style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}
            >
              {isLoginView ? `${t('profile.login.noAccount')} ` : `${t('profile.register.hasAccount')} `}
              <button
                type="button"
                translate="no"
                onClick={() => {
                  setIsLoginView(!isLoginView);
                  setAuthForm({ username: '', email: '', password: '', confirmPassword: '' });
                  setShowAuthPassword(false);
                  setShowAuthConfirmPassword(false);
                  setIsForgotView(false);
                }}
                className="font-semibold transition-opacity hover:opacity-80 ml-1 cursor-pointer notranslate"
                style={{ color: 'var(--gold)' }}
              >
                <span>{isLoginView ? t('profile.login.toRegister') : t('profile.register.toLogin')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ==========================================
  // ВЕРСІЯ ДЛЯ АВТОРИЗОВАНИХ (КАБІНЕТ)
  // ==========================================
  const profileTabs = [
    { id: 'settings', label: t('profile.tabs.settings', 'Особисті дані'), icon: Settings },
    { id: 'security', label: t('profile.tabs.security', 'Безпека'), icon: Shield },
    { id: 'orders', label: t('profile.tabs.orders', 'Мої замовлення'), icon: Package },
    { id: 'wishlist', label: t('profile.tabs.wishlist', 'Улюблене'), icon: Heart, badge: wishlist.length || null },
    { id: 'referrals', label: t('profile.tabs.referrals', 'Реферали'), icon: Users },
    { id: 'cashback', label: t('profile.tabs.cashback', 'Ранг і кешбек'), icon: Crown },
    { id: 'notifications', label: t('profile.tabs.notifications', 'Сповіщення'), icon: Bell, dot: unreadCount > 0 },
  ];

  const getTabButtonStyle = (tabId) => {
    const active = activeTab === tabId;
    if (!active) {
      return {
        background: 'transparent',
        color: 'var(--text-secondary)',
        border: '1px solid transparent',
      };
    }
    if (tabId === 'cashback' || tabId === 'referrals') {
      return {
        background: 'var(--gold-muted)',
        color: 'var(--gold)',
        border: '1px solid rgba(245, 158, 11, 0.35)',
      };
    }
    return {
      background: 'var(--accent)',
      color: '#ffffff',
      border: '1px solid var(--border-accent)',
    };
  };

  return (
    <div className="relative pb-20 pt-4 sm:pt-6 min-h-[80vh]">
      <div
        aria-hidden="true"
        className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[280px] z-0 opacity-70"
      />

      <div className="relative z-10">
        {/* МОБІЛЬНИЙ HEADER */}
        <div
          className="lg:hidden mb-6 border rounded-2xl p-4"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center font-semibold text-base border overflow-hidden flex-shrink-0"
                style={{
                  background: 'var(--gold-muted)',
                  borderColor: 'rgba(245, 158, 11, 0.3)',
                  color: 'var(--gold)',
                }}
              >
                {user?.avatar ? (
                  <img src={getImageUrl(user.avatar)} alt="" className="w-full h-full object-cover" />
                ) : (
                  user?.username?.charAt(0)?.toUpperCase() || 'U'
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                  {user?.username}
                </div>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                    {user?.balance?.toFixed(2) || '0.00'} USDT
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium"
                    style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.28)', color: 'var(--gold)' }}
                  >
                    <Crown className="w-3 h-3" strokeWidth={1.75} />
                    <span>{userTierData?.current_tier?.name || user?.tier_name || 'Base'}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="w-9 h-9 rounded-[10px] border flex items-center justify-center transition-colors"
                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}
              >
                {isMobileMenuOpen ? <X className="w-4 h-4" strokeWidth={1.75} /> : <Menu className="w-4 h-4" strokeWidth={1.75} />}
              </button>
              <button
                type="button"
                onClick={handleMobileLogout}
                className="w-9 h-9 rounded-[10px] border flex items-center justify-center transition-colors"
                style={{ background: 'var(--danger-muted)', borderColor: 'rgba(239, 68, 68, 0.28)', color: 'var(--danger)' }}
              >
                <LogOut className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Кнопка поповнення балансу (Купити монети) для мобільної версії */}
          <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <Link
              to="/topup"
              className="w-full h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              style={{
                background: 'var(--gold-muted)',
                borderColor: 'rgba(245, 158, 11, 0.35)',
                color: 'var(--gold)',
              }}
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              <span>{t('profile.buyCoins')}</span>
            </Link>
          </div>

          {isMobileMenuOpen && (
            <div className="mt-3 pt-3 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
              {profileTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleMobileTabClick(tab.id)}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left"
                    style={getTabButtonStyle(tab.id)}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                      <span>{tab.label}</span>
                    </span>
                    {tab.badge && (
                      <span
                        className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--accent)', color: '#ffffff' }}
                      >
                        {tab.badge}
                      </span>
                    )}
                    {tab.dot && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* DESKTOP TITLE */}
        <div className="hidden lg:flex items-center justify-between mb-7">
          <h1
            className="text-3xl font-bold tracking-[-0.025em]"
            style={{ color: 'var(--text-primary)' }}
          >
            {t('profile.title')}
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          {/* ЛІВА ПАНЕЛЬ: БІЧНЕ МЕНЮ (DESKTOP ONLY) */}
          <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4">
            <div
              className="relative overflow-hidden border rounded-2xl p-5"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            >
              <div aria-hidden="true" className="flame-top-edge absolute top-0 inset-x-0 h-[1px]" />

              <div className="flex items-center gap-3.5 mb-5">
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center font-semibold text-xl border overflow-hidden flex-shrink-0"
                  style={{
                    background: 'var(--gold-muted)',
                    borderColor: 'rgba(245, 158, 11, 0.3)',
                    color: 'var(--gold)',
                  }}
                >
                  {user?.avatar ? (
                    <img src={getImageUrl(user.avatar)} alt="" className="w-full h-full object-cover" />
                  ) : (
                    user?.username?.charAt(0)?.toUpperCase() || 'U'
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-base truncate" style={{ color: 'var(--text-primary)' }}>
                    {user?.username}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md border"
                      style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
                    >
                      {t('profile.player')}
                    </span>
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md border inline-flex items-center gap-1"
                      style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
                    >
                      <Crown className="w-3 h-3" strokeWidth={1.75} />
                      <span>{userTierData?.current_tier?.name || user?.tier_name || 'Base'}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div
                className="p-4 rounded-xl border"
                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
              >
                <div className="flex items-center justify-between mb-3.5">
                  <div>
                    <div className="text-xs font-medium mb-0.5" style={{ color: 'var(--text-muted)' }}>
                      {t('profile.balance')}
                    </div>
                    <div className="text-2xl font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {user?.balance?.toFixed(2) || '0.00'}{' '}
                      <span className="text-xs font-medium" style={{ color: 'var(--gold)' }}>
                        USDT
                      </span>
                    </div>
                  </div>
                  <div
                    className="w-10 h-10 rounded-[10px] border flex items-center justify-center"
                    style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.26)', color: 'var(--gold)' }}
                  >
                    <Coins className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  </div>
                </div>
                <Link
                  to="/topup"
                  className="w-full h-9 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  style={{
                    background: 'var(--gold-muted)',
                    borderColor: 'rgba(245, 158, 11, 0.35)',
                    color: 'var(--gold)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>{t('profile.buyCoins')}</span>
                </Link>
              </div>
            </div>

            <nav
              className="border rounded-2xl p-2.5 flex flex-col gap-1"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            >
              {profileTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      navigate(`?tab=${tab.id}`);
                    }}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 text-left cursor-pointer"
                    style={getTabButtonStyle(tab.id)}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                      <span>{tab.label}</span>
                    </span>
                    {tab.badge && (
                      <span
                        className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          background: activeTab === tab.id ? 'rgba(255,255,255,0.2)' : 'var(--accent)',
                          color: '#ffffff',
                        }}
                      >
                        {tab.badge}
                      </span>
                    )}
                    {tab.dot && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                  </button>
                );
              })}

              <div className="mt-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={logout}
                  className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'var(--danger-muted)';
                    e.currentTarget.style.color = 'var(--danger)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = 'var(--text-secondary)';
                  }}
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
                  <span>{t('profile.tabs.logout')}</span>
                </button>
              </div>
            </nav>
          </aside>

          {/* ПРАВА ПАНЕЛЬ: ВМІСТ ВКЛАДОК */}
          <div className="lg:col-span-9">
            {/* === ВКЛАДКА: ОСОБИСТІ ДАНІ === */}
            {activeTab === 'settings' && (
              <div
                className="border rounded-2xl p-5 sm:p-6"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <h2
                  className="text-xl font-semibold mb-6 border-b pb-4"
                  style={{ color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }}
                >
                  {t('profile.settings.title')}
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div
                    className="space-y-4 p-5 rounded-xl border"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <User className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
                      <span>{t('profile.settings.basicInfo')}</span>
                    </h3>
                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                        {t('profile.settings.publicName')}
                      </label>
                      <div className="flex gap-2.5">
                        <div className="flex-1">
                          <input
                            value={profileForm.username}
                            onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value.replace(/\s/g, '') })}
                            placeholder={t('profile.settings.minChars')}
                            className="lords-input w-full h-11 px-3.5 text-sm"
                          />
                          {profileForm.username !== user?.username && (
                            <ValidationMessage value={profileForm.username} minLength={5} t={t} />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUpdateProfile('username')}
                          disabled={isSaving || profileForm.username === user?.username || profileForm.username.length < 5}
                          className="h-11 px-4 rounded-[10px] text-white font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
                          style={{ background: 'var(--accent)' }}
                        >
                          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" strokeWidth={2} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div
                    className="space-y-4 p-5 rounded-xl border"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Send className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                      <span>{t('profile.settings.contacts')}</span>
                    </h3>

                    {/* ПРИВ'ЯЗКА ТЕЛЕГРАМУ */}
                    <div
                      className="p-4 rounded-xl border"
                      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                    >
                      <label className="block text-xs font-semibold mb-2.5" style={{ color: 'var(--gold)' }}>
                        {t('profile.settings.tgBindTitle')}
                      </label>

                      {telegramId ? (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex-1">
                            <span className="text-emerald-400 text-sm font-medium flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                              <span>{t('profile.telegram.connected', 'Акаунт підключено')}</span>
                            </span>
                            <span className="font-mono text-xs mt-0.5 block" style={{ color: 'var(--text-muted)' }}>
                              ID: {telegramId}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleUnlinkTelegram}
                            disabled={isLinkingTg}
                            className="h-9 px-3.5 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                            style={{
                              background: 'var(--danger-muted)',
                              borderColor: 'rgba(239, 68, 68, 0.3)',
                              color: 'var(--danger)',
                            }}
                          >
                            {isLinkingTg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} />}
                            <span>{t('profile.telegram.unlink', "Відв'язати")}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            {t('profile.settings.tgBindDesc')}
                          </div>
                          <button
                            type="button"
                            onClick={handleLinkTelegram}
                            disabled={isLinkingTg}
                            className="h-9 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                            style={{ background: 'var(--gold)', color: '#090d14' }}
                          >
                            {isLinkingTg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" strokeWidth={1.75} />}
                            <span>{t('profile.settings.bindBtn', "Прив'язати")}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Блок аватара */}
                    <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <label className="flex items-center gap-1.5 text-xs font-medium mb-3" style={{ color: 'var(--text-secondary)' }}>
                        <Camera className="w-3.5 h-3.5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                        <span>{t('profile.settings.avatarTitle', 'Аватар профілю')}</span>
                      </label>

                      <div className="flex items-center gap-3.5">
                        <div
                          className="w-14 h-14 rounded-xl border flex items-center justify-center font-semibold text-xl overflow-hidden flex-shrink-0"
                          style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
                        >
                          {user?.avatar ? (
                            <img src={getImageUrl(user.avatar)} alt="" className="w-full h-full object-cover" />
                          ) : (
                            user?.username?.charAt(0)?.toUpperCase() || 'U'
                          )}
                        </div>

                        <div className="flex-1">
                          <label
                            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors"
                            style={{
                              background: 'var(--gold-muted)',
                              borderColor: 'rgba(245, 158, 11, 0.3)',
                              color: 'var(--gold)',
                            }}
                          >
                            <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>{t('profile.settings.uploadAvatar', 'Завантажити фото')}</span>
                            <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                          </label>
                          <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                            {t('profile.avatar.formatNotice', 'PNG, JPG або WEBP (до 10 МБ)')}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* === ВКЛАДКА: БЕЗПЕКА ТА СЕСІЇ === */}
            {activeTab === 'security' && (
              <div className="space-y-5">
                <div
                  className="border rounded-2xl p-5 sm:p-6"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                >
                  <h2
                    className="text-xl font-semibold mb-6 border-b pb-4"
                    style={{ color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }}
                  >
                    {t('profile.security.title')}
                  </h2>

                  <div
                    className="max-w-md p-5 rounded-xl border space-y-4"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <Shield className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
                      <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {t('profile.security.changePass')}
                      </h3>
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                        {t('profile.security.newPass')}
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          value={passwordForm.newPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                          placeholder={t('profile.settings.minChars')}
                          className="lords-input w-full h-11 pl-3.5 pr-11 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {showNewPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.75} /> : <Eye className="w-4 h-4" strokeWidth={1.75} />}
                        </button>
                      </div>
                      <ValidationMessage value={passwordForm.newPassword} minLength={6} t={t} />
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                        {t('profile.security.confirmPass')}
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmNewPassword ? 'text' : 'password'}
                          value={passwordForm.confirmPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                          placeholder={t('profile.security.confirmPass')}
                          className="lords-input w-full h-11 pl-3.5 pr-11 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {showConfirmNewPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.75} /> : <Eye className="w-4 h-4" strokeWidth={1.75} />}
                        </button>
                      </div>
                      <ValidationMessage value={passwordForm.confirmPassword} isPasswordConfirm matchValue={passwordForm.newPassword} t={t} />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUpdateProfile('password')}
                      disabled={isSaving || passwordForm.newPassword.length < 6 || passwordForm.newPassword !== passwordForm.confirmPassword}
                      className="w-full h-11 rounded-xl text-sm font-semibold text-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                      style={{ background: 'var(--accent)' }}
                    >
                      {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />}
                      <span>{t('profile.security.updateSecurity')}</span>
                    </button>
                  </div>
                </div>

                <div
                  className="border rounded-2xl p-5 sm:p-6"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                >
                  <div
                    className="flex flex-col sm:flex-row sm:items-center justify-between mb-5 border-b pb-4 gap-3"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <h2 className="text-lg font-semibold flex items-center gap-2.5" style={{ color: 'var(--text-primary)' }}>
                      <Monitor className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                      <span>{t('profile.security.activeSessions')}</span>
                    </h2>
                    <button
                      type="button"
                      className="h-9 px-3.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer self-start sm:self-auto"
                      style={{
                        background: 'var(--danger-muted)',
                        borderColor: 'rgba(239, 68, 68, 0.28)',
                        color: 'var(--danger)',
                      }}
                    >
                      {t('profile.security.logoutOther')}
                    </button>
                  </div>

                  <div
                    className="flex items-center justify-between p-4 border rounded-xl relative overflow-hidden"
                    style={{ background: 'var(--bg-base)', borderColor: 'rgba(245, 158, 11, 0.28)' }}
                  >
                    <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: 'var(--gold)' }} />
                    <div className="flex items-center gap-3.5 pl-1.5">
                      <div
                        className="w-10 h-10 rounded-[10px] border flex items-center justify-center"
                        style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.25)', color: 'var(--gold)' }}
                      >
                        <Monitor className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                      <div>
                        <div className="font-semibold text-sm flex items-center gap-2 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                          <span>Windows 11 • Chrome</span>
                          <span
                            className="text-[11px] font-medium px-2 py-0.5 rounded-md text-white"
                            style={{ background: 'var(--accent)' }}
                          >
                            {t('profile.security.current')}
                          </span>
                        </div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          Україна, Київ • IP: 192.168.1.1
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* === ВКЛАДКА: ДЕТАЛІЗОВАНІ ЗАМОВЛЕННЯ ТА ЧАТ/ЧЕК === */}
            {activeTab === 'orders' && (
              <div
                className="border rounded-2xl p-5 sm:p-6"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <h2
                  className="text-xl font-semibold mb-6 border-b pb-4"
                  style={{ color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }}
                >
                  {t('profile.orders.title', 'Моя історія покупок')}
                </h2>

                {isLoadingOrders || (!hasLoadedOrdersOnce && myOrders.length === 0) ? (
                  <div className="flex justify-center py-16">
                    <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--text-accent)' }} />
                  </div>
                ) : myOrders.length === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center py-16 px-6 text-center border border-dashed rounded-2xl"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <Package className="w-12 h-12 mb-4" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                    <h3 className="text-base font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      {t('profile.orders.empty', 'Тут поки порожньо')}
                    </h3>
                    <p className="text-sm max-w-sm mx-auto mb-6" style={{ color: 'var(--text-secondary)' }}>
                      {t('profile.orders.emptyDesc', 'Ви ще нічого не замовляли. Час це виправити!')}
                    </p>
                    <Link
                      to="/resources"
                      className="h-10 px-5 rounded-xl text-sm font-semibold text-white inline-flex items-center transition-colors"
                      style={{ background: 'var(--accent)' }}
                    >
                      {t('profile.orders.toCatalog', 'До каталогу')}
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {myOrders.map((order) => {
                      const date = new Date(order.created_at || Date.now()).toLocaleDateString('uk-UA', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      const isExpanded = expandedOrderId === order.id;

                      const statusBadge = {
                        completed: {
                          label: t('profile.orders.status.completed', 'Виконано'),
                          bg: 'rgba(16, 185, 129, 0.12)',
                          border: 'rgba(16, 185, 129, 0.3)',
                          color: '#34d399',
                        },
                        new: {
                          label: t('profile.orders.status.new', 'Нове'),
                          bg: 'var(--bg-card)',
                          border: 'var(--border-default)',
                          color: 'var(--text-secondary)',
                        },
                        awaiting_payment: {
                          label: t('profile.orders.status.awaiting_payment', 'Очікує оплати'),
                          bg: 'var(--gold-muted)',
                          border: 'rgba(245, 158, 11, 0.35)',
                          color: 'var(--gold)',
                        },
                        paid_processing: {
                          label: t('profile.orders.status.paid_processing', 'Оплачено (В роботі)'),
                          bg: 'rgba(59, 130, 246, 0.12)',
                          border: 'rgba(59, 130, 246, 0.32)',
                          color: '#60a5fa',
                        },
                        processing: {
                          label: t('profile.orders.status.processing', 'В обробці'),
                          bg: 'var(--accent-muted)',
                          border: 'var(--border-accent)',
                          color: 'var(--text-accent)',
                        },
                        cancelled: {
                          label: t('profile.orders.status.cancelled', 'Скасовано'),
                          bg: 'var(--danger-muted)',
                          border: 'rgba(239, 68, 68, 0.28)',
                          color: 'var(--danger)',
                        },
                        delivered: {
                          label: t('profile.orders.status.delivered', 'Очікує підтвердження'),
                          bg: 'var(--gold)',
                          border: 'var(--gold)',
                          color: '#090d14',
                        },
                      }[order.status];

                      return (
                        <div
                          key={order.id}
                          className="border rounded-2xl overflow-hidden transition-colors"
                          style={{
                            background: 'var(--bg-base)',
                            borderColor: order.status === 'delivered' ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-default)',
                          }}
                        >
                          <div
                            className="p-4 sm:p-5 flex flex-col md:flex-row gap-4 justify-between md:items-center cursor-pointer"
                            onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                          >
                            <div className="flex items-center gap-3.5 w-full md:w-auto min-w-0">
                              <div
                                className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden border flex-shrink-0"
                                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                              >
                                {renderOrderIcon(order)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-base flex items-center gap-2 flex-wrap mb-0.5" style={{ color: 'var(--text-primary)' }}>
                                  <span className="font-mono">
                                    {t('profile.orders.orderNum', 'Замовлення #')}
                                    {order.id}
                                  </span>
                                  {statusBadge && (
                                    <span
                                      className="px-2 py-0.5 rounded-md text-[11px] font-medium border"
                                      style={{
                                        background: statusBadge.bg,
                                        borderColor: statusBadge.border,
                                        color: statusBadge.color,
                                      }}
                                    >
                                      {statusBadge.label}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                                  <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                                  <span>
                                    {date} • {order.cart?.length || 0} {t('profile.orders.items', 'товар(ів)')}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="w-full md:w-auto flex justify-between md:items-center gap-5">
                              <PriceDisplay price={parseFloat(order.total || 0)} size="md" />
                              <div
                                className="w-9 h-9 rounded-lg border flex items-center justify-center transition-colors"
                                style={{
                                  background: 'var(--bg-card)',
                                  borderColor: 'var(--border-default)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {isExpanded ? <ChevronUp className="w-4 h-4" strokeWidth={1.75} /> : <ChevronDown className="w-4 h-4" strokeWidth={1.75} />}
                              </div>
                            </div>
                          </div>

                          {isExpanded && (
                            <div
                              className="p-4 sm:p-5 border-t"
                              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                            >
                              {/* БЛОК ПІДТВЕРДЖЕННЯ ДЛЯ КЛІЄНТА */}
                              {order.status === 'delivered' && (
                                <div
                                  className="mb-6 p-4 sm:p-5 border rounded-xl flex flex-col md:flex-row gap-4 md:items-center justify-between relative overflow-hidden"
                                  style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.35)' }}
                                >
                                  <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: 'var(--gold)' }} />
                                  <div className="text-sm pl-1.5">
                                    <div className="flex items-center gap-2 text-base font-semibold mb-1" style={{ color: 'var(--gold)' }}>
                                      <Truck className="w-4 h-4" strokeWidth={1.75} />
                                      <span>{t('profile.orders.deliveredTitle', 'Ваше замовлення доставлено!')}</span>
                                    </div>
                                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                      {t(
                                        'profile.orders.deliveredDesc',
                                        'Будь ласка, перевірте наявність товару та підтвердіть отримання. Після підтвердження вам буде зараховано кешбек.'
                                      )}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDelivery(order.id)}
                                    className="w-full md:w-auto h-10 px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-opacity hover:opacity-90 cursor-pointer shrink-0"
                                    style={{ background: 'var(--gold)', color: '#090d14' }}
                                  >
                                    <CheckCircle2 className="w-4 h-4" strokeWidth={2} />
                                    <span>{t('profile.orders.confirmDelivery', 'Підтвердити')}</span>
                                  </button>
                                </div>
                              )}

                              {/* ЧЕК ДЛЯ ВИКОНАНОГО ЗАМОВЛЕННЯ АБО СПИСОК ПОЗИЦІЙ */}
                              {order.status === 'completed' ? (
                                <div
                                  className="mb-6 border rounded-xl p-5 max-w-xl mx-auto"
                                  style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                                >
                                  <div
                                    className="flex flex-col items-center justify-center border-b border-dashed pb-4 mb-4"
                                    style={{ borderColor: 'var(--border-default)' }}
                                  >
                                    <div className="w-10 h-10 bg-emerald-500/12 text-emerald-400 rounded-xl flex items-center justify-center mb-2.5">
                                      <CheckCircle2 className="w-5 h-5" strokeWidth={1.75} />
                                    </div>
                                    <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                                      {t('profile.receipt.title', 'Електронний чек')}
                                    </h3>
                                    <p className="text-xs font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                      {t('profile.orders.orderNum', 'Замовлення #')}
                                      {order.id} • {date}
                                    </p>
                                  </div>

                                  <div className="space-y-3 mb-4 text-sm">
                                    {(order.cart || []).map((item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex justify-between items-center gap-3 border-b pb-2.5 last:border-0 last:pb-0"
                                        style={{ borderColor: 'var(--border-subtle)' }}
                                      >
                                        <div className="flex items-center gap-3 min-w-0">
                                          <div
                                            className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0 border"
                                            style={{ borderColor: 'var(--border-default)' }}
                                          >
                                            {renderProductIcon(item, 'w-full h-full object-cover')}
                                          </div>
                                          <div className="min-w-0">
                                            <div className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                                              {item.product?.name || item.product?.title || 'Товар'}
                                            </div>
                                            {item.userData?.nickname && (
                                              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                                {t('profile.orders.nickname', 'Нікнейм')}: {item.userData.nickname}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                        <PriceDisplay price={parseFloat(item.price || 0)} size="sm" />
                                      </div>
                                    ))}
                                  </div>

                                  <div
                                    className="border-t border-dashed pt-4 flex justify-between items-end"
                                    style={{ borderColor: 'var(--border-default)' }}
                                  >
                                    <div className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                                      {t('profile.receipt.method', 'Метод:')} {order.paymentMethod}
                                    </div>
                                    <div className="text-right">
                                      <div className="text-[11px] mb-0.5" style={{ color: 'var(--text-muted)' }}>
                                        {t('profile.receipt.paid', 'Сплачено')}
                                      </div>
                                      <PriceDisplay price={parseFloat(order.total || 0)} size="md" />
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="text-xs font-medium mb-3" style={{ color: 'var(--text-muted)' }}>
                                    {t('profile.orders.content', 'Вміст замовлення:')}
                                  </div>
                                  <div className="space-y-2.5 mb-6">
                                    {(order.cart || []).map((item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex justify-between items-center border p-3.5 rounded-xl gap-3"
                                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                                      >
                                        <div className="flex items-center gap-3 min-w-0">
                                          <div
                                            className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 border"
                                            style={{ borderColor: 'var(--border-default)' }}
                                          >
                                            {renderProductIcon(item, 'w-full h-full object-cover')}
                                          </div>
                                          <div className="min-w-0">
                                            <div className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                                              {item.product?.name || item.product?.title || 'Товар'}
                                            </div>
                                            {item.userData?.nickname && (
                                              <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                                                {t('profile.orders.nickname', 'Нікнейм')}:{' '}
                                                <span style={{ color: 'var(--text-secondary)' }}>{item.userData.nickname}</span>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                        <PriceDisplay price={parseFloat(item.price || 0)} size="sm" />
                                      </div>
                                    ))}
                                  </div>
                                </>
                              )}

                              {/* ЧАТ-ТІКЕТ (OrderTicketChat.jsx + WebSockets) */}
                              <OrderTicketChat
                                order={order}
                                initialMessages={chatData[order.id]}
                                onMessagesChange={(oid, msgs) => setChatData((prev) => ({ ...prev, [oid]: msgs }))}
                                onOrderStatusUpdate={(oid, newStatus) => {
                                  setMyOrders((prev) => prev.map((o) => (o.id === oid ? { ...o, status: newStatus } : o)));
                                  fetchUserData(true);
                                }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* === ВКЛАДКА: УЛЮБЛЕНЕ (WISHLIST) === */}
            {activeTab === 'wishlist' && (
              <div
                className="border rounded-2xl p-5 sm:p-6 min-h-[380px]"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <h2
                  className="text-xl font-semibold mb-6 border-b pb-4 flex items-center gap-2.5"
                  style={{ color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }}
                >
                  <Heart className="w-5 h-5" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
                  <span>{t('profile.wishlist.title')}</span>
                </h2>

                {wishlist.length === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed rounded-2xl"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <Heart className="w-10 h-10 mb-3" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                    <h3 className="text-base font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      {t('profile.wishlist.empty')}
                    </h3>
                    <p className="text-sm max-w-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
                      {t('profile.wishlist.emptyDesc')}
                    </p>
                    <Link
                      to="/"
                      className="h-10 px-5 rounded-xl text-sm font-semibold text-white inline-flex items-center transition-colors"
                      style={{ background: 'var(--accent)' }}
                    >
                      {t('profile.wishlist.toProducts')}
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {wishlist.map((item, index) => (
                      <div
                        key={index}
                        className="border rounded-xl p-4 flex gap-3.5 items-center transition-colors"
                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                      >
                        <div
                          className="w-16 h-16 rounded-xl border flex items-center justify-center flex-shrink-0 overflow-hidden"
                          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                        >
                          {renderProductIcon(item, 'w-full h-full object-cover')}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold truncate text-sm mb-1" style={{ color: 'var(--text-primary)' }}>
                            {item.name}
                          </div>
                          <PriceDisplay price={parseFloat(item.price || 0)} size="sm" />
                          <div
                            className="text-[11px] font-medium mt-1.5 inline-block border px-2 py-0.5 rounded-md"
                            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
                          >
                            {item.type}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              addToCart({ product: item, type: item.type, price: item.price });
                              toast.success(t('common.success'));
                            }}
                            className="w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer text-white"
                            style={{ background: 'var(--accent)', borderColor: 'var(--border-accent)' }}
                            title={t('accounts.addToCart')}
                          >
                            <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromWishlist(item.id, item.type)}
                            className="w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer"
                            style={{
                              background: 'var(--bg-card)',
                              borderColor: 'var(--border-default)',
                              color: 'var(--text-secondary)',
                            }}
                            title={t('accounts.removeFromWishlist')}
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* === ВКЛАДКА: РЕФЕРАЛИ ТА БОНУСИ === */}
            {activeTab === 'referrals' && (
              <div
                className="border rounded-2xl p-5 sm:p-6 space-y-6"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div className="border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h2 className="text-xl font-semibold flex items-center gap-2.5 mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    <Gift className="w-5 h-5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                    <span>{t('profile.referrals.title', 'Реферальна програма')}</span>
                  </h2>
                  <p className="text-sm max-w-xl" style={{ color: 'var(--text-secondary)' }}>
                    {t('profile.referrals.desc', 'Запрошуйте друзів за своїм посиланням і отримуйте відсоток від їхніх покупок на свій баланс!')}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    className="border p-5 rounded-xl flex items-center gap-4"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div
                      className="w-11 h-11 rounded-[10px] border flex items-center justify-center"
                      style={{ background: 'var(--accent-muted)', borderColor: 'var(--border-accent)', color: 'var(--text-accent)' }}
                    >
                      <Users className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <div>
                      <div className="text-xs font-medium mb-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {t('profile.referrals.invitedFriends', 'Запрошено друзів')}
                      </div>
                      <div className="text-2xl font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {refData.isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : refData.count}
                      </div>
                    </div>
                  </div>

                  <div
                    className="border p-5 rounded-xl flex items-center gap-4 relative overflow-hidden"
                    style={{ background: 'var(--bg-base)', borderColor: 'rgba(245, 158, 11, 0.3)' }}
                  >
                    <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: 'var(--gold)' }} />
                    <div
                      className="w-11 h-11 rounded-[10px] border flex items-center justify-center ml-1"
                      style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.28)', color: 'var(--gold)' }}
                    >
                      <Coins className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <div>
                      <div className="text-xs font-medium mb-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {t('profile.referrals.earnedTotal', 'Зароблено')}
                      </div>
                      <div className="text-2xl font-mono font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                        {refData.isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : `$${refData.earnings.toFixed(2)}`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* ДВА ПОСИЛАННЯ: САЙТ ТА TELEGRAM */}
                <div className="space-y-3">
                  <div
                    className="border p-4 rounded-xl"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--gold)' }}>
                        <Globe className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{t('profile.referrals.webLinkTitle', 'Посилання на веб-сайт')}</span>
                      </label>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Web
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        readOnly
                        value={`${window.location.origin}/?ref=${user?.username}`}
                        className="lords-input flex-1 h-10 px-3 font-mono text-xs select-all"
                        style={{ color: 'var(--gold)' }}
                      />
                      <button
                        type="button"
                        onClick={() => copyToClipboard(`${window.location.origin}/?ref=${user?.username}`)}
                        className="h-10 px-4 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 shrink-0 cursor-pointer"
                        style={{ background: 'var(--gold)', color: '#090d14' }}
                      >
                        <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{t('profile.referrals.copy', 'Копіювати')}</span>
                      </button>
                    </div>
                  </div>

                  <div
                    className="border p-4 rounded-xl"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-sky-400 flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{t('profile.referrals.tgLinkTitle', 'Посилання на Telegram-бота')}</span>
                      </label>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Telegram
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        readOnly
                        value={`https://t.me/${refData.botUsername || 'LordTreasury_bot'}?start=ref_${user?.username}`}
                        className="lords-input flex-1 h-10 px-3 font-mono text-xs text-sky-400 select-all"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(`https://t.me/${refData.botUsername || 'LordTreasury_bot'}?start=ref_${user?.username}`)
                        }
                        className="h-10 px-4 rounded-[10px] bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{t('profile.referrals.copy', 'Копіювати')}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ВІДСОТКИ ВИНАГОРОД ПО КАТЕГОРІЯХ */}
                {refData.categoryPercents && (
                  <div
                    className="border rounded-xl p-4"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {t('profile.referrals.ratesTitle', 'Ваші відсотки винагороди по категоріях')}
                      </span>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-md border"
                        style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.28)', color: 'var(--gold)' }}
                      >
                        Сайт + Telegram
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                      {[
                        { label: t('profile.cashback.rss', 'Ресурси (RSS)'), value: refData.categoryPercents.rss ?? 0, color: '#34d399' },
                        { label: t('profile.cashback.gems', 'Сапфіри (Gems)'), value: refData.categoryPercents.gems ?? 0, color: '#38bdf8' },
                        { label: t('profile.cashback.other', 'Інші товари'), value: refData.categoryPercents.other ?? 0, color: '#c084fc' },
                        { label: t('profile.cashback.account', 'Акаунти'), value: refData.categoryPercents.account ?? 0, color: '#fb7185' },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="border p-3 rounded-xl"
                          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                        >
                          <div className="text-xs font-medium mb-1" style={{ color: item.color }}>
                            {item.label}
                          </div>
                          <div className="text-lg font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                            {item.value}%
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs mt-3 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {t(
                        'profile.referrals.universalNote',
                        'Універсальна система: діє для покупок на сайті та через Telegram-бота. Винагорода падає на баланс після завершення замовлення (статус «Виконано»).'
                      )}
                    </p>
                  </div>
                )}

                <div>
                  <h3 className="text-base font-semibold mb-3.5" style={{ color: 'var(--text-primary)' }}>
                    {t('profile.referrals.whomInvited', 'Кого ви запросили:')}
                  </h3>
                  {refData.isLoading ? (
                    <div className="flex justify-center py-6">
                      <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--gold)' }} />
                    </div>
                  ) : refData.list.length === 0 ? (
                    <div
                      className="text-center py-10 px-6 border border-dashed rounded-xl text-sm"
                      style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
                    >
                      {t('profile.referrals.noInvitedYet', 'Ви ще нікого не запросили. Поділіться своїм посиланням!')}
                    </div>
                  ) : (
                    <div
                      className="border rounded-xl overflow-hidden divide-y"
                      style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                    >
                      {refData.list.map((refUser) => {
                        const earnedAmount = Number(refUser.earned || 0);
                        const ordersCount = refUser.orders_count || 0;

                        return (
                          <div
                            key={refUser.id}
                            className="p-4 flex items-center justify-between gap-4"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="w-10 h-10 rounded-lg border flex items-center justify-center font-semibold text-sm flex-shrink-0"
                                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--gold)' }}
                              >
                                {refUser.username.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {refUser.username}
                                </div>
                                <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                  {ordersCount > 0
                                    ? `${ordersCount} ${t('profile.referrals.ordersCount', 'замовлень')}`
                                    : t('profile.referrals.noOrdersYet', 'Ще без замовлень')}
                                </div>
                              </div>
                            </div>

                            <div className="text-right flex-shrink-0">
                              <div
                                className={`font-mono text-base font-semibold tabular-nums ${
                                  earnedAmount > 0 ? 'text-emerald-400' : ''
                                }`}
                                style={earnedAmount > 0 ? undefined : { color: 'var(--text-muted)' }}
                              >
                                {earnedAmount > 0 ? `+$${earnedAmount.toFixed(2)}` : '$0.00'}
                              </div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {earnedAmount > 0
                                  ? t('profile.referrals.broughtYou', 'Приніс вам')
                                  : t('profile.referrals.noProfit', 'Без доходу')}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* === ВКЛАДКА: РАНГ ТА КЕШБЕК === */}
            {activeTab === 'cashback' && (
              <div
                className="border rounded-2xl p-5 sm:p-6 space-y-6"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <h2 className="text-xl font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Crown className="w-5 h-5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                      <span>{t('profile.cashback.title', 'Кешбек та ранги')}</span>
                    </h2>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                      {t('profile.cashback.subtitle', 'Купуйте за монети сайту, підвищуйте ранг та отримуйте кешбек на свій баланс!')}
                    </p>
                  </div>

                  <span
                    className="px-3 py-1 rounded-lg border text-xs font-semibold self-start sm:self-auto inline-flex items-center gap-1.5"
                    style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
                  >
                    <Crown className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{userTierData?.current_tier?.name || user?.tier_name || 'Base'}</span>
                  </span>
                </div>

                {/* КАРТКА ПОТОЧНОГО РАНГУ ТА ПРОГРЕСУ */}
                <div
                  className="relative overflow-hidden border rounded-2xl p-5"
                  style={{ background: 'var(--bg-base)', borderColor: 'rgba(245, 158, 11, 0.28)' }}
                >
                  <div aria-hidden="true" className="flame-top-edge absolute top-0 inset-x-0 h-[1px]" />

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                    <div>
                      <div className="text-xs font-medium mb-1" style={{ color: 'var(--gold)' }}>
                        {t('profile.cashback.currentRank', 'Ваш поточний ранг')}
                      </div>
                      <div className="text-2xl sm:text-3xl font-bold flex items-center gap-2.5 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                        <span>{userTierData?.current_tier?.name || user?.tier_name || 'Base'}</span>
                        <span
                          className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md border"
                          style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
                        >
                          Tier {userTierData?.tiers?.findIndex((tierItem) => tierItem.id === (userTierData?.current_tier?.id || 'base')) + 1 || 1}
                        </span>
                      </div>
                    </div>

                    <div
                      className="border rounded-xl p-3.5 flex items-center gap-3"
                      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                    >
                      <div
                        className="w-10 h-10 rounded-[10px] border flex items-center justify-center"
                        style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.26)', color: 'var(--gold)' }}
                      >
                        <Coins className="w-[18px] h-[18px]" strokeWidth={1.75} />
                      </div>
                      <div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {t('profile.cashback.totalSpent', 'Сума покупок за весь час')}
                        </div>
                        <div className="text-xl font-mono font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          ${(userTierData?.total_spent ?? user?.total_spent ?? 0).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {userTierData?.next_tier ? (
                    <div className="space-y-2 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex justify-between items-center text-xs gap-2">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {t('profile.cashback.toNextRank', 'До рангу {{rank}} залишилося:', { rank: userTierData.next_tier.name })}
                          <strong className="font-mono ml-1.5" style={{ color: 'var(--gold)' }}>
                            ${(userTierData.needed_for_next ?? 0).toFixed(2)}
                          </strong>
                        </span>
                        <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {(userTierData.progress_pct ?? 0).toFixed(0)}%
                        </span>
                      </div>

                      <div
                        className="w-full border rounded-full h-2.5 overflow-hidden"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, Math.max(0, userTierData.progress_pct ?? 0))}%`,
                            background: 'var(--gold)',
                          }}
                        />
                      </div>

                      <div className="flex justify-between text-[11px] font-mono pt-0.5" style={{ color: 'var(--text-muted)' }}>
                        <span>${(userTierData.current_tier?.threshold ?? 0).toFixed(0)}</span>
                        <span style={{ color: 'var(--gold)' }}>
                          {userTierData.next_tier.name} (${userTierData.next_tier.threshold})
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="pt-4 border-t text-emerald-400 text-xs font-medium flex items-center gap-2"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <Award className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                      <span>
                        {t('profile.cashback.maxRankAchieved', 'Ви досягли максимального рангу Emperor з найвищими ставками кешбеку!').replace(/^👑\s*/, '')}
                      </span>
                    </div>
                  )}
                </div>

                {/* АКТИВНІ ВІДСОТКИ */}
                <div>
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <Coins className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                    <span>{t('profile.cashback.ratesTitle', 'Ваші активні відсотки кешбеку')}</span>
                  </h3>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      { label: t('profile.cashback.rss', 'Ресурси (RSS)'), value: userTierData?.current_tier?.rss ?? 0, color: '#34d399' },
                      { label: t('profile.cashback.gems', 'Сапфіри (Gems)'), value: userTierData?.current_tier?.gems ?? 0, color: '#38bdf8' },
                      { label: t('profile.cashback.other', 'Інші товари'), value: userTierData?.current_tier?.other ?? 0, color: '#c084fc' },
                      { label: t('profile.cashback.account', 'Акаунти'), value: userTierData?.current_tier?.account ?? 0, color: '#fb7185' },
                    ].map((rateItem) => (
                      <div
                        key={rateItem.label}
                        className="border rounded-xl p-4"
                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                      >
                        <div className="text-xs font-medium mb-1.5" style={{ color: rateItem.color }}>
                          {rateItem.label}
                        </div>
                        <div className="text-2xl font-mono font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                          {rateItem.value}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* ПРАВИЛА */}
                <div
                  className="border rounded-xl p-4 space-y-1.5"
                  style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.25)' }}
                >
                  <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--gold)' }}>
                    <Info className="w-4 h-4" strokeWidth={1.75} />
                    <span>{t('profile.cashback.noticeTitle', 'Правила нарахування винагород')}</span>
                  </div>
                  <ul className="text-xs space-y-1 pl-5 list-disc leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    <li>{t('profile.cashback.rule1', 'Кешбек нараховується виключно при оплаті монетами сайту (з внутрішнього балансу).')}</li>
                    <li>{t('profile.cashback.rule2', 'Монети кешбеку та реферальні бонуси потрапляють на баланс тільки після переведення замовлення в статус «Виконано».')}</li>
                  </ul>
                </div>

                {/* ВСІ 5 РАНГІВ */}
                <div>
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <Award className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                    <span>{t('profile.cashback.roadmapTitle', 'Усі 5 рангів кешбеку')}</span>
                  </h3>

                  <div className="space-y-2.5">
                    {(userTierData?.tiers || userTierData?.all_tiers || []).map((tier, idx) => {
                      const isCurrent = (userTierData?.current_tier?.id || 'base') === tier.id;
                      const totalSpent = userTierData?.total_spent ?? user?.total_spent ?? 0;
                      const isUnlocked = totalSpent >= tier.threshold;

                      return (
                        <div
                          key={tier.id}
                          className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                            !isUnlocked && !isCurrent ? 'opacity-70' : ''
                          }`}
                          style={{
                            background: isCurrent ? 'var(--gold-muted)' : 'var(--bg-base)',
                            borderColor: isCurrent ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-default)',
                          }}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className="w-9 h-9 rounded-lg flex items-center justify-center font-mono font-semibold text-sm border flex-shrink-0"
                              style={
                                isCurrent
                                  ? { background: 'var(--gold)', color: '#090d14', borderColor: 'var(--gold)' }
                                  : isUnlocked
                                    ? { background: 'var(--bg-card)', color: 'var(--gold)', borderColor: 'var(--border-default)' }
                                    : { background: 'var(--bg-card)', color: 'var(--text-muted)', borderColor: 'var(--border-default)' }
                              }
                            >
                              {idx + 1}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {tier.name}
                                </span>
                                {isCurrent && (
                                  <span
                                    className="text-[11px] px-2 py-0.5 rounded-md font-semibold"
                                    style={{ background: 'var(--gold)', color: '#090d14' }}
                                  >
                                    {t('profile.cashback.statusCurrent', 'Поточний')}
                                  </span>
                                )}
                                {!isCurrent && isUnlocked && (
                                  <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-400 border border-emerald-500/28 font-medium">
                                    {t('profile.cashback.statusUnlocked', 'Досягнуто')}
                                  </span>
                                )}
                                {!isUnlocked && (
                                  <span
                                    className="text-[11px] px-2 py-0.5 rounded-md border font-medium"
                                    style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
                                  >
                                    {t('profile.cashback.statusLocked', 'Заблоковано')}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                {t('profile.cashback.threshold', 'Поріг покупок:')}{' '}
                                <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                                  ${tier.threshold}
                                </strong>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 text-xs font-mono flex-wrap">
                            <span className="px-2 py-1 rounded-md border text-emerald-400" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}>
                              RSS {tier.rss}%
                            </span>
                            <span className="px-2 py-1 rounded-md border text-sky-400" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}>
                              Gems {tier.gems}%
                            </span>
                            <span className="px-2 py-1 rounded-md border text-purple-400" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}>
                              Other {tier.other}%
                            </span>
                            <span className="px-2 py-1 rounded-md border text-rose-400" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}>
                              Acc {tier.account}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* === ВКЛАДКА: СПОВІЩЕННЯ === */}
            {activeTab === 'notifications' && (
              <div
                className="border rounded-2xl p-5 sm:p-6 min-h-[380px]"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 border-b pb-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <h2 className="text-xl font-semibold flex items-center gap-2.5" style={{ color: 'var(--text-primary)' }}>
                    <Bell className="w-5 h-5" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
                    <span>{t('profile.notifications.title')}</span>
                  </h2>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllAsRead}
                      className="h-9 px-3.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                      style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)', color: 'var(--gold)' }}
                    >
                      <CheckCheck className="w-4 h-4" strokeWidth={1.75} />
                      <span>{t('profile.notifications.markRead')}</span>
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {notifications.length === 0 ? (
                    <div
                      className="text-center py-16 px-6 flex flex-col items-center border border-dashed rounded-2xl"
                      style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
                    >
                      <Bell className="w-10 h-10 mb-3" strokeWidth={1.5} />
                      <span className="font-medium text-sm">{t('profile.notifications.empty')}</span>
                    </div>
                  ) : (
                    notifications.map((notif) => {
                      const date = new Date(notif.created_at).toLocaleString('uk-UA', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      });

                      let icon;
                      if (notif.type === 'success') {
                        icon = <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />;
                      } else if (notif.type === 'warning') {
                        icon = <AlertTriangle className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--danger)' }} />;
                      } else {
                        icon = <Info className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />;
                      }

                      const { title: displayTitle, message: displayMsg } = localizeNotification(notif);

                      return (
                        <div
                          key={notif.id}
                          onClick={() => handleMarkNotificationAsRead(notif)}
                          className={`border p-4 rounded-xl flex gap-3.5 transition-colors relative overflow-hidden ${
                            !notif.is_read ? 'cursor-pointer' : ''
                          }`}
                          style={{
                            background: notif.is_read ? 'var(--bg-base)' : 'var(--bg-card-hover)',
                            borderColor: notif.is_read ? 'var(--border-default)' : 'var(--border-accent)',
                          }}
                        >
                          {!notif.is_read && (
                            <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: 'var(--accent)' }} />
                          )}
                          <div className="mt-0.5 pl-1 flex-shrink-0">{icon}</div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start mb-1 gap-2 flex-wrap">
                              <div
                                className="text-sm font-semibold"
                                style={{ color: notif.is_read ? 'var(--text-secondary)' : 'var(--text-primary)' }}
                              >
                                {displayTitle}
                              </div>
                              <div className="flex items-center gap-2">
                                {!notif.is_read && (
                                  <span
                                    className="text-[11px] font-medium px-2 py-0.5 rounded-md border inline-flex items-center gap-1"
                                    style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.28)', color: 'var(--gold)' }}
                                  >
                                    <Check className="w-3 h-3" strokeWidth={2} />
                                    <span>{t('profile.notifications.tapToRead', 'Натисніть щоб прочитати')}</span>
                                  </span>
                                )}
                                <span
                                  className="font-mono text-[11px] border px-2 py-0.5 rounded-md"
                                  style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
                                >
                                  {date}
                                </span>
                              </div>
                            </div>
                            <div className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                              {displayMsg}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;