const mongoose = require('mongoose');

const claimSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
      index: true,
    },
    claimant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: [true, 'Tell the reporter why this is your item.'],
      trim: true,
      minlength: [20, 'Message must be at least 20 characters.'],
      maxlength: [600, 'Message must be 600 characters or fewer.'],
    },
    /** Private proof (serial number, engraving). Never shown publicly. */
    proof: { type: String, trim: true, maxlength: 300, default: '', select: false },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'withdrawn'],
      default: 'pending',
      index: true,
    },
    decisionNote: { type: String, trim: true, maxlength: 300, default: '' },
    decidedAt: { type: Date },
  },
  { timestamps: true }
);

/** One claim per person per item — enforced by the database, not by JS. */
claimSchema.index({ item: 1, claimant: 1 }, { unique: true });

claimSchema.methods.toPublic = function toPublic() {
  const populatedItem = this.populated('item') ? this.item : null;
  const populatedUser = this.populated('claimant') ? this.claimant : null;
  return {
    _id: this._id,
    message: this.message,
    status: this.status,
    decisionNote: this.decisionNote,
    decidedAt: this.decidedAt,
    createdAt: this.createdAt,
    item: populatedItem
      ? {
          _id: populatedItem._id,
          title: populatedItem.title,
          type: populatedItem.type,
          status: populatedItem.status,
          category: populatedItem.category,
          image: populatedItem.image,
        }
      : this.item,
    claimant: populatedUser
      ? { _id: populatedUser._id, name: populatedUser.name, email: populatedUser.email }
      : this.claimant,
  };
};

module.exports = mongoose.model('Claim', claimSchema);
