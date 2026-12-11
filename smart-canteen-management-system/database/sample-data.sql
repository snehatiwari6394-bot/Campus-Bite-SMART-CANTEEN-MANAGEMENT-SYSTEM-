USE smart_canteen_db;

INSERT INTO food_categories (name, description, display_order, active) VALUES
('South Indian', 'Crisp dosas, idlis & hot sambar', 1, TRUE),
('North Indian Meals', 'Hearty curries, biryani & rice bowls', 2, TRUE),
('Wraps & Fast Bites', 'Kathi rolls, samosas & quick bites', 3, TRUE),
('Beverages & Shakes', 'Cold coffee, masala chai & coolers', 4, TRUE),
('Desserts & Combos', 'Campus sweets and meal combos', 5, TRUE);

INSERT INTO food_items (category_id, name, description, price, diet_type, prep_time_minutes, available, stock_quantity, low_stock_threshold, unit) VALUES
(1, 'Crispy Masala Dosa', 'Golden fermented crepe stuffed with spiced potato masala, coconut chutney & steaming sambar.', 75.00, 'VEG', 10, TRUE, 35, 10, 'plates'),
(3, 'Paneer Tikka Kathi Roll', 'Char-grilled cottage cheese cubes tossed in mint chutney & bell peppers in a flaky wrap.', 110.00, 'VEG', 8, TRUE, 24, 8, 'rolls'),
(2, 'Hyderabadi Veg Dum Biryani', 'Fragrant saffron basmati rice slow-cooked with vegetables, crispy onions, and cool cucumber raita.', 135.00, 'VEG', 12, TRUE, 18, 6, 'bowls'),
(4, 'Classic Cold Coffee', 'Chilled espresso blended with creamy milk, vanilla ice cream, and dark cocoa drizzle.', 65.00, 'VEG', 4, TRUE, 40, 10, 'glasses'),
(3, 'Punjabi Samosa Duo', 'Two crispy flaky pastry triangles stuffed with spiced potatoes & green peas, served with tamarind chutney.', 35.00, 'VEG', 5, TRUE, 55, 15, 'plates'),
(3, 'Crispy Paneer Bhurji Roll', 'Spiced scrambled cottage cheese folded with caramelized onions and mint mayo in a crisp paratha wrap.', 120.00, 'VEG', 10, TRUE, 20, 6, 'rolls'),
(1, 'Ghee Podi Idli (3 pcs)', 'Steamed fluffy rice cakes tossed in aromatic clarified butter and roasted lentil gun-powder spice.', 60.00, 'VEG', 6, TRUE, 28, 8, 'plates'),
(2, 'Executive Campus Thali', '2 Butter Naan, Paneer Butter Masala, Dal Tadka, Jeera Rice, Boondi Raita & Pickle.', 170.00, 'VEG', 14, TRUE, 6, 8, 'thalis'),
(4, 'Adrak Elaichi Masala Chai', 'Freshly brewed ginger-cardamom spiced Indian tea served piping hot in a kulhad cup.', 25.00, 'VEG', 4, TRUE, 80, 15, 'cups'),
(5, 'Warm Gulab Jamun (2 pcs)', 'Soft khoya dumplings soaked in rose-cardamom sugar syrup garnished with slivered pistachios.', 45.00, 'VEG', 3, FALSE, 0, 5, 'bowls');
