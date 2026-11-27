const mongoose = require('mongoose');

/** Controlled vocabularies — the single source of truth for both tiers. */
const CATEGORIES = [
  { value: 'electronics', label: 'Electronics' },
  { value: 'keys', label: 'Keys' },
  { value: 'id-cards', label: 'ID cards' },
  { value: 'bags', label: 'Bags & backpacks' },
  { value: 'clothing', label: 'Clothing' },
  { value: 'books', label: 'Books & notes' },
  { value: 'accessories', label: 'Accessories' },
  { value: 'other', label: 'Other' },
];

const LOCATIONS = [
  { value: 'library', label: 'Central Library' },
  { value: 'lecture-hall', label: 'Lecture halls' },
  { value: 'canteen', label: 'Canteen & food court' },
  { value: 'sports-complex', label: 'Sports complex' },
  { value: 'hostel', label: 'Hostel blocks' },
  { value: 'labs', label: 'Computer labs' },
  { value: 'admin-block', label: 'Administrative block' },
  { value: 'transport', label: 'Bus bay & transport' },
  { value: 'parking', label: 'Parking areas' },
  { value: 'other', label: 'Elsewhere on campus' },
];

const STATUSES = ['pending', 'active', 'claimed', 'recovered', 'rejected', 'expired'];

const itemSchema = new mongoose.Schema(
  {
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['lost', 'found'],
      required: [true, 'Choose whether the item was lost or found.'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'A short title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [90, 'Title must be 90 characters or fewer.'],
    },
    description: {
      type: String,
      required: [true, 'A description is required.'],
      trim: true,
      minlength: [20, 'Description must be at least 20 characters.'],
      maxlength: [1000, 'Description must be 1000 characters or fewer.'],
    },
    /** Never returned by public endpoints; used to verify an ownership claim. */
    privateDetails: {
      type: String,
      trim: true,
      maxlength: 500,
      select: false,
      default: '',
    },
    category: {
      type: String,
      enum: CATEGORIES.map((c) => c.value),
      required: [true, 'Choose a category.'],
      index: true,
    },
    location: {
      type: String,
      enum: LOCATIONS.map((l) => l.value),
      required: [true, 'Choose a campus location.'],
    },
    eventDate: {
      type: Date,
      required: [true, 'Choose the date the item was lost or found.'],
      index: true,
    },
    image: { type: String, default: '' },
    status: {
      type: String,
      enum: STATUSES,
      default: 'active',
      index: true,
    },
    contactPreference: {
      type: String,
      enum: ['in-app', 'email'],
      default: 'in-app',
    },
    views: { type: Number, default: 0 },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

itemSchema.index({ title: 'text', description: 'text' });
itemSchema.index({ category: 1, type: 1, status: 1 });
itemSchema.index({ createdAt: -1 });

/** Public projection helper: strips private fields and ids the UI never needs. */
itemSchema.methods.toPublic = function toPublic() {
  const reporter = this.populated('reporter') ? this.reporter : null;
  return {
    _id: this._id,
    type: this.type,
    title: this.title,
    description: this.description,
    category: this.category,
    location: this.location,
    eventDate: this.eventDate,
    image: this.image,
    status: this.status,
    contactPreference: this.contactPreference,
    views: this.views,
    resolvedAt: this.resolvedAt,
    createdAt: this.createdAt,
    reporter: reporter ? { _id: reporter._id, name: reporter.name } : this.reporter,
  };
};

module.exports = mongoose.model('Item', itemSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.LOCATIONS = LOCATIONS;
module.exports.STATUSES = STATUSES;
