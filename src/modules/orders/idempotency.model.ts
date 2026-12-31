import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const idempotencyKeySchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    key: { type: String, required: true, trim: true, maxlength: 128 },
    fingerprint: { type: String, required: true },
    status: {
      type: String,
      enum: ["PROCESSING", "COMPLETED"],
      default: "PROCESSING",
      required: true,
    },
    responseStatus: { type: Number, default: null },
    responseBody: { type: Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, collection: "idempotencyKeys" },
);

idempotencyKeySchema.index({ tenantId: 1, userId: 1, key: 1 }, { unique: true });

export type IdempotencyKeyDoc = InferSchemaType<typeof idempotencyKeySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const IdempotencyKey: Model<IdempotencyKeyDoc> =
  (mongoose.models.IdempotencyKey as Model<IdempotencyKeyDoc> | undefined) ??
  mongoose.model<IdempotencyKeyDoc>("IdempotencyKey", idempotencyKeySchema);
