/**
 * src/seed.js — demo data.
 *
 *   npm run seed             add demo data (skips if items already exist)
 *   npm run seed -- --reset  wipe items/claims/notifications, then reseed
 */
require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Item = require('./models/Item');
const Claim = require('./models/Claim');
const Notification = require('./models/Notification');

const RESET = process.argv.includes('--reset');
const daysAgo = (n) => new Date(Date.now() - n * 86400000);

const USERS = [
  {
    name: 'Campus Security Desk',
    email: 'admin@saiuniversity.edu.in',
    password: 'Admin@1234',
    role: 'admin',
    studentId: 'STAFF-01',
  },
  {
    name: 'Arjun Mullaguru',
    email: 'arjun.mullaguru@saiuniversity.edu.in',
    password: 'Student@123',
    studentId: 'SCDS2023001',
  },
  {
    name: 'Priya Raman',
    email: 'priya.raman@saiuniversity.edu.in',
    password: 'Student@123',
    studentId: 'SCDS2023014',
  },
  {
    name: 'Rohit Verma',
    email: 'rohit.verma@saiuniversity.edu.in',
    password: 'Student@123',
    studentId: 'SCDS2022022',
  },
  {
    name: 'Ananya Iyer',
    email: 'ananya.iyer@saiuniversity.edu.in',
    password: 'Student@123',
    studentId: 'SCDS2024007',
  },
];

/** reporter index refers to USERS by position (1..4 = students). */
const ITEMS = [
  {
    reporter: 2,
    type: 'lost',
    title: 'Black Dell laptop charger',
    description:
      '65W Dell charger with a small white sticker on the brick. Last used in the second floor reading room of the central library on Friday evening.',
    category: 'electronics',
    location: 'library',
    eventDate: daysAgo(2),
    privateDetails: 'Cable has a blue rubber band tied near the plug.',
  },
  {
    reporter: 3,
    type: 'found',
    title: 'Dell 65W laptop charger with sticker',
    description:
      'Found a Dell charger left on a reading table in the central library second floor. It has a white sticker on the adapter brick. Kept at the library help desk.',
    category: 'electronics',
    location: 'library',
    eventDate: daysAgo(1),
  },
  {
    reporter: 4,
    type: 'lost',
    title: 'Hostel room key with red tag',
    description:
      'Single key on a red plastic tag marked B-214. Lost somewhere between the hostel block and the canteen during lunch hour.',
    category: 'keys',
    location: 'hostel',
    eventDate: daysAgo(4),
    privateDetails: 'Key has a tiny scratch on the head, tag says B-214.',
  },
  {
    reporter: 3,
    type: 'found',
    title: 'Student ID card — second year CSE',
    description:
      'Found a student ID card near the bus bay bench. Name and roll number are visible on the card. Submitted to the administrative block front desk.',
    category: 'id-cards',
    location: 'transport',
    eventDate: daysAgo(3),
  },
  {
    reporter: 2,
    type: 'lost',
    title: 'Blue Wildcraft backpack',
    description:
      'Navy blue Wildcraft backpack with a broken left strap buckle. Contains notebooks and a water bottle. Left in lecture hall 3 after the DBMS class.',
    category: 'bags',
    location: 'lecture-hall',
    eventDate: daysAgo(6),
    privateDetails: 'Inner pocket has my bus pass and a green pen drive.',
  },
  {
    reporter: 4,
    type: 'found',
    title: 'Navy backpack left in lecture hall 3',
    description:
      'A navy blue backpack was left behind in lecture hall 3 after the afternoon session. One strap buckle is broken. Handed to the department office for safekeeping.',
    category: 'bags',
    location: 'lecture-hall',
    eventDate: daysAgo(6),
  },
  {
    reporter: 3,
    type: 'lost',
    title: 'Grey hoodie with club logo',
    description:
      'Grey oversized hoodie with the coding club logo printed on the back. Left on a chair in the sports complex gallery after the inter-department match.',
    category: 'clothing',
    location: 'sports-complex',
    eventDate: daysAgo(8),
  },
  {
    reporter: 5,
    type: 'found',
    title: 'Prescription glasses in brown case',
    description:
      'Brown hard case containing black-framed prescription glasses. Found on a table in the canteen near the juice counter. Kept with the canteen supervisor.',
    category: 'accessories',
    location: 'canteen',
    eventDate: daysAgo(5),
    privateDetails: 'Case has a small heart sticker inside the lid.',
  },
  {
    reporter: 5,
    type: 'lost',
    title: 'Data Structures textbook (Cormen)',
    description:
      'Introduction to Algorithms by Cormen, third edition. My name is written on the first page. Last seen in the computer lab during the practical slot.',
    category: 'books',
    location: 'labs',
    eventDate: daysAgo(9),
  },
  {
    reporter: 2,
    type: 'found',
    title: 'Water bottle near the parking shed',
    description:
      'Steel Milton water bottle with a black cap found near the two-wheeler parking shed. No name written on it. Kept at the security cabin.',
    category: 'other',
    location: 'parking',
    eventDate: daysAgo(3),
    status: 'active',
  },
  {
    reporter: 4,
    type: 'found',
    title: 'Silver bracelet in sports complex',
    description:
      'A thin silver bracelet was found on the changing room bench at the sports complex. Please describe the engraving to claim it.',
    category: 'accessories',
    location: 'sports-complex',
    eventDate: daysAgo(12),
    status: 'recovered',
  },
  {
    reporter: 3,
    type: 'lost',
    title: 'Black umbrella with wooden handle',
    description:
      'Plain black folding umbrella with a curved wooden handle. Left in the administrative block waiting area on a rainy afternoon.',
    category: 'other',
    location: 'admin-block',
    eventDate: daysAgo(15),
    status: 'expired',
  },
];

async function run() {
  await connectDB();

  if (RESET) {
    await Promise.all([
      Item.deleteMany({}),
      Claim.deleteMany({}),
      Notification.deleteMany({}),
    ]);
    console.log('[seed] cleared items, claims and notifications.');
  }

  const existingItems = await Item.countDocuments();
  if (existingItems > 0 && !RESET) {
    console.log(`[seed] ${existingItems} listings already exist — nothing to do. Use "npm run seed -- --reset" to rebuild.`);
    await mongoose.disconnect();
    return;
  }

  const users = [];
  for (const seedUser of USERS) {
    let user = await User.findOne({ email: seedUser.email });
    if (!user) {
      user = await User.create(seedUser);
      console.log(`[seed] user  ${user.email}  (${seedUser.password})`);
    }
    users.push(user);
  }

  const created = [];
  for (const seedItem of ITEMS) {
    const { reporter, ...rest } = seedItem;
    const item = await Item.create({
      ...rest,
      reporter: users[reporter]._id,
      status: seedItem.status || 'active',
      resolvedAt: seedItem.status === 'recovered' ? daysAgo(1) : undefined,
      views: Math.floor(Math.random() * 40) + 5,
    });
    created.push(item);
  }
  console.log(`[seed] ${created.length} listings created.`);

  // A pending claim: Priya claims the navy backpack that Ananya found.
  const backpackFound = created[5];
  const claimant = users[3];
  const claim = await Claim.create({
    item: backpackFound._id,
    claimant: claimant._id,
    message:
      'That is my backpack — the left strap buckle is broken and there is a green pen drive in the inner pocket. I can bring my student ID to the department office.',
    proof: 'Green SanDisk pen drive in the small inner pocket.',
  });
  await Item.updateOne({ _id: backpackFound._id }, { status: 'claimed' });

  await Notification.create([
    {
      user: backpackFound.reporter,
      type: 'claim',
      title: 'New claim on your report',
      message: `${claimant.name} sent a claim for "${backpackFound.title}".`,
      item: backpackFound._id,
      claim: claim._id,
    },
    {
      user: claimant._id,
      type: 'match',
      title: '1 possible match found',
      message: 'We found a listing that may be your navy blue Wildcraft backpack.',
      item: created[4]._id,
    },
    {
      user: created[0].reporter,
      type: 'match',
      title: '2 possible matches found',
      message: 'Two chargers were reported found near the library. Review them from your dashboard.',
      item: created[0]._id,
    },
  ]);

  console.log('[seed] 1 claim and 3 notifications created.');
  console.log('\n  Demo accounts');
  console.log('  ------------------------------------------------------------');
  console.log('  admin   admin@saiuniversity.edu.in         Admin@1234');
  console.log('  student arjun.mullaguru@saiuniversity.edu.in Student@123');
  console.log('  student priya.raman@saiuniversity.edu.in   Student@123');
  console.log('  ------------------------------------------------------------\n');

  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error('[seed] failed:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
