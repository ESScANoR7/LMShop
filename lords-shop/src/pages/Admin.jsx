import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  Shield, PackageOpen, LayoutGrid, Ticket, ClipboardList, LayoutDashboard,
  Coins, Users, Bell, Wallet, ShieldCheck, Settings, Loader2, KeyRound
} from 'lucide-react';
import { apiGet, handleApiError } from '../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../config/api';
import ConfirmDialog from '../components/ConfirmDialog';

// ⚡ Lazy-завантаження підрозділів адмінки для швидкого старту
const AdminDashboard = lazy(() => import('../components/admin/AdminDashboard'));
const AdminUsers = lazy(() => import('../components/admin/AdminUsers'));
const AdminOrders = lazy(() => import('../components/admin/AdminOrders'));
const AdminCashback = lazy(() => import('../components/admin/AdminCashback'));
const AdminPromo = lazy(() => import('../components/admin/AdminPromo'));
const AdminResources = lazy(() => import('../components/admin/AdminResources'));
const AdminAutoRss = lazy(() => import('../components/admin/AdminAutoRss'));
const AdminOther = lazy(() => import('../components/admin/AdminOther'));
const AdminAccounts = lazy(() => import('../components/admin/AdminAccounts'));
const AdminNotifications = lazy(() => import('../components/admin/AdminNotifications'));
const AdminAccounting = lazy(() => import('../components/admin/AdminAccounting'));
const AdminStoreSettings = lazy(() => import('../components/admin/AdminStoreSettings'));
const AdminSecurity = lazy(() => import('../components/admin/AdminSecurity'));

const TabFallback = () => (
  <div className="flex items-center justify-center h-64">
    <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
  </div>
);

const Admin = () => {
  const { t } = useTranslation();

  // 8 головних робочих зон + локальні підтаби
  const [activeTab, setActiveTabState] = useState('dashboard');
  const [catalogSubTab, setCatalogSubTab] = useState('accounts'); // accounts | resources | other
  const [marketingSubTab, setMarketingSubTab] = useState('promo'); // promo | cashback
  const [systemSubTab, setSystemSubTab] = useState('security'); // security | notifications

  // Розумна навігація (підтримує і нові 8 вкладок, і старі ID типу 'accounts', 'promo', 'resources')
  const setActiveTab = (target) => {
    if (target === 'accounts' || target === 'resources' || target === 'auto_rss' || target === 'other') {
      setActiveTabState('catalog');
      setCatalogSubTab(target);
      return;
    }
    if (target === 'promo' || target === 'cashback') {
      setActiveTabState('marketing');
      setMarketingSubTab(target);
      return;
    }
    if (target === 'security' || target === 'notifications') {
      setActiveTabState('system');
      setSystemSubTab(target);
      return;
    }
    setActiveTabState(target);
  };

  // --- ГЛОБАЛЬНІ ДАНІ ДЛЯ ВСІХ ВКЛАДОК ---
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminOrders, setAdminOrders] = useState([]);
  const [adminPromoList, setAdminPromoList] = useState([]);
  const [adminRssPacks, setAdminRssPacks] = useState([]);
  const [adminGemsRates, setAdminGemsRates] = useState([]);
  const [adminOtherItems, setAdminOtherItems] = useState([]);
  const [adminAccounts, setAdminAccounts] = useState([]);

  // --- СТАНИ ДЛЯ CONFIRM DIALOGS ---
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    isDangerous: false,
    isLoading: false,
  });

  const openConfirmDialog = (title, message, onConfirm, isDangerous = false) => {
    setConfirmDialog({ isOpen: true, title, message, onConfirm, isDangerous, isLoading: false });
  };

  const closeConfirmDialog = () => {
    setConfirmDialog({ isOpen: false, title: '', message: '', onConfirm: null, isDangerous: false, isLoading: false });
  };

  const handleConfirmAction = async () => {
    if (!confirmDialog.onConfirm) return;
    const action = confirmDialog.onConfirm;
    closeConfirmDialog();
    try {
      await action();
    } catch (error) {
      console.error('Помилка виконання дії підтвердження:', error);
    }
  };

  // 🔔 Звукове сповіщення про нове замовлення через Web Audio API
  const playOrderChime = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const playTone = (freq, start, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(0.18, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + duration);
      };
      playTone(587.33, 0, 0.22);
      playTone(880.0, 0.18, 0.38);
    } catch (e) {
      console.warn('Помилка відтворення звуку замовлення:', e);
    }
  };

  // 🚨 Блимання заголовка вкладки при новому замовленні
  const blinkIntervalRef = useRef(null);
  const originalTitleRef = useRef(document.title || 'LordTreasury Admin');

  const startTitleBlink = (newCount = 1) => {
    if (blinkIntervalRef.current) return;
    originalTitleRef.current = document.title || 'LordTreasury Admin';
    let isAlert = true;

    blinkIntervalRef.current = setInterval(() => {
      document.title = isAlert ? `(${newCount}) 📦 НОВЕ ЗАМОВЛЕННЯ!` : originalTitleRef.current;
      isAlert = !isAlert;
    }, 1000);

    const stopBlink = () => {
      if (blinkIntervalRef.current) {
        clearInterval(blinkIntervalRef.current);
        blinkIntervalRef.current = null;
      }
      document.title = originalTitleRef.current;
      window.removeEventListener('focus', stopBlink);
      window.removeEventListener('click', stopBlink);
    };

    window.addEventListener('focus', stopBlink);
    window.addEventListener('click', stopBlink);
  };

  useEffect(() => {
    fetchOrders();
    fetchAccounts();
    fetchResourcesAndGems();
    fetchOtherItems();
    fetchPromocodes();
    fetchUsers();

    const fetchOrdersSilent = async () => {
      try {
        const data = await apiGet(getFullUrl(API_ENDPOINTS.ORDERS));
        setAdminOrders((prevOrders) => {
          if (prevOrders.length > 0 && data.length > prevOrders.length) {
            const diff = data.length - prevOrders.length;
            toast.success(`Нове замовлення (+${diff})!`, { duration: 6000, icon: '📦' });
            playOrderChime();
            startTitleBlink(diff);
          }
          return data;
        });
      } catch (error) {}
    };

    const intervalId = setInterval(fetchOrdersSilent, 10000);
    return () => {
      clearInterval(intervalId);
      if (blinkIntervalRef.current) {
        clearInterval(blinkIntervalRef.current);
        document.title = originalTitleRef.current;
      }
    };
  }, []);

  async function fetchUsers() {
    try {
      const data = await apiGet(getFullUrl(API_ENDPOINTS.ADMIN_USERS));
      setAdminUsers(data);
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        toast.error(t('common.error'));
      } else {
        handleApiError(error, t('common.error'));
      }
    }
  }

  async function fetchOrders() {
    try {
      const data = await apiGet(getFullUrl(API_ENDPOINTS.ORDERS));
      setAdminOrders(data);
    } catch (error) {
      handleApiError(error, t('common.error'));
    }
  }

  async function fetchAccounts() {
    try {
      const data = await apiGet(getFullUrl(API_ENDPOINTS.ACCOUNTS));
      setAdminAccounts(data);
    } catch (error) {
      handleApiError(error, t('common.error'));
    }
  }

  async function fetchPromocodes() {
    try {
      const data = await apiGet(getFullUrl(API_ENDPOINTS.PROMOCODES));
      setAdminPromoList(data);
    } catch (error) {
      handleApiError(error, t('common.error'));
    }
  }

  async function fetchResourcesAndGems() {
    try {
      const [resourcesData, gemsData] = await Promise.all([
        apiGet(getFullUrl(API_ENDPOINTS.RESOURCES)),
        apiGet(getFullUrl(API_ENDPOINTS.GEMS)),
      ]);
      setAdminRssPacks(resourcesData);
      setAdminGemsRates(gemsData);
    } catch (error) {
      handleApiError(error, t('common.error'));
    }
  }

  const fetchOtherItems = async () => {
    try {
      const data = await apiGet(getFullUrl(API_ENDPOINTS.OTHER_ITEMS + '?all=true'));
      setAdminOtherItems(data);
    } catch (error) {
      handleApiError(error, t('common.error'));
    }
  };

  const activeOrdersCount = adminOrders.filter((o) =>
    ['new', 'awaiting_payment', 'paid_processing', 'processing', 'delivered'].includes(o.status)
  ).length;

  const catalogTotalCount = adminAccounts.length + adminRssPacks.length + adminGemsRates.length + adminOtherItems.length;

  // 🔥 СПРОЩЕНЕ МЕНЮ: 8 ЛОГІЧНИХ ВКЛАДОК ЗАМІСТЬ 12 🔥
  const navSections = [
    {
      title: 'Огляд & Замовлення',
      items: [
        { id: 'dashboard', label: t('admin.sidebar.dashboard', 'Дашборд & P&L'), icon: LayoutDashboard },
        { id: 'orders', label: t('admin.sidebar.orders', 'Замовлення & Тікети'), icon: ClipboardList, badge: activeOrdersCount, isAlertBadge: true },
      ],
    },
    {
      title: 'Товари & Маркетинг',
      items: [
        { id: 'catalog', label: 'Каталог товарів', icon: PackageOpen, badge: catalogTotalCount ? `${catalogTotalCount}` : null },
        { id: 'marketing', label: 'Промокоди & Кешбек', icon: Ticket, badge: adminPromoList.length ? `${adminPromoList.length}` : null },
      ],
    },
    {
      title: 'Клієнти & Команда',
      items: [
        { id: 'users', label: t('admin.sidebar.users', 'Користувачі'), icon: Users, badge: adminUsers.length ? `${adminUsers.length}` : null },
        { id: 'accounting', label: 'Зарплати воркерів', icon: Wallet },
      ],
    },
    {
      title: 'Керування системою',
      items: [
        { id: 'store_settings', label: 'Вітрина & Офлайн', icon: Settings },
        { id: 'system', label: 'Безпека & Розсилки', icon: ShieldCheck },
      ],
    },
  ];

  const SubTabBar = ({ tabs, active, onChange }) => (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-6 custom-scrollbar">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isOn = active === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap transition-all border ${
              isOn
                ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white border-red-500/50 shadow-[0_0_16px_rgba(225,29,72,0.3)]'
                : 'bg-[#0c1017] text-slate-400 hover:text-white border-slate-800 hover:border-slate-700'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count !== null && (
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                isOn ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
              }`}>
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#070a0f] flex flex-col md:flex-row pb-20 pt-6 gap-6 max-w-[1440px] mx-auto px-4">

      {/* 📱 МОБІЛЬНЕ МЕНЮ ВКЛАДОК */}
      <div className="md:hidden flex items-center gap-2 overflow-x-auto pb-2 custom-scrollbar">
        {navSections.flatMap((s) => s.items).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex-shrink-0 border ${
                isActive
                  ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white border-red-500/50 shadow-[0_0_15px_rgba(225,29,72,0.4)]'
                  : 'bg-slate-900/90 text-slate-400 hover:text-white border-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
              {Boolean(item.badge) && item.badge !== '0' && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                  item.isAlertBadge ? 'bg-red-500 text-white animate-pulse' : 'bg-slate-800 text-slate-300'
                }`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 🖥️ ДЕСКТОПНА ПАНЕЛЬ (8 ВКЛАДОК) */}
      <aside className="hidden md:block w-64 lg:w-72 flex-shrink-0">
        <div className="bg-[#0c1017] border border-slate-800/90 rounded-3xl p-4 sticky top-24 shadow-2xl shadow-black/80 backdrop-blur-xl">
          <div className="px-4 py-4 mb-4 border-b border-slate-800/80 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444]" />
                <span className="text-[10px] font-black tracking-widest uppercase text-red-400">COMMAND CENTER</span>
              </div>
              <h2 className="text-xl font-black text-white tracking-wide">
                Lords <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-rose-400">Admin</span>
              </h2>
            </div>
          </div>

          <nav className="space-y-4 max-h-[calc(100vh-210px)] overflow-y-auto pr-1 admin-scrollbar">
            {navSections.map((section, sIdx) => (
              <div key={sIdx} className="space-y-1">
                <div className="px-3 text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  {section.title}
                </div>
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all text-xs font-bold border ${
                        isActive
                          ? 'bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white border-red-500/50 shadow-[0_0_18px_rgba(225,29,72,0.35)] translate-x-1'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/60 hover:border-slate-700/60 border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 transition-colors ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </div>
                      {Boolean(item.badge) && item.badge !== '0' && (
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          item.isAlertBadge && Number(item.badge) > 0
                            ? 'bg-red-500 text-white animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.5)]'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>
      </aside>

      {/* ПРАВА ПАНЕЛЬ */}
      <main className="flex-1 min-w-0">
        <Suspense fallback={<TabFallback />}>
          {activeTab === 'dashboard' && (
            <AdminDashboard
              adminOrders={adminOrders}
              adminUsers={adminUsers}
              adminPromoList={adminPromoList}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'orders' && (
            <AdminOrders adminOrders={adminOrders} fetchOrders={fetchOrders} />
          )}

          {activeTab === 'catalog' && (
            <div>
              <SubTabBar
                active={catalogSubTab}
                onChange={setCatalogSubTab}
                tabs={[
                  { id: 'accounts', label: t('admin.sidebar.accounts', 'Акаунти'), icon: Shield, count: adminAccounts.length },
                  { id: 'resources', label: t('admin.sidebar.resources', 'Ресурси & Сапфіри'), icon: PackageOpen, count: adminRssPacks.length + adminGemsRates.length },
                  { id: 'auto_rss', label: 'Авто-ключі 24/7', icon: KeyRound },
                  { id: 'other', label: t('admin.sidebar.other', 'Інші товари & Послуги'), icon: LayoutGrid, count: adminOtherItems.length },
                ]}
              />
              {catalogSubTab === 'accounts' && (
                <AdminAccounts adminAccounts={adminAccounts} fetchAccounts={fetchAccounts} openConfirmDialog={openConfirmDialog} />
              )}
              {catalogSubTab === 'resources' && (
                <AdminResources
                  adminRssPacks={adminRssPacks}
                  setAdminRssPacks={setAdminRssPacks}
                  adminGemsRates={adminGemsRates}
                  setAdminGemsRates={setAdminGemsRates}
                  fetchResourcesAndGems={fetchResourcesAndGems}
                />
              )}
              {catalogSubTab === 'auto_rss' && (
                <AdminAutoRss fetchResourcesAndGems={fetchResourcesAndGems} />
              )}
              {catalogSubTab === 'other' && (
                <AdminOther
                  adminOtherItems={adminOtherItems}
                  setAdminOtherItems={setAdminOtherItems}
                  fetchOtherItems={fetchOtherItems}
                  openConfirmDialog={openConfirmDialog}
                />
              )}
            </div>
          )}

          {activeTab === 'marketing' && (
            <div>
              <SubTabBar
                active={marketingSubTab}
                onChange={setMarketingSubTab}
                tabs={[
                  { id: 'promo', label: t('admin.sidebar.promo', 'Промокоди'), icon: Ticket, count: adminPromoList.length },
                  { id: 'cashback', label: t('admin.sidebar.cashback', 'Кешбек & Рефералка'), icon: Coins },
                ]}
              />
              {marketingSubTab === 'promo' && (
                <AdminPromo
                  adminPromoList={adminPromoList}
                  fetchPromocodes={fetchPromocodes}
                  adminAccounts={adminAccounts}
                  adminOtherItems={adminOtherItems}
                  adminRssPacks={adminRssPacks}
                  adminGemsRates={adminGemsRates}
                />
              )}
              {marketingSubTab === 'cashback' && <AdminCashback />}
            </div>
          )}

          {activeTab === 'users' && (
            <AdminUsers
              adminUsers={adminUsers}
              fetchUsers={fetchUsers}
              openConfirmDialog={openConfirmDialog}
              adminOrders={adminOrders}
            />
          )}

          {activeTab === 'accounting' && (
            <AdminAccounting openConfirmDialog={openConfirmDialog} />
          )}

          {activeTab === 'store_settings' && (
            <AdminStoreSettings />
          )}

          {activeTab === 'system' && (
            <div>
              <SubTabBar
                active={systemSubTab}
                onChange={setSystemSubTab}
                tabs={[
                  { id: 'security', label: 'Безпека & Пристрої', icon: ShieldCheck },
                  { id: 'notifications', label: 'Сповіщення & Розсилка', icon: Bell },
                ]}
              />
              {systemSubTab === 'security' && <AdminSecurity />}
              {systemSubTab === 'notifications' && <AdminNotifications adminUsers={adminUsers} />}
            </div>
          )}
        </Suspense>
      </main>

      {confirmDialog.isOpen && (
        <ConfirmDialog
          title={confirmDialog.title}
          message={confirmDialog.message}
          onConfirm={handleConfirmAction}
          onCancel={closeConfirmDialog}
          isDangerous={confirmDialog.isDangerous}
          isLoading={confirmDialog.isLoading}
        />
      )}
    </div>
  );
};

export default Admin;
