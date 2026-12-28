const admin = require('firebase-admin');
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

const cleanText = (val, maxLen) =>
  typeof val === 'string' ? val.replace(/[<>]/g, '').trim().slice(0, maxLen) : '';

const sendMulticastPushAndCleanup = async (tokenDocs, payload) => {
  const uniqueMap = new Map();
  for (const item of tokenDocs) {
    if (item.enabled !== false && typeof item.token === 'string' && item.token.trim().length >= 20) {
      uniqueMap.set(item.token.trim(), item);
    }
  }
  const targets = Array.from(uniqueMap.values());
  if (targets.length === 0) return;

  const tokens = targets.map((t) => t.token.trim());
  const response = await admin.messaging().sendEachForMulticast({
    tokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: {
      title: payload.title,
      body: payload.body,
      url: payload.url || '/',
      tag: payload.tag || 'mesa-uk-push',
      orderId: payload.orderId || '',
      type: payload.type || 'general',
      requireInteraction: payload.requireInteraction ? 'true' : 'false',
    },
    webpush: {
      headers: {
        Urgency: 'high',
      },
      notification: {
        title: payload.title,
        body: payload.body,
        icon: 'https://mesa-uk.web.app/icons/icon-192.png',
        badge: 'https://mesa-uk.web.app/icons/icon-192.png',
      },
      fcmOptions: {
        link: `https://mesa-uk.web.app${payload.url || '/'}`,
      },
    },
  });

  const invalidDeletes = [];
  response.responses.forEach((resItem, idx) => {
    if (!resItem.success) {
      const code = (resItem.error && resItem.error.code) || '';
      if (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token'
      ) {
        const docId = targets[idx] && targets[idx].id;
        if (docId) {
          invalidDeletes.push(db.collection('pushTokens').doc(docId).delete());
        }
      }
    }
  });
  if (invalidDeletes.length > 0) {
    await Promise.allSettled(invalidDeletes);
  }
};

const loadAllPushTokens = async () => {
  const snap = await db.collection('pushTokens').get();
  return snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));
};

const ORDER_STATUS_PUSH_COPY = {
  CONFIRMED: {
    title: '✅ Order confirmed by Chef!',
    body: 'Your order has been accepted and will be prepared shortly.',
  },
  PREPARING: {
    title: '👨‍🍳 Your order is being prepared',
    body: 'Your chef is freshly cooking your dishes to order.',
  },
  READY_FOR_PICKUP: {
    title: '🍽️ Your order is ready!',
    body: 'You can now collect your order or wait for local delivery.',
  },
  OUT_FOR_DELIVERY: {
    title: '🛵 Out for delivery!',
    body: 'Your order is on its way to your address.',
  },
  COMPLETED: {
    title: '🎉 Order completed — Enjoy your meal!',
    body: 'Thank you for ordering on MESA UK. Leave a review for your chef!',
  },
  CANCELLED: {
    title: '❌ Order cancelled',
    body: 'Your order has been cancelled. Open MESA UK for details.',
  },
  REJECTED: {
    title: '⚠️ Order could not be accepted',
    body: 'The chef is unable to prepare this order at the moment.',
  },
};

exports.onOrderCreatedPush = onDocumentCreated(
  { document: 'orders/{orderId}', region: 'europe-west2' },
  async (event) => {
    const order = event.data && event.data.data();
    if (!order) return;

    const orderId = event.params.orderId;
    const shortId = orderId.split('-')[0].toUpperCase();
    const customerName = cleanText(order.customerName || 'MESA Customer', 60);
    const chefName = cleanText(order.chefName || 'Chef', 60);
    const totalNum = typeof order.total === 'number' ? order.total : 0;
    const totalLabel = `£${totalNum.toFixed(2)}`;
    const chefId = String(order.chefId || '').trim();
    const chefEmail = String(order.chefEmail || '').trim().toLowerCase();
    const chefAuthUid = String(order.chefAuthUid || '').trim();

    const allTokens = await loadAllPushTokens();
    const adminTokens = allTokens.filter((t) => t.role === 'admin');
    const chefTokens = allTokens.filter((t) => {
      if (t.role !== 'chef') return false;
      const tEmail = (t.email || '').trim().toLowerCase();
      return (
        (chefId &&
          (t.chefId === chefId ||
            t.userId === chefId ||
            `chef-${t.userId}` === chefId ||
            `chef-${t.authUid}` === chefId)) ||
        (chefAuthUid && t.authUid === chefAuthUid) ||
        (chefEmail && tEmail === chefEmail)
      );
    });

    await Promise.allSettled([
      sendMulticastPushAndCleanup(chefTokens, {
        title: `🔔 New order #${shortId} (${totalLabel})`,
        body: `${customerName} ordered from your kitchen! Tap to confirm.`,
        url: '/',
        tag: `mesa-uk-order-chef-${orderId}`,
        orderId,
        type: 'new_order_chef',
        requireInteraction: true,
      }),
      sendMulticastPushAndCleanup(adminTokens, {
        title: `📦 New MESA UK order #${shortId} (${totalLabel})`,
        body: `${customerName} ordered from ${chefName}.`,
        url: '/',
        tag: `mesa-uk-order-admin-${orderId}`,
        orderId,
        type: 'new_order_admin',
      }),
    ]);
  }
);

exports.onOrderStatusUpdatedPush = onDocumentUpdated(
  { document: 'orders/{orderId}', region: 'europe-west2' },
  async (event) => {
    const before = event.data && event.data.before.data();
    const after = event.data && event.data.after.data();
    if (!before || !after) return;

    const prevStatus = String(before.status || '');
    const nextStatus = String(after.status || '');
    if (!nextStatus || prevStatus === nextStatus) return;

    const copy = ORDER_STATUS_PUSH_COPY[nextStatus];
    if (!copy) return;

    const orderId = event.params.orderId;
    const shortId = orderId.split('-')[0].toUpperCase();
    const customerId = String(after.customerId || '').trim();
    const customerAuthUid = String(after.authUid || after.userId || '').trim();
    const customerEmail = String(after.customerEmail || '').trim().toLowerCase();

    const allTokens = await loadAllPushTokens();
    const clientTokens = allTokens.filter((t) => {
      if (t.role === 'admin') return false;
      const tEmail = (t.email || '').trim().toLowerCase();
      return (
        (customerId && (t.userId === customerId || t.authUid === customerId)) ||
        (customerAuthUid && (t.authUid === customerAuthUid || t.userId === customerAuthUid)) ||
        (customerEmail && tEmail === customerEmail)
      );
    });

    await sendMulticastPushAndCleanup(clientTokens, {
      title: `${copy.title} (#${shortId})`,
      body: copy.body,
      url: '/',
      tag: `mesa-uk-order-status-${orderId}`,
      orderId,
      type: 'order_status',
    });
  }
);

exports.onChefApplicationCreatedPush = onDocumentCreated(
  { document: 'chefApplications/{appId}', region: 'europe-west2' },
  async (event) => {
    const appData = event.data && event.data.data();
    if (!appData) return;

    const chefLabel = cleanText(appData.brandName || appData.fullName || 'New Chef', 60);
    const cityLabel = cleanText(appData.location || 'United Kingdom', 50);

    const allTokens = await loadAllPushTokens();
    const adminTokens = allTokens.filter((t) => t.role === 'admin');

    await sendMulticastPushAndCleanup(adminTokens, {
      title: '👨‍🍳 New Chef application on MESA UK',
      body: `${chefLabel} (${cityLabel}) submitted an application. Tap to review.`,
      url: '/',
      tag: `mesa-uk-app-${event.params.appId}`,
      type: 'chef_application',
      requireInteraction: true,
    });
  }
);

exports.onUserPlanUpdatedPush = onDocumentUpdated(
  { document: 'users/{userId}', region: 'europe-west2' },
  async (event) => {
    const before = event.data && event.data.before.data();
    const after = event.data && event.data.after.data();
    if (!before || !after) return;
    if (after.role !== 'chef') return;

    const planChanged =
      before.plan !== after.plan ||
      before.subscriptionStatus !== after.subscriptionStatus ||
      before.billingInterval !== after.billingInterval;
    if (!planChanged) return;

    const chefLabel = cleanText(
      after.brandName || `${after.name || ''} ${after.lastName || ''}`.trim() || after.email || 'Chef',
      60
    );
    const planLabel =
      after.plan === 'club' && (after.subscriptionStatus === 'active' || after.subscriptionStatus === 'trial')
        ? `MESA Club (${after.billingInterval === 'annual' ? 'Annual' : 'Monthly'})`
        : 'Base Plan';

    const allTokens = await loadAllPushTokens();
    const adminTokens = allTokens.filter((t) => t.role === 'admin');

    await sendMulticastPushAndCleanup(adminTokens, {
      title: '👑 Chef subscription updated (MESA UK)',
      body: `${chefLabel} switched to: ${planLabel}.`,
      url: '/',
      tag: `mesa-uk-club-${event.params.userId}`,
      type: 'club_update',
    });
  }
);
