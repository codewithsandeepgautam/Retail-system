import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const warehouseSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    state: { type: String, required: true, trim: true, maxlength: 80 },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true, collection: "warehouses" },
);

warehouseSchema.index({ tenantId: 1, code: 1 }, { unique: true });
warehouseSchema.index({ tenantId: 1, active: 1 });

export type WarehouseDoc = InferSchemaType<typeof warehouseSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Warehouse: Model<WarehouseDoc> =
  (mongoose.models.Warehouse as Model<WarehouseDoc> | undefined) ??
  mongoose.model<WarehouseDoc>("Warehouse", warehouseSchema);
