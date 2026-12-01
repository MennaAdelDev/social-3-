const router = require('express').Router();
const c = require('../controllers/post.controller');
const v = require('../validators/post.validators');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const { writeLimiter } = require('../middleware/rateLimit');

router.use(auth);

router.post('/', writeLimiter, validate({ body: v.createPost }), c.createPost);
router.get('/feed', validate({ query: v.pagination }), c.getFeed);
router.get('/user/:id', validate({ params: v.userIdParam, query: v.pagination }), c.getUserPosts);

router.get('/:postId', validate({ params: v.postIdParam }), c.getPost);
router.delete('/:postId', validate({ params: v.postIdParam }), c.deletePost);

router.post('/:postId/like', writeLimiter, validate({ params: v.postIdParam }), c.likePost);
router.delete('/:postId/like', validate({ params: v.postIdParam }), c.unlikePost);

router.get('/:postId/comments', validate({ params: v.postIdParam, query: v.pagination }), c.getComments);
router.post('/:postId/comments', writeLimiter, validate({ params: v.postIdParam, body: v.createComment }), c.addComment);
router.delete('/:postId/comments/:commentId', validate({ params: v.commentParams }), c.deleteComment);

module.exports = router;
