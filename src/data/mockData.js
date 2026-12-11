import { addDays, toISODate } from '../utils/formatters';

const TODAY = toISODate(new Date());

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner'];

export const ENTRY_MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

export const WASTE_REASONS = [
  'Overcooked',
  'Low Attendance',
  'Spoiled',
  'Preparation Waste',
];

export const ENTRY_WASTE_REASONS = [
  'Overcooked',
  'Low Attendance',
  'Spoiled',
  'Preparation Waste',
  'None',
];

export const ENTRY_DISHES = [
  'Steamed Rice',
  'Sambar',
  'Rasam',
  'Chapati',
  'Dal Tadka',
  'Mixed Veg Curry',
  'Curd Rice',
  'Idli',
  'Dosa',
  'Upma',
  'Poha',
  'Paneer Curry',
  'Egg Curry',
  'Pulao',
  'Curd',
  'Payasam',
];

export const DEFAULT_ITEM_PRICES = {
  'Steamed Rice': 55,
  'Dal Tadka': 95,
  'Chapati / Roti': 42,
  'Paneer Butter Masala': 240,
  'Vegetable Biryani': 165,
  'Idli Sambar': 75,
  'Masala Dosa': 110,
  'Poha': 65,
  'Curd Rice': 72,
  'Chole Bhature': 130,
  'Aloo Paratha': 90,
  'Mixed Veg Curry': 125,
};

export const INITIAL_USERS = [
  {
    id: 'u-staff-1',
    name: 'Aarav Sharma',
    email: 'staff@freshplate.in',
    password: 'password123',
    role: 'staff',
    kitchen: 'North Campus Hostel Mess',
    shift: 'Morning & Lunch',
  },
  {
    id: 'u-mgr-1',
    name: 'Priya Nair',
    email: 'manager@freshplate.in',
    password: 'password123',
    role: 'manager',
    kitchen: 'Central Canteen & Hostel Block',
    shift: 'All Operations',
  },
];

// Deterministic pseudo-random helper so initial sample data is consistent across reloads
function seededValue(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const MENU_BY_MEAL = {
  Breakfast: ['Idli Sambar', 'Poha', 'Aloo Paratha', 'Masala Dosa'],
  Lunch: ['Steamed Rice', 'Dal Tadka', 'Chapati / Roti', 'Paneer Butter Masala', 'Vegetable Biryani'],
  Dinner: ['Chapati / Roti', 'Mixed Veg Curry', 'Curd Rice', 'Chole Bhature', 'Steamed Rice'],
};

function buildInitialFoodLogs() {
  const logs = [];
  let idCounter = 1;

  // Generate 32 days of realistic kitchen records up to TODAY
  for (let offset = 31; offset >= 0; offset--) {
    const date = addDays(TODAY, -offset);
    const dayOfWeek = new Date(date + 'T00:00:00').getDay(); // 0 = Sun, 6 = Sat
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const isSpecialEvent = offset === 18 || offset === 6;

    MEAL_TYPES.forEach((mealType, mealIdx) => {
      const items = MENU_BY_MEAL[mealType];
      // Pick 1-2 items per meal for rich yet clean records
      const countForMeal = mealType === 'Lunch' ? 2 : 1;

      for (let i = 0; i < countForMeal; i++) {
        const seed = offset * 17 + mealIdx * 7 + i * 3;
        const r = seededValue(seed);
        const item = items[(offset + i + mealIdx) % items.length];

        const basePrepared =
          mealType === 'Lunch' ? 38 : mealType === 'Dinner' ? 30 : 22;
        const weekendFactor = isWeekend ? 0.78 : 1;
        const eventBoost = isSpecialEvent ? 1.18 : 1;

        const prepared = Number(
          (basePrepared * weekendFactor * eventBoost + r * 8).toFixed(1)
        );

        // Realistic waste fraction: higher on weekends or occasional overcooking
        const wasteRatio = isWeekend
          ? 0.1 + r * 0.09
          : 0.04 + r * 0.07;

        const leftover = Number((prepared * wasteRatio).toFixed(1));
        const consumed = Number((prepared - leftover).toFixed(1));
        const reason = WASTE_REASONS[Math.floor(r * WASTE_REASONS.length) % WASTE_REASONS.length];

        logs.push({
          id: `log-${idCounter++}`,
          date,
          mealType,
          item,
          prepared,
          consumed,
          leftover,
          reason,
          specialEvent: isSpecialEvent,
          notes: isSpecialEvent
            ? 'Inter-college fest footfall variance'
            : isWeekend
            ? 'Lower hostel occupancy on weekend'
            : 'Normal service cycle',
        });
      }
    });
  }

  return logs.reverse();
}

export const INITIAL_FOOD_LOGS = buildInitialFoodLogs();

// 30+ days of daily demand summary (predicted vs actual meals) for forecasting & charts
function buildDailyDemandHistory() {
  const history = [];
  for (let offset = 31; offset >= 0; offset--) {
    const date = addDays(TODAY, -offset);
    const dayOfWeek = new Date(date + 'T00:00:00').getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const isEvent = offset === 18 || offset === 6;

    const baseMeals = isWeekend ? 265 : 375;
    const eventExtra = isEvent ? 65 : 0;
    const noise = Math.round((seededValue(offset * 13) - 0.45) * 34);

    const actualMeals = baseMeals + eventExtra + noise;
    const predNoise = Math.round((seededValue(offset * 29) - 0.48) * 18);
    const predictedMeals = baseMeals + eventExtra + predNoise;
    const baselineMealsSaved = Math.max(8, Math.round(18 + seededValue(offset * 11) * 16));

    history.push({
      date,
      predictedMeals,
      actualMeals,
      mealsSaved: baselineMealsSaved,
    });
  }
  return history;
}

export const INITIAL_DEMAND_HISTORY = buildDailyDemandHistory();

export const INITIAL_INVENTORY = [
  {
    id: 'inv-1',
    item: 'Fresh Paneer (Cottage Cheese)',
    category: 'Dairy',
    quantity: 8.5,
    unit: 'kg',
    dateAdded: addDays(TODAY, -3),
    expiryDate: addDays(TODAY, 0),
  },
  {
    id: 'inv-2',
    item: 'Full Cream Milk',
    category: 'Dairy',
    quantity: 24,
    unit: 'liters',
    dateAdded: addDays(TODAY, -2),
    expiryDate: addDays(TODAY, -1),
  },
  {
    id: 'inv-3',
    item: 'Idli / Dosa Batter',
    category: 'Prepared Base',
    quantity: 18,
    unit: 'kg',
    dateAdded: addDays(TODAY, -2),
    expiryDate: addDays(TODAY, 1),
  },
  {
    id: 'inv-4',
    item: 'Fresh Tomatoes',
    category: 'Produce',
    quantity: 22,
    unit: 'kg',
    dateAdded: addDays(TODAY, -4),
    expiryDate: addDays(TODAY, 2),
  },
  {
    id: 'inv-5',
    item: 'Curd / Yogurt Tubs',
    category: 'Dairy',
    quantity: 14,
    unit: 'kg',
    dateAdded: addDays(TODAY, -3),
    expiryDate: addDays(TODAY, 2),
  },
  {
    id: 'inv-6',
    item: 'Coriander & Mint Leaves',
    category: 'Produce',
    quantity: 3.5,
    unit: 'kg',
    dateAdded: addDays(TODAY, -1),
    expiryDate: addDays(TODAY, 1),
  },
  {
    id: 'inv-7',
    item: 'Green Peas (Chilled)',
    category: 'Produce',
    quantity: 12,
    unit: 'kg',
    dateAdded: addDays(TODAY, -2),
    expiryDate: addDays(TODAY, 4),
  },
  {
    id: 'inv-8',
    item: 'Potatoes (Agra Red)',
    category: 'Produce',
    quantity: 65,
    unit: 'kg',
    dateAdded: addDays(TODAY, -5),
    expiryDate: addDays(TODAY, 12),
  },
  {
    id: 'inv-9',
    item: 'Onions (Nashik)',
    category: 'Produce',
    quantity: 55,
    unit: 'kg',
    dateAdded: addDays(TODAY, -6),
    expiryDate: addDays(TODAY, 14),
  },
  {
    id: 'inv-10',
    item: 'Sona Masoori Rice',
    category: 'Grains',
    quantity: 140,
    unit: 'kg',
    dateAdded: addDays(TODAY, -10),
    expiryDate: addDays(TODAY, 60),
  },
  {
    id: 'inv-11',
    item: 'Toor Dal (Split Pigeon Peas)',
    category: 'Pulses',
    quantity: 48,
    unit: 'kg',
    dateAdded: addDays(TODAY, -8),
    expiryDate: addDays(TODAY, 45),
  },
  {
    id: 'inv-12',
    item: 'Whole Wheat Atta',
    category: 'Grains',
    quantity: 95,
    unit: 'kg',
    dateAdded: addDays(TODAY, -7),
    expiryDate: addDays(TODAY, 30),
  },
  {
    id: 'inv-13',
    item: 'Cauliflower Florets',
    category: 'Produce',
    quantity: 15,
    unit: 'kg',
    dateAdded: addDays(TODAY, -1),
    expiryDate: addDays(TODAY, 3),
  },
  {
    id: 'inv-14',
    item: 'Cooking Sunflower Oil',
    category: 'Pantry',
    quantity: 32,
    unit: 'liters',
    dateAdded: addDays(TODAY, -12),
    expiryDate: addDays(TODAY, 90),
  },
  {
    id: 'inv-15',
    item: 'Butter Blocks (Unsalted)',
    category: 'Dairy',
    quantity: 6,
    unit: 'kg',
    dateAdded: addDays(TODAY, -4),
    expiryDate: addDays(TODAY, 7),
  },
];

export const INITIAL_RECOMMENDATIONS = [
  {
    id: 'rec-1',
    title: 'Reduce steamed rice batch by 12% tomorrow',
    mealType: 'Lunch',
    priority: 'high',
    category: 'Quantity Optimization',
    reason: 'Lunch rice leftovers averaged 5.4 kg over the last 5 weekdays due to higher roti preference.',
    action: 'Scale dry rice prep from 25 kg down to 22 kg and keep a 2 kg quick-steam reserve if needed.',
    expectedSavingInr: 1480,
    applied: false,
  },
  {
    id: 'rec-2',
    title: 'Convert surplus steamed rice into Lemon / Jeera Rice for dinner',
    mealType: 'Dinner',
    priority: 'high',
    category: 'Safe Reuse',
    reason: 'Chilled lunch rice cooled below 5°C within 90 minutes can be safely tempered for evening service.',
    action: 'Reheat above 75°C with mustard, curry leaves, and turmeric as a dinner side dish.',
    expectedSavingInr: 920,
    applied: false,
  },
  {
    id: 'rec-3',
    title: 'Offer 20% off Paneer & Roti Evening Combo (8:30–9:15 PM)',
    mealType: 'Dinner',
    priority: 'high',
    category: 'Discounted Combo',
    reason: 'Fresh Paneer expires today (8.5 kg in stock) and dinner gravy surplus peaks after 8:15 PM.',
    action: 'Promote a ₹65 combo at the hostel counter screen 45 minutes before closing.',
    expectedSavingInr: 1850,
    applied: false,
  },
  {
    id: 'rec-4',
    title: 'Prioritize Idli/Dosa batter across tomorrow breakfast & evening snacks',
    mealType: 'Breakfast',
    priority: 'high',
    category: 'Expiry Action',
    reason: '18 kg of prepared batter expires tomorrow; regular breakfast demand uses ~13 kg.',
    action: 'Add crisp Uttapam to evening tea counter to clear remaining 5 kg before spoilage.',
    expectedSavingInr: 1120,
    applied: false,
  },
  {
    id: 'rec-5',
    title: 'Cut weekend Chole Bhature prep by 18%',
    mealType: 'Dinner',
    priority: 'medium',
    category: 'Quantity Optimization',
    reason: 'Saturday & Sunday hostel dining attendance drops 22% when students visit home.',
    action: 'Prepare dough in 2 staggered batches instead of one full batch at 6:00 PM.',
    expectedSavingInr: 840,
    applied: false,
  },
  {
    id: 'rec-6',
    title: 'Use ripening tomatoes in Dal Tadka & Sambar base today',
    mealType: 'Lunch',
    priority: 'medium',
    category: 'Expiry Action',
    reason: '22 kg of fresh tomatoes hit 2-day shelf limit; sorting soft ones early avoids spoilage.',
    action: 'Blanch and puree 10 kg into ready gravy base for tomorrow’s Mixed Veg Curry.',
    expectedSavingInr: 680,
    applied: false,
  },
  {
    id: 'rec-7',
    title: 'Switch Poha prep to smaller 4 kg trays after 9:00 AM',
    mealType: 'Breakfast',
    priority: 'medium',
    category: 'Quantity Optimization',
    reason: 'Late-morning breakfast arrivals vary heavily on Mondays and Fridays.',
    action: 'Cook final 25% of Poha on demand using soaked flattened rice.',
    expectedSavingInr: 520,
    applied: false,
  },
  {
    id: 'rec-8',
    title: 'Launch "Half-Plate Curd Rice" option at Lunch counter',
    mealType: 'Lunch',
    priority: 'low',
    category: 'Portion Control',
    reason: 'Plate-return observation shows 30% of Curd Rice leftovers come from oversized full scoops.',
    action: 'Offer standard 180g and light 110g ladle options with clear signage.',
    expectedSavingInr: 410,
    applied: false,
  },
  {
    id: 'rec-9',
    title: 'Repurpose excess Aloo Paratha filling into evening Cutlets',
    mealType: 'Breakfast',
    priority: 'low',
    category: 'Safe Reuse',
    reason: 'Unbaked spiced potato mix stored in chiller stays fresh for same-day tea-time snacks.',
    action: 'Portion leftover mix into 50g patties for 5:00 PM canteen counter.',
    expectedSavingInr: 390,
    applied: false,
  },
  {
    id: 'rec-10',
    title: 'Trim prep-station vegetable peeling loss with standardized cuts',
    mealType: 'Lunch',
    priority: 'low',
    category: 'Prep Efficiency',
    reason: 'Preparation waste accounted for 18% of vegetable cost loss over the past two weeks.',
    action: 'Use vegetable trimmings for soup & sambar stock rather than discarding.',
    expectedSavingInr: 460,
    applied: false,
  },
];

export const INITIAL_SETTINGS = {
  alertThresholdDays: 2,
  kitchenName: 'FreshPlate Campus Kitchen',
  itemPrices: { ...DEFAULT_ITEM_PRICES },
};
