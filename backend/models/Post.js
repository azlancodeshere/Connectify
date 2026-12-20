const mongoose = require('mongoose');






/**
 * Embedded comment sub-document: stores the commenter's username (denormalized
 * for fast reads) plus their avatar color, text, and timestamp.
 */
const commentSchema = new mongoose.Schema(
  {
    user: { type: String, required: true, trim: true },
    userAvatarColor: { type: String, default: '#2563eb' },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);






/**
 * Post schema (`posts` collection).
 * Author name/avatar and likes/comments are denormalized so the feed can be
 * served with a single query (no joins, no extra lookups per card).
 */
const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: { type: String, required: true, trim: true },
    authorAvatarColor: { type: String, default: '#2563eb' },
    text: { type: String, default: '', trim: true, maxlength: 5000 },
    image: { type: String, default: '' },
    likes: { type: [String], default: [] }, 
    comments: { type: [commentSchema], default: [] },
  },
  { timestamps: true }
);


// Speeds up the default "latest first" feed and the author's "My Posts" filter.
postSchema.index({ createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });

// Serialize a friendly JSON shape: string id, counts, and no internal fields.
postSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = ret._id.toString();
    ret.likeCount = Array.isArray(ret.likes) ? ret.likes.length : 0;
    ret.commentCount = Array.isArray(ret.comments) ? ret.comments.length : 0;
    if (ret.author && typeof ret.author === 'object' && ret.author.toString) {
      ret.author = ret.author.toString();
    }
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Post', postSchema);
