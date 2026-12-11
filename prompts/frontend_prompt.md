Build the complete frontend for a responsive web application called "FreshPlate" - a Smart Food Waste Prediction and Surplus Management System for college canteens, hostels and small restaurants.

## Goal of the app
Help kitchen staff predict daily food demand, log leftovers, track ingredient stock with expiry dates, and get recommendations to reduce waste. Managers see analytics and reports. There is NO donation or NGO feature.

## Tech stack
- React + Vite, Tailwind CSS, React Router
- Recharts for charts, lucide-react for icons
- Use a mock data layer (src/api/mockApi.js) with async functions that return sample data, so I can later replace it with real backend calls by changing only that file. Keep all API calls in one place.
- Store the logged-in user and theme in React state/context (do not use localStorage for anything important).

## Users and roles
1. Staff: enters data, views predictions, inventory, alerts.
2. Manager: everything staff can do, plus analytics, reports and settings.
Show or hide menu items by role. Include a login page with a role selector for demo purposes.

## Pages and features

1. Login / Register
   - Clean centered card, email + password, role selector, form validation, show/hide password.

2. Dashboard (home)
   - Summary cards: Waste today (kg), Predicted demand tomorrow (meals), Cost lost this week (INR), Meals saved this month.
   - Line chart: Predicted vs Actual demand (last 14 days).
   - Bar chart: Waste by reason (overcooked, low attendance, spoiled, preparation waste).
   - Top 5 most wasted items list.
   - "Expiring soon" widget showing the 3 nearest-expiry items with colored badges.
   - A recommendation card ("Reduce rice by 12% tomorrow").

3. Daily Data Entry
   - Form: date, meal type (breakfast/lunch/dinner), item, quantity prepared, quantity consumed, leftover (auto-calculated), waste reason (dropdown), special event/holiday toggle, notes.
   - Validation (no negative numbers, leftover cannot exceed prepared, required fields) with friendly inline errors.
   - Recent entries table below with edit and delete.
   - On mobile, the form is a single column with large touch-friendly inputs.

4. Demand Prediction
   - Select date and meal type, button "Predict".
   - Result card: recommended quantity to prepare, confidence level, expected waste.
   - A "Why this number?" panel listing factors (weekday, holiday, recent average, event) as horizontal bars.
   - Small comparison: model prediction vs simple moving average.

5. Surplus Insights
   - List of recommendation cards (title, reason, suggested action, expected saving in INR). Examples: reduce quantity, reuse safely, plan a discounted combo.
   - Filter by meal type and priority (high/medium/low).

6. Inventory and Expiry Alerts
   - Table (cards on mobile) with item, quantity, date added, expiry date, days left, status.
   - Status badges: green (3+ days), amber (1-2 days, "Use soon"), red (expired or expires today).
   - Add item modal, edit, delete, search, sort by nearest expiry (default), filter by status.
   - Alert banner at top when any item is red or amber, and a bell icon with count in the navbar.

7. Analytics (manager only)
   - Date range picker, charts for waste trend, cost lost over time, waste by reason, item-wise waste, and meals saved.

8. Reports (manager only)
   - Choose report type and date range, preview a table, buttons "Download CSV" and "Print / Save as PDF" (client-side only).

9. Settings / Profile
   - Profile info, dark/light theme toggle, price per item table (used for cost calculation), alert threshold (days before expiry).

## UI and design requirements
- Aesthetic, modern, calm "fresh food" theme: primary green (#16A34A family), warm accent (orange/amber), off-white background, soft neutral grays, red only for danger/expired.
- Rounded cards (rounded-2xl), soft shadows, generous spacing, consistent 8px spacing scale.
- Typography: Inter or Poppins from Google Fonts, clear hierarchy.
- Subtle transitions and hover effects, skeleton loaders, and friendly empty states with simple icons.
- Light and dark mode.
- Accessible: proper labels, focus states, sufficient color contrast, status never shown by color alone (also use icon or text).

## Responsiveness (very important)
- Mobile-first, must work well from 360px phones to large desktops.
- Desktop: fixed left sidebar navigation + top bar.
- Mobile: top bar with hamburger menu (slide-in drawer) plus a bottom tab bar for the main pages (Dashboard, Entry, Predict, Inventory, More).
- Tables become stacked cards on small screens; charts resize with their container; modals become full-screen sheets on mobile.
- Minimum touch target 44px.

## Code quality
- Clean folder structure: components/, pages/, layouts/, api/, context/, utils/, data/.
- Reusable components: Button, Card, StatCard, Badge, Modal, Input, Select, Table, EmptyState, Toast.
- Show toast notifications for success and error actions.
- Add comments only where logic is not obvious.
- Include realistic sample data (at least 30 days of records, 15 inventory items, 10 recommendations, prices in INR).

## Deliverables
1. Full working code for every file.
2. Setup instructions (install and run commands).
3. A short note listing which functions in mockApi.js should be replaced with backend endpoints later.