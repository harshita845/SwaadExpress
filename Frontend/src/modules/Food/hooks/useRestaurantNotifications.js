import { useEffect, useRef, useState, useCallback, useContext } from 'react';
import io from 'socket.io-client';
import { API_BASE_URL } from '@food/api/config';
import { isValidSocketOrigin, resolveSocketOrigin } from '@food/utils/socketOrigin';
import { restaurantAPI } from '@food/api';
import alertSound from '@food/assets/audio/restaurant-order-ring.wav';
import { dispatchNotificationInboxRefresh } from '@food/hooks/useNotificationInbox';
import { RestaurantNotificationContext } from '../context/RestaurantNotificationContext';
import { isModuleAuthenticated } from '@food/utils/auth';
const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}

/** Every id an order may carry: live messages and the order list name it differently. */
const orderKeys = (order) =>
  [order?.orderMongoId, order?.order_mongo_id, order?.orderId, order?.order_id, order?._id, order?.id]
    .map((value) => (value == null ? '' : String(value).trim()))
    .filter(Boolean);

export const isSameOrder = (a, b) => {
  const keys = orderKeys(a);
  return orderKeys(b).some((key) => keys.includes(key));
};

const statusOf = (order) =>
  String(order?.orderStatus || order?.status || '').toLowerCase().trim().replace(/\s+/g, '_');

/** The rider has the food, or the order ended: its pickup code is of no use any more. */
const isPastPickup = (order) =>
  ['picked_up', 'out_for_delivery', 'reached_drop', 'delivered', 'dead'].includes(statusOf(order)) ||
  statusOf(order).startsWith('cancelled');

/** Old app shells show this page in a web view and ring by themselves. */
export const ringsInPage = () => !window.flutter_inappwebview && !window.ReactNativeWebView;

/** Pickup codes closed with "Got it" (order → when the rider asked): the list check does not bring them back. */
const closedPickupCodes = new Map();

const resolveAudioSource = (source) => {
  if (!source) return '';
  let url = typeof source === 'object' ? (source.default || source) : source;
  if (typeof import.meta !== "undefined" && import.meta.env?.DEV) {
    const separator = url.includes("?") ? "&" : "?";
    url = `${url}${separator}cb=${Date.now()}`;
  }
  return url;
}

const supportsBrowserNotifications = () =>
  typeof window !== 'undefined' && typeof Notification !== 'undefined';

const buildRestaurantOrderNotification = (orderData = {}) => {
  const orderId = orderData.orderId || orderData.orderMongoId || 'New';
  const itemCount = Array.isArray(orderData.items) ? orderData.items.length : 0;
  
  const p = orderData.pricing || {};
  const items = Array.isArray(orderData.items) ? orderData.items : [];
  const itemsTotal = items.reduce((sum, item) => {
    const price = Number(item?.price || 0);
    const qty = Number(item?.quantity || 1);
    return sum + (Number.isFinite(price) ? price : 0) * (Number.isFinite(qty) ? qty : 0);
  }, 0);
  const itemSubtotal = Number(p.subtotal || p.itemsTotal || p.itemSubtotal) || itemsTotal;
  const packagingFee = Number(p.packagingFee || 0) || 0;
  const deductions = (Number(p.restaurantCommission) || 0) + (Number(p.gstOnItem) || 0) + (Number(p.gstOnCommission) || 0) + (Number(p.paymentGatewayFee) || 0) + (Number(p.tcs) || 0);
  const calculatedNet = Math.max(0, itemSubtotal + packagingFee - deductions);
  const earning = Number(orderData.restaurantShare ?? orderData.payout) || calculatedNet;

  return {
    title: `New order #${orderId}`,
    body: itemCount > 0
      ? `${itemCount} item${itemCount === 1 ? '' : 's'} - Earning: ₹${earning.toFixed(2)}`
      : `Earning: ₹${earning.toFixed(2)} - Waiting for review`,
    tag: `restaurant-order-${orderId}`,
    data: {
      orderId,
      targetUrl: `/restaurant/orders/${orderData.orderMongoId || orderData.orderId || ''}`,
    },
  };
};

const triggerWebViewNativeNotification = async (orderData = {}) => {
  if (typeof window === 'undefined') return false;

  const bridgePayload = {
    title: 'New restaurant order',
    body: `Order #${orderData?.orderId || orderData?.orderMongoId || orderData?.id || ''}`.trim(),
    orderId: orderData?.orderId || orderData?.order_id || '',
    orderMongoId: orderData?.orderMongoId || orderData?.order_mongo_id || '',
    targetUrl: `/restaurant/orders/${orderData?.orderMongoId || orderData?.orderId || ''}`,
  };

  try {
    if (
      window.flutter_inappwebview &&
      typeof window.flutter_inappwebview.callHandler === 'function'
    ) {
      const handlerNames = [
        'playNotificationSound',
        'triggerNotificationFeedback',
        'onPushNotification',
      ];

      for (const handlerName of handlerNames) {
        try {
          await window.flutter_inappwebview.callHandler(handlerName, bridgePayload);
          return true;
        } catch {
          // Try next handler name.
        }
      }
    }
  } catch {
    // Ignore bridge failures and fall back to browser/web audio.
  }

  return false;
}


/**
 * Hook for restaurant to receive real-time order notifications with sound
 * @returns {object} - { newOrder, playSound, isConnected }
 */
export const useRestaurantNotifications = () => {
  const context = useContext(RestaurantNotificationContext);
  if (context) return context;
  
  const socketRef = useRef(null);
  const [orderQueue, setOrderQueue] = useState([]); // Queue of pending orders
  const [newReservation, setNewReservation] = useState(null);
  const [pickupOtpReveal, setPickupOtpRevealState] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('restaurant_pickupOtpReveal');
        return saved ? JSON.parse(saved) : null;
      } catch (e) {
        return null;
      }
    }
    return null;
  }); // { orderId, otp, message }

  const pickupOtpRevealRef = useRef(pickupOtpReveal);
  const setPickupOtpReveal = (data) => {
    pickupOtpRevealRef.current = data;
    setPickupOtpRevealState(data);
    if (typeof window !== 'undefined') {
      if (data) {
        localStorage.setItem('restaurant_pickupOtpReveal', JSON.stringify(data));
      } else {
        localStorage.removeItem('restaurant_pickupOtpReveal');
      }
    }
  };
  const [isConnected, setIsConnected] = useState(false);
  const audioRef = useRef(null);
  const activeOrderRef = useRef(null);
  const alertLoopTimerRef = useRef(null);
  const alertLoopStartedAtRef = useRef(0);
  const userInteractedRef = useRef(false); // Track user interaction for autoplay policy
  const audioUnlockAttemptedRef = useRef(false);
  const [restaurantId, setRestaurantId] = useState(null);
  const lastConnectErrorLogRef = useRef(0);
  const lastAlertAtByOrderRef = useRef(new Map());
  const lastBrowserNotificationAtByOrderRef = useRef(new Map());
  // Track order IDs that have been cancelled so REST polling doesn't resurrect them
  const cancelledOrderIdsRef = useRef(new Set());
  // Answered or closed on this screen: the list check does not bring them back either.
  const answeredOrderIdsRef = useRef(new Set());
  // {muted} while the orders page shows its popup: it rings itself and has the mute button.
  const popupSoundRef = useRef(null);
  const orderQueueRef = useRef(orderQueue);
  useEffect(() => {
    orderQueueRef.current = orderQueue;
  }, [orderQueue]);
  const CONNECT_ERROR_LOG_THROTTLE_MS = 10000;
  const ALERT_LOOP_INTERVAL_MS = 6000;
  const ALERT_LOOP_MAX_MS = 120000;
  const ALERT_DEDUPE_MS = 15000;
  const BROWSER_NOTIFICATION_DEDUPE_MS = 20000;
  const NOTIFICATION_PERMISSION_ASKED_KEY = 'restaurant_notification_permission_asked';

  const getOrderAlertKey = (orderData = {}) => orderKeys(orderData)[0] || '';

  // Enqueue a new order into the queue (deduplicates by ID)
  const enqueueOrder = (orderData) => {
    setOrderQueue(prev => (prev.some(o => isSameOrder(o, orderData)) ? prev : [...prev, orderData]));
  };

  const shouldProcessOrderAlert = (orderData = {}) => {
    const key = getOrderAlertKey(orderData);
    if (!key) return true;
    const now = Date.now();
    const last = lastAlertAtByOrderRef.current.get(key) || 0;
    if (now - last < ALERT_DEDUPE_MS) return false;
    lastAlertAtByOrderRef.current.set(key, now);
    return true;
  };

  const shouldShowBrowserNotification = (orderData = {}) => {
    const key = getOrderAlertKey(orderData);
    if (!key) return true;
    const now = Date.now();
    const last = lastBrowserNotificationAtByOrderRef.current.get(key) || 0;
    if (now - last < BROWSER_NOTIFICATION_DEDUPE_MS) return false;
    lastBrowserNotificationAtByOrderRef.current.set(key, now);
    return true;
  };

  const showBackgroundOrderNotification = async (orderData) => {
    if (!shouldShowBrowserNotification(orderData)) {
      return;
    }

    if (!supportsBrowserNotifications() || Notification.permission !== 'granted') {
      return;
    }

    const notificationOptions = buildRestaurantOrderNotification(orderData);

    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
          await registration.showNotification(notificationOptions.title, {
            body: notificationOptions.body,
            tag: notificationOptions.tag,
            renotify: true,
            requireInteraction: true,
            silent: false,
            vibrate: [200, 100, 200, 100, 300],
            icon: '/logo.png?v=2',
            data: notificationOptions.data,
          });
          return;
        }
      }

      new Notification(notificationOptions.title, {
        body: notificationOptions.body,
        tag: notificationOptions.tag,
        requireInteraction: true,
        silent: false,
        icon: '/logo.png',
        data: notificationOptions.data,
      });
    } catch (error) {
      debugWarn('Error showing background restaurant notification:', error);
    }
  };

  const stopAlertLoop = () => {
    if (alertLoopTimerRef.current) {
      clearInterval(alertLoopTimerRef.current);
      alertLoopTimerRef.current = null;
    }
    alertLoopStartedAtRef.current = 0;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  };

  const removeOrderFromQueue = useCallback((order) => {
    setOrderQueue(prev => prev.filter(o => !isSameOrder(o, order)));
    if (activeOrderRef.current && isSameOrder(activeOrderRef.current, order)) {
      stopAlertLoop();
      activeOrderRef.current = null;
    }
  }, []);

  // The order was cancelled, or answered on another device or by the admin panel.
  const dropOrder = (order) => {
    removeOrderFromQueue(order);
    if (pickupOtpRevealRef.current && isSameOrder(pickupOtpRevealRef.current, order) && isPastPickup(order)) setPickupOtpReveal(null);
    window.dispatchEvent(new CustomEvent('restaurantOrderStatusUpdate', { detail: order }));
  };

  const startAlertLoop = () => {
    stopAlertLoop();
    alertLoopStartedAtRef.current = Date.now();

    alertLoopTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - alertLoopStartedAtRef.current;
      if (elapsed >= ALERT_LOOP_MAX_MS || !activeOrderRef.current) {
        stopAlertLoop();
        return;
      }

      if (typeof document !== 'undefined') {
        playNotificationSound(activeOrderRef.current);
      }
    }, ALERT_LOOP_INTERVAL_MS);
  };

  const handleIncomingOrderAlert = (orderData, source = 'unknown') => {
    const isSocket = source === 'socket';
    
    // For scheduled orders, don't alert at all if they are far away (more than 15 mins)
    if (orderData?.scheduledAt) {
      const scheduledTime = new Date(orderData.scheduledAt).getTime();
      const now = Date.now();
      const isDueSoon = scheduledTime <= now + 15 * 60000;
      
      // If not due soon, ignore this order for sound/alerts
      if (!isDueSoon) {
        return;
      }
    }

    const deduped = !shouldProcessOrderAlert(orderData);
    
    // If it's a poll and it was already alerted recently, skip.
    // If it's a socket event, we always process it (e.g., manual 'Resend' triggers).
    if (deduped && !isSocket) {
      return;
    }

    activeOrderRef.current = orderData || { id: Date.now() };

    const isTabHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    
    // Always play sound immediately
    playNotificationSound(orderData);

    startAlertLoop();

    if (isTabHidden) {
      showBackgroundOrderNotification(orderData);
    }
  };

  const handleIncomingReservationAlert = (bookingData) => {
    // Basic alert logic for reservations
    playNotificationSound(bookingData);
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
       // Optional: show background notification for reservation
    }
  };

  // Get restaurant ID from API (restaurant session only)
  useEffect(() => {
    if (!isModuleAuthenticated('restaurant')) return;

    const fetchRestaurantId = async () => {
      try {
        const response = await restaurantAPI.getCurrentRestaurant();
        if (response.data?.success && response.data.data?.restaurant) {
          const restaurant = response.data.data.restaurant;
          const id = restaurant._id?.toString() || restaurant.restaurantId;
          setRestaurantId(id);
        }
      } catch (error) {
        debugError('Error fetching restaurant:', error);
      }
    };
    fetchRestaurantId();
  }, []);

  // Reliability fallback:
  // If Socket.IO fails (expired jwt / missing token / room join failed),
  // we still fetch restaurant orders from REST periodically and trigger the same
  // alert flow. This prevents "restaurant didn't receive the order" cases.
  const pollOrdersRef = useRef(null);
  useEffect(() => {
    if (!restaurantId) return;

    const ALERT_POLL_MS = 8000;
    let isCancelled = false;

    const pollOrders = async () => {
      if (isCancelled) return;

      try {
        const response = await restaurantAPI.getOrders({ page: 1, limit: 30 });
        const rows =
          response?.data?.data?.orders ||
          response?.data?.data?.data?.orders ||
          [];

        // REST layer normalizes backend statuses so:
        // - backend "created" -> UI "confirmed"
        // We alert only for "confirmed/new order waiting for review".
        const confirmed = (rows || [])
          .filter((o) => {
            const status = String(o?.status || "").toLowerCase();
            if (status !== "confirmed") return false;

            if (orderKeys(o).some((key) => cancelledOrderIdsRef.current.has(key) || answeredOrderIdsRef.current.has(key))) return false;

            // If it's a scheduled order, only alert if it's due soon (within 30 mins)
            if (o.scheduledAt) {
              const scheduledTime = new Date(o.scheduledAt).getTime();
              const now = Date.now();
              // Only alert if scheduled time is <= 30 mins from now
              return scheduledTime <= now + 30 * 60000;
            }

            return true;
          })
          .sort((a, b) => {
            const at = a?.updatedAt || a?.createdAt || 0;
            const bt = b?.updatedAt || b?.createdAt || 0;
            return new Date(bt).getTime() - new Date(at).getTime();
          });

        if (confirmed.length > 0) {
          // Trigger alerts for newest confirmed orders (dedupe prevents spam).
          confirmed.slice(0, 5).forEach((o) => {
            const waiting = { ...o, orderMongoId: o._id }; // the id live messages use
            handleIncomingOrderAlert(waiting, 'poll');
            enqueueOrder(waiting); // add each confirmed order to the queue
          });
        }

        // Missed live updates: a queued order that no longer waits, and a pickup code that was used.
        const queued = [...orderQueueRef.current, activeOrderRef.current].filter(Boolean);
        const code = pickupOtpRevealRef.current;
        rows
          .filter((o) =>
            (String(o?.status || '').toLowerCase() !== 'confirmed' && queued.some((order) => isSameOrder(order, o))) ||
            (code && isSameOrder(code, o) && isPastPickup(o)))
          .forEach((o) => dropOrder({ ...o, orderMongoId: o._id }));

        // Missed pickup code: asked for within 15 minutes, not used yet, not on screen and not closed here.
        const missedCode = rows
          .filter((o) => {
            const request = o?.deliveryVerification?.pickupOtp;
            if (!request?.requestedAt || request.verified || !o.pickupOtp || isPastPickup(o)) return false;
            if (Date.now() - new Date(request.requestedAt).getTime() > 15 * 60000) return false;
            if (pickupOtpRevealRef.current && isSameOrder(pickupOtpRevealRef.current, o)) return false;
            const id = String(o._id);
            // A code that arrived live was closed before its time was known here: this is it.
            if (closedPickupCodes.get(id) === '') closedPickupCodes.set(id, request.requestedAt);
            return closedPickupCodes.get(id) !== request.requestedAt;
          })
          .sort((a, b) => new Date(b.deliveryVerification.pickupOtp.requestedAt) - new Date(a.deliveryVerification.pickupOtp.requestedAt))[0];
        if (missedCode) {
          setPickupOtpReveal({
            orderMongoId: String(missedCode._id),
            orderId: missedCode.orderId || missedCode.order_id || String(missedCode._id),
            otp: missedCode.pickupOtp,
            requestedAt: missedCode.deliveryVerification.pickupOtp.requestedAt,
            message: 'Delivery partner is requesting the Pickup OTP. Please share this code with them.',
          });
        }
      } catch (error) {
        // Non-blocking: keep polling.
      }
    };

    // Initial poll immediately.
    pollOrdersRef.current = pollOrders;
    pollOrders();
    const intervalId = setInterval(pollOrders, ALERT_POLL_MS);

    return () => {
      isCancelled = true;
      clearInterval(intervalId);
    };
  }, [restaurantId]);

  useEffect(() => {
    if (!supportsBrowserNotifications()) return;

    if (Notification.permission !== 'default') return;
    if (localStorage.getItem(NOTIFICATION_PERMISSION_ASKED_KEY) === 'true') return;

    const requestPermissionOnce = async () => {
      localStorage.setItem(NOTIFICATION_PERMISSION_ASKED_KEY, 'true');
      try {
        await Notification.requestPermission();
      } catch (error) {
        debugWarn('Failed to request restaurant notification permission:', error);
      }
    };

    const askOnInteraction = () => {
      requestPermissionOnce();
      window.removeEventListener('pointerdown', askOnInteraction);
      window.removeEventListener('keydown', askOnInteraction);
    };

    window.addEventListener('pointerdown', askOnInteraction, { once: true, passive: true });
    window.addEventListener('keydown', askOnInteraction, { once: true });

    return () => {
      window.removeEventListener('pointerdown', askOnInteraction);
      window.removeEventListener('keydown', askOnInteraction);
    };
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      
      if (document.visibilityState === 'visible') {
        // Catch up on anything missed while in background
        pollOrdersRef.current?.();
      } else if (document.visibilityState === 'hidden' && activeOrderRef.current) {
        // Trigger one-shot alert when tab is hidden to ensure user didn't miss it
        playNotificationSound(activeOrderRef.current);
        showBackgroundOrderNotification(activeOrderRef.current);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [restaurantId]);

  useEffect(() => {
    if (!API_BASE_URL || !String(API_BASE_URL).trim()) {
      setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
      return;
    }
    if (!restaurantId) {
      debugLog('? Waiting for restaurantId...');
      return;
    }

    // Normalize backend URL - use simpler, more robust approach
    let backendUrl = API_BASE_URL;
    
    // Step 1: Extract protocol and hostname using URL parsing if possible
    try {
      const urlObj = new URL(backendUrl);
      // Remove /api from pathname
      let pathname = urlObj.pathname.replace(/^\/api\/?$/, '');
      // Reconstruct clean URL
      backendUrl = `${urlObj.protocol}//${urlObj.hostname}${urlObj.port ? `:${urlObj.port}` : ''}${pathname}`;
    } catch (e) {
      // If URL parsing fails, use regex-based normalization
      // Remove /api suffix first
      backendUrl = backendUrl.replace(/\/api\/?$/, '');
      backendUrl = backendUrl.replace(/\/+$/, ''); // Remove trailing slashes
      
      // Normalize protocol - ensure exactly two slashes after protocol
      // Fix patterns: https:/, https:///, https://https://
      if (backendUrl.startsWith('https:') || backendUrl.startsWith('http:')) {
        // Extract protocol
        const protocolMatch = backendUrl.match(/^(https?):/i);
        if (protocolMatch) {
          const protocol = protocolMatch[1].toLowerCase();
          // Remove everything up to and including the first valid domain part
          const afterProtocol = backendUrl.substring(protocol.length + 1);
          // Remove leading slashes
          const cleanPath = afterProtocol.replace(/^\/+/, '');
          // Reconstruct with exactly two slashes
          backendUrl = `${protocol}://${cleanPath}`;
        }
      }
    }
    
    // Final cleanup: ensure exactly two slashes after protocol
    backendUrl = backendUrl.replace(/^(https?):\/+/gi, '$1://');
    backendUrl = backendUrl.replace(/\/+$/, ''); // Remove trailing slashes
    

    
    // Validate backend URL format
    if (!backendUrl || !backendUrl.startsWith('http')) {
      debugError('? CRITICAL: Invalid backend URL format:', backendUrl);
      debugError('?? API_BASE_URL:', API_BASE_URL);
      debugError('?? Expected format: https://your-domain.com or ');
      setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
      return; // Don't try to connect with invalid URL
    }
    
    // Backend uses a dedicated Socket.IO server; resolve shared socket origin.
    const socketUrl = resolveSocketOrigin();

    if (!isValidSocketOrigin(socketUrl)) {
      debugError('? CRITICAL: Invalid Socket.IO origin resolved for restaurant:', socketUrl);
      debugError('?? API_BASE_URL:', API_BASE_URL);
      setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
      return;
    }
    
    // Validate socket URL format
    try {
      const urlTest = new URL(socketUrl); // This will throw if URL is invalid
      // Additional validation: ensure it's not localhost in production
      if (import.meta.env.PROD && (urlTest.hostname === 'localhost' || urlTest.hostname === '127.0.0.1')) {
        debugError('? CRITICAL: Socket URL contains localhost in production!');
        debugError('?? Socket URL:', socketUrl);
        debugError('?? This should have been caught earlier, but blocking anyway');
        setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
        return;
      }
    } catch (urlError) {
      debugError('? CRITICAL: Invalid Socket.IO URL:', socketUrl);
      debugError('?? URL validation error:', urlError.message);
      debugError('?? Backend URL:', backendUrl);
      debugError('?? API_BASE_URL:', API_BASE_URL);
      setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
      return; // Don't try to connect with invalid URL
    }
    
    debugLog('?? Attempting to connect to Socket.IO:', socketUrl);
    debugLog('?? Backend URL:', backendUrl);
    debugLog('?? API_BASE_URL:', API_BASE_URL);
    debugLog('?? Restaurant ID:', restaurantId);
    debugLog('?? Environment:', import.meta.env.MODE);

    const restaurantToken =
      localStorage.getItem('restaurant_accessToken') || localStorage.getItem('accessToken');

    if (!restaurantToken) {
      setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
      return;
    }

    // Initialize socket connection (default namespace)
    // WebSocket-first for instant delivery; polling is the automatic fallback.
    socketRef.current = io(socketUrl, {
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
      upgrade: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: Infinity,
      timeout: 20000,
      forceNew: false,
      autoConnect: true,
      auth: {
        token: restaurantToken,
      },
      query: { token: restaurantToken },
    });

    socketRef.current.on('connect', () => {
      debugLog('? Restaurant Socket connected, restaurantId:', restaurantId);
      debugLog('? Socket ID:', socketRef.current.id);
      debugLog('? Socket URL:', socketUrl);
      setIsConnected(true);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = true;
      
      // Join restaurant room immediately after connection with retry
      if (restaurantId) {
        const joinRoom = () => {
          debugLog('?? Joining restaurant room with ID:', restaurantId);
          socketRef.current.emit('join-restaurant', restaurantId);
          
          // Retry join after 2 seconds if no confirmation received
          setTimeout(() => {
            if (socketRef.current?.connected) {
              debugLog('?? Retrying restaurant room join...');
              socketRef.current.emit('join-restaurant', restaurantId);
            }
          }, 2000);
        };
        
        joinRoom();
      } else {
        debugWarn('?? Cannot join restaurant room: restaurantId is missing');
      }
    });

    // Listen for room join confirmation
    socketRef.current.on('restaurant-room-joined', (data) => {
      debugLog('? Restaurant room joined successfully:', data);
      debugLog('? Room:', data?.room);
      debugLog('? Restaurant ID in room:', data?.restaurantId);
    });

    // Listen for connection errors (throttle logs to avoid console spam on reconnect loops)
    socketRef.current.on('connect_error', (error) => {
      const now = Date.now();
      const shouldLog = now - lastConnectErrorLogRef.current >= CONNECT_ERROR_LOG_THROTTLE_MS;
      if (shouldLog) {
        lastConnectErrorLogRef.current = now;
        const isTransportError = error.type === 'TransportError' || error.message?.includes('xhr poll error');
        debugWarn(
          'Restaurant Socket:',
          isTransportError
            ? `Cannot reach backend at ${backendUrl}. Ensure the backend is running (e.g. npm run dev in backend).`
            : error.message
        );
        if (!isTransportError) {
          debugWarn('Details:', { type: error.type, socketUrl, backendUrl });
        }
      }
      if (error.message?.includes('CORS') || error.message?.includes('Not allowed')) {
        debugWarn('?? Add frontend URL to CORS_ORIGIN in backend .env');
      }
      setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
    });

    // Listen for disconnection
    socketRef.current.on('disconnect', (reason) => {
      debugLog('? Restaurant Socket disconnected:', reason);
      setIsConnected(false);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = false;
      
      if (reason === 'io server disconnect') {
        // Server disconnected the socket, reconnect manually
        socketRef.current.connect();
      }
    });

    // Listen for reconnection attempts
    socketRef.current.on('reconnect_attempt', (attemptNumber) => {
      debugLog(`?? Reconnection attempt ${attemptNumber}...`);
    });

    // Listen for successful reconnection
    socketRef.current.on('reconnect', (attemptNumber) => {
      debugLog(`? Reconnected after ${attemptNumber} attempts`);
      setIsConnected(true);
      if (typeof window !== 'undefined') window.restaurantSocketConnected = true;
      
      // Rejoin restaurant room after reconnection
      if (restaurantId) {
        socketRef.current.emit('join-restaurant', restaurantId);
      }
    });

    // Listen for new order notifications
    socketRef.current.on('new_order', (orderData) => {
      const normalizedOrder = {
        ...orderData,
        orderMongoId: orderData?.orderMongoId || orderData?._id || orderData?.order_mongo_id,
        orderId: orderData?.orderId || orderData?.order_id || orderData?._id,
      };

      // Filter scheduled orders here as well to prevent "red dot" from showing up too early
      if (normalizedOrder.scheduledAt) {
        const scheduledTime = new Date(normalizedOrder.scheduledAt).getTime();
        const now = Date.now();
        if (scheduledTime > now + 15 * 60000) {
          debugLog('Ignoring far-away scheduled order from socket:', normalizedOrder.orderId);
          return;
        }
      }

      debugLog('?? New order received:', normalizedOrder);
      enqueueOrder(normalizedOrder); // add to queue

      handleIncomingOrderAlert(normalizedOrder, 'socket');
      window.dispatchEvent(new CustomEvent('restaurantOrderStatusUpdate', { detail: normalizedOrder }));
    });
    
    // Listen for new dining booking notifications
    socketRef.current.on('new_dining_booking', (bookingData) => {
      debugLog('?? New dining booking received:', bookingData);
      setNewReservation(bookingData);
      handleIncomingReservationAlert(bookingData);
    });

    // Listen for sound notification event
    socketRef.current.on('play_notification_sound', (data) => {
      debugLog('?? Sound notification:', data);
      const normalizedData = {
        orderId: data?.orderId || data?.order_id,
        orderMongoId: data?.orderMongoId || data?.order_mongo_id,
        ...data
      };
      // handleIncomingOrderAlert manages sound (socket source always rings) and background notifications
      handleIncomingOrderAlert(normalizedData, 'socket');
    });

    // Listen for order status updates
    socketRef.current.on('order_status_update', (data) => {
      debugLog('?? Order status update:', data);

      // Track cancelled order IDs so REST polling never resurrects them
      const status = statusOf(data);
      if (status === 'cancelled' || status.startsWith('cancelled_by_')) {
        orderKeys(data).forEach((key) => cancelledOrderIdsRef.current.add(key));
      }
      // "created" is the only status in which an order waits for the restaurant.
      if (status && status !== 'created' && status !== 'pending') dropOrder(data);
      else window.dispatchEvent(new CustomEvent('restaurantOrderStatusUpdate', { detail: data || {} }));
    });

    // Listen for pickup OTP reveal (rider pressed "Request OTP" button)
    socketRef.current.on('pickup_otp_reveal', (data) => {
      debugLog('?? Pickup OTP reveal received:', data);
      setPickupOtpReveal(data);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('restaurantPickupOtpReveal', { detail: data || {} })
        );
      }
    });

    socketRef.current.on('admin_notification', (payload) => {
      debugLog('?? Admin broadcast received:', payload);
      dispatchNotificationInboxRefresh();
    });

    // Load notification sound
    audioRef.current = new Audio(resolveAudioSource(alertSound));
    audioRef.current.preload = 'auto';
    audioRef.current.volume = 1;

    return () => {
      stopAlertLoop();
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [restaurantId]);

  // Prime audio gesture silently on first interaction (no alert.mp3 on iOS unlock)
  useEffect(() => {
    const handleUserInteraction = async () => {
      userInteractedRef.current = true;
      audioUnlockAttemptedRef.current = true;

      document.removeEventListener('click', handleUserInteraction);
      document.removeEventListener('touchstart', handleUserInteraction);
      document.removeEventListener('keydown', handleUserInteraction);
      window.removeEventListener('pointerdown', handleUserInteraction);
    };
    
    document.addEventListener('click', handleUserInteraction, { once: true });
    document.addEventListener('touchstart', handleUserInteraction, { once: true });
    document.addEventListener('keydown', handleUserInteraction, { once: true });
    window.addEventListener('pointerdown', handleUserInteraction, { once: true, passive: true });
    
    return () => {
      document.removeEventListener('click', handleUserInteraction);
      document.removeEventListener('touchstart', handleUserInteraction);
      document.removeEventListener('keydown', handleUserInteraction);
      window.removeEventListener('pointerdown', handleUserInteraction);
    };
  }, []);

  const playNotificationSound = async (orderData = {}) => {
    try {
      // Temporarily disabled native bridge sound trigger
      // const usedNativeBridge = await triggerWebViewNativeNotification(orderData);
      const usedNativeBridge = false;
      if (popupSoundRef.current?.muted) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
            // Skip vibration to avoid Chrome intervention warning if user hasn't interacted
          } else {
            navigator.vibrate([200, 100, 200, 100, 300]);
          }
        } catch (e) {
          // Ignore vibration errors
        }
      }
      if (usedNativeBridge) {
        return;
      }

      if (popupSoundRef.current || !ringsInPage() || !audioRef.current) return;

      audioRef.current.muted = false;
      audioRef.current.volume = 1;
      audioRef.current.currentTime = 0;
      await audioRef.current.play();
    } catch (error) {
      // Don't log autoplay policy errors
      if (!error.message?.includes('user didn\'t interact') && !error.name?.includes('NotAllowedError')) {
        debugWarn('Error playing sound:', error);
      }
    }
  };

  /** The order was answered or closed here: exactly this one leaves the queue, and the next becomes head. */
  const clearNewOrder = (order = orderQueue[0]) => {
    orderKeys(order).forEach((key) => answeredOrderIdsRef.current.add(key));
    removeOrderFromQueue(order);
  };

  const clearPickupOtpReveal = () => {
    if (pickupOtpReveal?.orderMongoId) closedPickupCodes.set(String(pickupOtpReveal.orderMongoId), pickupOtpReveal.requestedAt || '');
    setPickupOtpReveal(null);
  };

  // Expose the head of queue as `newOrder` for backward compatibility
  const newOrder = orderQueue[0] || null;

  return {
    newOrder,
    orderQueue,
    newReservation,
    pickupOtpReveal,
    clearPickupOtpReveal,
    clearNewOrder,
    setPopupSound: (value) => {
      popupSoundRef.current = value;
    },
    clearNewReservation: () => {
      setNewReservation(null);
    },
    isConnected,
    playNotificationSound
  };
};



