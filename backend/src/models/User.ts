import mongoose, { Schema, Document } from 'mongoose';

export const userRoles = ['super_admin', 'photographer', 'customer'] as const;
export type UserRole = (typeof userRoles)[number];

export interface IUser extends Document {
  email?: string;
  phoneNumber?: string;
  phoneVerified: boolean;
  mustChangePassword: boolean;
  passwordHash: string;
  fullName?: string;
  studioName?: string;
  role: UserRole;
  createdAt: Date;
}

const UserSchema: Schema = new Schema(
  {
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    phoneNumber: { type: String, unique: true, sparse: true, trim: true },
    phoneVerified: { type: Boolean, default: false },
    mustChangePassword: { type: Boolean, default: false },
    passwordHash: { type: String, required: true, select: false },
    fullName: { type: String, trim: true },
    studioName: { type: String, trim: true, maxlength: 120 },
    role: { type: String, enum: userRoles, default: 'photographer', required: true },
  },
  { timestamps: true },
);

export const User = mongoose.model<IUser>('User', UserSchema);
