import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { STOCK_MOVEMENT_ACTIONS } from "@/types/domain";

const stockMovementSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    inventoryId: { type: Schema.Types.ObjectId, ref: "Inventory", required: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: "Warehouse", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    action: { type: String, enum: STOCK_MOVEMENT_ACTIONS, required: true },
    quantity: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v > 0,
        message: "quantity must be a positive safe integer",
      },
    },
    deltaOnHand: { type: Number, required: true },
    deltaReserved: { type: Number, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false, collection: "stockMovements" },
);

stockMovementSchema.index({ tenantId: 1, warehouseId: 1, productId: 1, createdAt: -1 });
stockMovementSchema.index({ tenantId: 1, createdAt: -1 });
stockMovementSchema.index({ tenantId: 1, orderId: 1 });

export type StockMovementDoc = InferSchemaType<typeof stockMovementSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const StockMovement: Model<StockMovementDoc> =
  (mongoose.models.StockMovement as Model<StockMovementDoc> | undefined) ??
  mongoose.model<StockMovementDoc>("StockMovement", stockMovementSchema);
