import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const aiUsageLogSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    requestId: { type: String, required: true },
    model: { type: String, required: true },
    promptTokens: { type: Number, default: null },
    completionTokens: { type: Number, default: null },
    totalTokens: { type: Number, default: null },
    toolCallsCount: { type: Number, default: 0, required: true },
    durationMs: { type: Number, required: true },
    status: {
      type: String,
      enum: ["SUCCESS", "ERROR", "RATE_LIMITED", "ABORTED"],
      required: true,
    },
    errorCode: { type: String, default: null },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false, collection: "aiUsageLogs" },
);

aiUsageLogSchema.index({ tenantId: 1, userId: 1, createdAt: -1 });
aiUsageLogSchema.index({ tenantId: 1, createdAt: -1 });

export type AIUsageLogDoc = InferSchemaType<typeof aiUsageLogSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const AIUsageLog: Model<AIUsageLogDoc> =
  (mongoose.models.AIUsageLog as Model<AIUsageLogDoc> | undefined) ??
  mongoose.model<AIUsageLogDoc>("AIUsageLog", aiUsageLogSchema);
