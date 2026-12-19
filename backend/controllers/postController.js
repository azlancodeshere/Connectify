const mongoose = require('mongoose');
const Post = require('../models/Post');
const User = require('../models/User');

const MAX_IMAGE_CHARS = 6 * 1024 * 1024; 
const ALLOWED_DATA_IMAGE_PREFIX =
  /^data:image\/(png|jpe?g|gif|webp|avif|bmp|heic|heif|tiff|x-icon|vnd\.microsoft\.icon);base64,/i;

function isValidImage(value) {
  if (/^https?:\/\/\S+$/i.test(value)) return true;
  if (ALLOWED_DATA_IMAGE_PREFIX.test(value)) {
    const commaIdx = value.indexOf(',');
    return commaIdx > 0 && commaIdx < value.length - 1;
  }
  return false;
}

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

async function currentUser(req) {
  if (!req.user?.id || !isValidId(req.user.id)) return null;
  return User.findById(req.user.id).select('username avatarColor');
}




function formatPostDoc(doc) {
  return {
    id: doc._id.toString(),
    author: doc.author ? doc.author.toString() : '',
    authorName: doc.authorName,
    authorAvatarColor: doc.authorAvatarColor || '#2563eb',
    text: doc.text || '',
    image: doc.image || '',
    likes: Array.isArray(doc.likes) ? doc.likes : [],
    comments: Array.isArray(doc.comments) ? doc.comments : [],
    likeCount: Array.isArray(doc.likes) ? doc.likes.length : 0,
    commentCount: Array.isArray(doc.comments) ? doc.comments.length : 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}




async function computeFeedStats(user) {
  const globalStages = [
    {
      $project: {
        author: 1,
        likeCount: { $size: { $ifNull: ['$likes', []] } },
        commentCount: { $size: { $ifNull: ['$comments', []] } },
      },
    },
    {
      $facet: {
        global: [
          {
            $group: {
              _id: null,
              totalPosts: { $sum: 1 },
              totalLikes: { $sum: '$likeCount' },
              totalComments: { $sum: '$commentCount' },
            },
          },
        ],
        ...(user
          ? {
              personal: [
                { $match: { author: user._id } },
                {
                  $group: {
                    _id: null,
                    userPosts: { $sum: 1 },
                    userLikesReceived: { $sum: '$likeCount' },
                  },
                },
              ],
            }
          : {}),
      },
    },
  ];

  const [result] = await Post.aggregate(globalStages);
  const globalAgg = result?.global?.[0];
  const personalAgg = result?.personal?.[0];

  return {
    totalPosts: globalAgg?.totalPosts || 0,
    totalLikes: globalAgg?.totalLikes || 0,
    totalComments: globalAgg?.totalComments || 0,
    userPosts: personalAgg?.userPosts || 0,
    userLikesReceived: personalAgg?.userLikesReceived || 0,
  };
}





async function createPost(req, res) {
  try {
    const user = await currentUser(req);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const text = String(req.body?.text || '').trim();
    const image = String(req.body?.image || '').trim();

    if (!text && !image) {
      return res.status(400).json({
        success: false,
        message: 'Add some text or an image before posting',
      });
    }
    if (text.length > 5000) {
      return res.status(400).json({
        success: false,
        message: 'Post text is too long (max 5000 characters)',
      });
    }
    if (image) {
      if (image.length > MAX_IMAGE_CHARS) {
        return res.status(413).json({
          success: false,
          message: 'Image is too large — please keep it under 4 MB',
        });
      }
      if (!isValidImage(image)) {
        return res.status(400).json({
          success: false,
          message: 'Unsupported image format. Please use PNG, JPG, GIF, WebP, AVIF, BMP, or an http(s) URL.',
        });
      }
    }

    const post = await Post.create({
      author: user._id,
      authorName: user.username,
      authorAvatarColor: user.avatarColor,
      text,
      image,
    });

    return res.status(201).json({
      success: true,
      message: 'Post published successfully',
      data: { post },
    });
  } catch (err) {
    console.error('createPost error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while creating post',
    });
  }
}









async function getFeed(req, res) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 6, 1), 50);
    const skip = (page - 1) * limit;
    const filter = String(req.query.filter || 'all').toLowerCase();
    const sort = String(req.query.sort || 'latest').toLowerCase();
    const search = String(req.query.search || '').trim();

    const user = req.user ? await currentUser(req) : null;
    const query = {};

    if (filter === 'mine') {
      if (!user) {
        return res.status(401).json({ success: false, message: 'Log in to view your posts' });
      }
      query.author = user._id;
    } else if (filter === 'liked') {
      if (!user) {
        return res.status(401).json({ success: false, message: 'Log in to view liked posts' });
      }
      query.likes = user.username;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ text: regex }, { authorName: regex }];
    }

    let postsPromise;
    if (sort === 'popular') {
      postsPromise = Post.aggregate([
        { $match: query },
        { $addFields: { _likeCount: { $size: { $ifNull: ['$likes', []] } } } },
        { $sort: { _likeCount: -1, createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
      ]).then((docs) => docs.map(formatPostDoc));
    } else {
      postsPromise = Post.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .then((docs) => docs.map(formatPostDoc));
    }

    // Only compute aggregate stats on page 1 so loading more pages stays lightweight.
    const [posts, total, stats] = await Promise.all([
      postsPromise,
      Post.countDocuments(query),
      page === 1 ? computeFeedStats(user) : Promise.resolve(undefined),
    ]);

    return res.json({
      success: true,
      data: {
        posts,
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
        hasMore: page * limit < total,
        ...(stats ? { stats } : {}),
      },
    });
  } catch (err) {
    console.error('getFeed error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while loading feed',
    });
  }
}





async function getPostById(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }
    return res.json({ success: true, data: { post } });
  } catch (err) {
    console.error('getPostById error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}






async function toggleLike(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }
    const user = await currentUser(req);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const exists = await Post.exists({ _id: req.params.id });
    if (!exists) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    
    const pulled = await Post.findOneAndUpdate(
      { _id: req.params.id, likes: user.username },
      { $pull: { likes: user.username } },
      { returnDocument: 'after' }
    );

    if (pulled) {
      return res.json({
        success: true,
        data: { post: pulled, liked: false, likeCount: pulled.likes.length },
      });
    }

    const added = await Post.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { likes: user.username } },
      { returnDocument: 'after' }
    );

    return res.json({
      success: true,
      data: { post: added, liked: true, likeCount: added.likes.length },
    });
  } catch (err) {
    console.error('toggleLike error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while updating like',
    });
  }
}





async function addComment(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }
    const user = await currentUser(req);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const text = String(req.body?.text || '').trim();
    if (!text) {
      return res.status(400).json({ success: false, message: 'Comment cannot be empty' });
    }
    if (text.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Comment is too long (max 1000 characters)',
      });
    }

    const post = await Post.findByIdAndUpdate(
      req.params.id,
      {
        $push: {
          comments: {
            user: user.username,
            userAvatarColor: user.avatarColor,
            text,
            createdAt: new Date(),
          },
        },
      },
      { returnDocument: 'after', runValidators: true }
    );

    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    return res.status(201).json({
      success: true,
      message: 'Comment added',
      data: { post, commentCount: post.comments.length },
    });
  } catch (err) {
    console.error('addComment error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while adding comment',
    });
  }
}





async function deleteComment(req, res) {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.commentId)) {
      return res.status(400).json({ success: false, message: 'Invalid post or comment ID' });
    }
    const user = await currentUser(req);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const comment = post.comments.id(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: 'Comment not found' });
    }

    const isCommentOwner = comment.user === user.username;
    const isPostOwner = post.author.toString() === user._id.toString();
    if (!isCommentOwner && !isPostOwner) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own comments',
      });
    }

    comment.deleteOne();
    await post.save();

    return res.json({
      success: true,
      message: 'Comment deleted',
      data: { post, commentCount: post.comments.length },
    });
  } catch (err) {
    console.error('deleteComment error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while deleting comment',
    });
  }
}





async function deletePost(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    if (post.author.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own posts',
      });
    }

    await post.deleteOne();
    return res.json({
      success: true,
      message: 'Post deleted',
      data: { id: post.id },
    });
  } catch (err) {
    console.error('deletePost error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while deleting post',
    });
  }
}

module.exports = {
  createPost,
  getFeed,
  getPostById,
  toggleLike,
  addComment,
  deleteComment,
  deletePost,
};
