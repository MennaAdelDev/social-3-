const Notification = require('../models/Notification');

// Types that must exist only once per (recipient, sender, type, target) -> upsert instead of insert
const SINGLETON_TYPES = new Set(['follow', 'follow_request', 'follow_accept', 'like']);

const log = (action) => (err) => console.error(`[notification] ${action} failed:`, err.message);

/**
 * Create a notification. Never throws: a failed alert must not break the main action
 * (following, liking, commenting...). Self-notifications are skipped.
 */
async function notify({ recipient, sender, type, target, targetType }) {
  try {
    if (String(recipient) === String(sender)) return null;
    const doc = {
      recipient_id: recipient,
      sender_id: sender,
      type,
      target_id: target,
      target_type: targetType,
    };
    if (SINGLETON_TYPES.has(type)) {
      return await Notification.findOneAndUpdate(doc, { $set: { is_read: false } }, { upsert: true, new: true });
    }
    return await Notification.create(doc);
  } catch (err) {
    log('create')(err);
    return null;
  }
}

// Remove notifications matching `filter` (e.g. after unfollow / unlike / post deletion). Never throws.
const removeNotifications = (filter) => Notification.deleteMany(filter).catch(log('delete'));

module.exports = { notify, removeNotifications };
