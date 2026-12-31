import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { escapePrefixRegex, getPaginationMeta, normalizeSearchText } from "@/lib/validation";
import { Customer, type CustomerDoc } from "@/modules/customers/model";
import type { AuthContext } from "@/types/domain";

export interface SerializedCustomer {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  gstin: string;
  active: boolean;
  createdAt: string;
}

function serializeCustomer(doc: CustomerDoc): SerializedCustomer {
  return {
    id: doc._id.toString(),
    name: doc.name,
    contactName: doc.contactName,
    email: doc.email,
    phone: doc.phone,
    address: doc.address,
    city: doc.city,
    state: doc.state,
    gstin: doc.gstin,
    active: doc.active,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listCustomers(
  ctx: AuthContext,
  query: { page: number; limit: number; search?: string },
) {
  await connectDB();
  const filter: Record<string, unknown> = {
    tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
    active: true,
  };

  if (query.search) {
    filter.nameNormalized = { $regex: escapePrefixRegex(query.search) };
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    Customer.find(filter).sort({ nameNormalized: 1, _id: 1 }).skip(skip).limit(query.limit).lean(),
    Customer.countDocuments(filter),
  ]);

  return {
    items: docs.map((d) => serializeCustomer(d as CustomerDoc)),
    meta: getPaginationMeta(query.page, query.limit, total),
  };
}

export async function getCustomerById(ctx: AuthContext, id: string): Promise<SerializedCustomer> {
  await connectDB();
  const doc = await Customer.findOne({
    _id: new mongoose.Types.ObjectId(id),
    tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
  }).lean();
  if (!doc) {
    throw notFound("Customer not found");
  }
  return serializeCustomer(doc as CustomerDoc);
}

export async function createCustomer(
  ctx: AuthContext,
  input: {
    name: string;
    contactName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    gstin: string;
  },
): Promise<SerializedCustomer> {
  await connectDB();
  const created = await Customer.create({
    tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
    name: input.name,
    nameNormalized: normalizeSearchText(input.name),
    contactName: input.contactName,
    email: input.email,
    phone: input.phone,
    address: input.address,
    city: input.city,
    state: input.state,
    gstin: input.gstin,
    active: true,
  });

  return serializeCustomer(created.toObject() as CustomerDoc);
}
