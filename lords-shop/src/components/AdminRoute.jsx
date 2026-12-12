import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, Lock, ArrowRight, Loader2, Send, CheckCircle2, Smartphone, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiGet, apiPost } from '../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../config/api';

const AdminRoute = ({ children }) => {
  const { isLoggedIn, user, isAuthLoading } = useAuth();

  const [checkingDevice, setCheckingDevice] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [hasTelegram, setHasTelegram] = useState(true);
  const [maskedChatId, setMaskedChatId] = useState('');
  const [rememberDays, setRememberDays] = useState(30);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [rememberDevice, setRememberDevice] = useState(true);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const adminUsernamesStr = import.meta.env.VITE_ADMIN_USERNAMES || 'Admin';
  const allowedAdmins = adminUsernamesStr.split(',').map((name) => name.trim().toLowerCase());
  const currentUsername = user?.username?.toLowerCase() || '';
  const isAllowedAdmin = Boolean(isLoggedIn && allowedAdmins.includes(currentUsername));

  const checkAdminSession = useCallback(async () => {
    if (!isAllowedAdmin) {
      setCheckingDevice(false);
      setIsAuthenticated(false);
      return;
    }
    setCheckingDevice(true);
    try {
      const data = await apiGet(getFullUrl(API_ENDPOINTS.ADMIN_AUTH_STATUS));
      setIsAuthenticated(Boolean(data?.authenticated));
      setHasTelegram(Boolean(data?.has_telegram));
      setMaskedChatId(data?.masked_chat_id || '');
      setRememberDays(data?.remember_days || 30);
      if (data?.otp_pending) {
        setOtpSent(true);
      }
    } catch (err) {
      setIsAuthenticated(false);
    } finally {
      setCheckingDevice(false);
    }
  }, [isAllowedAdmin]);

  useEffect(() => {
    if (!isAuthLoading) {
      // Прибираємо застарілий ключ із sessionStorage, якщо лишився від старої версії
      try { sessionStorage.removeItem('admin_authenticated'); } catch {}
      checkAdminSession();
    }
  }, [isAuthLoading, checkAdminSession]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async () => {
    if (isSendingOtp || resendCooldown > 0) return;
    setIsSendingOtp(true);
    try {
      const data = await apiPost(getFullUrl(API_ENDPOINTS.ADMIN_AUTH_REQUEST_OTP), {});
      setOtpSent(true);
      setOtpCode('');
      setResendCooldown(30);
      if (data?.masked_chat_id) setMaskedChatId(data.masked_chat_id);
      toast.success('Одноразовий 6-значний PIN надіслано у ваш особистий Telegram!', { icon: '📲', duration: 4000 });
    } catch (err) {
      const msg = err?.data?.detail || err?.message || 'Не вдалося надіслати код у Telegram';
      toast.error(msg, { duration: 5000 });
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      toast.error('Введіть 6 цифр коду з Telegram');
      return;
    }
    setIsVerifying(true);
    try {
      await apiPost(getFullUrl(API_ENDPOINTS.ADMIN_AUTH_VERIFY_OTP), {
        code: cleaned,
        remember_device: rememberDevice,
      });
      setIsAuthenticated(true);
      setOtpCode('');
      toast.success(
        rememberDevice
          ? `Вхід дозволено! Пристрій запам'ятано на ${rememberDays} днів.`
          : 'Вхід дозволено на поточну сесію!',
        { icon: '🔓', duration: 4000 }
      );
    } catch (err) {
      const msg = err?.data?.detail || err?.message || 'Невірний код';
      toast.error(msg, { duration: 4500 });
      setOtpCode('');
    } finally {
      setIsVerifying(false);
    }
  };

  // 1. Очікуємо перевірку авторизації користувача або довіреного пристрою
  if (isAuthLoading || (isAllowedAdmin && checkingDevice)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <Loader2 className="w-12 h-12 text-blue-500 animate-spin mb-4" />
        <p className="text-slate-400 font-bold">Перевірка захищеного доступу...</p>
      </div>
    );
  }

  // 2. Користувач не залогінений
  if (!isLoggedIn) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
        <Lock className="w-24 h-24 text-amber-500 mb-6 animate-pulse drop-shadow-[0_0_15px_rgba(245,158,11,0.5)]" />
        <h1 className="text-3xl font-black text-white mb-2">Необхідна авторизація</h1>
        <p className="text-slate-400 max-w-md mb-8">Для доступу до адміністративної панелі необхідно спочатку увійти в систему.</p>
        <button
          onClick={() => { window.location.href = '/profile'; }}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-900/20"
        >
          Перейти до входу
        </button>
      </div>
    );
  }

  // 3. Не в списку адмінів
  if (!allowedAdmins.includes(currentUsername)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
        <ShieldAlert className="w-24 h-24 text-rose-500 mb-6 animate-pulse drop-shadow-[0_0_15px_rgba(244,63,94,0.5)]" />
        <h1 className="text-3xl font-black text-white mb-2">Доступ заборонено</h1>
        <p className="text-slate-400 max-w-md mb-8">Ця сторінка є закритою зоною. Доступ дозволено виключно адміністраторам проекту.</p>
        <button
          onClick={() => { window.location.href = '/'; }}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-900/20"
        >
          Повернутися на головну
        </button>
      </div>
    );
  }

  // 4. Захищена перевірка через одноразовий Telegram PIN (жодного PIN у коді сайту!)
  if (!isAuthenticated) {
    return (
      <div translate="no" className="min-h-[75vh] flex items-center justify-center px-4 py-8 animate-in fade-in zoom-in-95 duration-300 notranslate">
        <div className="bg-slate-900/90 border border-slate-700/80 p-7 sm:p-8 rounded-3xl shadow-2xl max-w-md w-full text-center relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-36 h-36 bg-rose-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-12 -left-12 w-36 h-36 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="w-20 h-20 bg-rose-900/30 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-rose-500/25 shadow-[0_0_20px_rgba(244,63,94,0.2)]">
            <Lock className="w-10 h-10 text-rose-500" />
          </div>

          <h2 className="text-2xl font-black text-white mb-2">Підтвердження пристрою</h2>
          <p className="text-xs sm:text-sm text-slate-400 mb-6 leading-relaxed">
            Одноразовий 6-значний PIN надсилається <span className="text-slate-200 font-bold">лише у ваш особистий чат із ботом</span>
            {maskedChatId ? <span className="font-mono text-sky-400 font-bold"> (ID {maskedChatId})</span> : ''} та автоматично видаляється після входу.
          </p>

          {!hasTelegram ? (
            <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/30 text-amber-300 text-xs font-bold leading-relaxed mb-4">
              До вашого адмін-акаунта не прив’язано Telegram. Спочатку прив’яжіть Telegram у розділі «Профіль».
            </div>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleRequestOtp}
                disabled={isSendingOtp || resendCooldown > 0}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 border ${
                  otpSent
                    ? 'bg-slate-800/90 hover:bg-slate-800 text-sky-400 border-sky-500/30 disabled:opacity-50'
                    : 'bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white border-sky-400/30 shadow-[0_0_18px_rgba(14,165,233,0.3)]'
                }`}
              >
                {isSendingOtp ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Надсилання коду...
                  </>
                ) : otpSent ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    {resendCooldown > 0 ? `Надіслати ще раз (${resendCooldown}с)` : 'Надіслати новий код у Telegram'}
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Отримати одноразовий PIN у Telegram
                  </>
                )}
              </button>

              {otpSent && (
                <form onSubmit={handleVerifySubmit} className="space-y-4 pt-2 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      maxLength={6}
                      autoFocus
                      className="w-full bg-slate-950 border-2 border-slate-700 rounded-xl px-4 py-4 text-center text-3xl font-black text-white tracking-[0.55em] pl-[0.85em] focus:border-rose-500 outline-none transition-colors placeholder:text-slate-700 font-mono"
                    />
                  </div>

                  <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/80 border border-slate-800 cursor-pointer text-left hover:border-slate-700 transition-colors">
                    <div className={`w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-colors ${
                      rememberDevice ? 'bg-emerald-500 border-emerald-500 text-slate-950' : 'bg-slate-900 border-slate-600 text-transparent'
                    }`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={rememberDevice}
                      onChange={(e) => setRememberDevice(e.target.checked)}
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                        Запам'ятати цей пристрій ({rememberDays} днів)
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Не питатиме код на цьому ноуті або телефоні
                      </div>
                    </div>
                  </label>

                  <button
                    type="submit"
                    disabled={isVerifying || otpCode.length !== 6}
                    className="w-full py-4 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black rounded-xl transition-all flex items-center justify-center gap-2 shadow-[0_0_18px_rgba(225,29,72,0.35)]"
                  >
                    {isVerifying ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Перевірка...
                      </>
                    ) : (
                      <>
                        Увійти в адмін-панель <ArrowRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return children;
};

export default AdminRoute;
