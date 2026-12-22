/**
 * Wovenly — Social Ordering Channels (WhatsApp & Facebook Messenger).
 * Shared by Storefront (PDP, Bag, Checkout) and Admin (Settings, Orders).
 * Config shape mirrors Laravel settings/integration API schema for easy migration.
 */

import { ADMIN_KEYS } from './config.js';
import { formatPrice } from './ui.js';

function readStorageJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const ORDER_SOURCES = [
  { id: 'website', label: 'Website', short: 'Web', pill: 'status-pill--info' },
  { id: 'whatsapp', label: 'WhatsApp', short: 'WhatsApp', pill: 'status-pill--instock' },
  { id: 'messenger', label: 'Facebook Messenger', short: 'Messenger', pill: 'status-pill--info' },
  { id: 'phone', label: 'Phone', short: 'Phone', pill: 'status-pill--low' },
  { id: 'pos', label: 'In-store / POS', short: 'POS', pill: 'status-pill--paused' },
];

export const DEFAULT_WA_TEMPLATE =
  "Hi {store}! I'd like to place an order:\n\n{items}\n\nTotal: {total}\nPlease confirm availability and delivery.";

export const DEFAULT_MSGR_TEMPLATE =
  "Hi {store}! I'd like to order:\n{items}\nTotal: {total}";

export function getOrderSourceMeta(sourceId = 'website') {
  return ORDER_SOURCES.find((s) => s.id === sourceId) || ORDER_SOURCES[0];
}

export function sanitizeWhatsAppPhone(raw = '') {
  return String(raw || '').replace(/[^\d]/g, '');
}

export function getSocialChannels() {
  const settings = readStorageJson(ADMIN_KEYS.SETTINGS, {}) || {};
  const ig = settings.integration || {};
  const storeName = settings.storeName || 'Wovenly';
  return {
    storeName,
    whatsapp: {
      enabled: Boolean(ig.whatsappEnabled ?? Boolean(ig.whatsappNumber)),
      phone: String(ig.whatsappNumber || '').trim(),
      cleanPhone: sanitizeWhatsAppPhone(ig.whatsappNumber || ''),
      template: String(ig.whatsappTemplate || DEFAULT_WA_TEMPLATE),
      phoneNumberId: String(ig.waPhoneNumberId || '').trim(),
    },
    messenger: {
      enabled: Boolean(ig.messengerEnabled ?? Boolean(ig.messengerUsername)),
      username: String(ig.messengerUsername || '').trim().replace(/^@/, ''),
      template: String(ig.messengerTemplate || DEFAULT_MSGR_TEMPLATE),
      pageId: String(ig.messengerPageId || '').trim(),
    },
    webhookVerifyToken: String(ig.webhookVerifyToken || '').trim(),
  };
}

export function formatOrderMessage(payload = {}, template = DEFAULT_WA_TEMPLATE) {
  const items = Array.isArray(payload.items) ? payload.items : [];
  const itemsText = items.length
    ? items
        .map((it) => {
          const meta = [it.color, it.size].filter(Boolean).join(' / ');
          const qty = Number(it.qty || 1);
          const lineTotal = typeof it.lineTotal === 'number' ? ` (${formatPrice(it.lineTotal)})` : '';
          return `• ${it.name}${meta ? ` [${meta}]` : ''} × ${qty}${lineTotal}`;
        })
        .join('\n')
    : '• Order inquiry';

  const replacements = {
    '{store}': payload.storeName || 'Wovenly',
    '{items}': itemsText,
    '{subtotal}': typeof payload.subtotal === 'number' ? formatPrice(payload.subtotal) : '',
    '{discount}': typeof payload.discount === 'number' && payload.discount > 0 ? formatPrice(payload.discount) : '',
    '{total}': typeof payload.total === 'number' ? formatPrice(payload.total) : '',
    '{order_id}': payload.orderId || '',
    '{customer}': payload.customerName || '',
    '{phone}': payload.customerPhone || '',
    '{address}': payload.address || '',
    '{status}': payload.status || '',
  };

  let out = String(template || DEFAULT_WA_TEMPLATE);
  for (const [token, val] of Object.entries(replacements)) {
    out = out.split(token).join(val);
  }
  return out.trim();
}

export function buildWhatsAppOrderUrl(payload = {}, channels = getSocialChannels()) {
  const phone = channels.whatsapp.cleanPhone;
  const text = formatOrderMessage(
    { ...payload, storeName: payload.storeName || channels.storeName },
    channels.whatsapp.template
  );
  const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function buildMessengerOrderUrl(payload = {}, channels = getSocialChannels()) {
  const username = channels.messenger.username;
  const text = formatOrderMessage(
    { ...payload, storeName: payload.storeName || channels.storeName },
    channels.messenger.template
  );
  if (!username) return `https://m.me/?text=${encodeURIComponent(text)}`;
  return `https://m.me/${encodeURIComponent(username)}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppInvoiceUrl(order = {}, channels = getSocialChannels()) {
  const phone = sanitizeWhatsAppPhone(order.customer?.phone || order.phone || '');
  const items = (order.items || []).map((it) => ({
    name: it.name || it.productId || 'Item',
    color: it.color,
    size: it.size,
    qty: it.qty || 1,
    lineTotal: (Number(it.price) || 0) * (Number(it.qty) || 1),
  }));
  const msg = formatOrderMessage(
    {
      storeName: channels.storeName,
      orderId: order.id || '',
      items,
      total: Number(order.totals?.total ?? order.total ?? 0),
      status: order.status || 'Processing',
      customerName: order.customer?.name || 'Customer',
    },
    `Hi {customer}! Here is your {store} order update:\n\nOrder ID: {order_id}\nStatus: {status}\n\n{items}\n\nTotal: {total}\n\nThank you for shopping with us!`
  );
  const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(msg)}`;
}
