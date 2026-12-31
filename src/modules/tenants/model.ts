import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    status: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED"],
      default: "ACTIVE",
      required: true,
    },
  },
  { timestamps: true, collection: "companies" },
);

companySchema.index({ slug: 1 }, { unique: true });

export type CompanyDoc = InferSchemaType<typeof companySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Company: Model<CompanyDoc> =
  (mongoose.models.Company as Model<CompanyDoc> | undefined) ??
  mongoose.model<CompanyDoc>("Company", companySchema);
