import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const productSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 48 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    nameNormalized: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: "unitPrice must be a non-negative safe integer in paise",
      },
    },
    reorderLevel: {
      type: Number,
      required: true,
      min: 0,
      default: 10,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: "reorderLevel must be a non-negative safe integer",
      },
    },
    unit: { type: String, trim: true, default: "pcs", maxlength: 24 },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true, collection: "products" },
);

productSchema.index({ tenantId: 1, sku: 1 }, { unique: true });
productSchema.index({ tenantId: 1, nameNormalized: 1, _id: 1 });
productSchema.index({ tenantId: 1, category: 1, active: 1 });

export type ProductDoc = InferSchemaType<typeof productSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Product: Model<ProductDoc> =
  (mongoose.models.Product as Model<ProductDoc> | undefined) ??
  mongoose.model<ProductDoc>("Product", productSchema);
