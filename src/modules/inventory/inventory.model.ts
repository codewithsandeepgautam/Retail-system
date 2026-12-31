import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Invariant: 0 <= reserved <= onHand.
 * `available` (onHand - reserved) is intentionally derived at query time rather
 * than stored separately so conditional MongoDB updates stay atomic.
 */
const inventorySchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: "Warehouse", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    onHand: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: "onHand must be a non-negative safe integer",
      },
    },
    reserved: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: "reserved must be a non-negative safe integer",
      },
    },
  },
  { timestamps: true, collection: "inventories" },
);

inventorySchema.index({ tenantId: 1, warehouseId: 1, productId: 1 }, { unique: true });
inventorySchema.index({ tenantId: 1, productId: 1 });
inventorySchema.index({ tenantId: 1, warehouseId: 1 });

export type InventoryDoc = InferSchemaType<typeof inventorySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Inventory: Model<InventoryDoc> =
  (mongoose.models.Inventory as Model<InventoryDoc> | undefined) ??
  mongoose.model<InventoryDoc>("Inventory", inventorySchema);
