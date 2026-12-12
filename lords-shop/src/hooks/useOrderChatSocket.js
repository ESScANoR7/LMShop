import { useEffect, useRef, useState } from 'react';
import { API_URL } from '../config/api';

function buildOrderWsUrl(orderId) {
  if (typeof window === 'undefined') return '';
  if (API_URL && API_URL.startsWith('http')) {
    const wsBase = API_URL.replace(/^http/, 'ws').replace(/\/$/, '');
    return `${wsBase}/api/ws/orders/${orderId}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/api/ws/orders/${orderId}`;
}

/**
 * Спільний WebSocket-хук для миттєвого чату тікета (використовується у Profile і AdminOrders).
 * Автоматично підтримує heartbeat (ping/pong) та м'яке перепідключення при обриві мережі.
 */
export function useOrderChatSocket(orderId, { onMessage, onStatusChange, onReconnect } = {}) {
  const [isConnected, setIsConnected] = useState(false);

  const onMessageRef = useRef(onMessage);
  const onStatusRef = useRef(onStatusChange);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onMessageRef.current = onMessage;
    onStatusRef.current = onStatusChange;
    onReconnectRef.current = onReconnect;
  }, [onMessage, onStatusChange, onReconnect]);

  useEffect(() => {
    if (!orderId) {
      setIsConnected(false);
      return;
    }

    let ws = null;
    let pingTimer = null;
    let reconnectTimer = null;
    let closedByCleanup = false;
    let attempt = 0;
    let hadConnectedOnce = false;

    const connect = () => {
      if (closedByCleanup) return;
      const wsUrl = buildOrderWsUrl(orderId);
      if (!wsUrl) return;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (closedByCleanup) {
          ws.close();
          return;
        }
        attempt = 0;
        setIsConnected(true);
        if (hadConnectedOnce && onReconnectRef.current) {
          onReconnectRef.current();
        }
        hadConnectedOnce = true;

        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            try { ws.send('ping'); } catch {}
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        if (evt.data === 'pong') return;
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.type === 'new_message' && payload.message && onMessageRef.current) {
            onMessageRef.current(payload.message);
          } else if (payload?.type === 'status_changed' && onStatusRef.current) {
            onStatusRef.current(payload.status, payload.order_id);
          }
        } catch {}
      };

      ws.onerror = () => {
        // Помилка автоматично перейде в onclose
      };

      ws.onclose = (evt) => {
        setIsConnected(false);
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        // Не перепідключаємося при 4401/4403/4404 (відсутній доступ або замовлення)
        if (!closedByCleanup && ![4401, 4403, 4404].includes(evt.code)) {
          scheduleReconnect();
        }
      };
    };

    const scheduleReconnect = () => {
      if (closedByCleanup) return;
      const delay = Math.min(1500 * Math.pow(1.6, attempt), 8000);
      attempt += 1;
      reconnectTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      closedByCleanup = true;
      setIsConnected(false);
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        try { ws.close(); } catch {}
      }
    };
  }, [orderId]);

  return { isConnected };
}
