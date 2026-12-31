import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const rateLimitBucketSchema = new Schema(
  {
    key: { type: String, required: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false, collection: "rateLimitBuckets" },
);

rateLimitBucketSchema.index({ key: 1 }, { unique: true });
rateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitBucketDoc = InferSchemaType<typeof rateLimitBucketSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const RateLimitBucket: Model<RateLimitBucketDoc> =
  (mongoose.models.RateLimitBucket as Model<RateLimitBucketDoc> | undefined) ??
  mongoose.model<RateLimitBucketDoc>("RateLimitBucket", rateLimitBucketSchema);
