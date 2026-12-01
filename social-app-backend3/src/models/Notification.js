const mongoose = require('mongoose');

const NOTIFICATION_TYPES = ['follow', 'follow_request', 'follow_accept', 'like', 'comment'];

/**
 * Notification (alert) collection.
 *
 *  notification_id -> the document's _id (exposed in JSON as `notification_id`)
 *  recipient_id    -> user who receives the alert
 *  sender_id       -> user who triggered it
 *  type            -> follow | follow_request | follow_accept | like | comment
 *  target_id       -> the thing the alert is about:
 *                       follow / follow_request / follow_accept -> the sender's user id (open their profile)
 *                       like / comment                          -> the post id
 *  target_type     -> 'User' | 'Post'  (tells the client / populate what target_id points to)
 *  is_read         -> false until the recipient opens it
 *  created_at      -> creation time (no updated_at)
 */
const notificationSchema = new mongoose.Schema(
  {
    recipient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sender_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    target_id: { type: mongoose.Schema.Types.ObjectId, required: true, refPath: 'target_type' },
    target_type: { type: String, enum: ['User', 'Post'], required: true },
    is_read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

// inbox list (newest first) + unread filter / unread counter
notificationSchema.index({ recipient_id: 1, created_at: -1 });
notificationSchema.index({ recipient_id: 1, is_read: 1, created_at: -1 });
// cleanup when a post / user is deleted
notificationSchema.index({ target_id: 1 });
notificationSchema.index({ sender_id: 1 });

notificationSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.notification_id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Notification', notificationSchema);
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
