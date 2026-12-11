CREATE DATABASE IF NOT EXISTS smart_canteen_db;
USE smart_canteen_db;

CREATE TABLE students (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  enrollment_number VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  mobile_number VARCHAR(15) NOT NULL UNIQUE,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  department VARCHAR(120) NOT NULL,
  semester INT NOT NULL DEFAULT 6,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE staff (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  mobile_number VARCHAR(15) NOT NULL,
  email VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  designation VARCHAR(100) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE admins (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE food_categories (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255),
  display_order INT NOT NULL DEFAULT 1,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE food_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT NOT NULL,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  price DECIMAL(10, 2) NOT NULL,
  diet_type ENUM('VEG', 'NON_VEG') NOT NULL DEFAULT 'VEG',
  image_url VARCHAR(255),
  prep_time_minutes INT NOT NULL DEFAULT 10,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  stock_quantity INT NOT NULL DEFAULT 20,
  low_stock_threshold INT NOT NULL DEFAULT 8,
  unit VARCHAR(30) DEFAULT 'servings',
  CONSTRAINT fk_food_category FOREIGN KEY (category_id) REFERENCES food_categories(id)
);

CREATE TABLE orders (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(40) NOT NULL UNIQUE,
  token_number VARCHAR(20) NOT NULL,
  student_id BIGINT NOT NULL,
  subtotal_amount DECIMAL(10, 2) NOT NULL,
  voucher_discount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  final_amount DECIMAL(10, 2) NOT NULL,
  applied_voucher_code VARCHAR(40),
  status ENUM('ORDER_PLACED','ACCEPTED','PREPARING','READY_FOR_COLLECTION','COMPLETED','REJECTED','CANCELLED','UNCOLLECTED') NOT NULL DEFAULT 'ORDER_PLACED',
  special_instructions VARCHAR(255),
  ready_at TIMESTAMP NULL,
  collected_at TIMESTAMP NULL,
  rejection_reason VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE order_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT NOT NULL,
  food_item_id BIGINT NOT NULL,
  item_name_snapshot VARCHAR(120) NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  quantity INT NOT NULL,
  line_total DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_oi_food FOREIGN KEY (food_item_id) REFERENCES food_items(id)
);

CREATE TABLE payments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT NOT NULL UNIQUE,
  student_id BIGINT NOT NULL,
  payment_method ENUM('ONLINE_DEMO', 'CASH_COUNTER') NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_status ENUM('PENDING', 'PAID', 'DEMO_PAID', 'REFUNDED') NOT NULL,
  transaction_reference VARCHAR(80) NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  paid_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_pay_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE student_rewards (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL UNIQUE,
  cumulative_eligible_spending DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  current_cycle_spending DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_vouchers_unlocked INT NOT NULL DEFAULT 0,
  total_vouchers_redeemed INT NOT NULL DEFAULT 0,
  last_unlocked_at TIMESTAMP NULL,
  CONSTRAINT fk_reward_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE reward_vouchers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  voucher_code VARCHAR(40) NOT NULL UNIQUE,
  student_id BIGINT NOT NULL,
  discount_value DECIMAL(10, 2) NOT NULL DEFAULT 150.00,
  unlocked_at_spending DECIMAL(10, 2) NOT NULL,
  status ENUM('UNLOCKED', 'REDEEMED', 'EXPIRED') NOT NULL DEFAULT 'UNLOCKED',
  redeemed_order_id BIGINT NULL,
  redeemed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_voucher_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE penalties (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT NOT NULL UNIQUE,
  student_id BIGINT NOT NULL,
  penalty_amount DECIMAL(10, 2) NOT NULL DEFAULT 30.00,
  reason VARCHAR(255) NOT NULL,
  status ENUM('UNPAID', 'PAID', 'WAIVED') NOT NULL DEFAULT 'UNPAID',
  flagged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  CONSTRAINT fk_penalty_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_penalty_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE feedback (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  order_id BIGINT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fb_student FOREIGN KEY (student_id) REFERENCES students(id)
);
