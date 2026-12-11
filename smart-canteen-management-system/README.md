# CampusBite — Smart Canteen Management System

Full-stack college canteen management platform built for B.Tech CSE (Data Science) Minor Project demonstration.

## Modules
- **Student Portal**: Food Menu, Cart & Simulated/Cash Checkout, Live Token Order Tracking, ₹1,000 Cumulative Spending Free Voucher Rewards, Order & Payment History, Penalty Alerts, Feedback, Profile.
- **Canteen Staff Portal**: Live Order Queue (`ORDER_PLACED -> ACCEPTED -> PREPARING -> READY_FOR_COLLECTION -> COMPLETED`), Overdue Uncollected Order Check, Menu & Stock Management.
- **Admin Portal**: Revenue & Popular Item Analytics, User Management (Students & Staff), Rewards & Voucher Oversight, Uncollected Penalty Resolution, System Settings.

## Default Demo Credentials
- **Student**: `DEMO2026` or `9999999999` / `Student@123`
- **Staff**: `staff` / `Staff@123`
- **Admin**: `admin` / `Admin@123`

## Running the Included Web App (Express + React)
```bash
npm install
npm run dev
```
App runs on `http://localhost:3000`.

## Spring Boot + MySQL Setup
1. Execute `database/schema.sql` and `database/sample-data.sql` in MySQL 8+.
2. Configure `backend/src/main/resources/application.properties` with your MySQL credentials.
3. Run `mvn spring-boot:run` inside `backend/`.
