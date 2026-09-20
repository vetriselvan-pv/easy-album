import mongoose, { Schema, Document } from 'mongoose';

export interface IWishlist extends Document {
  galleryId: mongoose.Types.ObjectId;
  photoIds: mongoose.Types.ObjectId[];
  updatedAt: Date;
}

const WishlistSchema: Schema = new Schema({
  galleryId: { type: Schema.Types.ObjectId, ref: 'Gallery', required: true, unique: true },
  photoIds: [{ type: Schema.Types.ObjectId, ref: 'Photo' }],
  updatedAt: { type: Date, default: Date.now }
});

export const Wishlist = mongoose.model<IWishlist>('Wishlist', WishlistSchema);
