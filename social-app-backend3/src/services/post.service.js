const Post = require('../models/Post');
const Like = require('../models/Like');
const Comment = require('../models/Comment');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { ensureCanView } = require('./follow.service');
const { removeNotifications } = require('./notification.service');

const AUTHOR_FIELDS = 'username name avatar isPrivate';

// Load a post and make sure the viewer is allowed to see it (private-account rule)
async function getVisiblePost(meId, postId) {
  const post = await Post.findById(postId);
  if (!post) throw new ApiError(404, 'Post not found');
  const author = await User.findById(post.author).select('isPrivate');
  if (!author) throw new ApiError(404, 'Post not found');
  await ensureCanView(meId, author);
  return post;
}

// Attach `author` + `likedByMe` to a list of posts
async function decoratePosts(posts, meId) {
  const ids = posts.map((p) => p._id);
  const [likes, authors] = await Promise.all([
    Like.find({ user: meId, post: { $in: ids } }).select('post').lean(),
    User.find({ _id: { $in: posts.map((p) => p.author) } }).select(AUTHOR_FIELDS).lean(),
  ]);
  const liked = new Set(likes.map((l) => String(l.post)));
  const byId = new Map(authors.map((u) => [String(u._id), u]));
  return posts
    .map((p) => {
      const obj = typeof p.toObject === 'function' ? p.toObject() : p;
      const author = byId.get(String(obj.author));
      if (!author) return null;
      delete obj.__v;
      return { ...obj, author, likedByMe: liked.has(String(obj._id)) };
    })
    .filter(Boolean);
}

// Delete a post and everything attached to it
async function deletePostCascade(postId) {
  await Promise.all([
    Like.deleteMany({ post: postId }),
    Comment.deleteMany({ post: postId }),
    removeNotifications({ target_type: 'Post', target_id: postId }),
    Post.deleteOne({ _id: postId }),
  ]);
}

// Account deletion: remove the user's posts + undo the counters of their likes/comments elsewhere
async function cleanupUserContent(userId) {
  const [likes, comments, posts] = await Promise.all([
    Like.find({ user: userId }).select('post').lean(),
    Comment.find({ author: userId }).select('post').lean(),
    Post.find({ author: userId }).select('_id').lean(),
  ]);

  const ops = [
    ...likes.map((l) => ({ updateOne: { filter: { _id: l.post }, update: { $inc: { likesCount: -1 } } } })),
    ...comments.map((c) => ({ updateOne: { filter: { _id: c.post }, update: { $inc: { commentsCount: -1 } } } })),
  ];
  if (ops.length) await Post.bulkWrite(ops);

  const postIds = posts.map((p) => p._id);
  await Promise.all([
    Like.deleteMany({ $or: [{ user: userId }, { post: { $in: postIds } }] }),
    Comment.deleteMany({ $or: [{ author: userId }, { post: { $in: postIds } }] }),
    removeNotifications({ target_type: 'Post', target_id: { $in: postIds } }),
    Post.deleteMany({ author: userId }),
  ]);
}

module.exports = { getVisiblePost, decoratePosts, deletePostCascade, cleanupUserContent };
