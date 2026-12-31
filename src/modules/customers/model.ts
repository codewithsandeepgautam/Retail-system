import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const customerSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    nameNormalized: { type: String, required: true, trim: true, lowercase: true, maxlength: 140 },
    contactName: { type: String, trim: true, default: "", maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 180 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    state: { type: String, required: true, trim: true, maxlength: 80 },
    gstin: { type: String, trim: true, uppercase: true, default: "", maxlength: 20 },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true, collection: "customers" },
);

customerSchema.index({ tenantId: 1, nameNormalized: 1, _id: 1 });
customerSchema.index({ tenantId: 1, email: 1 });

export type CustomerDoc = InferSchemaType<typeof customerSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Customer: Model<CustomerDoc> =
  (mongoose.models.Customer as Model<CustomerDoc> | undefined) ??
  mongoose.model<CustomerDoc>("Customer", customerSchema);
