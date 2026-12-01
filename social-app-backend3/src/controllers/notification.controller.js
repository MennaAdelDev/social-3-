const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const SENDER_FIELDS = 'username name avatar';
const paginate = (page, limit, total) => ({ page, limit, total, pages: Math.ceil(total / limit) });

// Shape one notification for the client (sender_id stays an id, populated user goes in `sender`)
const serialize = (n) => ({
  notification_id: n._id,
  recipient_id: n.recipient_id,
  sender_id: n.sender_id._id,
  sender: n.sender_id,
  type: n.type,
  target_id: n.target_id,
  target_type: n.target_type,
  is_read: n.is_read,
  created_at: n.created_at,
});

// GET /notifications?page=&limit=&unread=true
exports.list = asyncHandler(async (req, res) => {
  const { page, limit, unread } = req.query;
  const filter = { recipient_id: req.user._id, ...(unread && { is_read: false }) };
  const [rows, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ created_at: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('sender_id', SENDER_FIELDS)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient_id: req.user._id, is_read: false }),
  ]);
  res.json({
    success: true,
    data: rows.filter((n) => n.sender_id).map(serialize), // skip alerts whose sender was deleted
    unread_count: unreadCount,
    pagination: paginate(page, limit, total),
  });
});

// GET /notifications/unread-count  (cheap endpoint for the badge)
exports.unreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ recipient_id: req.user._id, is_read: false });
  res.json({ success: true, data: { unread_count: count } });
});

// PATCH /notifications/:id/read
exports.markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient_id: req.user._id },
    { is_read: true },
    { new: true }
  );
  if (!n) throw new ApiError(404, 'Notification not found');
  res.json({ success: true, data: { notification: n } });
});

// PATCH /notifications/read-all
exports.markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ recipient_id: req.user._id, is_read: false }, { is_read: true });
  res.json({ success: true, data: { updated: result.modifiedCount } });
});

// DELETE /notifications/:id
exports.remove = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndDelete({ _id: req.params.id, recipient_id: req.user._id });
  if (!n) throw new ApiError(404, 'Notification not found');
  res.json({ success: true, message: 'Notification deleted' });
});
