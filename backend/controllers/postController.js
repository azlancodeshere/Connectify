const mongoose = require('mongoose');
const Post = require('../models/Post');
const User = require('../models/User');

const MAX_IMAGE_CHARS = 6 * 1024 * 1024;
const ALLOWED_DATA_IMAGE_PREFIX =
  /^data:image\/(png|jpe?g|gif|webp|avif|bmp|heic|heif|tiff|x-icon|vnd\.microsoft\.icon);base64,/i;
const DATA_IMAGE_MARKER = '__DATA_IMAGE__';

// Fast MongoDB projection: replaces large base64 blobs with a tiny marker so
// Atlas never sends megabytes of image data on feed/like/comment queries.
const FEED_PROJECTION = {
  author: 1,
  authorName: 1,
  authorAvatarColor: 1,
  text: 1,
  image: {
    $cond: [
      { $regexMatch: { input: { $ifNull: ['$image', ''] }, regex: '^data:image/' } },
      DATA_IMAGE_MARKER,
      { $ifNull: ['$image', ''] },
    ],
  },
  likes: 1,
  comments: 1,
  createdAt: 1,
  updatedAt: 1,
};

// Lightweight in-memory caches (cleared automatically on any write).
const USER_CACHE_TTL_MS = 5 * 60 * 1000;
const FEED_CACHE_TTL_MS = 15 * 1000;
const MAX_IMAGE_CACHE_ITEMS = 30;

const userCache = new Map(); // userId -> { data, expiresAt }
const feedCache = new Map(); // cacheKey -> { data, expiresAt }
const imageCache = new Map(); // postId -> { mime, buffer }

/** Clears the in-memory feed cache — called after every write (post/like/comment). */
function invalidateFeedCache() {
  feedCache.clear();
}

/**
 * Stores a decoded image buffer in the LRU image cache (evicts oldest when full).
 * @param {string} postId
 * @param {string} mime - e.g. "image/webp"
 * @param {Buffer} buffer
 */
function cacheImage(postId, mime, buffer) {
  if (imageCache.size >= MAX_IMAGE_CACHE_ITEMS) {
    const oldestKey = imageCache.keys().next().value;
    imageCache.delete(oldestKey);
  }
  imageCache.set(postId, { mime, buffer });
}

/**
 * Validates a post image reference: either an http(s) URL or a base64 data URL.
 * @param {string} value
 * @returns {boolean}
 */
function isValidImage(value) {
  if (/^https?:\/\/\S+$/i.test(value)) return true;
  if (ALLOWED_DATA_IMAGE_PREFIX.test(value)) {
    const commaIdx = value.indexOf(',');
    return commaIdx > 0 && commaIdx < value.length - 1;
  }
  return false;
}

/** Escapes regex metacharacters so user input can be safely embedded in a RegExp. */
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Checks whether a value is a valid MongoDB ObjectId string. */
const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Decodes a base64 data URL into its MIME type and raw bytes.
 * @param {string} dataUrl - e.g. "data:image/png;base64,iVBOR..."
 * @returns {{ mime: string, buffer: Buffer }|null} null when malformed.
 */
function parseDataImage(dataUrl) {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx <= 0) return null;
  const header = dataUrl.slice(0, commaIdx);
  const mimeMatch = header.match(/^data:(image\/[a-z0-9.+-]+);base64$/i);
  if (!mimeMatch) return null;
  const buffer = Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
  return { mime: mimeMatch[1].toLowerCase(), buffer };
}

/**
 * Resolves the requesting user (id + display fields), served from a short-lived
 * cache to avoid a DB round-trip on every authenticated request.
 * @param {import('express').Request} req - Must carry `req.user.id` (set by auth middleware).
 * @returns {Promise<{ _id: object, username: string, avatarColor: string }|null>}
 */
async function currentUser(req) {
  const id = req.user?.id;
  if (!id || !isValidId(id)) return null;

  const cached = userCache.get(id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const user = await User.findById(id).select('username avatarColor').lean();
  if (user) {
    userCache.set(id, { data: user, expiresAt: Date.now() + USER_CACHE_TTL_MS });
  }
  return user;
}

/**
 * Converts a post's raw image field into what the API returns:
 * base64 blobs become a streamable `/posts/:id/image` URL, http(s) URLs pass through.
 * @param {string} rawImage
 * @param {string} id - Post id (used to build the image endpoint URL).
 * @param {Date|string} createdAt - Cache-busting version query.
 * @returns {string}
 */
function formatImageRef(rawImage, id, createdAt) {
  if (!rawImage) return '';
  if (rawImage === DATA_IMAGE_MARKER || rawImage.startsWith('data:image/')) {
    const version = createdAt ? new Date(createdAt).getTime() : 1;
    return `/posts/${id}/image?v=${version}`;
  }
  return rawImage;
}

/**
 * Normalizes a post document into the JSON shape returned by the API,
 * adding derived `likeCount`/`commentCount` and a safe image reference.
 * @param {Record<string, any>} doc - Lean/aggregated post document.
 * @returns {Record<string, any>}
 */
function formatPostDoc(doc) {
  const id = doc._id.toString();
  const likes = Array.isArray(doc.likes) ? doc.likes : [];
  const comments = Array.isArray(doc.comments) ? doc.comments : [];
  return {
    id,
    author: doc.author ? doc.author.toString() : '',
    authorName: doc.authorName,
    authorAvatarColor: doc.authorAvatarColor || '#2563eb',
    text: doc.text || '',
    image: formatImageRef(doc.image, id, doc.createdAt),
    likes,
    comments,
    likeCount: likes.length,
    commentCount: comments.length,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Convenience wrapper around formatPostDoc for Mongoose documents.
 * @param {import('mongoose').Document|Record<string, any>} post
 * @returns {Record<string, any>}
 */
function formatPostSummary(post) {
  const raw = post.toObject ? post.toObject() : post;
  return formatPostDoc(raw);
}

/**
 * Aggregates community + personal stats in a single database round-trip:
 * totals for all posts, plus the signed-in user's posts/likes received.
 * @param {{ _id: object }|null} user - Authenticated user, or null for guests.
 * @returns {Promise<{ totalPosts: number, totalLikes: number, totalComments: number, userPosts: number, userLikesReceived: number }>}
 */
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

/**
 * POST /api/posts
 * Creates a post with text, image, or both (at least one required).
 */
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

    // Warm the image cache immediately so the author sees zero extra DB lookup.
    if (image.startsWith('data:image/')) {
      const parsed = parseDataImage(image);
      if (parsed) cacheImage(post._id.toString(), parsed.mime, parsed.buffer);
    }

    invalidateFeedCache();

    return res.status(201).json({
      success: true,
      message: 'Post published successfully',
      data: { post: formatPostSummary(post) },
    });
  } catch (err) {
    console.error('createPost error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while creating post',
    });
  }
}

/**
 * GET /api/posts
 * Fast paginated feed: returns lightweight post JSON (cacheable image URLs)
 * and serves hot page-1 requests from memory (invalidated on every write).
 */
async function getFeed(req, res) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 6, 1), 50);
    const skip = (page - 1) * limit;
    const filter = String(req.query.filter || 'all').toLowerCase();
    const sort = String(req.query.sort || 'latest').toLowerCase();
    const search = String(req.query.search || '').trim();

    const cacheKey = `${req.user?.id || 'guest'}|${filter}|${sort}|${page}|${limit}`;
    if (!search) {
      const cached = feedCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return res.json({ success: true, data: cached.data });
      }
    }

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

    const sortStage =
      sort === 'popular'
        ? [{ $addFields: { _likeCount: { $size: { $ifNull: ['$likes', []] } } } }, { $sort: { _likeCount: -1, createdAt: -1 } }]
        : [{ $sort: { createdAt: -1 } }];

    const postsPromise = Post.aggregate([
      { $match: query },
      ...sortStage,
      { $skip: skip },
      { $limit: limit },
      { $project: FEED_PROJECTION },
    ]).then((docs) => docs.map(formatPostDoc));

    const [posts, total, stats] = await Promise.all([
      postsPromise,
      Post.countDocuments(query),
      page === 1 ? computeFeedStats(user) : Promise.resolve(undefined),
    ]);

    const data = {
      posts,
      page,
      limit,
      total,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      hasMore: page * limit < total,
      ...(stats ? { stats } : {}),
    };

    if (!search) {
      feedCache.set(cacheKey, { data, expiresAt: Date.now() + FEED_CACHE_TTL_MS });
    }

    return res.json({ success: true, data });
  } catch (err) {
    console.error('getFeed error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while loading feed',
    });
  }
}

/**
 * GET /api/posts/:id/image
 * Streams a post's stored image with immutable browser caching headers.
 */
async function getPostImage(req, res) {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }

    const etag = `"post-img-${id}"`;
    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }

    let entry = imageCache.get(id);
    if (!entry) {
      const post = await Post.findById(id).select('image').lean();
      if (!post || !post.image) {
        return res.status(404).json({ success: false, message: 'Image not found' });
      }
      if (/^https?:\/\//i.test(post.image)) {
        return res.redirect(302, post.image);
      }
      const parsed = parseDataImage(post.image);
      if (!parsed) {
        return res.status(404).json({ success: false, message: 'Invalid image data' });
      }
      entry = parsed;
      cacheImage(id, entry.mime, entry.buffer);
    }

    res.setHeader('Content-Type', entry.mime);
    res.setHeader('Content-Length', entry.buffer.length);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', etag);
    return res.end(entry.buffer);
  } catch (err) {
    console.error('getPostImage error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error while loading image' });
  }
}

/**
 * GET /api/posts/:id
 * Fetches a single post by id using the lightweight feed projection.
 */
async function getPostById(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }
    const [doc] = await Post.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(req.params.id) } },
      { $project: FEED_PROJECTION },
    ]);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }
    return res.json({ success: true, data: { post: formatPostDoc(doc) } });
  } catch (err) {
    console.error('getPostById error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

/**
 * POST /api/posts/:id/like
 * Atomically toggles like without transferring the full base64 image.
 */
async function toggleLike(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }
    const user = await currentUser(req);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const pulled = await Post.findOneAndUpdate(
      { _id: req.params.id, likes: user.username },
      { $pull: { likes: user.username } },
      { returnDocument: 'after', projection: FEED_PROJECTION }
    ).lean();

    if (pulled) {
      invalidateFeedCache();
      const post = formatPostDoc(pulled);
      return res.json({
        success: true,
        data: { post, liked: false, likeCount: post.likeCount },
      });
    }

    const added = await Post.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { likes: user.username } },
      { returnDocument: 'after', projection: FEED_PROJECTION }
    ).lean();

    if (!added) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    invalidateFeedCache();
    const post = formatPostDoc(added);
    return res.json({
      success: true,
      data: { post, liked: true, likeCount: post.likeCount },
    });
  } catch (err) {
    console.error('toggleLike error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while updating like',
    });
  }
}

/**
 * POST /api/posts/:id/comment
 * Appends a comment without transferring the full base64 image back.
 */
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

    const updated = await Post.findByIdAndUpdate(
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
      { returnDocument: 'after', runValidators: true, projection: FEED_PROJECTION }
    ).lean();

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    invalidateFeedCache();
    const post = formatPostDoc(updated);
    return res.status(201).json({
      success: true,
      message: 'Comment added',
      data: { post, commentCount: post.commentCount },
    });
  } catch (err) {
    console.error('addComment error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while adding comment',
    });
  }
}

/**
 * DELETE /api/posts/:id/comment/:commentId
 * Removes a comment; allowed for the comment author or the post owner.
 */
async function deleteComment(req, res) {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.commentId)) {
      return res.status(400).json({ success: false, message: 'Invalid post or comment ID' });
    }
    const user = await currentUser(req);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const post = await Post.findById(req.params.id).select('author comments');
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

    const updated = await Post.findByIdAndUpdate(
      req.params.id,
      { $pull: { comments: { _id: req.params.commentId } } },
      { returnDocument: 'after', projection: FEED_PROJECTION }
    ).lean();

    invalidateFeedCache();
    const formatted = formatPostDoc(updated);
    return res.json({
      success: true,
      message: 'Comment deleted',
      data: { post: formatted, commentCount: formatted.commentCount },
    });
  } catch (err) {
    console.error('deleteComment error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Server error while deleting comment',
    });
  }
}

/**
 * DELETE /api/posts/:id
 * Deletes a post; only the author may delete it. Also evicts its cached image.
 */
async function deletePost(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID' });
    }
    const post = await Post.findById(req.params.id).select('author');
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
    imageCache.delete(req.params.id);
    invalidateFeedCache();

    return res.json({
      success: true,
      message: 'Post deleted',
      data: { id: post._id.toString() },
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
  getPostImage,
  getPostById,
  toggleLike,
  addComment,
  deleteComment,
  deletePost,
};
