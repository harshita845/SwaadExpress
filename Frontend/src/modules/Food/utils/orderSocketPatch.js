/**
 * Merge socket order_status_update payload into existing order state
 * without a full REST refetch.
 */
export function patchOrderFromSocketPayload(prev, payload = {}) {
  if (!payload || typeof payload !== 'object') return prev;

  const orderStatus =
    payload.orderStatus || payload.status || prev?.orderStatus || prev?.status;

  const next = {
    ...(prev || {}),
    ...(orderStatus ? { status: orderStatus, orderStatus } : {}),
  };

  if (payload.deliveryState && typeof payload.deliveryState === 'object') {
    next.deliveryState = {
      ...(prev?.deliveryState || {}),
      ...payload.deliveryState,
    };
  }

  if (payload.deliveryVerification && typeof payload.deliveryVerification === 'object') {
    next.deliveryVerification = {
      ...(prev?.deliveryVerification || {}),
      ...payload.deliveryVerification,
    };
  }

  if (payload.dispatch && typeof payload.dispatch === 'object') {
    next.dispatch = {
      ...(prev?.dispatch || {}),
      ...payload.dispatch,
    };
  }

  if (payload.deliveryPartner) {
    next.deliveryPartner = {
      ...(prev?.deliveryPartner || {}),
      ...payload.deliveryPartner,
    };
  }

  if (payload.deliveryPartnerId) {
    next.deliveryPartnerId = payload.deliveryPartnerId;
  }

  if (payload.orderMongoId) next.mongoId = String(payload.orderMongoId);
  if (payload.orderId) next.orderId = String(payload.orderId);

  return next;
}

/**
 * A rider took the order (or the admin gave it to one). The message only says so; the name and the phone number
 * are in the order itself, so it is loaded at once.
 */
export const socketPayloadHasNewRider = (payload = {}) => Boolean(payload.dispatchStatus);

/** True when socket payload is too sparse for live tracking UI. */
export function socketPayloadNeedsRefetch(payload = {}, orderStatus) {
  const status = String(orderStatus || payload.orderStatus || '').toLowerCase();
  const liveRide = [
    'picked_up',
    'out_for_delivery',
    'reached_drop',
    'reached_pickup',
    'on_the_way',
  ].includes(status);

  if (socketPayloadHasNewRider(payload)) return true;
  // The message about a cancelled order doesn't say why; only the order itself does.
  if (status.startsWith('cancelled')) return !payload.cancellationReason;
  if (!liveRide) return false;
  return !payload.deliveryState;
}

/** Cash on delivery that never reached the door: nothing was paid, so there is no refund to announce. */
export function isUnpaidCash(order) {
  const method = String(order?.payment?.method || order?.paymentMethod || '').toLowerCase();
  const status = String(order?.payment?.status || '').toLowerCase();
  return ['cash', 'cod'].includes(method) && !['paid', 'completed', 'refunded'].includes(status);
}
