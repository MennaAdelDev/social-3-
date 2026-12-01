const { z } = require('zod');
const { objectId, pagination } = require('./common');

exports.createPost = z
  .object({
    content: z.string().trim().max(2000).default(''),
    images: z.array(z.string().trim().url().max(500)).max(4).default([]),
  })
  .refine((o) => o.content.length > 0 || o.images.length > 0, 'Post must have text or at least one image');

exports.postIdParam = z.object({ postId: objectId });
exports.commentParams = z.object({ postId: objectId, commentId: objectId });
exports.userIdParam = z.object({ id: objectId });
exports.createComment = z.object({ content: z.string().trim().min(1).max(500) });
exports.pagination = pagination;
