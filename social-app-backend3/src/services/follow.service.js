const User = require('../models/User');
const Follow = require('../models/Follow');
const ApiError = require('../utils/ApiError');

// Relationship between the logged-in user and another user
async function relationship(meId, otherId) {
  if (String(meId) === String(otherId)) return { isSelf: true };
  const rows = await Follow.find({
    $or: [{ follower: meId, following: otherId }, { follower: otherId, following: meId }],
  });
  const out = { isSelf: false, isFollowing: false, isRequested: false, followsYou: false };
  rows.forEach((r) => {
    if (String(r.follower) === String(meId)) {
      if (r.status === 'accepted') out.isFollowing = true;
      else out.isRequested = true;
    } else if (r.status === 'accepted') out.followsYou = true;
  });
  return out;
}

// Throws 403 if `target` is a private account the viewer doesn't follow
async function ensureCanView(meId, target) {
  if (String(meId) === String(target._id) || !target.isPrivate) return;
  const rel = await relationship(meId, target._id);
  if (!rel.isFollowing) throw new ApiError(403, 'This account is private');
}

const adjustCounts = (followerId, followingId, delta) =>
  Promise.all([
    User.updateOne({ _id: followerId }, { $inc: { followingCount: delta } }),
    User.updateOne({ _id: followingId }, { $inc: { followersCount: delta } }),
  ]);

module.exports = { relationship, ensureCanView, adjustCounts };
