const Post = require('../models/Post');
const Like = require('../models/Like');
const Comment = require('../models/Comment');
const User = require('../models/User');
const Follow = require('../models/Follow');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ensureCanView } = require('../services/follow.service');
const { notify, removeNotifications } = require('../services/notification.service');
const { getVisiblePost, decoratePosts, deletePostCascade } = require('../services/post.service');

const paginate = (page, limit, total) => ({ page, limit, total, pages: Math.ceil(total / limit) });
const AUTHOR_FIELDS = 'username name avatar isPrivate';

// ---------- posts ----------
exports.createPost = asyncHandler(async (req, res) => {
  const post = await Post.create({ author: req.user._id, ...req.body });
  const [data] = await decoratePosts([post], req.user._id);
  res.status(201).json({ success: true, data: { post: data } });
});

exports.getPost = asyncHandler(async (req, res) => {
  const post = await getVisiblePost(req.user._id, req.params.postId);
  const [data] = await decoratePosts([post], req.user._id);
  res.json({ success: true, data: { post: data } });
});

exports.deletePost = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.postId).select('author');
  if (!post) throw new ApiError(404, 'Post not found');
  if (String(post.author) !== String(req.user._id)) throw new ApiError(403, 'You can only delete your own posts');
  await deletePostCascade(post._id);
  res.json({ success: true, message: 'Post deleted' });
});

// ---------- feed & profile posts ----------
// Feed = my posts + posts of everyone I follow (accepted), newest first
exports.getFeed = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const following = await Follow.find({ follower: req.user._id, status: 'accepted' }).select('following').lean();
  const filter = { author: { $in: [req.user._id, ...following.map((f) => f.following)] } };

  const [posts, total] = await Promise.all([
    Post.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Post.countDocuments(filter),
  ]);
  res.json({ success: true, data: await decoratePosts(posts, req.user._id), pagination: paginate(page, limit, total) });
});

exports.getUserPosts = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const target = await User.findById(req.params.id).select('isPrivate');
  if (!target) throw new ApiError(404, 'User not found');
  await ensureCanView(req.user._id, target);

  const filter = { author: target._id };
  const [posts, total] = await Promise.all([
    Post.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Post.countDocuments(filter),
  ]);
  res.json({ success: true, data: await decoratePosts(posts, req.user._id), pagination: paginate(page, limit, total) });
});

// ---------- likes ----------
exports.likePost = asyncHandler(async (req, res) => {
  const post = await getVisiblePost(req.user._id, req.params.postId);
  try {
    await Like.create({ user: req.user._id, post: post._id });
  } catch (e) {
    if (e.code === 11000) throw new ApiError(409, 'You already liked this post');
    throw e;
  }
  const updated = await Post.findByIdAndUpdate(post._id, { $inc: { likesCount: 1 } }, { new: true }).select('likesCount');
  await notify({ recipient: post.author, sender: req.user._id, type: 'like', target: post._id, targetType: 'Post' });
  res.status(201).json({ success: true, data: { likesCount: updated.likesCount, likedByMe: true } });
});

exports.unlikePost = asyncHandler(async (req, res) => {
  const removed = await Like.findOneAndDelete({ user: req.user._id, post: req.params.postId });
  if (!removed) throw new ApiError(404, 'You have not liked this post');
  const updated = await Post.findByIdAndUpdate(req.params.postId, { $inc: { likesCount: -1 } }, { new: true }).select('likesCount');
  await removeNotifications({ sender_id: req.user._id, type: 'like', target_id: req.params.postId });
  res.json({ success: true, data: { likesCount: Math.max(updated ? updated.likesCount : 0, 0), likedByMe: false } });
});

// ---------- comments ----------
exports.addComment = asyncHandler(async (req, res) => {
  const post = await getVisiblePost(req.user._id, req.params.postId);
  const comment = await Comment.create({ post: post._id, author: req.user._id, content: req.body.content });
  await Post.updateOne({ _id: post._id }, { $inc: { commentsCount: 1 } });
  await notify({ recipient: post.author, sender: req.user._id, type: 'comment', target: post._id, targetType: 'Post' });
  const author = await User.findById(req.user._id).select(AUTHOR_FIELDS).lean();
  res.status(201).json({ success: true, data: { comment: { ...comment.toJSON(), author } } });
});

exports.getComments = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  await getVisiblePost(req.user._id, req.params.postId);
  const filter = { post: req.params.postId };
  const [rows, total] = await Promise.all([
    Comment.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('author', AUTHOR_FIELDS),
    Comment.countDocuments(filter),
  ]);
  res.json({ success: true, data: rows.filter((c) => c.author), pagination: paginate(page, limit, total) });
});

// Comment author or post owner can delete a comment
exports.deleteComment = asyncHandler(async (req, res) => {
  const { postId, commentId } = req.params;
  const [post, comment] = await Promise.all([
    Post.findById(postId).select('author'),
    Comment.findOne({ _id: commentId, post: postId }),
  ]);
  if (!post || !comment) throw new ApiError(404, 'Comment not found');
  const me = String(req.user._id);
  if (String(comment.author) !== me && String(post.author) !== me) {
    throw new ApiError(403, 'You cannot delete this comment');
  }
  await comment.deleteOne();
  await Post.updateOne({ _id: postId }, { $inc: { commentsCount: -1 } });
  res.json({ success: true, message: 'Comment deleted' });
});
