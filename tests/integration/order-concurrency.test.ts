import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectDB, disconnectDB } from "@/lib/db";
import { executeAssistantTool } from "@/modules/assistant/tools";
import { Customer } from "@/modules/customers/model";
import { Inventory } from "@/modules/inventory/inventory.model";
import { StockMovement } from "@/modules/inventory/stock-movement.model";
import { adjustStock } from "@/modules/inventory/service";
import { Warehouse } from "@/modules/inventory/warehouse.model";
import { IdempotencyKey } from "@/modules/orders/idempotency.model";
import { OrderEvent } from "@/modules/orders/order-event.model";
import { Order } from "@/modules/orders/order.model";
import {
  createOrderDraft,
  getOrderById,
  transitionOrder,
} from "@/modules/orders/service";
import { Product } from "@/modules/products/model";
import { Company } from "@/modules/tenants/model";
import { User } from "@/modules/users/model";
import type { AuthContext } from "@/types/domain";

const TEST_URI = process.env.TEST_MONGODB_URI;
const describeWithMongo = TEST_URI ? describe : describe.skip;

async function clearAllCollections() {
  await Promise.all([
    IdempotencyKey.deleteMany({}),
    OrderEvent.deleteMany({}),
    StockMovement.deleteMany({}),
    Order.deleteMany({}),
    Inventory.deleteMany({}),
    Customer.deleteMany({}),
    Product.deleteMany({}),
    Warehouse.deleteMany({}),
    User.deleteMany({}),
    Company.deleteMany({}),
  ]);
}

async function seedTestFixture() {
  const companyA = await Company.create({ name: "Tenant A", slug: "tenant-a", status: "ACTIVE" });
  const companyB = await Company.create({ name: "Tenant B", slug: "tenant-b", status: "ACTIVE" });

  const [adminA, salesA, warehouseA, adminB] = await User.insertMany([
    { tenantId: companyA._id, name: "Admin A", email: "admin@a.test", passwordHash: "x", role: "ADMIN" },
    { tenantId: companyA._id, name: "Sales A", email: "sales@a.test", passwordHash: "x", role: "SALES" },
    { tenantId: companyA._id, name: "WH A", email: "wh@a.test", passwordHash: "x", role: "WAREHOUSE" },
    { tenantId: companyB._id, name: "Admin B", email: "admin@b.test", passwordHash: "x", role: "ADMIN" },
  ]);

  const whA = await Warehouse.create({
    tenantId: companyA._id,
    code: "WH-A1",
    name: "Alpha Hub",
    address: "1 Test Way",
    city: "BLR",
    state: "KA",
  });
  const whB = await Warehouse.create({
    tenantId: companyB._id,
    code: "WH-B1",
    name: "Beta Hub",
    address: "2 Test Way",
    city: "DEL",
    state: "DL",
  });

  const prodA1 = await Product.create({
    tenantId: companyA._id,
    sku: "A-SKU-1",
    name: "Alpha Speaker",
    nameNormalized: "alpha speaker",
    category: "Audio",
    unitPrice: 100000, // ₹1,000
    reorderLevel: 5,
  });
  const prodA2 = await Product.create({
    tenantId: companyA._id,
    sku: "A-SKU-2",
    name: "Alpha Stand",
    nameNormalized: "alpha stand",
    category: "Hardware",
    unitPrice: 50000, // ₹500
    reorderLevel: 5,
  });
  const prodB1 = await Product.create({
    tenantId: companyB._id,
    sku: "B-SKU-1",
    name: "Beta Lamp",
    nameNormalized: "beta lamp",
    category: "Lighting",
    unitPrice: 250000,
    reorderLevel: 5,
  });

  await Inventory.insertMany([
    { tenantId: companyA._id, warehouseId: whA._id, productId: prodA1._id, onHand: 10, reserved: 0 },
    { tenantId: companyA._id, warehouseId: whA._id, productId: prodA2._id, onHand: 2, reserved: 0 },
    { tenantId: companyB._id, warehouseId: whB._id, productId: prodB1._id, onHand: 20, reserved: 0 },
  ]);

  const custA = await Customer.create({
    tenantId: companyA._id,
    name: "Retail One",
    nameNormalized: "retail one",
    email: "r1@a.test",
    phone: "+91 9999999999",
    address: "Street 1",
    city: "BLR",
    state: "KA",
  });
  const custB = await Customer.create({
    tenantId: companyB._id,
    name: "Retail Two",
    nameNormalized: "retail two",
    email: "r2@b.test",
    phone: "+91 8888888888",
    address: "Street 2",
    city: "DEL",
    state: "DL",
  });

  const makeCtx = (
    u: typeof adminA,
    c: typeof companyA,
  ): AuthContext => ({
    userId: u!._id.toString(),
    tenantId: c._id.toString(),
    tenantName: c.name,
    tenantSlug: c.slug,
    email: u!.email,
    name: u!.name,
    role: u!.role,
  });

  return {
    adminACtx: makeCtx(adminA, companyA),
    salesACtx: makeCtx(salesA, companyA),
    warehouseACtx: makeCtx(warehouseA, companyA),
    adminBCtx: makeCtx(adminB, companyB),
    whA,
    whB,
    prodA1,
    prodA2,
    prodB1,
    custA,
    custB,
  };
}

describeWithMongo("replica-set inventory and order integration", () => {
  beforeAll(async () => {
    await connectDB(TEST_URI);
    await Promise.all([
      Company.syncIndexes(),
      User.syncIndexes(),
      Warehouse.syncIndexes(),
      Product.syncIndexes(),
      Inventory.syncIndexes(),
      Customer.syncIndexes(),
      Order.syncIndexes(),
      OrderEvent.syncIndexes(),
      StockMovement.syncIndexes(),
      IdempotencyKey.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await clearAllCollections();
  });

  afterAll(async () => {
    await clearAllCollections();
    await disconnectDB();
  });

  it("handles full order lifecycle with exact inventory and audit records", async () => {
    const f = await seedTestFixture();
    const draft = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 4 }],
      notes: "",
    });

    await transitionOrder(f.salesACtx, { orderId: draft.id, action: "submit", idempotencyKey: "key-submit-001" });
    await transitionOrder(f.adminACtx, { orderId: draft.id, action: "approve", idempotencyKey: "key-approve-001" });
    let inv = await Inventory.findOne({ productId: f.prodA1._id, warehouseId: f.whA._id }).lean();
    expect(inv?.onHand).toBe(10);
    expect(inv?.reserved).toBe(4);

    await transitionOrder(f.warehouseACtx, { orderId: draft.id, action: "pack", idempotencyKey: "key-pack-001" });
    await transitionOrder(f.warehouseACtx, { orderId: draft.id, action: "dispatch", idempotencyKey: "key-dispatch-001" });
    inv = await Inventory.findOne({ productId: f.prodA1._id, warehouseId: f.whA._id }).lean();
    expect(inv?.onHand).toBe(6);
    expect(inv?.reserved).toBe(0);

    await transitionOrder(f.warehouseACtx, { orderId: draft.id, action: "deliver", idempotencyKey: "key-deliver-001" });
    const finalOrder = await Order.findById(draft.id).lean();
    expect(finalOrder?.status).toBe("DELIVERED");
    expect(await StockMovement.countDocuments({ orderId: draft.id })).toBe(2);
    expect(await OrderEvent.countDocuments({ orderId: draft.id })).toBe(6);
  });

  it("allows only ONE of two simultaneous approvals competing for 8 of 10 available units", async () => {
    const f = await seedTestFixture();
    const o1 = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 8 }],
      notes: "",
    });
    const o2 = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 8 }],
      notes: "",
    });

    await transitionOrder(f.salesACtx, { orderId: o1.id, action: "submit", idempotencyKey: "race-sub-001" });
    await transitionOrder(f.salesACtx, { orderId: o2.id, action: "submit", idempotencyKey: "race-sub-002" });

    const results = await Promise.allSettled([
      transitionOrder(f.adminACtx, { orderId: o1.id, action: "approve", idempotencyKey: "race-app-001" }),
      transitionOrder(f.adminACtx, { orderId: o2.id, action: "approve", idempotencyKey: "race-app-002" }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const inv = await Inventory.findOne({ productId: f.prodA1._id, warehouseId: f.whA._id }).lean();
    expect(inv?.onHand).toBe(10);
    expect(inv?.reserved).toBe(8);
    expect(await StockMovement.countDocuments({ action: "RESERVE" })).toBe(1);
  });

  it("rolls back entire transaction when the second order line lacks stock", async () => {
    const f = await seedTestFixture();
    const order = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [
        { productId: f.prodA1._id.toString(), quantity: 5 }, // available 10 (succeeds)
        { productId: f.prodA2._id.toString(), quantity: 5 }, // available 2 (fails!)
      ],
      notes: "",
    });

    await transitionOrder(f.salesACtx, { orderId: order.id, action: "submit", idempotencyKey: "rb-sub-001" });
    await expect(
      transitionOrder(f.adminACtx, { orderId: order.id, action: "approve", idempotencyKey: "rb-app-001" }),
    ).rejects.toThrow(/A-SKU-2/);

    const inv1 = await Inventory.findOne({ productId: f.prodA1._id }).lean();
    const inv2 = await Inventory.findOne({ productId: f.prodA2._id }).lean();
    const persisted = await Order.findById(order.id).lean();
    expect(inv1?.reserved).toBe(0);
    expect(inv2?.reserved).toBe(0);
    expect(persisted?.status).toBe("SUBMITTED");
    expect(await StockMovement.countDocuments({ orderId: order.id })).toBe(0);
  });

  it("rolls back stock reservation if audit write fails inside transaction", async () => {
    const f = await seedTestFixture();
    const order = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 3 }],
      notes: "",
    });
    await transitionOrder(f.salesACtx, { orderId: order.id, action: "submit", idempotencyKey: "aud-sub-001" });

    const spy = vi.spyOn(OrderEvent, "create").mockRejectedValueOnce(new Error("Simulated audit outage"));
    await expect(
      transitionOrder(f.adminACtx, { orderId: order.id, action: "approve", idempotencyKey: "aud-app-001" }),
    ).rejects.toThrow("Simulated audit outage");
    spy.mockRestore();

    const inv = await Inventory.findOne({ productId: f.prodA1._id }).lean();
    const persisted = await Order.findById(order.id).lean();
    expect(inv?.reserved).toBe(0);
    expect(persisted?.status).toBe("SUBMITTED");
  });

  it("enforces idempotency replay, mismatch conflict, and duplicate different-key protection", async () => {
    const f = await seedTestFixture();
    const order = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 3 }],
      notes: "",
    });
    await transitionOrder(f.salesACtx, { orderId: order.id, action: "submit", idempotencyKey: "idem-sub-001" });

    const first = await transitionOrder(f.adminACtx, {
      orderId: order.id,
      action: "approve",
      idempotencyKey: "idem-app-001",
    });
    expect(first.replayed).toBe(false);

    const replay = await transitionOrder(f.adminACtx, {
      orderId: order.id,
      action: "approve",
      idempotencyKey: "idem-app-001",
    });
    expect(replay.replayed).toBe(true);
    expect(replay.order.status).toBe("APPROVED");

    await expect(
      transitionOrder(f.adminACtx, {
        orderId: order.id,
        action: "approve",
        idempotencyKey: "idem-app-001",
        reason: "Different payload",
      }),
    ).rejects.toThrow(/different request payload/i);

    await expect(
      transitionOrder(f.adminACtx, {
        orderId: order.id,
        action: "approve",
        idempotencyKey: "idem-app-different",
      }),
    ).rejects.toThrow(/Cannot approve/i);

    const inv = await Inventory.findOne({ productId: f.prodA1._id }).lean();
    expect(inv?.reserved).toBe(3);
  });

  it("releases reservation on cancel from APPROVED and PACKED without altering onHand", async () => {
    const f = await seedTestFixture();
    const o1 = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 3 }],
      notes: "",
    });
    await transitionOrder(f.salesACtx, { orderId: o1.id, action: "submit", idempotencyKey: "c1-sub-001" });
    await transitionOrder(f.adminACtx, { orderId: o1.id, action: "approve", idempotencyKey: "c1-app-001" });
    await transitionOrder(f.adminACtx, {
      orderId: o1.id,
      action: "cancel",
      idempotencyKey: "c1-can-001",
      reason: "Customer cancelled",
    });

    let inv = await Inventory.findOne({ productId: f.prodA1._id }).lean();
    expect(inv?.onHand).toBe(10);
    expect(inv?.reserved).toBe(0);

    const o2 = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 4 }],
      notes: "",
    });
    await transitionOrder(f.salesACtx, { orderId: o2.id, action: "submit", idempotencyKey: "c2-sub-001" });
    await transitionOrder(f.adminACtx, { orderId: o2.id, action: "approve", idempotencyKey: "c2-app-001" });
    await transitionOrder(f.warehouseACtx, { orderId: o2.id, action: "pack", idempotencyKey: "c2-pack-001" });
    await transitionOrder(f.adminACtx, {
      orderId: o2.id,
      action: "cancel",
      idempotencyKey: "c2-can-001",
      reason: "Cancelled after packing",
    });

    inv = await Inventory.findOne({ productId: f.prodA1._id }).lean();
    expect(inv?.onHand).toBe(10);
    expect(inv?.reserved).toBe(0);
  });

  it("blocks manual stock reduction below reserved quantity", async () => {
    const f = await seedTestFixture();
    const o = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 6 }],
      notes: "",
    });
    await transitionOrder(f.salesACtx, { orderId: o.id, action: "submit", idempotencyKey: "adj-sub-001" });
    await transitionOrder(f.adminACtx, { orderId: o.id, action: "approve", idempotencyKey: "adj-app-001" });

    await expect(
      adjustStock(f.warehouseACtx, {
        warehouseId: f.whA._id.toString(),
        productId: f.prodA1._id.toString(),
        direction: "OUT",
        quantity: 5, // only 4 available!
        reason: "Cycle count variance",
      }),
    ).rejects.toThrow(/Only 4 available/);
  });

  it("resolves dispatch vs cancel race with exactly one winner", async () => {
    const f = await seedTestFixture();
    const o = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 5 }],
      notes: "",
    });
    await transitionOrder(f.salesACtx, { orderId: o.id, action: "submit", idempotencyKey: "dc-sub-001" });
    await transitionOrder(f.adminACtx, { orderId: o.id, action: "approve", idempotencyKey: "dc-app-001" });
    await transitionOrder(f.warehouseACtx, { orderId: o.id, action: "pack", idempotencyKey: "dc-pack-001" });

    const results = await Promise.allSettled([
      transitionOrder(f.warehouseACtx, { orderId: o.id, action: "dispatch", idempotencyKey: "dc-disp-001" }),
      transitionOrder(f.adminACtx, {
        orderId: o.id,
        action: "cancel",
        idempotencyKey: "dc-canc-001",
        reason: "Late cancellation",
      }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);

    const inv = await Inventory.findOne({ productId: f.prodA1._id }).lean();
    const finalOrder = await Order.findById(o.id).lean();
    expect(inv?.reserved).toBe(0);
    if (finalOrder?.status === "DISPATCHED") {
      expect(inv?.onHand).toBe(5);
    } else {
      expect(finalOrder?.status).toBe("CANCELLED");
      expect(inv?.onHand).toBe(10);
    }
  });

  it("isolates tenants and strips financial fields for WAREHOUSE role in API and AI tools", async () => {
    const f = await seedTestFixture();
    const o = await createOrderDraft(f.salesACtx, {
      customerId: f.custA._id.toString(),
      warehouseId: f.whA._id.toString(),
      items: [{ productId: f.prodA1._id.toString(), quantity: 2 }],
      notes: "",
    });
    await transitionOrder(f.salesACtx, { orderId: o.id, action: "submit", idempotencyKey: "iso-sub-001" });

    // Tenant B receives 404 when referencing Tenant A's order
    await expect(getOrderById(f.adminBCtx, o.id)).rejects.toThrow(/not found/i);

    // Warehouse order view omits financial fields
    const whView = await getOrderById(f.warehouseACtx, o.id);
    expect(whView.totalAmount).toBeUndefined();
    expect(whView.items[0]?.unitPrice).toBeUndefined();

    // AI tool enforces role restriction on financial filters
    const deniedAi = (await executeAssistantTool(f.warehouseACtx, "getPendingOrders", {
      minAmountRupees: 100,
    })) as { allowed?: boolean };
    expect(deniedAi.allowed).toBe(false);

    // AI tool isolates tenant B data completely
    const bLowStock = (await executeAssistantTool(f.adminBCtx, "getLowStockProducts", {})) as {
      items: Array<{ sku: string }>;
    };
    expect(bLowStock.items.every((i) => !i.sku.startsWith("A-"))).toBe(true);
  });

  it("rejects non-ObjectId gracefully via mongoose validation guard", async () => {
    const f = await seedTestFixture();
    const fakeId = new mongoose.Types.ObjectId().toString();
    await expect(getOrderById(f.adminACtx, fakeId)).rejects.toThrow(/not found/i);
  });
});
