-- MemeLab Database Schema
-- Создание базовых таблиц для системы анализа мемов

-- Таблица пользователей
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT DEFAULT NULL,
  balance INTEGER DEFAULT 0, -- баланс в копейках (1 рубль = 100 копеек)
  total_earned INTEGER DEFAULT 0, -- общая сумма заработка
  level INTEGER DEFAULT 1, -- уровень пользователя
  experience INTEGER DEFAULT 0, -- опыт пользователя
  ratings_count INTEGER DEFAULT 0, -- количество оценок
  comments_count INTEGER DEFAULT 0, -- количество комментариев
  analyses_count INTEGER DEFAULT 0, -- количество анализов
  is_admin BOOLEAN DEFAULT FALSE,
  is_banned BOOLEAN DEFAULT FALSE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_activity DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Таблица мемов
CREATE TABLE IF NOT EXISTS memes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  image_url TEXT NOT NULL,
  category TEXT DEFAULT 'general',
  uploaded_by INTEGER NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  total_ratings INTEGER DEFAULT 0,
  average_rating DECIMAL(3,2) DEFAULT 0.00,
  total_comments INTEGER DEFAULT 0,
  total_analyses INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

-- Таблица оценок мемов
CREATE TABLE IF NOT EXISTS meme_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  meme_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 10),
  comment TEXT DEFAULT NULL,
  analysis TEXT DEFAULT NULL,
  reward_earned INTEGER DEFAULT 0, -- награда в копейках
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (meme_id) REFERENCES memes(id),
  UNIQUE(user_id, meme_id) -- один пользователь может оценить мем только один раз
);

-- Таблица транзакций (начисления и списания)
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL, -- 'earn' или 'withdraw'
  amount INTEGER NOT NULL, -- сумма в копейках
  reason TEXT NOT NULL, -- причина транзакции
  reference_type TEXT, -- 'rating', 'comment', 'analysis', 'withdrawal'
  reference_id INTEGER, -- ID связанной записи
  status TEXT DEFAULT 'completed', -- 'pending', 'completed', 'failed'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Таблица заявок на вывод средств
CREATE TABLE IF NOT EXISTS withdrawals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL, -- сумма в копейках
  method TEXT NOT NULL, -- способ вывода: 'bank', 'card', 'qiwi' и т.д.
  details TEXT NOT NULL, -- реквизиты для вывода (JSON)
  status TEXT DEFAULT 'pending', -- 'pending', 'processing', 'completed', 'rejected'
  admin_notes TEXT DEFAULT NULL,
  processed_by INTEGER DEFAULT NULL,
  processed_at DATETIME DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (processed_by) REFERENCES users(id)
);

-- Таблица достижений
CREATE TABLE IF NOT EXISTS achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  condition_type TEXT NOT NULL, -- 'ratings_count', 'earnings', 'level' и т.д.
  condition_value INTEGER NOT NULL,
  reward_amount INTEGER DEFAULT 0, -- бонусная награда в копейках
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Таблица полученных достижений пользователями
CREATE TABLE IF NOT EXISTS user_achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  achievement_id INTEGER NOT NULL,
  earned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (achievement_id) REFERENCES achievements(id),
  UNIQUE(user_id, achievement_id)
);

-- Создание индексов для оптимизации
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_level ON users(level DESC);
CREATE INDEX IF NOT EXISTS idx_users_total_earned ON users(total_earned DESC);

CREATE INDEX IF NOT EXISTS idx_memes_active ON memes(is_active);
CREATE INDEX IF NOT EXISTS idx_memes_category ON memes(category);
CREATE INDEX IF NOT EXISTS idx_memes_uploaded_by ON memes(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_memes_created_at ON memes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_memes_average_rating ON memes(average_rating DESC);

CREATE INDEX IF NOT EXISTS idx_ratings_user_id ON meme_ratings(user_id);
CREATE INDEX IF NOT EXISTS idx_ratings_meme_id ON meme_ratings(meme_id);
CREATE INDEX IF NOT EXISTS idx_ratings_created_at ON meme_ratings(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_withdrawals_user_id ON withdrawals(user_id);
CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status);
CREATE INDEX IF NOT EXISTS idx_withdrawals_created_at ON withdrawals(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id ON user_achievements(user_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_achievement_id ON user_achievements(achievement_id);