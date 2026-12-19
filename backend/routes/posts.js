const express = require('express');
const {
  createPost,
  getFeed,
  getPostById,
  toggleLike,
  addComment,
  deleteComment,
  deletePost,
} = require('../controllers/postController');
const { protect, optionalAuth } = require('../middleware/auth');

const router = express.Router();


router.get('/', optionalAuth, getFeed);
router.get('/:id', getPostById);


router.post('/', protect, createPost);
router.post('/:id/like', protect, toggleLike);
router.post('/:id/comment', protect, addComment);
router.delete('/:id/comment/:commentId', protect, deleteComment);
router.delete('/:id', protect, deletePost);

module.exports = router;
