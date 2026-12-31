import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ORDER_STATUSES } from "@/types/domain";

const orderEventSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    fromStatus: { type: String, enum: [...ORDER_STATUSES, null], default: null },
    toStatus: { type: String, enum: ORDER_STATUSES, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, trim: true, default: "", maxlength: 300 },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false, collection: "orderEvents" },
);

orderEventSchema.index({ tenantId: 1, orderId: 1, createdAt: 1 });

export type OrderEventDoc = InferSchemaType<typeof orderEventSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const OrderEvent: Model<OrderEventDoc> =
  (mongoose.models.OrderEvent as Model<OrderEventDoc> | undefined) ??
  mongoose.model<OrderEventDoc>("OrderEvent", orderEventSchema);
