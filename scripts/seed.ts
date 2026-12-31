import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../src/lib/db";
import { normalizeSearchText } from "../src/lib/validation";
import { AIUsageLog } from "../src/modules/assistant/usage-log.model";
import { Customer } from "../src/modules/customers/model";
import { Inventory } from "../src/modules/inventory/inventory.model";
import { StockMovement } from "../src/modules/inventory/stock-movement.model";
import { Warehouse } from "../src/modules/inventory/warehouse.model";
import { IdempotencyKey } from "../src/modules/orders/idempotency.model";
import { OrderEvent } from "../src/modules/orders/order-event.model";
import { Order } from "../src/modules/orders/order.model";
import { Product } from "../src/modules/products/model";
import { Company } from "../src/modules/tenants/model";
import { User } from "../src/modules/users/model";
import type { OrderStatus } from "../src/types/domain";

const PRODUCT_COUNT_PER_COMPANY = 220;
const ORDERS_PER_COMPANY = 1100;
const CUSTOMERS_PER_COMPANY = 35;

const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "StockoraDemo!2026";

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  const index = Math.floor(rng() * arr.length);
  return arr[index] as T;
}

interface CompanyConfig {
  name: string;
  slug: string;
  skuPrefix: string;
  domain: string;
  categories: readonly string[];
  productNouns: readonly string[];
  adjectives: readonly string[];
  warehouses: ReadonlyArray<{
    code: string;
    name: string;
    address: string;
    city: string;
    state: string;
  }>;
  customerPrefixes: readonly string[];
  cities: ReadonlyArray<readonly [string, string]>;
}

const COMPANY_CONFIGS: readonly CompanyConfig[] = [
  {
    name: "AUREN Audio Distribution",
    slug: "auren-audio",
    skuPrefix: "AUR",
    domain: "auren.demo",
    categories: ["Headphones", "IEMs", "DAC & Amps", "Studio Cables", "Accessories"],
    productNouns: [
      "Reference Monitor",
      "Planar Driver",
      "Balanced Cable",
      "Acoustic Cushion",
      "Desktop Amp",
      "Closed-Back Headphone",
      "Open-Back Headphone",
      "Portable DAC",
      "Stand",
      "Travel Case",
    ],
    adjectives: ["Obsidian", "Slate", "Studio", "Field", "Core", "Precision", "Master", "Compact"],
    warehouses: [
      {
        code: "BLR-CENTRAL",
        name: "Bengaluru Central Hub",
        address: "Plot 42, Electronic City Phase 1",
        city: "Bengaluru",
        state: "Karnataka",
      },
      {
        code: "MUM-WEST",
        name: "Mumbai West Fulfillment",
        address: "Unit 9, Bhiwandi Logistics Park",
        city: "Thane",
        state: "Maharashtra",
      },
    ],
    customerPrefixes: [
      "Soundhouse",
      "Echo Audio",
      "Cadence Store",
      "Resonance Hi-Fi",
      "Mono & Stereo",
      "Studio Supply",
      "Harmonic Retail",
    ],
    cities: [
      ["Bengaluru", "Karnataka"],
      ["Mumbai", "Maharashtra"],
      ["New Delhi", "Delhi"],
      ["Hyderabad", "Telangana"],
      ["Chennai", "Tamil Nadu"],
      ["Pune", "Maharashtra"],
    ] as const,
  },
  {
    name: "Kestrel Consumer Goods",
    slug: "kestrel-goods",
    skuPrefix: "KST",
    domain: "kestrel.demo",
    categories: ["Cookware", "Glassware", "Storage", "Tableware", "Lighting"],
    productNouns: [
      "Cast Iron Pan",
      "Carafe",
      "Linen Napkin Set",
      "Spice Jar",
      "Task Lamp",
      "Ceramic Bowl",
      "Kettle",
      "Serving Tray",
      "Canister",
      "Pour-Over Dripper",
    ],
    adjectives: ["Heritage", "Nordic", "Brushed", "Matte", "Everyday", "Essential", "Atelier", "Heavy"],
    warehouses: [
      {
        code: "DEL-NORTH",
        name: "Delhi NCR Distribution",
        address: "Sector 62, Industrial Area",
        city: "Noida",
        state: "Uttar Pradesh",
      },
      {
        code: "HYD-SOUTH",
        name: "Hyderabad South Depot",
        address: "Gate 3, Shamshabad Freight Zone",
        city: "Hyderabad",
        state: "Telangana",
      },
    ],
    customerPrefixes: [
      "Modern Hearth",
      "Kitchen Craft",
      "Object Home",
      "Veranda Living",
      "Common Table",
      "Loom & Clay",
      "Foundry Retail",
    ],
    cities: [
      ["Gurugram", "Haryana"],
      ["Hyderabad", "Telangana"],
      ["Ahmedabad", "Gujarat"],
      ["Jaipur", "Rajasthan"],
      ["Kochi", "Kerala"],
      ["Kolkata", "West Bengal"],
    ] as const,
  },
] as const;

const STATUS_WEIGHTS: Array<{ status: OrderStatus; weight: number }> = [
  { status: "DELIVERED", weight: 40 },
  { status: "DISPATCHED", weight: 18 },
  { status: "PACKED", weight: 8 },
  { status: "APPROVED", weight: 9 },
  { status: "SUBMITTED", weight: 10 },
  { status: "DRAFT", weight: 6 },
  { status: "REJECTED", weight: 4 },
  { status: "CANCELLED", weight: 5 },
];

function pickWeightedStatus(rng: () => number): OrderStatus {
  const total = STATUS_WEIGHTS.reduce((sum, s) => sum + s.weight, 0);
  let r = rng() * total;
  for (const entry of STATUS_WEIGHTS) {
    r -= entry.weight;
    if (r <= 0) return entry.status;
  }
  return "DELIVERED";
}

async function seedCompany(
  config: CompanyConfig,
  companyIndex: number,
  passwordHash: string,
) {
  const rng = seededRandom(20261231 + companyIndex * 7919);

  const company = await Company.create({
    name: config.name,
    slug: config.slug,
    status: "ACTIVE",
  });
  const tenantId = company._id;

  const [adminUser, salesUser, warehouseUser] = await User.insertMany([
    {
      tenantId,
      name: `${config.skuPrefix} Admin`,
      email: `admin@${config.domain}`,
      passwordHash,
      role: "ADMIN",
      active: true,
    },
    {
      tenantId,
      name: `${config.skuPrefix} Sales`,
      email: `sales@${config.domain}`,
      passwordHash,
      role: "SALES",
      active: true,
    },
    {
      tenantId,
      name: `${config.skuPrefix} Warehouse`,
      email: `warehouse@${config.domain}`,
      passwordHash,
      role: "WAREHOUSE",
      active: true,
    },
  ]);

  const warehouses = await Warehouse.insertMany(
    config.warehouses.map((w) => ({
      tenantId,
      ...w,
      active: true,
    })),
  );

  const productDocs = [];
  for (let i = 1; i <= PRODUCT_COUNT_PER_COMPANY; i++) {
    const category = pick(config.categories, rng);
    const adj = pick(config.adjectives, rng);
    const noun = pick(config.productNouns, rng);
    const name = `${adj} ${noun} ${String(i).padStart(3, "0")}`;
    const priceRupees = Math.floor(850 + rng() * 18500);
    productDocs.push({
      tenantId,
      sku: `${config.skuPrefix}-${category.slice(0, 3).toUpperCase()}-${String(i).padStart(3, "0")}`,
      name,
      nameNormalized: normalizeSearchText(name),
      category,
      unitPrice: priceRupees * 100, // integer paise
      reorderLevel: 12 + Math.floor(rng() * 18),
      unit: "pcs",
      active: true,
    });
  }
  const products = await Product.insertMany(productDocs);

  const customerDocs = [];
  for (let i = 1; i <= CUSTOMERS_PER_COMPANY; i++) {
    const prefix = pick(config.customerPrefixes, rng);
    const [city, state] = pick(config.cities, rng);
    const name = `${prefix} ${city} ${i}`;
    customerDocs.push({
      tenantId,
      name,
      nameNormalized: normalizeSearchText(name),
      contactName: `Buyer Contact ${i}`,
      email: `orders${i}@${config.slug}-retail${i}.demo`,
      phone: `+91 98${String(10000000 + companyIndex * 100000 + i).slice(0, 8)}`,
      address: `${10 + i} Commercial Street, Retail District`,
      city,
      state,
      gstin: "",
      active: true,
    });
  }
  const customers = await Customer.insertMany(customerDocs);

  // Build baseline inventory per (warehouse, product) and track reserved amounts
  const invMap = new Map<
    string,
    {
      _id: mongoose.Types.ObjectId;
      warehouseId: mongoose.Types.ObjectId;
      productId: mongoose.Types.ObjectId;
      onHand: number;
      reserved: number;
    }
  >();

  const invInsertDocs = [];
  for (const wh of warehouses) {
    for (const prod of products) {
      const makeLowStock = rng() < 0.14;
      const baseAvailable = makeLowStock
        ? Math.max(0, prod.reorderLevel - Math.floor(rng() * 10))
        : prod.reorderLevel + 25 + Math.floor(rng() * 140);
      invInsertDocs.push({
        tenantId,
        warehouseId: wh._id,
        productId: prod._id,
        onHand: baseAvailable,
        reserved: 0,
      });
    }
  }
  const inventories = await Inventory.insertMany(invInsertDocs);
  for (const inv of inventories) {
    invMap.set(`${inv.warehouseId.toString()}:${inv.productId.toString()}`, {
      _id: inv._id,
      warehouseId: inv.warehouseId,
      productId: inv.productId,
      onHand: inv.onHand,
      reserved: 0,
    });
  }

  const now = Date.now();
  const orderDocs = [];
  const orderEventDocs: Array<{
    tenantId: mongoose.Types.ObjectId;
    orderId: mongoose.Types.ObjectId;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    actorId: mongoose.Types.ObjectId;
    reason: string;
    createdAt: Date;
  }> = [];
  const movementDocs = [];

  for (let i = 1; i <= ORDERS_PER_COMPANY; i++) {
    const status = pickWeightedStatus(rng);
    const customer = pick(customers, rng);
    const warehouse = pick(warehouses, rng);
    const lineCount = 1 + Math.floor(rng() * 4);
    const pickedProductIds = new Set<string>();
    const items = [];
    let totalAmount = 0;

    while (items.length < lineCount) {
      const p = pick(products, rng);
      const pid = p._id.toString();
      if (pickedProductIds.has(pid)) continue;
      pickedProductIds.add(pid);
      const qty = 1 + Math.floor(rng() * 6);
      items.push({
        productId: p._id,
        sku: p.sku,
        productName: p.name,
        quantity: qty,
        unitPrice: p.unitPrice,
      });
      totalAmount += p.unitPrice * qty;
    }

    const daysAgo = Math.floor(rng() * 90);
    const createdAt = new Date(now - daysAgo * 24 * 60 * 60 * 1000 - Math.floor(rng() * 40000) * 1000);
    const orderId = new mongoose.Types.ObjectId();
    const orderNumber = `ORD-${config.skuPrefix}-${String(i).padStart(5, "0")}`;

    // Keep inventory invariant 0 <= reserved <= onHand strictly consistent
    if (status === "APPROVED" || status === "PACKED") {
      for (const item of items) {
        const entry = invMap.get(`${warehouse._id.toString()}:${item.productId.toString()}`);
        if (entry) {
          entry.onHand += item.quantity;
          entry.reserved += item.quantity;
        }
      }
    }

    orderDocs.push({
      _id: orderId,
      tenantId,
      orderNumber,
      customerId: customer._id,
      warehouseId: warehouse._id,
      items,
      totalAmount,
      status,
      version: status === "DRAFT" ? 1 : status === "SUBMITTED" ? 2 : 3,
      createdBy: salesUser!._id,
      notes: "",
      lastActionReason:
        status === "REJECTED"
          ? "Credit review pending"
          : status === "CANCELLED"
            ? "Customer requested schedule change"
            : "",
      createdAt,
      updatedAt: createdAt,
    });

    const timelinePath: Array<{ from: OrderStatus | null; to: OrderStatus; actorId: mongoose.Types.ObjectId; reason: string }> = [
      { from: null, to: "DRAFT", actorId: salesUser!._id, reason: "Draft created" },
    ];
    if (status !== "DRAFT") {
      timelinePath.push({ from: "DRAFT", to: "SUBMITTED", actorId: salesUser!._id, reason: "Submitted for approval" });
    }
    if (status === "REJECTED") {
      timelinePath.push({ from: "SUBMITTED", to: "REJECTED", actorId: adminUser!._id, reason: "Credit review pending" });
    } else if (status === "APPROVED" || status === "PACKED" || status === "DISPATCHED" || status === "DELIVERED" || status === "CANCELLED") {
      timelinePath.push({ from: "SUBMITTED", to: "APPROVED", actorId: adminUser!._id, reason: "Approved and stock reserved" });
      if (status === "PACKED" || status === "DISPATCHED" || status === "DELIVERED") {
        timelinePath.push({ from: "APPROVED", to: "PACKED", actorId: warehouseUser!._id, reason: "Packed for dispatch" });
      }
      if (status === "CANCELLED") {
        timelinePath.push({ from: "APPROVED", to: "CANCELLED", actorId: adminUser!._id, reason: "Customer requested schedule change" });
      }
      if (status === "DISPATCHED" || status === "DELIVERED") {
        timelinePath.push({ from: "PACKED", to: "DISPATCHED", actorId: warehouseUser!._id, reason: "Dispatched from warehouse" });
      }
      if (status === "DELIVERED") {
        timelinePath.push({ from: "DISPATCHED", to: "DELIVERED", actorId: warehouseUser!._id, reason: "Delivered to retail store" });
      }
    }

    timelinePath.forEach((step, idx) => {
      orderEventDocs.push({
        tenantId,
        orderId,
        fromStatus: step.from,
        toStatus: step.to,
        actorId: step.actorId,
        reason: step.reason,
        createdAt: new Date(createdAt.getTime() + idx * 60_000),
      });
    });

    // Generate stock movements for recent orders so runout forecasts & stock history look realistic
    if (i <= 260) {
      if (status === "APPROVED" || status === "PACKED") {
        for (const item of items) {
          const entry = invMap.get(`${warehouse._id.toString()}:${item.productId.toString()}`);
          if (entry) {
            movementDocs.push({
              tenantId,
              inventoryId: entry._id,
              warehouseId: warehouse._id,
              productId: item.productId,
              orderId,
              action: "RESERVE",
              quantity: item.quantity,
              deltaOnHand: 0,
              deltaReserved: item.quantity,
              actorId: adminUser!._id,
              reason: `Order ${orderNumber} approved`,
              createdAt,
            });
          }
        }
      } else if (status === "DISPATCHED" || status === "DELIVERED") {
        for (const item of items) {
          const entry = invMap.get(`${warehouse._id.toString()}:${item.productId.toString()}`);
          if (entry) {
            movementDocs.push({
              tenantId,
              inventoryId: entry._id,
              warehouseId: warehouse._id,
              productId: item.productId,
              orderId,
              action: "DISPATCH",
              quantity: item.quantity,
              deltaOnHand: -item.quantity,
              deltaReserved: -item.quantity,
              actorId: warehouseUser!._id,
              reason: `Order ${orderNumber} dispatched`,
              createdAt,
            });
          }
        }
      }
    }
  }

  // Persist updated inventory onHand/reserved totals
  const bulkInvOps = Array.from(invMap.values())
    .filter((entry) => entry.reserved > 0)
    .map((entry) => ({
      updateOne: {
        filter: { _id: entry._id },
        update: { $set: { onHand: entry.onHand, reserved: entry.reserved } },
      },
    }));

  if (bulkInvOps.length > 0) {
    await Inventory.bulkWrite(bulkInvOps);
  }

  // Record initial stock snapshot movements for a sample of inventory rows
  for (const inv of inventories.slice(0, 60)) {
    const updated = invMap.get(`${inv.warehouseId.toString()}:${inv.productId.toString()}`);
    movementDocs.push({
      tenantId,
      inventoryId: inv._id,
      warehouseId: inv.warehouseId,
      productId: inv.productId,
      orderId: null,
      action: "INITIAL_STOCK",
      quantity: Math.max(1, updated?.onHand ?? inv.onHand),
      deltaOnHand: updated?.onHand ?? inv.onHand,
      deltaReserved: 0,
      actorId: adminUser!._id,
      reason: "Opening warehouse count",
      createdAt: new Date(now - 95 * 24 * 60 * 60 * 1000),
    });
  }

  await Order.insertMany(orderDocs, { ordered: false });
  await OrderEvent.insertMany(orderEventDocs, { ordered: false });
  if (movementDocs.length > 0) {
    await StockMovement.insertMany(movementDocs, { ordered: false });
  }

  return {
    company: config.name,
    users: [
      `admin@${config.domain}`,
      `sales@${config.domain}`,
      `warehouse@${config.domain}`,
    ],
    warehouses: warehouses.length,
    products: products.length,
    customers: customers.length,
    orders: orderDocs.length,
    movements: movementDocs.length,
  };
}

async function main() {
  if (process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error(
      "Refusing to run seed script without ALLOW_DEMO_SEED=true. Only run against disposable demo databases.",
    );
  }

  await connectDB();

  const existingCompanies = await Company.countDocuments();
  if (existingCompanies > 0) {
    if (process.env.ALLOW_SEED_RESET !== "true") {
      throw new Error(
        `Database already contains ${existingCompanies} company record(s). Set ALLOW_SEED_RESET=true to explicitly wipe and reseed this disposable database.`,
      );
    }
    console.log("ALLOW_SEED_RESET=true detected — clearing demo collections...");
    await Promise.all([
      AIUsageLog.deleteMany({}),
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

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const results = [];
  for (let i = 0; i < COMPANY_CONFIGS.length; i++) {
    const config = COMPANY_CONFIGS[i]!;
    console.log(`Seeding ${config.name}...`);
    const summary = await seedCompany(config, i, passwordHash);
    results.push(summary);
  }

  console.log("\nSeed complete:");
  console.log(JSON.stringify(results, null, 2));
  console.log(`\nDemo login password for all 6 seeded accounts: ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
