INSERT INTO menus (id, name, price, description, image_url) VALUES
  (
    'americano-ice',
    '아메리카노(ICE)',
    4000,
    '시원하고 깔끔한 맛의 기본 커피',
    'https://images.pexels.com/photos/2615323/pexels-photo-2615323.jpeg?auto=compress&cs=tinysrgb&w=900'
  ),
  (
    'americano-hot',
    '아메리카노(HOT)',
    4000,
    '따뜻하고 깊은 향의 아메리카노',
    'https://images.pexels.com/photos/312418/pexels-photo-312418.jpeg?auto=compress&cs=tinysrgb&w=900'
  ),
  (
    'latte',
    '카페라떼',
    5000,
    '부드러운 우유 거품이 어우러진 커피',
    'https://images.pexels.com/photos/302899/pexels-photo-302899.jpeg?auto=compress&cs=tinysrgb&w=900'
  );

INSERT INTO menu_options (id, menu_id, label, extra_price) VALUES
  ('shot', 'americano-ice', '샷 추가', 500),
  ('syrup', 'americano-ice', '시럽 추가', 0),
  ('shot', 'americano-hot', '샷 추가', 500),
  ('syrup', 'americano-hot', '시럽 추가', 0),
  ('shot', 'latte', '샷 추가', 500),
  ('syrup', 'latte', '시럽 추가', 0);

INSERT INTO stocks (menu_id, quantity) VALUES
  ('americano-ice', 10),
  ('americano-hot', 10),
  ('latte', 10);
