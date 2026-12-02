require("dotenv").config();
const dns = require("dns");
try { dns.setServers(["8.8.8.8", "1.1.1.1"]); } catch (_) {}
const mongoose=require("mongoose");
const User=require("./models/User");
const Category=require("./models/Category");
const Product=require("./models/Product");

(async()=>{
 try{
  await mongoose.connect(process.env.MONGODB_URI);
  await User.deleteMany({email:{$in:[
    "admin@example.com",
    "seller@example.com",
    "customer@example.com",
    "seller1@example.com",
    "seller2@example.com",
    "customer1@example.com",
    "customer2@example.com"
  ]}});
  await Category.deleteMany({name:{$in:["Electronics","Stationery","Home"]}});

  const [admin, seller1, seller2, customer1, customer2, legacySeller, legacyCustomer] = await User.create([
   { name: "Team Lead (Admin)", email: "admin@example.com", password: "*Pass123!", role: "admin" },
   { name: "Member 2 (Tech Seller)", email: "seller1@example.com", password: "*Pass123!", role: "seller" },
   { name: "Member 3 (Supplies Seller)", email: "seller2@example.com", password: "*Pass123!", role: "seller" },
   { name: "Member 4 (Primary Customer)", email: "customer1@example.com", password: "*Pass123!", role: "customer" },
   { name: "Member 5 (Auditor Customer)", email: "customer2@example.com", password: "*Pass123!", role: "customer" },
   { name: "Demo Seller", email: "seller@example.com", password: "*Pass123!", role: "seller" },
   { name: "Demo Customer", email: "customer@example.com", password: "*Pass123!", role: "customer" }
  ]);

  const cats = await Category.create([
    { name: "Electronics", description: "Hardware & peripherals" },
    { name: "Stationery", description: "Office & academic essentials" },
    { name: "Home", description: "Smart home appliances" }
  ]);

  await Product.deleteMany({ sku: { $in: ["ELE-MOU-001", "ELE-KEY-002", "STA-PEN-003", "HOM-LAM-004"] } });

  await Product.create([
   { name: "Wireless Mouse", description: "2.4GHz USB wireless optical mouse with ergonomic grip and 1600 DPI sensor", price: 599, category: cats[0]._id, seller: seller1._id, stock: 25, lowStockThreshold: 5, sku: "ELE-MOU-001" },
   { name: "Keyboard", description: "Compact mechanical RGB tactile keyboard with hot-swappable switches", price: 999, category: cats[0]._id, seller: seller1._id, stock: 3, lowStockThreshold: 5, sku: "ELE-KEY-002" },
   { name: "Gel Pen Pack", description: "Pack of ten smooth-flow blue gel pens with waterproof Japanese ink", price: 120, category: cats[1]._id, seller: seller2._id, stock: 50, lowStockThreshold: 10, sku: "STA-PEN-003" },
   { name: "Desk Lamp", description: "Eye-care LED study desk lamp with 3 color temperatures and touch dimmer", price: 799, category: cats[2]._id, seller: seller2._id, stock: 12, lowStockThreshold: 4, sku: "HOM-LAM-004" }
  ]);

  console.log("Seed complete! 5 Team Accounts created:");
  console.log("1. Admin Lead:     admin@example.com     / *Pass123!");
  console.log("2. Seller 1 (Tech): seller1@example.com   / *Pass123!");
  console.log("3. Seller 2 (Home): seller2@example.com   / *Pass123!");
  console.log("4. Customer 1:      customer1@example.com / *Pass123!");
  console.log("5. Customer 2:      customer2@example.com / *Pass123!");
 } catch(e) {
   console.error("Seed error:", e);
 } finally {
   await mongoose.disconnect();
 }
})();